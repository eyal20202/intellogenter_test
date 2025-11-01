import axios from 'axios';
import { logger } from '../utils/logger';
import { VirusTotalData } from '../models/domain';

const VIRUSTOTAL_API_URL = 'https://www.virustotal.com/api/v3';

export class VirusTotalService {
    private apiKey: string;

    constructor() {
        this.apiKey = process.env.VIRUSTOTAL_API_KEY || '';
        if (!this.apiKey) {
            logger.warn('מפתח VirusTotal לא הוגדר - ישתמש בנתונים דמה');
        }
    }

    async analyzeDomain(domain: string, domainId: number): Promise<VirusTotalData> {
        // אם אין מפתח - החזר נתונים דמה
        if (!this.apiKey) {
            logger.warn('מדלג על VirusTotal - אין מפתח');
            return this.getMockData(domainId);
        }

        try {
            logger.info('מבצע בדיקת VirusTotal', { domain });

            // בקשה ל-API
            const response = await axios.get(
                `${VIRUSTOTAL_API_URL}/domains/${domain}`,
                {
                    headers: {
                        'x-apikey': this.apiKey,
                    },
                    timeout: 10000, // 10 שניות timeout
                }
            );

            const data = response.data.data;
            const stats = data.attributes.last_analysis_stats;
            const results = data.attributes.last_analysis_results;

            // חילוץ מנועים שזיהו malicious
            const detectedEngines = Object.entries(results)
                .filter(([_, result]: [string, any]) => result.category === 'malicious')
                .map(([engine]) => engine);

            const vtData: VirusTotalData = {
                domain_id: domainId,
                number_of_detections: stats.malicious || 0,
                number_of_scanners:
                    stats.harmless + stats.malicious + stats.suspicious + stats.undetected,
                detected_engines: detectedEngines,
                last_updated: new Date(data.attributes.last_analysis_date * 1000),
                raw_response: data,
            };

            logger.info('נתוני VirusTotal התקבלו בהצלחה', {
                domain,
                detections: vtData.number_of_detections,
            });

            return vtData;
        } catch (error: any) {
            logger.error('שגיאה בקבלת נתוני VirusTotal', {
                domain,
                error: error.message,
                status: error.response?.status,
            });

            // במקרה של שגיאה - החזר נתונים ריקים
            return {
                domain_id: domainId,
                number_of_detections: 0,
                number_of_scanners: 0,
                detected_engines: [],
                last_updated: new Date(),
                raw_response: { error: error.message },
            };
        }
    }

    // נתונים דמה למצב development
    private getMockData(domainId: number): VirusTotalData {
        return {
            domain_id: domainId,
            number_of_detections: 0,
            number_of_scanners: 70,
            detected_engines: [],
            last_updated: new Date(),
            raw_response: { mock: true },
        };
    }
}