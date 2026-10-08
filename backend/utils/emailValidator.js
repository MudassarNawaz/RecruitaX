// backend/utils/emailValidator.js — Email validation with DNS domain check
import dns from 'dns';
import { promisify } from 'util';

const resolveMx = promisify(dns.resolveMx);

/**
 * Validates email format and checks if the domain has MX records (mail servers).
 * This ensures the email domain is real and can receive emails.
 */
export const validateEmail = async (email) => {
    // Basic format validation
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(email)) {
        return { valid: false, error: 'Invalid email format' };
    }

    // Extract domain
    const domain = email.split('@')[1];
    if (!domain) {
        return { valid: false, error: 'Invalid email domain' };
    }

    // Check if domain has MX records (mail exchange servers)
    try {
        const mxRecords = await resolveMx(domain);
        if (!mxRecords || mxRecords.length === 0) {
            return { valid: false, error: 'Email domain does not exist or cannot receive emails' };
        }
        return { valid: true };
    } catch (err) {
        // DNS lookup failed - domain doesn't exist
        return { valid: false, error: 'Email domain does not exist' };
    }
};

/**
 * Simple synchronous format check (for quick validation without DNS lookup)
 */
export const isValidEmailFormat = (email) => {
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    return emailRegex.test(email);
};
