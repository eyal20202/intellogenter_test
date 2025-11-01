import { query } from '../config/database';
import { logger } from '../utils/logger';

// טיפוסים
export interface Domain {
    id: number;
    domain: string;
    status: 'pending' | 'analyzing' | 'completed' | 'failed';
    created_at: Date;
    updated_at: Date;
    last_analyzed_at?: Date;
}

export interface VirusTotalData {
    id?: number;
    domain_id: number;
    number_of_detections: number;
    number_of_scanners: number;
    detected_engines: string[];
    last_updated: Date;
    raw_response?: any;
}

export interface WhoisData {
    id?: number;
    domain_id: number;
    date_created?: Date;
    owner_name?: string;
    expired_on?: Date;
    registrar?: string;
    name_servers?: string[];
    raw_response?: any;
}

export class DomainModel {
    // יצירת דומיין חדש או עדכון קיים
    static async create(domain: string): Promise<Domain> {
        try {
            const result = await query(
                `INSERT INTO domains (domain, status)
                 VALUES ($1, 'pending')
                     ON CONFLICT (domain) 
         DO UPDATE SET updated_at = CURRENT_TIMESTAMP
                                     RETURNING *`,
                [domain.toLowerCase()]
            );
            return result.rows[0];
        } catch (error) {
            logger.error('שגיאה ביצירת דומיין', { domain, error });
            throw error;
        }
    }

    // חיפוש דומיין לפי שם
    static async findByDomain(domain: string): Promise<Domain | null> {
        try {
            const result = await query(
                'SELECT * FROM domains WHERE domain = $1',
                [domain.toLowerCase()]
            );
            return result.rows[0] || null;
        } catch (error) {
            logger.error('שגיאה בחיפוש דומיין', { domain, error });
            throw error;
        }
    }

    // עדכון סטטוס
    static async updateStatus(
        domainId: number,
        status: Domain['status']
    ): Promise<void> {
        try {
            await query(
                'UPDATE domains SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
                [status, domainId]
            );
        } catch (error) {
            logger.error('שגיאה בעדכון סטטוס', { domainId, status, error });
            throw error;
        }
    }

    // סימון כ"נותח"
    static async markAnalyzed(domainId: number): Promise<void> {
        try {
            await query(
                `UPDATE domains
                 SET status = 'completed',
                     last_analyzed_at = CURRENT_TIMESTAMP,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [domainId]
            );
        } catch (error) {
            logger.error('שגיאה בסימון ניתוח', { domainId, error });
            throw error;
        }
    }

    // קבלת כל המידע על דומיין (עם JOIN)
    static async getDomainData(domain: string) {
        try {
            const result = await query(
                `SELECT
                     d.*,
                     vt.number_of_detections as vt_detections,
                     vt.number_of_scanners as vt_scanners,
                     vt.detected_engines as vt_engines,
                     vt.last_updated as vt_last_updated,
                     w.date_created as whois_created,
                     w.owner_name as whois_owner,
                     w.expired_on as whois_expired,
                     w.registrar as whois_registrar
                 FROM domains d
                          LEFT JOIN virustotal_data vt ON d.id = vt.domain_id
                          LEFT JOIN whois_data w ON d.id = w.domain_id
                 WHERE d.domain = $1`,
                [domain.toLowerCase()]
            );
            return result.rows[0] || null;
        } catch (error) {
            logger.error('שגיאה בקבלת נתוני דומיין', { domain, error });
            throw error;
        }
    }

    // קבלת דומיינים לעדכון (ישנים מ-X ימים)
    static async getDomainsForUpdate(daysOld: number = 30): Promise<Domain[]> {
        try {
            const result = await query(
                `SELECT * FROM domains
                 WHERE status = 'completed'
                   AND (last_analyzed_at IS NULL OR last_analyzed_at < NOW() - INTERVAL '${daysOld} days')
                 ORDER BY last_analyzed_at ASC NULLS FIRST
                     LIMIT 100`
            );
            return result.rows;
        } catch (error) {
            logger.error('שגיאה בקבלת דומיינים לעדכון', { error });
            throw error;
        }
    }

    // שמירת נתוני VirusTotal
    static async saveVirusTotalData(data: VirusTotalData): Promise<void> {
        try {
            await query(
                `INSERT INTO virustotal_data
                 (domain_id, number_of_detections, number_of_scanners, detected_engines, last_updated, raw_response)
                 VALUES ($1, $2, $3, $4, $5, $6)
                     ON CONFLICT (domain_id) 
         DO UPDATE SET
                    number_of_detections = EXCLUDED.number_of_detections,
                                     number_of_scanners = EXCLUDED.number_of_scanners,
                                     detected_engines = EXCLUDED.detected_engines,
                                     last_updated = EXCLUDED.last_updated,
                                     raw_response = EXCLUDED.raw_response`,
                [
                    data.domain_id,
                    data.number_of_detections,
                    data.number_of_scanners,
                    data.detected_engines,
                    data.last_updated,
                    JSON.stringify(data.raw_response),
                ]
            );
        } catch (error) {
            logger.error('שגיאה בשמירת נתוני VT', { data, error });
            throw error;
        }
    }

    // שמירת נתוני WHOIS
    static async saveWhoisData(data: WhoisData): Promise<void> {
        try {
            await query(
                `INSERT INTO whois_data
                 (domain_id, date_created, owner_name, expired_on, registrar, name_servers, raw_response)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)
                     ON CONFLICT (domain_id) 
         DO UPDATE SET
                    date_created = EXCLUDED.date_created,
                                     owner_name = EXCLUDED.owner_name,
                                     expired_on = EXCLUDED.expired_on,
                                     registrar = EXCLUDED.registrar,
                                     name_servers = EXCLUDED.name_servers,
                                     raw_response = EXCLUDED.raw_response`,
                [
                    data.domain_id,
                    data.date_created,
                    data.owner_name,
                    data.expired_on,
                    data.registrar,
                    data.name_servers,
                    JSON.stringify(data.raw_response),
                ]
            );
        } catch (error) {
            logger.error('שגיאה בשמירת נתוני WHOIS', { data, error });
            throw error;
        }
    }

    // רישום בקשת API
    static async logRequest(
        domain: string,
        requestType: string,
        ipAddress?: string,
        userAgent?: string,
        responseStatus?: number
    ): Promise<void> {
        try {
            await query(
                `INSERT INTO api_requests (domain, request_type, ip_address, user_agent, response_status)
                 VALUES ($1, $2, $3, $4, $5)`,
                [domain, requestType, ipAddress, userAgent, responseStatus]
            );
        } catch (error) {
            logger.error('שגיאה ברישום בקשה', { domain, error });
        }
    }
}