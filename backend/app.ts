import express from 'express';
import { createServer } from 'http';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();
// Trigger restart for env changes

import connectDB from './config/db';
import { initSocketIO } from './socket/index';

import authRouter from './routes/userAuth';
import problemRouter from './routes/problemCreator';
import submitRouter from './routes/submit';
import mockRouter from './routes/mock';
import mentorRouter from './routes/mentorRoutes';
import bookingRouter from './routes/bookingRoutes';
import paymentRouter from './routes/paymentRoutes';
import { handleWebhook as handlePolarWebhook } from './controller/paymentController';
import chatRouter from './routes/chatRoutes';
import notificationRouter from './routes/notificationRoutes';
import adminRouter from './routes/adminRoutes';
import codingRouter from './routes/codingRoutes';

import {
    apiLimiter,
    securityHeaders,
    sanitizeData,
    preventParamPollution,
    requestLogger,
    notFound,
    errorHandler,
} from './middleware/security';

const app = express();
const httpServer = createServer(app);

// Trust proxy (fixed rate limit error)
app.set('trust proxy', 1);

app.use(securityHeaders);
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), handlePolarWebhook);
app.use(sanitizeData);
app.use(preventParamPollution);

if (process.env.NODE_ENV === 'development') {
    app.use(requestLogger);
}

const normalizeOrigin = (url: string): string => url.trim().replace(/\/+$/, '');

const allowedOrigins = [
    ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',') : []),
    'https://interviewprep-frontend-sigma.vercel.app',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
]
    .map(normalizeOrigin)
    .filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        // Requests without an Origin header include health checks and non-browser clients.
        if (!origin || allowedOrigins.includes(normalizeOrigin(origin))) {
            callback(null, true);
            return;
        }

        callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

app.use('/api', apiLimiter);

app.get('/health', (_req, res) => {
    res.status(200).json({
        success: true,
        message: 'Server is healthy',
        timestamp: new Date().toISOString(),
    });
});

app.use('/api/auth', authRouter);
app.use('/api/problems', problemRouter);
app.use('/api/submit', submitRouter);
app.use('/api/mocks', mockRouter);
app.use('/api/mentors', mentorRouter);
app.use('/api/bookings', bookingRouter);
app.use('/api/payments', paymentRouter);
app.use('/api/chat', chatRouter);
app.use('/api/notifications', notificationRouter);
app.use('/api/admin', adminRouter);
app.use('/api/coding', codingRouter);

app.use('/user', apiLimiter, authRouter);
app.use('/problem', apiLimiter, problemRouter);
app.use('/problemSubmission', apiLimiter, submitRouter);
app.use('/mock', apiLimiter, mockRouter);

app.use(notFound);
app.use(errorHandler);

const PORT = parseInt(process.env.PORT || '5000', 10);

const startServer = async (): Promise<void> => {
    try {
        await connectDB();
        console.log('✅ Database connected successfully');

        // Initialise Socket.IO on the HTTP server
        initSocketIO(httpServer);

        httpServer.listen(PORT, () => {
            console.log(`🚀 Server running on port ${PORT}`);
            console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
            console.log(`🔌 Socket.IO ready for connections`);
        });

        // Start cron services
        const reminderService = (await import('./services/reminderService')).default;
        const payoutService = (await import('./services/payoutService')).default;
        reminderService.start();
        payoutService.start();
    } catch (error) {
        console.error('❌ Failed to start server:', error);
        process.exit(1);
    }
};

startServer();

export default app;
