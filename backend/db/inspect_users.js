// backend/db/inspect_users.js — inspect existing users table structure
import dotenv from 'dotenv';
dotenv.config();
import pool from './pool.js';

const client = await pool.connect();
try {
    // Get users table columns
    const { rows: cols } = await client.query(`
    SELECT column_name, data_type, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_name = 'users' AND table_schema = 'public'
    ORDER BY ordinal_position
  `);
    console.log('== USERS TABLE COLUMNS ==');
    console.log(JSON.stringify(cols, null, 2));

    // Sample users
    const { rows: users } = await client.query('SELECT * FROM users LIMIT 5');
    console.log('\n== SAMPLE USERS ==');
    console.log(JSON.stringify(users.map(u => ({ ...u, password_hash: '[hidden]' })), null, 2));

    // Count
    const { rows: cnt } = await client.query('SELECT COUNT(*) FROM users');
    console.log('\nTotal users:', cnt[0].count);

} finally {
    client.release();
    await pool.end();
    process.exit(0);
}
