// backend/db/pool.js — shared PostgreSQL connection pool
import pkg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pkg;

let dbHost = '';
try { dbHost = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL).hostname : ''; }
catch { throw new Error('DATABASE_URL is malformed. Check the backend database configuration.'); }
const localDatabase = ['localhost', '127.0.0.1', '[::1]'].includes(dbHost);

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    // Remote TLS certificates must be verified. Configure a trusted CA through
    // NODE_EXTRA_CA_CERTS for a private database CA; never disable verification.
    ssl: localDatabase ? false : { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
    statement_timeout: 30000,
});

pool.on('error', (err) => {
    console.error('Unexpected error on idle PostgreSQL client:', err.message);
});

export default pool;
