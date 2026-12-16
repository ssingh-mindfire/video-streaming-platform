interface IAuthConfig {
  accessTokenSecret: Uint8Array;
  accessTokenExpiresIn: number;
  issuer: string;
  audience: string;
}

export function getAuthConfig(): IAuthConfig {
  const secret = process.env.AUTH_ACCESS_TOKEN_SECRET;

  if (!secret || new TextEncoder().encode(secret).length < 32) {
    throw new Error('AUTH_ACCESS_TOKEN_SECRET must be at least 32 bytes long');
  }

  const expiresIn = Number(process.env.AUTH_ACCESS_TOKEN_EXPIRES_IN ?? 900);

  if (!Number.isInteger(expiresIn) || expiresIn <= 0) {
    throw new Error('AUTH_ACCESS_TOKEN_EXPIRES_IN must be a positive integer');
  }

  return {
    accessTokenSecret: new TextEncoder().encode(secret),
    accessTokenExpiresIn: expiresIn,
    issuer: 'video-platform-api',
    audience: 'video-platform-client',
  };
}
