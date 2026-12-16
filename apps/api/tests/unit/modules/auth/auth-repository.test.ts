import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  findUniqueMock,
  createMock,
  refreshTokenCreateMock,
  refreshTokenFindUniqueMock,
  refreshTokenUpdateManyMock,
  transactionMock,
} = vi.hoisted(() => ({
  findUniqueMock: vi.fn(),
  createMock: vi.fn(),
  refreshTokenCreateMock: vi.fn(),
  refreshTokenFindUniqueMock: vi.fn(),
  refreshTokenUpdateManyMock: vi.fn(),
  transactionMock: vi.fn(),
}));

vi.mock('../../../../src/config/database.js', () => ({
  prisma: {
    user: {
      findUnique: findUniqueMock,
      create: createMock,
    },
    refreshToken: {
      create: refreshTokenCreateMock,
      findUnique: refreshTokenFindUniqueMock,
      updateMany: refreshTokenUpdateManyMock,
    },
    $transaction: transactionMock,
  },
}));

import {
  createUser,
  findUserByEmail,
  findUserById,
  createRefreshToken,
  findRefreshTokenByHash,
  revokeRefreshToken,
  revokeRefreshTokenFamily,
  rotateRefreshToken,
} from '../../../../src/modules/auth/auth-repository.js';

describe('Auth Repository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const user = {
    id: 'user-123',
    name: 'John Doe',
    email: 'john@example.com',
    role: 'USER',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  it('should find a user by email', async () => {
    findUniqueMock.mockResolvedValue(user);

    const result = await findUserByEmail('john@example.com');

    expect(findUniqueMock).toHaveBeenCalledWith({
      where: { email: 'john@example.com' },
      select: expect.objectContaining({
        id: true,
        email: true,
        role: true,
      }),
    });

    expect(result).toEqual(user);
  });

  it('should find a user by ID', async () => {
    findUniqueMock.mockResolvedValue(user);

    const result = await findUserById('user-123');

    expect(findUniqueMock).toHaveBeenCalledWith({
      where: { id: 'user-123' },
      select: expect.objectContaining({
        id: true,
        email: true,
      }),
    });

    expect(result).toEqual(user);
  });

  it('should create a user without selecting passwordHash', async () => {
    createMock.mockResolvedValue(user);

    const result = await createUser({
      name: 'John Doe',
      email: 'john@example.com',
      passwordHash: 'argon2-hash',
    });

    expect(createMock).toHaveBeenCalledWith({
      data: {
        name: 'John Doe',
        email: 'john@example.com',
        passwordHash: 'argon2-hash',
      },
      select: expect.objectContaining({
        id: true,
        email: true,
        role: true,
      }),
    });

    expect(result).toEqual(user);
  });

  it('should create a refresh token', async () => {
    const refreshTokenData = {
      id: 'refresh-token-123',
      userId: 'user-123',
      tokenHash: 'hashed-refresh-token',
      familyId: 'family-123',
      expiresAt: new Date('2027-01-01T00:00:00.000Z'),
      revokedAt: null,
      createdAt: new Date(),
    };

    refreshTokenCreateMock.mockResolvedValue(refreshTokenData);

    const input = {
      userId: 'user-123',
      tokenHash: 'hashed-refresh-token',
      familyId: 'family-123',
      expiresAt: new Date('2027-01-01T00:00:00.000Z'),
    };

    const result = await createRefreshToken(input);

    expect(refreshTokenCreateMock).toHaveBeenCalledWith({
      data: input,
    });

    expect(result).toEqual(refreshTokenData);
  });
});

describe('Refresh Token Repository', () => {
  const tokenHash = 'hashed-refresh-token';
  const familyId = 'family-123';

  it('should find a refresh token by hash', async () => {
    const refreshToken = {
      id: 'token-123',
      userId: 'user-123',
      tokenHash,
      familyId,
      expiresAt: new Date(),
      revokedAt: null,
    };

    refreshTokenFindUniqueMock.mockResolvedValue(refreshToken);

    const result = await findRefreshTokenByHash(tokenHash);

    expect(refreshTokenFindUniqueMock).toHaveBeenCalledWith({
      where: { tokenHash },
    });

    expect(result).toEqual(refreshToken);
  });

  it('should revoke an active refresh token', async () => {
    refreshTokenUpdateManyMock.mockResolvedValue({ count: 1 });

    const result = await revokeRefreshToken(tokenHash);

    expect(refreshTokenUpdateManyMock).toHaveBeenCalledWith({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: expect.any(Date),
      },
    });

    expect(result.count).toBe(1);
  });

  it('should revoke all active tokens in a family', async () => {
    refreshTokenUpdateManyMock.mockResolvedValue({ count: 2 });

    const result = await revokeRefreshTokenFamily(familyId);

    expect(refreshTokenUpdateManyMock).toHaveBeenCalledWith({
      where: {
        familyId,
        revokedAt: null,
      },
      data: {
        revokedAt: expect.any(Date),
      },
    });

    expect(result.count).toBe(2);
  });
});

describe('Refresh Token Rotation Repository', () => {
  const input = {
    oldTokenHash: 'old-hashed-token',
    userId: 'user-123',
    newTokenHash: 'new-hashed-token',
    familyId: 'family-123',
    expiresAt: new Date('2027-01-01T00:00:00.000Z'),
  };

  beforeEach(() => {
    vi.clearAllMocks();

    transactionMock.mockImplementation(async (callback) =>
      callback({
        refreshToken: {
          updateMany: refreshTokenUpdateManyMock,
          create: refreshTokenCreateMock,
        },
      }),
    );
  });

  it('should rotate a refresh token successfully', async () => {
    refreshTokenUpdateManyMock.mockResolvedValue({ count: 1 });
    refreshTokenCreateMock.mockResolvedValue({ id: 'new-token-123' });

    const result = await rotateRefreshToken(input);

    expect(transactionMock).toHaveBeenCalledOnce();

    expect(refreshTokenUpdateManyMock).toHaveBeenCalledWith({
      where: {
        tokenHash: input.oldTokenHash,
        revokedAt: null,
        expiresAt: {
          gt: expect.any(Date),
        },
      },
      data: {
        revokedAt: expect.any(Date),
      },
    });

    expect(refreshTokenCreateMock).toHaveBeenCalledWith({
      data: {
        userId: input.userId,
        tokenHash: input.newTokenHash,
        familyId: input.familyId,
        expiresAt: input.expiresAt,
      },
    });

    expect(result).toBe(true);
  });

  it('should return false when the old token is already revoked or expired', async () => {
    refreshTokenUpdateManyMock.mockResolvedValue({ count: 0 });

    const result = await rotateRefreshToken(input);

    expect(result).toBe(false);
    expect(refreshTokenCreateMock).not.toHaveBeenCalled();
  });

  it('should propagate errors when creating the replacement token fails', async () => {
    refreshTokenUpdateManyMock.mockResolvedValue({ count: 1 });

    refreshTokenCreateMock.mockRejectedValue(new Error('Database connection failed'));

    await expect(rotateRefreshToken(input)).rejects.toThrow('Database connection failed');
  });
});
