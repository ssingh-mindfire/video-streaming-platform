import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from '../../../../src/modules/auth/auth-validation.js';

describe('Register Validation', () => {
  const validInput = {
    name: 'John Doe',
    email: 'john@example.com',
    password: 'MySecurePassword@123',
  };

  it('should accept valid registration data', () => {
    const result = registerSchema.safeParse(validInput);

    expect(result.success).toBe(true);
  });

  it('should trim the name and normalize email', () => {
    const result = registerSchema.parse({
      ...validInput,
      name: ' John Doe ',
      email: ' JOHN@EXAMPLE.COM ',
    });

    expect(result.name).toBe('John Doe');
    expect(result.email).toBe('john@example.com');
  });

  it('should reject an invalid email', () => {
    const result = registerSchema.safeParse({
      ...validInput,
      email: 'invalid-email',
    });

    expect(result.success).toBe(false);
  });

  it('should reject a password shorter than 12 characters', () => {
    const result = registerSchema.safeParse({
      ...validInput,
      password: 'short123',
    });

    expect(result.success).toBe(false);
  });

  it('should reject a password longer than 128 characters', () => {
    const result = registerSchema.safeParse({
      ...validInput,
      password: 'a'.repeat(129),
    });

    expect(result.success).toBe(false);
  });

  it('should preserve whitespace in passwords', () => {
    const result = registerSchema.parse({
      ...validInput,
      password: '  MySecurePassword@123  ',
    });

    expect(result.password).toBe('  MySecurePassword@123  ');
  });
});

describe('Login Validation', () => {
  const validInput = {
    email: 'john@example.com',
    password: 'MySecurePassword@123',
  };

  it('should accept valid login data', () => {
    const result = loginSchema.safeParse(validInput);

    expect(result.success).toBe(true);
  });

  it('should trim and normalize email', () => {
    const result = loginSchema.parse({
      ...validInput,
      email: ' JOHN@EXAMPLE.COM ',
    });

    expect(result.email).toBe('john@example.com');
  });

  it('should reject an invalid email', () => {
    const result = loginSchema.safeParse({
      ...validInput,
      email: 'invalid-email',
    });

    expect(result.success).toBe(false);
  });

  it('should reject an empty password', () => {
    const result = loginSchema.safeParse({
      ...validInput,
      password: '',
    });

    expect(result.success).toBe(false);
  });

  it('should preserve whitespace in passwords', () => {
    const result = loginSchema.parse({
      ...validInput,
      password: '  MySecurePassword@123  ',
    });

    expect(result.password).toBe('  MySecurePassword@123  ');
  });
});
