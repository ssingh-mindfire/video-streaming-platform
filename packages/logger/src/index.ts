import pino from 'pino';

interface CreateLoggerOptions {
  service: string;
}

export function createLogger({ service }: CreateLoggerOptions) {
  const isProduction = process.env.NODE_ENV === 'production';

  return pino({
    level: process.env.LOG_LEVEL ?? (isProduction ? 'info' : 'debug'),

    base: {
      service,
      environment: process.env.NODE_ENV ?? 'development',
    },

    timestamp: pino.stdTimeFunctions.isoTime,

    redact: {
      paths: [
        'password',
        '*.password',
        'req.headers.authorization',
        'req.headers.cookie',
        'headers.authorization',
        'headers.cookie',
      ],
      censor: '[REDACTED]',
    },

    ...(!isProduction && {
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
          singleLine: false,
          colorizeObjects: true,
        },
      },
    }),
  });
}
