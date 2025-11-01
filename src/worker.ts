import 'dotenv/config';
import { Job } from 'bull';
import { DomainModel } from './models/domain';
import { VirusTotalService } from './services/virustotal';
import { WhoisService } from './services/whois';
import { queueService, DomainAnalysisJob } from './services/queue';
import { cacheService } from './services/cache';
import { logger } from './utils/logger';
import { connectRedis } from './config/redis';

const virusTotalService = new VirusTotalService();
const whoisService = new WhoisService();

// פונקציה לעיבוד משימת ניתוח
async function processDomainAnalysis(job: Job<DomainAnalysisJob>) {
    const { domain, domainId } = job.data;

    logger.info('מתחיל ניתוח דומיין', { jobId: job.id, domain, domainId });

    try {
        // עדכון סטטוס ל"מנתח"
        await DomainModel.updateStatus(domainId, 'analyzing');
        await job.progress(10);

        // שלב 1: VirusTotal
        logger.info('מבצע בדיקת VirusTotal', { domain });
        const vtData = await virusTotalService.analyzeDomain(domain, domainId);
        await DomainModel.saveVirusTotalData(vtData);
        await job.progress(50);

        // שלב 2: WHOIS
        logger.info('מבצע שאילתת WHOIS', { domain });
        const whoisData = await whoisService.analyzeDomain(domain, domainId);
        await DomainModel.saveWhoisData(whoisData);
        await job.progress(90);

        // סיום מוצלח
        await DomainModel.markAnalyzed(domainId);

        // ביטול המטמון
        await cacheService.del(domain);

        await job.progress(100);

        logger.info('ניתוח הדומיין הושלם בהצלחה', {
            jobId: job.id,
            domain,
            domainId,
            detections: vtData.number_of_detections,
        });

        return {
            success: true,
            domain,
            domainId,
            vtDetections: vtData.number_of_detections,
            whoisOwner: whoisData.owner_name,
        };
    } catch (error: any) {
        logger.error('שגיאה בעיבוד ניתוח דומיין', {
            jobId: job.id,
            domain,
            domainId,
            error: error.message,
            stack: error.stack,
        });

        // עדכון סטטוס ל"נכשל"
        await DomainModel.updateStatus(domainId, 'failed');

        throw error; // Bull ינסה שוב אם הוגדר retry
    }
}

// הפעלת Worker
async function startWorker() {
    try {
        // חיבור ל-Redis
        await connectRedis();
        logger.info('Worker התחבר ל-Redis');

        // קבלת התור ורישום מעבד
        const queue = queueService.getQueue();

        // עיבוד 3 משימות במקביל
        queue.process(3, async (job: Job<DomainAnalysisJob>) => {
            return processDomainAnalysis(job);
        });

        logger.info('Worker התחיל ומוכן לעבד משימות (concurrency: 3)');

        // Graceful shutdown
        process.on('SIGTERM', async () => {
            logger.info('SIGTERM - כיבוי Worker בצורה מסודרת');
            await queue.close();
            process.exit(0);
        });

        process.on('SIGINT', async () => {
            logger.info('SIGINT - כיבוי Worker בצורה מסודרת');
            await queue.close();
            process.exit(0);
        });
    } catch (error) {
        logger.error('כשלון בהפעלת Worker', error);
        process.exit(1);
    }
}

// הפעלה
startWorker();