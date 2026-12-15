import type { RequestHandler } from 'express';
import type { IApiSuccessResponseDTO } from './response-types.js';

export const responseMiddleware: RequestHandler = (_req, res, next) => {
  res.ok = function <T>(data: T, message: string) {
    const response: IApiSuccessResponseDTO<T> = {
      success: true,
      message,
      data,
    };

    return this.status(200).json(response);
  };

  res.created = function <T>(data: T, message: string) {
    const response: IApiSuccessResponseDTO<T> = {
      success: true,
      message,
      data,
    };

    return this.status(201).json(response);
  };

  res.accepted = function <T>(data: T, message: string) {
    const response: IApiSuccessResponseDTO<T> = {
      success: true,
      message,
      data,
    };

    return this.status(202).json(response);
  };

  res.noContent = function () {
    return this.status(204).end();
  };

  next();
};
