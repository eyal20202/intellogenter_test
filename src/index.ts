import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import apiRoutes from './routes/api';
import { connectRedis } from './config/redis';
import { logger } from './utils/logger';

const app = express();
const PORT = process.env.PORT || 3000;

// אבטחה - Helmet Headers
app.use(helmet());

// הגבלת קצב בקשות - Rate Limiting
const limiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'), // 15 דקות
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'), // 100 בקשות
    message: 'יותר מדי בקשות מה-IP הזה, נסה שוב מאוחר יותר',
    standardHeaders: true, // כולל RateLimit-* headers
    legacyHeaders: false,
});

app.use(limiter);

// Body Parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Middleware ללוגים
app.use((req: Request, res: Response, next: NextFunction) => {
    logger.info('בקשה נכנסת', {
        method: req.method,
        path: req.path,
        ip: req.ip,
        userAgent: req.get('user-agent'),
    });
    next();
});

// Routes
app.use('/', apiRoutes);

// 404 Handler
app.use((req: Request, res: Response) => {
    res.status(404).json({
        error: 'לא נמצא',
        message: 'נקודת הקצה המבוקשת לא קיימת',
    });
});

// Error Handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    logger.error('שגיאה לא מטופלת', {
        error: err.message,
        stack: err.stack,
        path: req.path,
    });

    res.status(500).json({
        error: 'שגיאת שרת פנימית',
        message:
            process.env.NODE_ENV === 'production'
                ? 'אירעה שגיאה בלתי צפויה'
                : err.message,
    });
});

// הפעלת השרת
async function startServer() {
    try {
        // חיבור ל-Redis
        await connectRedis();
        logger.info('התחברות ל-Redis הצליחה');

        // הפעלת Express
        app.listen(PORT, () => {
            logger.info(`🚀 השרת רץ על פורט ${PORT}`);
            logger.info(`סביבה: ${process.env.NODE_ENV}`);
            logger.info('נקודות קצה זמינות:');
            logger.info(`  GET  http://localhost:${PORT}/get?domain=<domain>`);
            logger.info(`  POST http://localhost:${PORT}/post`);
            logger.info(`  GET  http://localhost:${PORT}/health`);
        });
    } catch (error) {
        logger.error('כשלון בהפעלת השרת', error);
        process.exit(1);
    }
}

// Graceful Shutdown
process.on('SIGTERM', () => {
    logger.info('SIGTERM - כיבוי שרת בצורה מסודרת');
    process.exit(0);
});

process.on('SIGINT', () => {
    logger.info('SIGINT - כיבוי שרת בצורה מסודרת');
    process.exit(0);
});

// הפעלה
startServer();