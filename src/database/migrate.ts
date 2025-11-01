import pool from '../config/database';
import { logger } from '../utils/logger';

const createTables = async () => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // טבלת דומיינים
        await client.query(`
      CREATE TABLE IF NOT EXISTS domains (
        id SERIAL PRIMARY KEY,
        domain VARCHAR(255) UNIQUE NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_analyzed_at TIMESTAMP
      )
    `);

        // אינדקסים לשיפור ביצועים
        await client.query(`CREATE INDEX IF NOT EXISTS idx_domain ON domains(domain)`);
        await client.query(`CREATE INDEX IF NOT EXISTS idx_status ON domains(status)`);
        await client.query(`CREATE INDEX IF NOT EXISTS idx_updated_at ON domains(updated_at)`);

        // טבלת נתוני VirusTotal
        await client.query(`
      CREATE TABLE IF NOT EXISTS virustotal_data (
        id SERIAL PRIMARY KEY,
        domain_id INTEGER REFERENCES domains(id) ON DELETE CASCADE,
        number_of_detections INTEGER,
        number_of_scanners INTEGER,
        detected_engines TEXT[],
        last_updated TIMESTAMP,
        raw_response JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(domain_id)
      )
    `);

        // טבלת נתוני WHOIS
        await client.query(`
      CREATE TABLE IF NOT EXISTS whois_data (
        id SERIAL PRIMARY KEY,
        domain_id INTEGER REFERENCES domains(id) ON DELETE CASCADE,
        date_created TIMESTAMP,
        owner_name VARCHAR(255),
        expired_on TIMESTAMP,
        registrar VARCHAR(255),
        name_servers TEXT[],
        raw_response JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(domain_id)
      )
    `);

        // טבלת לוג בקשות API
        await client.query(`
      CREATE TABLE IF NOT EXISTS api_requests (
        id SERIAL PRIMARY KEY,
        domain VARCHAR(255) NOT NULL,
        request_type VARCHAR(10) NOT NULL,
        ip_address VARCHAR(45),
        user_agent TEXT,
        response_status INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

        await client.query(`CREATE INDEX IF NOT EXISTS idx_domain_requests ON api_requests(domain)`);
        await client.query(`CREATE INDEX IF NOT EXISTS idx_created_at ON api_requests(created_at)`);

        await client.query('COMMIT');
        logger.info('טבלאות נוצרו בהצלחה');
    } catch (error) {
        await client.query('ROLLBACK');
        logger.error('שגיאה ביצירת טבלאות', error);
        throw error;
    } finally {
        client.release();
    }
};

const runMigrations = async () => {
    try {
        await createTables();
        logger.info('מיגרציה הושלמה בהצלחה');
        process.exit(0);
    } catch (error) {
        logger.error('מיגרציה נכשלה', error);
        process.exit(1);
    }
};

if (require.main === module) {
    runMigrations();
}

export { createTables };