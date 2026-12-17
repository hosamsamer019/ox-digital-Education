import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';

import authRoutes from './routes/auth.routes.js';
import { logger, globalErrorHandler, validateEnv, createCorsOptions, configureTrustProxy, initRedisForService } from '@shared/utils';

dotenv.config();
validateEnv();

const app = express();
configureTrustProxy(app);
const PORT = process.env.PORT || 4001;

// Middlewares
app.use(helmet());
const corsOptions = createCorsOptions();
app.use(cors(corsOptions));
app.use(express.json());
app.use(cookieParser());

// Health Check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'OK', service: 'Auth Service', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRoutes);

app.use(globalErrorHandler);

if (process.env.NODE_ENV !== 'test') {
  const HOST = process.env.HOST || '127.0.0.1';
  // Phase 1.8 (SEC-10): Redis must be initialized BEFORE login/refresh/revocation traffic is accepted
  // (previously listen() raced an un-awaited initRedis()).
  initRedisForService('auth-service')
    .then(() => {
      app.listen(Number(PORT), HOST, () => {
        logger.info(`🚀 Auth Service running on http://${HOST}:${PORT}`);
      });
    })
    .catch((err) => {
      logger.error('CRITICAL: Redis is required for production auth-service. Exiting.', err);
      process.exit(1);
    });
}

export default app;
