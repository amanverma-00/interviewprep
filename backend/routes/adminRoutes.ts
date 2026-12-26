import { Router } from 'express';
import { protect, adminOnly } from '../middleware/authMiddleware';
import { validate } from '../middleware/validation';
import { adminMentorActionSchema } from '../validator/mentorValidator';
import { adminMentorApplicationsQuerySchema } from '../validator/commonValidator';
import {
    listMentorApplications,
    approveMentor,
    rejectMentor,
    getAdminRevenue
} from '../controller/mentorController';

const adminRouter = Router();

// All admin routes require authentication + admin role
adminRouter.use(protect, adminOnly);

// Mentor application management
adminRouter.get('/mentor-applications', validate(adminMentorApplicationsQuerySchema), listMentorApplications);
adminRouter.put('/mentors/:id/approve', validate(adminMentorActionSchema), approveMentor);
adminRouter.put('/mentors/:id/reject', validate(adminMentorActionSchema), rejectMentor);

// Revenue & analytics
adminRouter.get('/revenue', getAdminRevenue);

export default adminRouter;
