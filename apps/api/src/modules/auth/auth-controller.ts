import type { Request, Response } from 'express';

import { loginSchema, registerSchema } from './auth-validation.js';
import { AppError } from '../../errors/app-error.js';
import { REFRESH_COOKIE_NAME, refreshCookieOptions } from '../../config/cookie.js';
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  refreshSession,
  registerUser,
} from './auth-service.js';

export async function registerController(req: Request, res: Response) {
  const input = registerSchema.parse(req.body);

  const user = await registerUser(input);

  return res.created(user, 'Account registered successfully');
}

export async function loginController(req: Request, res: Response) {
  const input = loginSchema.parse(req.body);

  const result = await loginUser(input);

  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions);

  return res.ok(
    {
      user: result.user,
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      tokenType: result.tokenType,
    },
    'Login successful',
  );
}

export async function refreshController(req: Request, res: Response) {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (!refreshToken || typeof refreshToken !== 'string') {
    throw new AppError('Refresh token is required', 401, 'REFRESH_TOKEN_REQUIRED');
  }

  const result = await refreshSession(refreshToken);

  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions);

  return res.ok(
    {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      tokenType: result.tokenType,
    },
    'Token refreshed successfully',
  );
}

export async function logoutController(req: Request, res: Response) {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (typeof refreshToken === 'string' && refreshToken.length > 0) {
    await logoutUser(refreshToken);
  }

  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions);

  return res.ok(null, 'Logout successful');
}

export async function getCurrentUserController(req: Request, res: Response) {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const user = await getCurrentUser(req.user.id);

  return res.ok(user, 'User profile fetched successfully');
}
