import { Router } from 'express';
import {
  createVideoController,
  createUploadUrlController,
  completeVideoUploadController,
} from './video-controller.js';

const router = Router();

router.post('/', createVideoController);
router.post('/:id/upload-url', createUploadUrlController);
router.post('/:id/complete', completeVideoUploadController);

export default router;
