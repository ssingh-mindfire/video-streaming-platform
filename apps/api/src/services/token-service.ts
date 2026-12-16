import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';

import { getAuthConfig } from '../config/auth.js';

const REFRESH_TOKEN_EXPIRY_SECONDS = 7 * 24 * 60 * 60;

interface ITokenUser {
  id: string;
  role: string;
}

export async function generateAccessToken(user: ITokenUser): Promise<string> {
  const config = getAuthConfig();

  const issuedAt = Math.floor(Date.now() / 1000);

  return new SignJWT({
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuer(config.issuer)
    .setAudience(config.audience)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + config.accessTokenExpiresIn)
    .sign(config.accessTokenSecret);
}

export function generateRefreshToken(): string {
  return randomBytes(64).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function generateTokenFamilyId(): string {
  return randomUUID();
}

export function getRefreshTokenExpiry(): Date {
  return new Date(Date.now() + REFRESH_TOKEN_EXPIRY_SECONDS * 1000);
}

export const tokenConfig = {
  refreshTokenExpirySeconds: REFRESH_TOKEN_EXPIRY_SECONDS,
};

interface IAccessTokenPayload {
  sub: string;
  role: string;
}

export async function verifyAccessToken(token: string): Promise<IAccessTokenPayload> {
  const config = getAuthConfig();

  const { payload } = await jwtVerify(token, config.accessTokenSecret, {
    algorithms: ['HS256'],
    issuer: config.issuer,
    audience: config.audience,
  });

  if (typeof payload.sub !== 'string' || typeof payload.role !== 'string') {
    throw new Error('Invalid access token payload');
  }

  return {
    sub: payload.sub,
    role: payload.role,
  };
}
