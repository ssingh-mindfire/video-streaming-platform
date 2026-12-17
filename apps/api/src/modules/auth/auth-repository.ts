import { prisma } from '../../config/database.js';

import type { RegisterInputDTO } from './auth-validation.js';

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type UserDTO = Awaited<ReturnType<typeof findUserById>>;
type CreateUserDTO = Omit<RegisterInputDTO, 'password'> & {
  passwordHash: string;
};

export async function findUserById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: userSelect,
  });
}

export async function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
    select: userSelect,
  });
}

export async function createUser(data: CreateUserDTO) {
  return prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      passwordHash: data.passwordHash,
    },
    select: userSelect,
  });
}

export async function findUserByEmailForLogin(email: string) {
  return prisma.user.findUnique({
    where: { email },
    select: {
      ...userSelect,
      passwordHash: true,
    },
  });
}

interface ICreateRefreshTokenInput {
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
}

export async function createRefreshToken(data: ICreateRefreshTokenInput) {
  return prisma.refreshToken.create({
    data: {
      userId: data.userId,
      tokenHash: data.tokenHash,
      familyId: data.familyId,
      expiresAt: data.expiresAt,
    },
  });
}

export async function findRefreshTokenByHash(tokenHash: string) {
  return prisma.refreshToken.findUnique({
    where: { tokenHash },
  });
}

export async function revokeRefreshToken(tokenHash: string) {
  return prisma.refreshToken.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}

export async function revokeRefreshTokenFamily(familyId: string) {
  return prisma.refreshToken.updateMany({
    where: {
      familyId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}

interface IRotateRefreshTokenInput {
  oldTokenHash: string;
  userId: string;
  newTokenHash: string;
  familyId: string;
  expiresAt: Date;
}

export async function rotateRefreshToken(data: IRotateRefreshTokenInput) {
  return prisma.$transaction(async (tx) => {
    const revokedToken = await tx.refreshToken.updateMany({
      where: {
        tokenHash: data.oldTokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: {
        revokedAt: new Date(),
      },
    });

    if (revokedToken.count !== 1) {
      return false;
    }

    await tx.refreshToken.create({
      data: {
        userId: data.userId,
        tokenHash: data.newTokenHash,
        familyId: data.familyId,
        expiresAt: data.expiresAt,
      },
    });

    return true;
  });
}
