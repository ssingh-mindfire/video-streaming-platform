import { Router } from 'express';

import {
  createVideoController,
  createUploadUrlController,
  completeVideoUploadController,
  listVideosController,
  retryVideoController,
} from './video-controller.js';

import { authenticate } from '../../middlewares/authenticate.js';

const router = Router();

router.use(authenticate);

router.post('/', createVideoController);
router.get('/', listVideosController);
router.post('/:id/upload-url', createUploadUrlController);
router.post('/:id/complete', completeVideoUploadController);
router.post('/:id/retry', retryVideoController);

export default router;
