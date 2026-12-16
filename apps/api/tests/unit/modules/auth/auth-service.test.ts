import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  findUserByEmailMock,
  createUserMock,
  findUserByEmailForLoginMock,
  createRefreshTokenMock,
  hashPasswordMock,
  verifyPasswordMock,
  generateAccessTokenMock,
  generateRefreshTokenMock,
  generateTokenFamilyIdMock,
  getRefreshTokenExpiryMock,
  hashRefreshTokenMock,
  getAuthConfigMock,
  findRefreshTokenByHashMock,
  rotateRefreshTokenMock,
  findUserByIdMock,
  revokeRefreshTokenFamilyMock,
} = vi.hoisted(() => ({
  findUserByEmailMock: vi.fn(),
  createUserMock: vi.fn(),
  findUserByEmailForLoginMock: vi.fn(),
  createRefreshTokenMock: vi.fn(),
  hashPasswordMock: vi.fn(),
  verifyPasswordMock: vi.fn(),
  generateAccessTokenMock: vi.fn(),
  generateRefreshTokenMock: vi.fn(),
  generateTokenFamilyIdMock: vi.fn(),
  getRefreshTokenExpiryMock: vi.fn(),
  hashRefreshTokenMock: vi.fn(),
  getAuthConfigMock: vi.fn(),
  findRefreshTokenByHashMock: vi.fn(),
  rotateRefreshTokenMock: vi.fn(),
  findUserByIdMock: vi.fn(),
  revokeRefreshTokenFamilyMock: vi.fn(),
}));

vi.mock('../../../../src/modules/auth/auth-repository.js', () => ({
  findUserByEmail: findUserByEmailMock,
  createUser: createUserMock,
  findUserByEmailForLogin: findUserByEmailForLoginMock,
  createRefreshToken: createRefreshTokenMock,
  findUserById: findUserByIdMock,
  revokeRefreshTokenFamily: revokeRefreshTokenFamilyMock,
  rotateRefreshToken: rotateRefreshTokenMock,
  findRefreshTokenByHash: findRefreshTokenByHashMock,
}));

vi.mock('../../../../src/services/password-service.js', () => ({
  hashPassword: hashPasswordMock,
  verifyPassword: verifyPasswordMock,
}));

vi.mock('../../../../src/services/token-service.js', () => ({
  generateAccessToken: generateAccessTokenMock,
  generateRefreshToken: generateRefreshTokenMock,
  generateTokenFamilyId: generateTokenFamilyIdMock,
  getRefreshTokenExpiry: getRefreshTokenExpiryMock,
  hashRefreshToken: hashRefreshTokenMock,
}));

vi.mock('../../../../src/config/auth.js', () => ({
  getAuthConfig: getAuthConfigMock,
}));

import {
  registerUser,
  loginUser,
  refreshSession,
} from '../../../../src/modules/auth/auth-service.js';

describe('Auth Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('registerUser', () => {
    const input = {
      name: 'John Doe',
      email: 'john@example.com',
      password: 'MySecurePassword@123',
    };

    it('should register a user successfully', async () => {
      const createdUser = {
        id: 'user-123',
        name: input.name,
        email: input.email,
        role: 'USER',
      };

      findUserByEmailMock.mockResolvedValue(null);
      hashPasswordMock.mockResolvedValue('argon2-hashed-password');
      createUserMock.mockResolvedValue(createdUser);

      const result = await registerUser(input);

      expect(findUserByEmailMock).toHaveBeenCalledWith(input.email);

      expect(hashPasswordMock).toHaveBeenCalledWith(input.password);

      expect(createUserMock).toHaveBeenCalledWith({
        name: input.name,
        email: input.email,
        passwordHash: 'argon2-hashed-password',
      });

      expect(result).toEqual(createdUser);
    });

    it('should reject registration when email already exists', async () => {
      findUserByEmailMock.mockResolvedValue({
        id: 'user-123',
        email: input.email,
      });

      await expect(registerUser(input)).rejects.toThrow(
        'An account with this email already exists',
      );

      expect(hashPasswordMock).not.toHaveBeenCalled();
      expect(createUserMock).not.toHaveBeenCalled();
    });
  });

  describe('loginUser', () => {
    const input = {
      email: 'john@example.com',
      password: 'MySecurePassword@123',
    };

    const user = {
      id: 'user-123',
      name: 'John Doe',
      email: input.email,
      role: 'USER',
      passwordHash: 'argon2-hashed-password',
    };

    const expiresAt = new Date('2027-01-01T00:00:00.000Z');

    beforeEach(() => {
      generateAccessTokenMock.mockResolvedValue('access-token');
      generateRefreshTokenMock.mockReturnValue('raw-refresh-token');
      generateTokenFamilyIdMock.mockReturnValue('family-123');
      getRefreshTokenExpiryMock.mockReturnValue(expiresAt);
      hashRefreshTokenMock.mockReturnValue('hashed-refresh-token');
      getAuthConfigMock.mockReturnValue({
        accessTokenExpiresIn: 900,
      });
      createRefreshTokenMock.mockResolvedValue({});
    });

    it('should login successfully and persist the hashed refresh token', async () => {
      findUserByEmailForLoginMock.mockResolvedValue(user);
      verifyPasswordMock.mockResolvedValue(true);

      const result = await loginUser(input);

      expect(findUserByEmailForLoginMock).toHaveBeenCalledWith(input.email);

      expect(verifyPasswordMock).toHaveBeenCalledWith(input.password, user.passwordHash);

      expect(generateAccessTokenMock).toHaveBeenCalledWith(user);

      expect(createRefreshTokenMock).toHaveBeenCalledWith({
        userId: user.id,
        tokenHash: 'hashed-refresh-token',
        familyId: 'family-123',
        expiresAt,
      });

      expect(result).toEqual({
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        accessToken: 'access-token',
        refreshToken: 'raw-refresh-token',
        expiresIn: 900,
        tokenType: 'Bearer',
      });

      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('should reject login when user does not exist', async () => {
      findUserByEmailForLoginMock.mockResolvedValue(null);

      await expect(loginUser(input)).rejects.toThrow('Invalid email or password');

      expect(verifyPasswordMock).not.toHaveBeenCalled();
      expect(generateAccessTokenMock).not.toHaveBeenCalled();
      expect(createRefreshTokenMock).not.toHaveBeenCalled();
    });

    it('should reject login when password is incorrect', async () => {
      findUserByEmailForLoginMock.mockResolvedValue(user);
      verifyPasswordMock.mockResolvedValue(false);

      await expect(loginUser(input)).rejects.toThrow('Invalid email or password');

      expect(generateAccessTokenMock).not.toHaveBeenCalled();
      expect(createRefreshTokenMock).not.toHaveBeenCalled();
    });

    it('should propagate refresh-token persistence errors', async () => {
      findUserByEmailForLoginMock.mockResolvedValue(user);
      verifyPasswordMock.mockResolvedValue(true);

      createRefreshTokenMock.mockRejectedValue(new Error('Database connection failed'));

      await expect(loginUser(input)).rejects.toThrow('Database connection failed');
    });
  });

  describe('refreshSession', () => {
    const refreshToken = 'old-refresh-token';
    const oldTokenHash = 'hashed-old-refresh-token';

    const storedToken = {
      id: 'token-123',
      userId: 'user-123',
      tokenHash: oldTokenHash,
      familyId: 'family-123',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
    };

    const user = {
      id: 'user-123',
      name: 'John Doe',
      email: 'john@example.com',
      role: 'USER',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    beforeEach(() => {
      hashRefreshTokenMock.mockImplementation((token: string) =>
        token === refreshToken ? oldTokenHash : 'hashed-new-refresh-token',
      );

      generateRefreshTokenMock.mockReturnValue('new-refresh-token');

      generateAccessTokenMock.mockResolvedValue('new-access-token');

      getAuthConfigMock.mockReturnValue({
        accessTokenExpiresIn: 900,
      });

      getRefreshTokenExpiryMock.mockReturnValue(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
    });

    it('should reject an unknown refresh token', async () => {
      findRefreshTokenByHashMock.mockResolvedValue(null);

      await expect(refreshSession(refreshToken)).rejects.toThrow('Invalid refresh token');

      expect(rotateRefreshTokenMock).not.toHaveBeenCalled();
    });

    it('should reject an expired refresh token', async () => {
      findRefreshTokenByHashMock.mockResolvedValue({
        ...storedToken,
        expiresAt: new Date(Date.now() - 60_000),
      });

      await expect(refreshSession(refreshToken)).rejects.toThrow('Refresh token has expired');

      expect(rotateRefreshTokenMock).not.toHaveBeenCalled();
    });

    it('should revoke the token family when a revoked token is reused', async () => {
      findRefreshTokenByHashMock.mockResolvedValue({
        ...storedToken,
        revokedAt: new Date(),
      });

      await expect(refreshSession(refreshToken)).rejects.toThrow('Refresh token reuse detected');

      expect(revokeRefreshTokenFamilyMock).toHaveBeenCalledWith(storedToken.familyId);

      expect(rotateRefreshTokenMock).not.toHaveBeenCalled();
    });

    it('should successfully rotate a valid refresh token', async () => {
      findRefreshTokenByHashMock.mockResolvedValue(storedToken);
      findUserByIdMock.mockResolvedValue(user);
      rotateRefreshTokenMock.mockResolvedValue(true);

      const result = await refreshSession(refreshToken);

      expect(findRefreshTokenByHashMock).toHaveBeenCalledWith(oldTokenHash);

      expect(findUserByIdMock).toHaveBeenCalledWith(user.id);

      expect(rotateRefreshTokenMock).toHaveBeenCalledWith({
        oldTokenHash,
        userId: user.id,
        newTokenHash: 'hashed-new-refresh-token',
        familyId: storedToken.familyId,
        expiresAt: expect.any(Date),
      });

      expect(result).toEqual({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        expiresIn: 900,
        tokenType: 'Bearer',
      });
    });

    it('should reject when the user no longer exists', async () => {
      findRefreshTokenByHashMock.mockResolvedValue(storedToken);
      findUserByIdMock.mockResolvedValue(null);

      await expect(refreshSession(refreshToken)).rejects.toThrow('User account not found');

      expect(rotateRefreshTokenMock).not.toHaveBeenCalled();
    });

    it('should reject when another request has already rotated the token', async () => {
      findRefreshTokenByHashMock.mockResolvedValueOnce(storedToken).mockResolvedValueOnce({
        ...storedToken,
        revokedAt: new Date(),
      });

      findUserByIdMock.mockResolvedValue(user);
      rotateRefreshTokenMock.mockResolvedValue(false);

      await expect(refreshSession(refreshToken)).rejects.toThrow('Refresh token reuse detected');

      expect(revokeRefreshTokenFamilyMock).toHaveBeenCalledWith(storedToken.familyId);
    });

    it('should reject when rotation fails without the token being revoked', async () => {
      findRefreshTokenByHashMock
        .mockResolvedValueOnce(storedToken)
        .mockResolvedValueOnce(storedToken);

      findUserByIdMock.mockResolvedValue(user);
      rotateRefreshTokenMock.mockResolvedValue(false);

      await expect(refreshSession(refreshToken)).rejects.toThrow(
        'Refresh token is no longer valid',
      );

      expect(revokeRefreshTokenFamilyMock).not.toHaveBeenCalled();
    });
  });
});
