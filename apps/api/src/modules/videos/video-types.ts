export interface CreateVideoResponse {
  id: string;
  title: string;
  originalName: string;
  status: string;
  createdAt: Date;
}

export interface UploadUrlResponse {
  videoId: string;
  uploadUrl: string;
  expiresIn: number;
  objectKey: string;
  method: 'PUT';
  headers: {
    'Content-Type': string;
  };
}
