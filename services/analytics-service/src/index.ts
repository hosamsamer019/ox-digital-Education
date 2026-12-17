import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import analyticsRoutes from './routes/analytics.routes.js';
import { logger, globalErrorHandler, validateEnv, initSentry, createCorsOptions, configureTrustProxy, initRedisForService } from '@shared/utils';
import { analyticsRateLimiter } from './middlewares/rateLimiter';

dotenv.config();
validateEnv();

const app = express();
configureTrustProxy(app);
const PORT = process.env.PORT || 4005;

app.use(helmet());
const corsOptions = createCorsOptions();
app.use(cors(corsOptions));
// SEC-03: Preserve raw Buffer body for Stripe webhook signature verification before global JSON parser
app.use('/api/analytics/stripe/webhook', express.raw({ type: 'application/json' }));
app.use((req, res, next) => {
  if (req.originalUrl.startsWith('/api/analytics/stripe/webhook')) {
    return next();
  }
  return express.json()(req, res, next);
});
app.use((req, res, next) => {
  if (req.originalUrl.startsWith('/api/analytics/stripe/webhook')) {
    return next();
  }
  return analyticsRateLimiter(req, res, next);
});

app.use('/api/analytics', analyticsRoutes);

// Health Check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'OK', service: 'Analytics Service', timestamp: new Date().toISOString() });
});

app.get('/api/analytics/health', (_req: Request, res: Response) => {
  res.json({ status: 'OK', service: 'Analytics Service', timestamp: new Date().toISOString() });
});

app.use(globalErrorHandler);

if (process.env.NODE_ENV !== 'test') {
  const HOST = process.env.HOST || '127.0.0.1';
  // Phase 1.8 (SEC-10): initialize this process's Redis session store BEFORE accepting protected traffic
  initRedisForService('analytics-service')
    .then(() => {
      app.listen(Number(PORT), HOST, () => {
        logger.info(`🚀 Analytics Service running on http://${HOST}:${PORT}`);
      });
    })
    .catch((err) => {
      logger.error('CRITICAL: analytics-service cannot start without its Redis session store.', err);
      process.exit(1);
    });
}

export default app;
