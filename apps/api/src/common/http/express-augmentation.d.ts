declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: string;
      };
    }

    interface Response {
      ok<T>(data: T, message: string): this;

      created<T>(data: T, message: string): this;

      accepted<T>(data: T, message: string): this;

      noContent(): this;
    }
  }
}

export {};
