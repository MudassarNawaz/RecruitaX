import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('.env', import.meta.url)) });
const { assertAnalysisReady } = await import('./utils/analysisClient.js');
const { getAnalysisSettings } = await import('./utils/analysisSettings.js');
const { default: pool } = await import('./db/pool.js');
try {
    const status = await assertAnalysisReady(await getAnalysisSettings());
    console.log(`AI ready: ${status.scoring_version}. Transcription, content model and FFmpeg are ready.`);
} catch (error) {
    console.error(error.message);
    console.error('Locally: run npm run dev:ai in another backend terminal and wait for Application startup complete.');
    process.exitCode = 1;
} finally { await pool.end(); }
