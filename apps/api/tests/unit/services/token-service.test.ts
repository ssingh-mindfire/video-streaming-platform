import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getAuthConfigMock } = vi.hoisted(() => ({
  getAuthConfigMock: vi.fn(),
}));

vi.mock('../../../src/config/auth.js', () => ({
  getAuthConfig: getAuthConfigMock,
}));

import {
  generateAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  generateTokenFamilyId,
  getRefreshTokenExpiry,
} from '../../../src/services/token-service.js';

describe('Token Service', () => {
  const secret = new TextEncoder().encode('test-secret-that-is-at-least-32-bytes-long');

  beforeEach(() => {
    vi.clearAllMocks();

    getAuthConfigMock.mockReturnValue({
      accessTokenSecret: secret,
      accessTokenExpiresIn: 900,
      issuer: 'video-platform-api',
      audience: 'video-platform-client',
    });
  });

  describe('generateAccessToken', () => {
    it('should generate a valid access token', async () => {
      const token = await generateAccessToken({
        id: 'user-123',
        role: 'USER',
      });

      expect(typeof token).toBe('string');

      const payload = await verifyAccessToken(token);

      expect(payload).toEqual({
        sub: 'user-123',
        role: 'USER',
      });
    });
  });

  describe('verifyAccessToken', () => {
    it('should reject an invalid token', async () => {
      await expect(verifyAccessToken('invalid-token')).rejects.toThrow();
    });

    it('should reject a token signed with a different secret', async () => {
      const token = await generateAccessToken({
        id: 'user-123',
        role: 'USER',
      });

      getAuthConfigMock.mockReturnValue({
        accessTokenSecret: new TextEncoder().encode(
          'another-secret-that-is-at-least-32-bytes-long',
        ),
        accessTokenExpiresIn: 900,
        issuer: 'video-platform-api',
        audience: 'video-platform-client',
      });

      await expect(verifyAccessToken(token)).rejects.toThrow();
    });
  });

  describe('generateRefreshToken', () => {
    it('should generate a secure refresh token', () => {
      const token = generateRefreshToken();

      expect(typeof token).toBe('string');
      expect(token.length).toBeGreaterThan(50);
    });

    it('should generate unique refresh tokens', () => {
      const firstToken = generateRefreshToken();
      const secondToken = generateRefreshToken();

      expect(firstToken).not.toBe(secondToken);
    });
  });

  describe('hashRefreshToken', () => {
    it('should generate a SHA-256 hash', () => {
      const hash = hashRefreshToken('sample-refresh-token');

      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should generate the same hash for the same token', () => {
      const firstHash = hashRefreshToken('sample-refresh-token');
      const secondHash = hashRefreshToken('sample-refresh-token');

      expect(firstHash).toBe(secondHash);
    });
  });

  describe('generateTokenFamilyId', () => {
    it('should generate a valid UUID', () => {
      const familyId = generateTokenFamilyId();

      expect(familyId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    });
  });

  describe('getRefreshTokenExpiry', () => {
    it('should return an expiry date seven days in the future', () => {
      const before = Date.now();

      const expiry = getRefreshTokenExpiry();

      const after = Date.now();

      const sevenDays = 7 * 24 * 60 * 60 * 1000;

      expect(expiry.getTime()).toBeGreaterThanOrEqual(before + sevenDays);

      expect(expiry.getTime()).toBeLessThanOrEqual(after + sevenDays);
    });
  });
});
