import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

export function authorizeRoles(...allowedRoles: string[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError('You do not have permission to access this resource', 403, 'FORBIDDEN');
    }

    next();
  };
}
