import { beforeEach, describe, expect, it, vi } from 'vitest';

const { verifyAccessTokenMock } = vi.hoisted(() => ({
  verifyAccessTokenMock: vi.fn(),
}));

vi.mock('../../../src/services/token-service.js', () => ({
  verifyAccessToken: verifyAccessTokenMock,
}));

import type { NextFunction, Request, Response } from 'express';
import { authenticate } from '../../../src/middlewares/authenticate.js';

describe('authenticate middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const createMockRequest = (authorization?: string) =>
    ({
      headers: {
        ...(authorization ? { authorization } : {}),
      },
    }) as Request;

  const createMockResponse = () => ({}) as Response;

  const createMockNext = () => vi.fn() as unknown as NextFunction;

  it('should authenticate successfully with a valid access token', async () => {
    const payload = {
      sub: 'user-123',
      role: 'USER',
    };

    verifyAccessTokenMock.mockResolvedValue(payload);

    const req = createMockRequest('Bearer valid-access-token');
    const res = createMockResponse();
    const next = createMockNext();

    await authenticate(req, res, next);

    expect(verifyAccessTokenMock).toHaveBeenCalledWith('valid-access-token');
    expect(req.user).toEqual({
      id: 'user-123',
      role: 'USER',
    });
    expect(next).toHaveBeenCalledOnce();
  });

  it('should reject when Authorization header is missing', async () => {
    const req = createMockRequest();
    const res = createMockResponse();
    const next = createMockNext();

    await expect(authenticate(req, res, next)).rejects.toThrow('Authentication required');

    expect(verifyAccessTokenMock).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('should reject when Authorization header does not use Bearer scheme', async () => {
    const req = createMockRequest('Basic some-token');
    const res = createMockResponse();
    const next = createMockNext();

    await expect(authenticate(req, res, next)).rejects.toThrow('Authentication required');

    expect(verifyAccessTokenMock).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('should reject when Bearer token is empty', async () => {
    const req = createMockRequest('Bearer ');
    const res = createMockResponse();
    const next = createMockNext();

    await expect(authenticate(req, res, next)).rejects.toThrow('Authentication required');

    expect(verifyAccessTokenMock).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('should reject when access token is invalid or expired', async () => {
    verifyAccessTokenMock.mockRejectedValue(new Error('JWT expired'));

    const req = createMockRequest('Bearer expired-access-token');
    const res = createMockResponse();
    const next = createMockNext();

    await expect(authenticate(req, res, next)).rejects.toThrow('Invalid or expired access token');

    expect(verifyAccessTokenMock).toHaveBeenCalledWith('expired-access-token');
    expect(next).not.toHaveBeenCalled();
  });
});
