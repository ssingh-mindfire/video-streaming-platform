import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../../src/services/password-service.js';

describe('Password Service', () => {
  const password = 'MySecurePassword@123';

  describe('hashPassword', () => {
    it('should return a hashed password', async () => {
      const passwordHash = await hashPassword(password);

      expect(passwordHash).toBeDefined();
      expect(passwordHash).not.toBe(password);
      expect(passwordHash).toMatch(/^\$argon2id\$/);
    });

    it('should generate different hashes for the same password', async () => {
      const firstHash = await hashPassword(password);
      const secondHash = await hashPassword(password);

      expect(firstHash).not.toBe(secondHash);
    });
  });

  describe('verifyPassword', () => {
    it('should return true for a correct password', async () => {
      const passwordHash = await hashPassword(password);

      const isValid = await verifyPassword(password, passwordHash);

      expect(isValid).toBe(true);
    });

    it('should return false for an incorrect password', async () => {
      const passwordHash = await hashPassword(password);

      const isValid = await verifyPassword('WrongPassword@123', passwordHash);

      expect(isValid).toBe(false);
    });

    it('should reject an invalid password hash', async () => {
      await expect(verifyPassword(password, 'invalid-hash')).rejects.toThrow();
    });
  });
});
