import express from 'express';
const app = express();

app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'video-streaming-api',
    timestamp: new Date().toISOString(),
  });
});

export default app;
