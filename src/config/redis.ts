import { createClient } from 'redis';
import { logger } from '../utils/logger';

// יצירת Redis client
const redisClient = createClient({
    socket: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
    },
    password: process.env.REDIS_PASSWORD || undefined,
});

// טיפול באירועים
redisClient.on('error', (err) => {
    logger.error('שגיאת Redis', err);
});

redisClient.on('connect', () => {
    logger.info('התחברות ל-Redis הצליחה');
});

// פונקציה להתחברות
export const connectRedis = async () => {
    await redisClient.connect();
};

export default redisClient;