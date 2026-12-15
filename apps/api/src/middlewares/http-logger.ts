import { pinoHttp } from 'pino-http';
import type { Request } from 'express';
import { logger } from '../config/logger.js';

export const httpLogger = pinoHttp({
  logger,

  serializers: {
    req(req) {
      return {
        id: req.id,
        method: req.method,
        url: req.url,
        remoteAddress: req.remoteAddress,
        remotePort: req.remotePort,
      };
    },
  },

  customLogLevel(_req, res, error) {
    if (error || res.statusCode >= 500) {
      return 'error';
    }

    if (res.statusCode >= 400) {
      return 'warn';
    }

    return 'info';
  },

  customSuccessMessage(req, res) {
    const request = req as Request;
    return `${request.method} ${request.originalUrl} completed with status ${res.statusCode}`;
  },

  customErrorMessage(req, res, error) {
    const request = req as Request;
    return `${request.method} ${request.originalUrl} failed: ${error.message}`;
  },

  autoLogging: {
    ignore: (req) => req.url === '/api/health' || req.url === '/api/ready',
  },
});
