import { Pool } from 'pg';
import { logger } from '../utils/logger';

// יצירת Pool לחיבורי DB
const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME || 'intelligenter',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD,
    max: 20, // מקסימום 20 חיבורים במקביל
    idleTimeoutMillis: 30000, // 30 שניות timeout
    connectionTimeoutMillis: 2000,
});

// טיפול בשגיאות חיבור
pool.on('error', (err) => {
    logger.error('שגיאת חיבור למסד נתונים', err);
});

// פונקציה לביצוע שאילתות עם לוגים
export const query = async (text: string, params?: any[]) => {
    const start = Date.now();
    try {
        const res = await pool.query(text, params);
        const duration = Date.now() - start;
        logger.debug('שאילתה בוצעה', { text, duration, rows: res.rowCount });
        return res;
    } catch (error) {
        logger.error('שגיאה בשאילתה', { text, error });
        throw error;
    }
};

export const getClient = () => pool.connect();

export default pool;