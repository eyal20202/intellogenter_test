import whoiser from 'whoiser';
import { logger } from '../utils/logger';
import { WhoisData } from '../models/domain';

export class WhoisService {
    async analyzeDomain(domain: string, domainId: number): Promise<WhoisData> {
        try {
            logger.info('מבצע שאילתת WHOIS', { domain });

            // שאילתת WHOIS
            const whoisData = await whoiser(domain, {
                timeout: 10000,
            });

            // whoiser מחזיר מידע ממספר registrars - קח את הראשון
            const firstRegistrar = Object.keys(whoisData)[0];
            const data = whoisData[firstRegistrar];

            // פרסור תאריכים
            const dateCreated = this.parseDate(
                data['Creation Date'] ||
                data['Created Date'] ||
                data['Domain Registration Date']
            );

            const expiredOn = this.parseDate(
                data['Registry Expiry Date'] ||
                data['Registrar Registration Expiration Date'] ||
                data['Expiration Date']
            );

            const ownerName =
                data['Registrant Organization'] ||
                data['Registrant Name'] ||
                data['Registrar'] ||
                'לא ידוע';

            const registrar = data['Registrar'] || data['Sponsoring Registrar'] || 'לא ידוע';

            const nameServers = this.parseNameServers(data['Name Server']);

            const whoisResult: WhoisData = {
                domain_id: domainId,
                date_created: dateCreated,
                owner_name: ownerName,
                expired_on: expiredOn,
                registrar: registrar,
                name_servers: nameServers,
                raw_response: data,
            };

            logger.info('נתוני WHOIS התקבלו בהצלחה', {
                domain,
                registrar: whoisResult.registrar,
            });

            return whoisResult;
        } catch (error: any) {
            logger.error('שגיאה בקבלת נתוני WHOIS', {
                domain,
                error: error.message,
            });

            // במקרה של שגיאה - החזר נתונים ריקים
            return {
                domain_id: domainId,
                date_created: undefined,
                owner_name: 'לא ידוע',
                expired_on: undefined,
                registrar: 'לא ידוע',
                name_servers: [],
                raw_response: { error: error.message },
            };
        }
    }

    // המרת string לתאריך
    private parseDate(dateStr: any): Date | undefined {
        if (!dateStr) return undefined;

        try {
            // אם זה array - קח את הראשון
            if (Array.isArray(dateStr)) {
                dateStr = dateStr[0];
            }

            const date = new Date(dateStr);
            return isNaN(date.getTime()) ? undefined : date;
        } catch {
            return undefined;
        }
    }

    // המרת name servers למערך
    private parseNameServers(nameServers: any): string[] {
        if (!nameServers) return [];

        if (Array.isArray(nameServers)) {
            return nameServers.map((ns) => ns.toLowerCase());
        }

        if (typeof nameServers === 'string') {
            return [nameServers.toLowerCase()];
        }

        return [];
    }
}