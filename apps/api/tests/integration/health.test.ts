import { it, describe, expect } from 'vitest';
import request from 'supertest';
import app from '../../src/app';

describe('GET api/health', () => {
  it('should return API health status', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.service).toBe('video-streaming-api');
  });
});
