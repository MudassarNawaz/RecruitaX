// Local development launcher. Never prints secrets or kills an existing server.
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import { spawn } from 'node:child_process';

const backendDir = fileURLToPath(new URL('.', import.meta.url));
const aiDir = fileURLToPath(new URL('../ai-service/', import.meta.url));
dotenv.config({ path: path.join(backendDir, '.env') });
// Resolve relative UPLOAD_DIR exactly as npm run dev does, from backend/.
process.chdir(backendDir);

try {
    if (process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'production') {
        throw new Error('dev:ai is a local development launcher. Use a supervised private AI service in production.');
    }
    const { ANALYSIS_SERVICE_URL, assertAnalysisReady } = await import('./utils/analysisClient.js');
    const { UPLOAD_ROOT } = await import('./utils/mediaPaths.js');
    const { getAnalysisSettings } = await import('./utils/analysisSettings.js');
    const { default: pool } = await import('./db/pool.js');
    let settings;
    try { settings = await getAnalysisSettings(); } finally { await pool.end(); }
    const url = new URL(ANALYSIS_SERVICE_URL);
    if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
        || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
        throw new Error('dev:ai requires a local HTTP ANALYSIS_SERVICE_URL. Start a remote service on its own host.');
    }
    const host = url.hostname === '[::1]' ? '::1' : '127.0.0.1';
    const port = Number(url.port || 80);
    const listening = await new Promise(resolve => {
        const socket = net.createConnection({ host, port });
        const finish = value => { socket.destroy(); resolve(value); };
        socket.setTimeout(1500);
        socket.once('connect', () => finish(true));
        socket.once('error', () => finish(false));
        socket.once('timeout', () => finish(false));
    });
    if (listening) {
        await assertAnalysisReady(settings);
        console.log('A compatible AI service is already running. No duplicate was started.');
    } else {
        const python = path.join(aiDir, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
        if (!fs.existsSync(python)) throw new Error('AI virtual environment missing. Run ai-service/setup.ps1 (Windows) or setup.sh first.');
        if (!fs.existsSync(UPLOAD_ROOT)) throw new Error('Uploads directory missing. Start the backend first, then run dev:ai again.');
        const offline = process.argv.includes('--offline');
        console.log(`Starting private AI service on ${host}:${port}. Keep this terminal open.`);
        console.log(offline ? 'Offline mode: using previously downloaded models.' : 'Model loading may download weights. Wait for Application startup complete.');
        const child = spawn(python, ['-m', 'uvicorn', 'app.main:app', '--host', host, '--port', String(port)], {
            cwd: aiDir, stdio: 'inherit', windowsHide: true,
            env: { ...process.env, ALLOWED_MEDIA_ROOT: UPLOAD_ROOT, WHISPER_MODEL: settings.speech_model,
                ...(offline ? { HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1' } : {}) },
        });
        // Only our own child is stopped. Other servers and ports are untouched.
        for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
        child.once('error', error => { console.error(`AI process could not start: ${error.message}`); process.exitCode = 1; });
        child.once('exit', (code, signal) => { process.exitCode = signal === 'SIGINT' ? 0 : (code ?? 1); });
    }
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
