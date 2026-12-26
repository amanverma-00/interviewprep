import * as express from 'express';
import { getCodingStats } from '../controller/codingController';
import { protect, validate, externalApiLimiter } from '../middleware';
import { codingStatsParamSchema } from '../validator/commonValidator';

const codingRouter: express.Router = express.Router();

// Get coding stats for a specific platform and username
// Protected because it's only for logged-in users to see their (or others') profiles
codingRouter.get('/stats/:platform/:username', protect, externalApiLimiter, validate(codingStatsParamSchema), getCodingStats);

export default codingRouter;
