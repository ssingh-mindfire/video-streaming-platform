export interface IApiSuccessResponseDTO<T> {
  success: true;
  message: string;
  data: T;
}

export interface IApiErrorResponseDTO {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
