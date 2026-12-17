import express from 'express';
import { prisma } from './config/database.js';
import videoRoutes from './modules/videos/video-routes.js';
import { errorHandler } from './middlewares/error-handler.js';
import { responseMiddleware } from './common/http/response.js';
import { httpLogger } from './middlewares/http-logger.js';
import { logger } from './config/logger.js';
import authRoutes from './modules/auth/auth-routes.js';
import cookieParser from 'cookie-parser';
const app = express();

app.use(express.json());
app.use(httpLogger);
app.use(cookieParser());

app.use(responseMiddleware);

// Liveness check: confirms the API process is running.
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'video-streaming-api',
    timestamp: new Date().toISOString(),
  });
});

// Readiness check: verifies database connectivity.
app.get('/api/ready', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      status: 'ready',
      service: 'video-streaming-api',
      dependencies: {
        database: 'connected',
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error({ err: error }, 'Readiness check failed');
    res.status(503).json({
      status: 'not_ready',
      service: 'video-streaming-api',
      dependencies: {
        database: 'disconnected',
      },
      timestamp: new Date().toISOString(),
    });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/videos', videoRoutes);

app.use(errorHandler);

export default app;
