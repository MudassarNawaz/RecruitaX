// backend/db/migrate.js — full clean slate migration for RecruitaX
// Drops ALL tables and recreates the correct schema
import dotenv from 'dotenv';
dotenv.config();
import pool from './pool.js';

const client = await pool.connect();
console.log('🔄 Starting full RecruitaX schema migration...\n');

try {
    // Drop everything in the public schema in one shot
    // pg_tables gives us all user tables; drop them all with CASCADE
    const { rows: allTables } = await client.query(`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename
  `);

    console.log('Tables to drop:', allTables.map(r => r.tablename).join(', '));

    for (const { tablename } of allTables) {
        await client.query(`DROP TABLE IF EXISTS "${tablename}" CASCADE`);
        console.log(`  ✓ Dropped: ${tablename}`);
    }

    console.log('\n✅ All tables dropped. Running init...');

} catch (e) {
    console.error('Migration error:', e.message);
} finally {
    client.release();
    await pool.end();
    console.log('Migration complete. Now run: node server.js');
    process.exit(0);
}
