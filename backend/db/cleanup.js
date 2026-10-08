// backend/db/cleanup.js — full DB state inspection and table drop/recreate
import pool from './pool.js';
import dotenv from 'dotenv';
dotenv.config();

const client = await pool.connect();
try {
    // Show ALL tables in the public schema
    const { rows: allTables } = await client.query(`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
  `);
    console.log('== ALL TABLES IN DB ==');
    for (const { tablename } of allTables) {
        const r = await client.query(`SELECT COUNT(*) FROM "${tablename}"`);
        console.log(`  ${tablename}: ${r.rows[0].count} rows`);
    }

    // Show columns for notifications (the problem table)
    const { rows: notifCols } = await client.query(`
    SELECT column_name, data_type FROM information_schema.columns
    WHERE table_name = 'notifications' AND table_schema = 'public'
    ORDER BY ordinal_position
  `);
    console.log('\n== NOTIFICATIONS COLUMNS ==');
    console.log(JSON.stringify(notifCols, null, 2));

    // Show columns for ai_config if it exists
    const { rows: aiCols } = await client.query(`
    SELECT column_name, data_type FROM information_schema.columns
    WHERE table_name = 'ai_config' AND table_schema = 'public'
    ORDER BY ordinal_position
  `).catch(() => ({ rows: [] }));
    console.log('\n== AI_CONFIG COLUMNS ==');
    console.log(JSON.stringify(aiCols, null, 2));

} finally {
    client.release();
    await pool.end();
    process.exit(0);
}
