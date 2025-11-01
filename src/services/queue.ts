import Bull, { Queue, Job } from 'bull';
import { logger } from '../utils/logger';

export interface DomainAnalysisJob {
    domain: string;
    domainId: number;
}

class QueueService {
    private queue: Queue<DomainAnalysisJob>;

    constructor() {
        // יצירת תור עם Redis
        this.queue = new Bull<DomainAnalysisJob>('domain-analysis', {
            redis: {
                host: process.env.REDIS_HOST || 'localhost',
                port: parseInt(process.env.REDIS_PORT || '6379'),
                password: process.env.REDIS_PASSWORD || undefined,
            },
            defaultJobOptions: {
                attempts: 3, // 3 ניסיונות
                backoff: {
                    type: 'exponential',
                    delay: 5000, // התחלה ב-5 שניות
                },
                removeOnComplete: 100, // שמור רק 100 אחרונים
                removeOnFail: 500,
            },
        });

        // אירועים
        this.queue.on('error', (error) => {
            logger.error('שגיאה בתור', error);
        });

        this.queue.on('failed', (job, error) => {
            logger.error('משימה נכשלה', {
                jobId: job.id,
                domain: job.data.domain,
                error: error.message,
            });
        });

        this.queue.on('completed', (job) => {
            logger.info('משימה הושלמה', {
                jobId: job.id,
                domain: job.data.domain,
            });
        });
    }

    // הוספת משימה לתור
    async addJob(data: DomainAnalysisJob, priority: number = 0): Promise<Job<DomainAnalysisJob>> {
        try {
            // בדיקה אם כבר קיימת משימה לדומיין זה
            const existingJobs = await this.queue.getJobs([
                'waiting',
                'active',
                'delayed',
            ]);

            const jobExists = existingJobs.some(
                (job) => job.data.domain === data.domain
            );

            if (jobExists) {
                logger.info('משימה כבר קיימת לדומיין', { domain: data.domain });
                const existingJob = existingJobs.find(
                    (job) => job.data.domain === data.domain
                );
                return existingJob!;
            }

            // הוספת משימה חדשה
            const job = await this.queue.add(data, {
                priority, // גבוה יותר = עדיפות גבוהה יותר
                jobId: `${data.domain}-${Date.now()}`,
            });

            logger.info('משימה נוספה לתור', {
                jobId: job.id,
                domain: data.domain,
                priority,
            });

            return job;
        } catch (error) {
            logger.error('שגיאה בהוספת משימה לתור', { data, error });
            throw error;
        }
    }

    // בדיקת סטטוס משימה
    async getJobStatus(jobId: string): Promise<string | null> {
        try {
            const job = await this.queue.getJob(jobId);
            if (!job) return null;

            const state = await job.getState();
            return state;
        } catch (error) {
            logger.error('שגיאה בקבלת סטטוס משימה', { jobId, error });
            return null;
        }
    }

    getQueue(): Queue<DomainAnalysisJob> {
        return this.queue;
    }

    async close(): Promise<void> {
        await this.queue.close();
    }
}

export const queueService = new QueueService();