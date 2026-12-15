import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../errors/app-error.js';
import type { IApiErrorResponseDTO } from '../common/http/response-types.js';
import { logger } from '../config/logger.js';

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, _next) => {
  let statusCode = 500;

  let response: IApiErrorResponseDTO = {
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    },
  };

  if (error instanceof AppError) {
    statusCode = error.statusCode;

    response = {
      success: false,
      error: {
        code: error.code,
        message: error.message,
      },
    };
  } else if (error instanceof ZodError) {
    statusCode = 400;

    response = {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      },
    };
  } else {
    logger.error(
      {
        err: error,
        method: req.method,
        url: req.originalUrl,
      },
      'Unhandled application error',
    );
  }

  return res.status(statusCode).json(response);
};
