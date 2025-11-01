import redisClient from '../config/redis';
import { logger } from '../utils/logger';

const CACHE_TTL = parseInt(process.env.CACHE_TTL || '3600');

export class CacheService {
    private prefix = 'domain:';

    // קבלת ערך מהמטמון
    async get<T>(key: string): Promise<T | null> {
        try {
            const data = await redisClient.get(this.prefix + key);
            if (!data) return null;

            return JSON.parse(data) as T;
        } catch (error) {
            logger.error('שגיאה בקריאה מהמטמון', { key, error });
            return null;
        }
    }

    // שמירה במטמון
    async set(key: string, value: any, ttl: number = CACHE_TTL): Promise<void> {
        try {
            await redisClient.setEx(
                this.prefix + key,
                ttl, // זמן תפוגה בשניות
                JSON.stringify(value)
            );
            logger.debug('נשמר במטמון', { key, ttl });
        } catch (error) {
            logger.error('שגיאה בשמירה למטמון', { key, error });
        }
    }

    // מחיקה מהמטמון
    async del(key: string): Promise<void> {
        try {
            await redisClient.del(this.prefix + key);
            logger.debug('נמחק מהמטמון', { key });
        } catch (error) {
            logger.error('שגיאה במחיקה מהמטמון', { key, error });
        }
    }

    // בדיקה אם קיים
    async exists(key: string): Promise<boolean> {
        try {
            const exists = await redisClient.exists(this.prefix + key);
            return exists === 1;
        } catch (error) {
            logger.error('שגיאה בבדיקת קיום במטמון', { key, error });
            return false;
        }
    }
}

export const cacheService = new CacheService();