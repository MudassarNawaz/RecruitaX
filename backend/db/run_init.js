// backend/db/run_init.js — test initDB with full error output
import dotenv from 'dotenv';
dotenv.config();
import { initDB } from './init.js';

try {
    await initDB();
    console.log('initDB completed successfully');
} catch (e) {
    console.error('initDB threw:', e.message);
    console.error('Stack:', e.stack);
}
process.exit(0);
