import cookieParser from 'cookie-parser';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import auditRouter from './routes/audit.route.js';
import adminRouter from './routes/admin.route.js';
import authRouter from './routes/auth.route.js';
import userRouter from './routes/user.route.js';
import websiteRouter from './routes/website.route.js';

const app = express();
const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(express.static(publicDirectory));

app.get('/api/health', (req, res) => {
    res.status(200).json({ success: true, status: 'ok' });
});

app.get('/', (req, res) => {
    res.sendFile(path.join(publicDirectory, 'index.html'));
});

app.use('/api/auth', authRouter);
app.use('/api/user', userRouter);
app.use('/api/admin', adminRouter);
app.use('/api/websites', websiteRouter);
app.use('/api/audits', auditRouter);

app.use('/auth', authRouter);
app.use('/user', userRouter);
app.use('/admin', adminRouter);

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'Route not found.'
    });
});

app.use((error, req, res, next) => {
    console.error(error);

    if (res.headersSent) {
        return next(error);
    }

    const status = Number(error.statusCode) || 500;

    return res.status(status).json({
        success: false,
        message: status >= 500 ? 'Internal server error.' : error.message
    });
});

export default app;

