import { AppError } from '../../errors/app-error.js';
import { getAuthConfig } from '../../config/auth.js';

import { hashPassword, verifyPassword } from '../../services/password-service.js';

import {
  generateAccessToken,
  generateRefreshToken,
  generateTokenFamilyId,
  getRefreshTokenExpiry,
  hashRefreshToken,
} from '../../services/token-service.js';

import {
  createRefreshToken,
  createUser,
  findRefreshTokenByHash,
  findUserByEmail,
  findUserByEmailForLogin,
  findUserById,
  revokeRefreshToken,
  revokeRefreshTokenFamily,
  rotateRefreshToken,
} from './auth-repository.js';

import type { LoginInputDTO, RegisterInputDTO } from './auth-validation.js';

export async function registerUser(data: RegisterInputDTO) {
  const existingUser = await findUserByEmail(data.email);

  if (existingUser) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_ALREADY_EXISTS');
  }

  const passwordHash = await hashPassword(data.password);

  const user = await createUser({
    name: data.name,
    email: data.email,
    passwordHash,
  });

  return user;
}

export async function loginUser(data: LoginInputDTO) {
  const user = await findUserByEmailForLogin(data.email);

  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await verifyPassword(data.password, user.passwordHash);

  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const accessToken = await generateAccessToken(user);
  const refreshToken = generateRefreshToken();
  const familyId = generateTokenFamilyId();

  await createRefreshToken({
    userId: user.id,
    tokenHash: hashRefreshToken(refreshToken),
    familyId,
    expiresAt: getRefreshTokenExpiry(),
  });

  const { passwordHash: _, ...safeUser } = user;

  return {
    user: safeUser,
    accessToken,
    refreshToken,
    expiresIn: getAuthConfig().accessTokenExpiresIn,
    tokenType: 'Bearer' as const,
  };
}

export async function refreshSession(refreshToken: string) {
  const oldTokenHash = hashRefreshToken(refreshToken);

  const storedToken = await findRefreshTokenByHash(oldTokenHash);

  if (!storedToken) {
    throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
  }

  // Reuse detection: a previously revoked token was presented again.
  if (storedToken.revokedAt) {
    await revokeRefreshTokenFamily(storedToken.familyId);

    throw new AppError(
      'Refresh token reuse detected. Please log in again.',
      401,
      'REFRESH_TOKEN_REUSE_DETECTED',
    );
  }

  if (storedToken.expiresAt <= new Date()) {
    throw new AppError(
      'Refresh token has expired. Please log in again.',
      401,
      'REFRESH_TOKEN_EXPIRED',
    );
  }

  const user = await findUserById(storedToken.userId);

  if (!user) {
    throw new AppError('User account not found', 401, 'USER_NOT_FOUND');
  }

  const newRefreshToken = generateRefreshToken();

  const newAccessToken = await generateAccessToken(user);

  const rotated = await rotateRefreshToken({
    oldTokenHash,
    userId: user.id,
    newTokenHash: hashRefreshToken(newRefreshToken),
    familyId: storedToken.familyId,
    expiresAt: getRefreshTokenExpiry(),
  });

  if (!rotated) {
    // Another request may have rotated this token concurrently.
    // Check whether it has now been revoked and revoke the family if so.
    const latestToken = await findRefreshTokenByHash(oldTokenHash);

    if (latestToken?.revokedAt) {
      await revokeRefreshTokenFamily(latestToken.familyId);

      throw new AppError(
        'Refresh token reuse detected. Please log in again.',
        401,
        'REFRESH_TOKEN_REUSE_DETECTED',
      );
    }

    throw new AppError('Refresh token is no longer valid', 401, 'INVALID_REFRESH_TOKEN');
  }

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    expiresIn: getAuthConfig().accessTokenExpiresIn,
    tokenType: 'Bearer' as const,
  };
}

export async function logoutUser(refreshToken: string): Promise<void> {
  const tokenHash = hashRefreshToken(refreshToken);

  await revokeRefreshToken(tokenHash);
}

export async function getCurrentUser(userId: string) {
  const user = await findUserById(userId);

  if (!user) {
    throw new AppError('User account not found', 401, 'USER_NOT_FOUND');
  }

  return user;
}
