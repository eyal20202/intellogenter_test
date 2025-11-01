import 'dotenv/config';
import cron from 'node-cron';
import { DomainModel } from './models/domain';
import { queueService } from './services/queue';
import { logger } from './utils/logger';
import { connectRedis } from './config/redis';

const UPDATE_INTERVAL_DAYS = parseInt(
    process.env.UPDATE_INTERVAL_DAYS || '30'
);

// פונקציה לעדכון דומיינים ישנים
async function updateExpiredDomains() {
    try {
        logger.info('מתחיל בדיקת עדכונים מתוזמנת');

        // קבלת דומיינים שצריכים עדכון
        const domains = await DomainModel.getDomainsForUpdate(UPDATE_INTERVAL_DAYS);

        logger.info(`נמצאו ${domains.length} דומיינים לעדכון`);

        // הוספה לתור
        for (const domain of domains) {
            try {
                await queueService.addJob(
                    {
                        domain: domain.domain,
                        domainId: domain.id,
                    },
                    0 // עדיפות נמוכה
                );

                logger.info('דומיין נוסף לתור לעדכון', {
                    domain: domain.domain,
                    lastAnalyzed: domain.last_analyzed_at,
                });
            } catch (error: any) {
                logger.error('שגיאה בהוספת דומיין לתור', {
                    domain: domain.domain,
                    error: error.message,
                });
            }
        }

        logger.info('בדיקת עדכונים מתוזמנת הושלמה');
    } catch (error: any) {
        logger.error('שגיאה בעדכונים מתוזמנים', {
            error: error.message,
            stack: error.stack,
        });
    }
}

// הפעלת Scheduler
async function startScheduler() {
    try {
        // חיבור ל-Redis
        await connectRedis();
        logger.info('Scheduler התחבר ל-Redis');

        // הגדרת cron - כל יום ב-02:00
        cron.schedule('0 2 * * *', async () => {
            logger.info('מריץ עדכונים מתוזמנים (02:00)');
            await updateExpiredDomains();
        });

        logger.info('Scheduler התחיל - ירוץ מדי יום ב-02:00');
        logger.info(`מרווח עדכון: ${UPDATE_INTERVAL_DAYS} ימים`);

        // הרצה מיידית (אופציונלי - לבדיקות)
        if (process.env.RUN_ON_STARTUP === 'true') {
            logger.info('מריץ בדיקה ראשונית');
            await updateExpiredDomains();
        }

        // Graceful shutdown
        process.on('SIGTERM', () => {
            logger.info('SIGTERM - כיבוי Scheduler בצורה מסודרת');
            process.exit(0);
        });

        process.on('SIGINT', () => {
            logger.info('SIGINT - כיבוי Scheduler בצורה מסודרת');
            process.exit(0);
        });
    } catch (error) {
        logger.error('כשלון בהפעלת Scheduler', error);
        process.exit(1);
    }
}

// הפעלה
startScheduler();