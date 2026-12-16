import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REFRESH_COOKIE_NAME, refreshCookieOptions } from '../../../../src/config/cookie.js';

const { registerUserMock, loginUserMock, refreshSessionMock, logoutUserMock } = vi.hoisted(() => ({
  registerUserMock: vi.fn(),
  loginUserMock: vi.fn(),
  refreshSessionMock: vi.fn(),
  logoutUserMock: vi.fn(),
}));

vi.mock('../../../../src/modules/auth/auth-service.js', () => ({
  registerUser: registerUserMock,
  loginUser: loginUserMock,
  refreshSession: refreshSessionMock,
  logoutUser: logoutUserMock,
}));

import type { Request, Response } from 'express';
import {
  registerController,
  loginController,
  refreshController,
  logoutController,
} from '../../../../src/modules/auth/auth-controller.js';
import { AppError } from '../../../../src/errors/app-error.js';

describe('Auth Controller', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const createMockResponse = () => {
    const res = {
      created: vi.fn(),
      ok: vi.fn(),
      cookie: vi.fn(),
    };

    return res;
  };

  describe('registerController', () => {
    const validInput = {
      name: 'John Doe',
      email: 'john@example.com',
      password: 'MySecurePassword@123',
    };

    it('should register a user successfully', async () => {
      const createdUser = {
        id: 'user-123',
        name: 'John Doe',
        email: 'john@example.com',
        role: 'USER',
      };

      registerUserMock.mockResolvedValue(createdUser);

      const req = {
        body: validInput,
      } as Request;

      const res = createMockResponse() as unknown as Response;

      // Keep a reference to the mock response helpers for assertions.
      const createdMock = (res as unknown as ReturnType<typeof createMockResponse>).created;

      await registerController(req, res);

      expect(registerUserMock).toHaveBeenCalledWith(validInput);

      expect(createdMock).toHaveBeenCalledWith(createdUser, 'Account registered successfully');
    });

    it('should reject invalid registration input', async () => {
      const req = {
        body: {
          ...validInput,
          email: 'invalid-email',
        },
      } as Request;

      const res = createMockResponse() as unknown as Response;

      await expect(registerController(req, res)).rejects.toThrow();

      expect(registerUserMock).not.toHaveBeenCalled();
    });

    it('should propagate registration service errors', async () => {
      registerUserMock.mockRejectedValue(new Error('An account with this email already exists'));

      const req = {
        body: validInput,
      } as Request;

      const res = createMockResponse() as unknown as Response;

      await expect(registerController(req, res)).rejects.toThrow(
        'An account with this email already exists',
      );
    });
  });

  describe('loginController', () => {
    const validInput = {
      email: 'john@example.com',
      password: 'MySecurePassword@123',
    };

    it('should login successfully and set refresh token cookie', async () => {
      const loginResult = {
        user: {
          id: 'user-123',
          name: 'John Doe',
          email: 'john@example.com',
          role: 'USER',
        },
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        expiresIn: 900,
        tokenType: 'Bearer',
      };

      loginUserMock.mockResolvedValue(loginResult);

      const req = {
        body: validInput,
      } as Request;

      const responseMocks = createMockResponse();
      const res = responseMocks as unknown as Response;

      await loginController(req, res);

      expect(loginUserMock).toHaveBeenCalledWith(validInput);

      expect(responseMocks.cookie).toHaveBeenCalledWith(
        REFRESH_COOKIE_NAME,
        'refresh-token',
        refreshCookieOptions,
      );

      expect(responseMocks.ok).toHaveBeenCalledWith(
        {
          user: loginResult.user,
          accessToken: loginResult.accessToken,
          expiresIn: loginResult.expiresIn,
          tokenType: loginResult.tokenType,
        },
        'Login successful',
      );
    });

    it('should reject invalid login input', async () => {
      const req = {
        body: {
          ...validInput,
          email: 'invalid-email',
        },
      } as Request;

      const responseMocks = createMockResponse();
      const res = responseMocks as unknown as Response;

      await expect(loginController(req, res)).rejects.toThrow();

      expect(loginUserMock).not.toHaveBeenCalled();
      expect(responseMocks.ok).not.toHaveBeenCalled();
    });

    it('should propagate login service errors', async () => {
      loginUserMock.mockRejectedValue(new Error('Invalid email or password'));

      const req = {
        body: validInput,
      } as Request;

      const res = createMockResponse() as unknown as Response;

      await expect(loginController(req, res)).rejects.toThrow('Invalid email or password');
    });
  });

  describe('refreshController', () => {
    it('should refresh session successfully and set a new refresh token cookie', async () => {
      const refreshResult = {
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        expiresIn: 900,
        tokenType: 'Bearer',
      };

      refreshSessionMock.mockResolvedValue(refreshResult);

      const req = {
        cookies: {
          [REFRESH_COOKIE_NAME]: 'old-refresh-token',
        },
      } as unknown as Request;

      const responseMocks = createMockResponse();
      const res = responseMocks as unknown as Response;

      await refreshController(req, res);

      expect(refreshSessionMock).toHaveBeenCalledWith('old-refresh-token');

      expect(responseMocks.cookie).toHaveBeenCalledWith(
        REFRESH_COOKIE_NAME,
        'new-refresh-token',
        refreshCookieOptions,
      );

      expect(responseMocks.ok).toHaveBeenCalledWith(
        {
          accessToken: 'new-access-token',
          expiresIn: 900,
          tokenType: 'Bearer',
        },
        'Token refreshed successfully',
      );
    });

    it('should reject when refresh token cookie is missing', async () => {
      const req = {
        cookies: {},
      } as unknown as Request;

      const responseMocks = createMockResponse();
      const res = responseMocks as unknown as Response;

      await expect(refreshController(req, res)).rejects.toThrow('Refresh token is required');

      expect(refreshSessionMock).not.toHaveBeenCalled();
      expect(responseMocks.cookie).not.toHaveBeenCalled();
    });

    it('should propagate refresh session errors', async () => {
      refreshSessionMock.mockRejectedValue(
        new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN'),
      );

      const req = {
        cookies: {
          [REFRESH_COOKIE_NAME]: 'invalid-refresh-token',
        },
      } as unknown as Request;

      const responseMocks = createMockResponse();
      const res = responseMocks as unknown as Response;

      await expect(refreshController(req, res)).rejects.toThrow('Invalid refresh token');

      expect(refreshSessionMock).toHaveBeenCalledWith('invalid-refresh-token');
      expect(responseMocks.cookie).not.toHaveBeenCalled();
    });
  });

  describe('logoutController', () => {
    it('should revoke refresh token and clear cookie successfully', async () => {
      logoutUserMock.mockResolvedValue(undefined);

      const req = {
        cookies: {
          [REFRESH_COOKIE_NAME]: 'refresh-token',
        },
      } as unknown as Request;

      const responseMocks = createMockResponse();
      const res = {
        ...responseMocks,
        clearCookie: vi.fn(),
      } as unknown as Response;

      await logoutController(req, res);

      expect(logoutUserMock).toHaveBeenCalledWith('refresh-token');

      expect(res.clearCookie).toHaveBeenCalledWith(REFRESH_COOKIE_NAME, refreshCookieOptions);

      expect(responseMocks.ok).toHaveBeenCalledWith(null, 'Logout successful');
    });

    it('should clear cookie even when refresh token is missing', async () => {
      const req = {
        cookies: {},
      } as unknown as Request;

      const responseMocks = createMockResponse();
      const res = {
        ...responseMocks,
        clearCookie: vi.fn(),
      } as unknown as Response;

      await logoutController(req, res);

      expect(logoutUserMock).not.toHaveBeenCalled();

      expect(res.clearCookie).toHaveBeenCalledWith(REFRESH_COOKIE_NAME, refreshCookieOptions);

      expect(responseMocks.ok).toHaveBeenCalledWith(null, 'Logout successful');
    });

    it('should propagate logout service errors', async () => {
      logoutUserMock.mockRejectedValue(new Error('Database error'));

      const req = {
        cookies: {
          [REFRESH_COOKIE_NAME]: 'refresh-token',
        },
      } as unknown as Request;

      const responseMocks = createMockResponse();
      const res = {
        ...responseMocks,
        clearCookie: vi.fn(),
      } as unknown as Response;

      await expect(logoutController(req, res)).rejects.toThrow('Database error');

      expect(res.clearCookie).not.toHaveBeenCalled();
      expect(responseMocks.ok).not.toHaveBeenCalled();
    });
  });
});
