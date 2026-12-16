import { Router } from 'express';
import {
  createVideoController,
  createUploadUrlController,
  completeVideoUploadController,
} from './video-controller.js';
import { authenticate } from '../../middlewares/authenticate.js';

const router = Router();
router.use(authenticate);

router.post('/', createVideoController);
router.post('/:id/upload-url', createUploadUrlController);
router.post('/:id/complete', completeVideoUploadController);

export default router;
