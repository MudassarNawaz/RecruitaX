// Quick database connection test
import pool from './db/pool.js';

(async () => {
    try {
        console.log('Testing database connection...');
        const res = await pool.query('SELECT NOW(), current_database()');
        console.log('✓ Database connected:', res.rows[0]);

        const tables = await pool.query(`
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'public'
            ORDER BY table_name
        `);
        console.log('\n✓ Tables found:', tables.rows.length);
        tables.rows.forEach(r => console.log('  -', r.table_name));

        await pool.end();
        process.exit(0);
    } catch (err) {
        console.error('✗ Database connection failed:', err.message);
        process.exit(1);
    }
})();
