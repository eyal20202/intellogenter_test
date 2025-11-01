import { Router, Request, Response } from 'express';
import { query as dbQuery } from 'express-validator';
import { DomainModel } from '../models/domain';
import { queueService } from '../services/queue';
import { cacheService } from '../services/cache';
import { Validator } from '../utils/validator';
import { logger } from '../utils/logger';
import { query } from '../config/database';

const router = Router();

// GET /get?domain=example.com
router.get(
    '/get',
    dbQuery('domain').notEmpty().withMessage('יש להזין דומיין'),
    async (req: Request, res: Response) => {
        try {
            const domainParam = req.query.domain as string;

            // ולידציה וניקוי
            const validation = Validator.validateAndSanitize(domainParam);
            if (!validation.valid) {
                return res.status(400).json({
                    error: validation.error || 'דומיין לא תקין',
                });
            }

            const domain = validation.domain;

            // רישום הבקשה ללוג
            await DomainModel.logRequest(
                domain,
                'GET',
                req.ip,
                req.get('user-agent'),
                200
            );

            // בדיקה במטמון תחילה
            const cachedData = await cacheService.get(domain);
            if (cachedData) {
                logger.info('מחזיר נתונים מהמטמון', { domain });
                return res.json(cachedData);
            }

            // בדיקה במסד הנתונים
            const domainData = await DomainModel.getDomainData(domain);

            // דומיין לא נמצא - התחל ניתוח
            if (!domainData) {
                logger.info('דומיין לא נמצא, מתחיל ניתוח', { domain });

                const newDomain = await DomainModel.create(domain);
                await queueService.addJob(
                    { domain, domainId: newDomain.id },
                    1 // עדיפות בינונית
                );

                return res.json({
                    domain,
                    status: 'onAnalysis',
                    message: 'ניתוח הדומיין החל',
                });
            }

            // ניתוח בתהליך
            if (domainData.status === 'analyzing' || domainData.status === 'pending') {
                return res.json({
                    domain,
                    status: 'onAnalysis',
                    message: 'ניתוח הדומיין בתהליך',
                });
            }

            // החזרת נתונים מלאים
            const response = {
                domain: domainData.domain,
                status: domainData.status,
                VTData: {
                    numberOfDetections: domainData.vt_detections || 0,
                    numberOfScanners: domainData.vt_scanners || 0,
                    detectedEngines: domainData.vt_engines || [],
                    lastUpdated: domainData.vt_last_updated
                        ? new Date(domainData.vt_last_updated).toLocaleDateString('en-GB')
                        : null,
                },
                WhoisData: {
                    dateCreated: domainData.whois_created
                        ? new Date(domainData.whois_created).toLocaleDateString('en-US')
                        : null,
                    ownerName: domainData.whois_owner || 'לא ידוע',
                    expiredOn: domainData.whois_expired
                        ? new Date(domainData.whois_expired).toLocaleDateString('en-US')
                        : null,
                    registrar: domainData.whois_registrar || 'לא ידוע',
                },
                lastAnalyzed: domainData.last_analyzed_at,
            };

            // שמירה במטמון
            await cacheService.set(domain, response, 3600);

            return res.json(response);
        } catch (error: any) {
            logger.error('שגיאה ב-GET /get', { error: error.message });
            return res.status(500).json({
                error: 'שגיאת שרת',
                message: 'אירעה שגיאה בעיבוד הבקשה',
            });
        }
    }
);

// POST /post
router.post('/post', async (req: Request, res: Response) => {
    try {
        const domainParam = req.body.domain as string;

        // ולידציה וניקוי
        const validation = Validator.validateAndSanitize(domainParam);
        if (!validation.valid) {
            return res.status(400).json({
                error: validation.error || 'דומיין לא תקין',
            });
        }

        const domain = validation.domain;

        // רישום הבקשה
        await DomainModel.logRequest(
            domain,
            'POST',
            req.ip,
            req.get('user-agent'),
            200
        );

        // בדיקה אם הדומיין קיים
        let domainRecord = await DomainModel.findByDomain(domain);

        if (!domainRecord) {
            // יצירת דומיין חדש
            domainRecord = await DomainModel.create(domain);
            logger.info('דומיין חדש נוצר', { domain, id: domainRecord.id });
        } else {
            // עדכון סטטוס לניתוח מחדש
            await DomainModel.updateStatus(domainRecord.id, 'pending');
            logger.info('דומיין קיים - ניתוח מחדש', {
                domain,
                id: domainRecord.id,
            });
        }

        // מחיקה מהמטמון
        await cacheService.del(domain);

        // הוספה לתור עם עדיפות גבוהה
        await queueService.addJob(
            { domain, domainId: domainRecord.id },
            2 // עדיפות גבוהה ביותר
        );

        return res.json({
            domain,
            status: 'onAnalysis',
            message: 'הדומיין נוסף לתור לניתוח',
        });
    } catch (error: any) {
        logger.error('שגיאה ב-POST /post', { error: error.message });
        return res.status(500).json({
            error: 'שגיאת שרת',
            message: 'אירעה שגיאה בעיבוד הבקשה',
        });
    }
});

// GET /health - בדיקת בריאות
router.get('/health', async (req: Request, res: Response) => {
    try {
        // בדיקת חיבור למסד נתונים
        await query('SELECT 1');

        // בדיקת חיבור ל-Redis
        await cacheService.exists('health-check');

        return res.json({
            status: 'healthy',
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        return res.status(503).json({
            status: 'unhealthy',
            error: 'שירותים לא זמינים',
        });
    }
});

export default router;