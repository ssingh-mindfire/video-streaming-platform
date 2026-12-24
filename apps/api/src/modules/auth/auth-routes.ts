import { Router } from 'express';
import {
  getCurrentUserController,
  loginController,
  logoutController,
  refreshController,
  registerController,
} from './auth-controller.js';
import { authenticate } from '../../middlewares/authenticate.js';

const router = Router();

router.post('/register', registerController);
router.post('/login', loginController);
router.post('/refresh', refreshController);
router.post('/logout', logoutController);

// All routes declared below this middleware require authentication.
router.use(authenticate);

router.get('/me', getCurrentUserController);

export default router;
