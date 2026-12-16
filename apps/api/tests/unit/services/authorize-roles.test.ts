import type { NextFunction, Request, Response } from 'express';
import { describe, it, expect, vi } from 'vitest';
import { authorizeRoles } from '../../../src/middlewares/authorize-roles.js';

describe('authorizeRoles', () => {
  const createMockRequest = (role?: string) =>
    ({
      user: role ? { id: 'user-123', role } : undefined,
    }) as unknown as Request;

  const createMockResponse = () => ({}) as Response;

  const createMockNext = () => vi.fn() as unknown as NextFunction;

  it('should allow access when the user has an allowed role', () => {
    const req = createMockRequest('ADMIN');
    const next = createMockNext();

    authorizeRoles('ADMIN')(req, createMockResponse(), next);

    expect(next).toHaveBeenCalledOnce();
  });

  it('should reject access when the user role is not allowed', () => {
    const req = createMockRequest('USER');
    const next = createMockNext();

    expect(() => authorizeRoles('ADMIN')(req, createMockResponse(), next)).toThrow(
      'You do not have permission to access this resource',
    );

    expect(next).not.toHaveBeenCalled();
  });

  it('should allow access when multiple roles are permitted', () => {
    const req = createMockRequest('USER');
    const next = createMockNext();

    authorizeRoles('ADMIN', 'USER')(req, createMockResponse(), next);

    expect(next).toHaveBeenCalledOnce();
  });

  it('should reject access when the user is not authenticated', () => {
    const req = createMockRequest();
    const next = createMockNext();

    expect(() => authorizeRoles('ADMIN')(req, createMockResponse(), next)).toThrow(
      'Authentication required',
    );

    expect(next).not.toHaveBeenCalled();
  });
});
