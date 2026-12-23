import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';
import courseRoutes from './routes/course.routes.js';
import homeworkRoutes from './routes/homework.routes.js';
import examRoutes from './routes/exam.routes.js';
import questionRoutes from './routes/question.routes.js';
import uploadRoutes from './routes/upload.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import assessmentRoutes from './routes/assessment.routes.js';

import http from 'http';
import { Server } from 'socket.io';
import { logger, globalErrorHandler, validateEnv, createCorsOptions, configureTrustProxy, initRedisForService } from '@shared/utils';
import { verifyToken } from './middlewares/auth.middleware.js';
import { serveAuthorizedAssessmentAsset } from './controllers/privateAsset.controller.js';
import { setupRiskEngineJob } from './jobs/riskEngine.job.js';
import { mountSecureUploads } from './middlewares/staticUploads.middleware.js';

dotenv.config();
validateEnv();

const app = express();
configureTrustProxy(app);

const PORT = process.env.PORT || 4004;
const corsOptions = createCorsOptions();

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));
app.use(cors(corsOptions));
// SEC-03: Preserve raw Buffer on req.rawBody for Stripe webhook signature verification without breaking JSON routes
app.use(express.json({
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  }
}));

// SEC-05 / Phase 1.8: Private assessment assets are served EXCLUSIVELY through the authorization-aware controller.
// The public static handler decides on RESOLVED + REAL filesystem paths and can never reach private directories
// (closes the /uploads/./assessment-assets/<uuid> and %2e normalization bypass found in Phase 1.7).
const uploadsRoot = path.resolve(process.cwd(), 'uploads');
mountSecureUploads(app, uploadsRoot, [verifyToken as any, serveAuthorizedAssessmentAsset as any]);

// Mount Routes
app.use('/api/courses', courseRoutes);
app.use('/api/homework', homeworkRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/assessments', assessmentRoutes);

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'OK', service: 'Course Service', timestamp: new Date().toISOString() });
});

app.get('/api/courses/health', (_req: Request, res: Response) => {
  res.json({ status: 'OK', service: 'Course Service', timestamp: new Date().toISOString() });
});

app.use(globalErrorHandler);

import { setIO } from './socket.js';

const server = http.createServer(app);
export const io = new Server(server, {
  cors: corsOptions
});
setIO(io);

import { socketAuthMiddleware, recheckSocketFinancialAccess } from './socketAuth.js';

// Phase 1.8 & 2.6.1 (C-3): Socket.IO handshake auth + live recheck for long-lived sockets
io.use(socketAuthMiddleware);

io.on('connection', (socket) => {
  logger.info(`🔌 Client connected to Course Socket: ${socket.id} (User: ${socket.data.user?.userId})`);

  // Recheck authoritative financial/account state on incoming socket events
  socket.use(async (_packet, next) => {
    const ok = await recheckSocketFinancialAccess(socket);
    if (!ok) {
      return next(new Error('FINANCIAL_RESTRICTED'));
    }
    return next();
  });

  // Periodic background sweep for long-lived idle sockets (every 60s)
  const recheckTimer = setInterval(() => {
    recheckSocketFinancialAccess(socket).catch(() => {});
  }, 60_000);
  if (typeof (recheckTimer as any).unref === 'function') {
    (recheckTimer as any).unref();
  }

  socket.on('disconnect', () => {
    clearInterval(recheckTimer);
    logger.info(`🔌 Client disconnected: ${socket.id}`);
  });
});

import { startDriveIngestionRecoveryScheduler, stopDriveIngestionRecoveryScheduler } from './services/driveIngestion.service.js';
import { getVideoQueue, closeVideoQueue } from './controllers/upload.controller.js';

if (process.env.NODE_ENV !== 'test') {
  const HOST = process.env.HOST || '127.0.0.1';
  // Phase 1.8 (SEC-10): initialize THIS process's Redis session store BEFORE accepting HTTP/Socket.IO traffic,
  // so revocations written by auth-service are enforced here (no isolated in-memory fallback when Redis is configured).
  initRedisForService('course-service')
    .then(() => {
      server.listen(Number(PORT), HOST, () => {
        logger.info(`🚀 Course Service (w/ Socket.IO) running on http://${HOST}:${PORT}`);
        setupRiskEngineJob().catch(console.error);
        startDriveIngestionRecoveryScheduler(getVideoQueue(), 60000);
      });
    })
    .catch((err) => {
      logger.error('CRITICAL: course-service cannot start without its Redis session store.', err);
      process.exit(1);
    });
}

const handleShutdown = async (signal: string) => {
  logger.info(`Received ${signal}. Shutting down Course Service gracefully...`);
  stopDriveIngestionRecoveryScheduler();
  await closeVideoQueue().catch(() => {});
  server.close(() => {
    logger.info('HTTP server closed.');
    process.exit(0);
  });
};

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));

export default app;
