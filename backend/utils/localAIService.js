import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const backendDir = fileURLToPath(new URL('../', import.meta.url));
const launcherPath = path.join(backendDir, 'start-ai.js');
let launcherProcess = null;

const isLocalService = () => {
    try {
        const url = new URL(process.env.ANALYSIS_SERVICE_URL || 'http://127.0.0.1:8100');
        return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
            && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash;
    } catch {
        return false;
    }
};

export const ensureLocalAIService = () => {
    if (process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'production'
        || process.env.NODE_ENV === 'test' || !isLocalService()) {
        return { started: false, starting: false };
    }
    if (launcherProcess && launcherProcess.exitCode === null) {
        return { started: false, starting: true };
    }

    try {
        const child = spawn(process.execPath, [launcherPath], {
            cwd: backendDir,
            stdio: 'inherit',
            windowsHide: true,
            env: process.env,
        });
        launcherProcess = child;
        child.once('error', error => {
            console.error(`[ai] Could not launch local analysis service: ${error.message}`);
            if (launcherProcess === child) launcherProcess = null;
        });
        child.once('exit', code => {
            if (launcherProcess === child) launcherProcess = null;
            if (code) console.error(`[ai] Local analysis launcher exited with code ${code}.`);
        });
        return { started: true, starting: true };
    } catch (error) {
        console.error(`[ai] Could not launch local analysis service: ${error.message}`);
        return { started: false, starting: false };
    }
};