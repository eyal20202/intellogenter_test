export class Validator {
    // בדיקת תקינות דומיין
    static isValidDomain(domain: string): boolean {
        if (!domain || typeof domain !== 'string') {
            return false;
        }

        // הסרת פרוטוקול
        domain = domain.replace(/^https?:\/\//, '');

        // הסרת path, query, fragment
        domain = domain.split('/')[0].split('?')[0].split('#')[0];

        // הסרת port
        domain = domain.split(':')[0];

        // Regex לבדיקת פורמט דומיין
        const domainPattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/i;

        // בדיקת אורך (4-253 תווים)
        if (domain.length < 4 || domain.length > 253) {
            return false;
        }

        // בדיקת פורמט
        if (!domainPattern.test(domain)) {
            return false;
        }

        // בדיקת אורך labels (מקסימום 63 תווים)
        const labels = domain.split('.');
        for (const label of labels) {
            if (label.length > 63) {
                return false;
            }
        }

        return true;
    }

    // ניקוי דומיין
    static sanitizeDomain(domain: string): string {
        if (!domain) return '';

        domain = domain.toLowerCase().trim();
        domain = domain.replace(/^https?:\/\//, '');
        domain = domain.replace(/^www\./, '');
        domain = domain.split('/')[0].split('?')[0].split('#')[0];
        domain = domain.split(':')[0];

        return domain;
    }

    // ולידציה + ניקוי ביחד
    static validateAndSanitize(domain: string): {
        valid: boolean;
        domain: string;
        error?: string
    } {
        const sanitized = this.sanitizeDomain(domain);

        if (!sanitized) {
            return {
                valid: false,
                domain: '',
                error: 'יש להזין דומיין'
            };
        }

        if (!this.isValidDomain(sanitized)) {
            return {
                valid: false,
                domain: sanitized,
                error: 'פורמט דומיין לא תקין'
            };
        }

        return { valid: true, domain: sanitized };
    }
}