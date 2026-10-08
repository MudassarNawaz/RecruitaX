import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR || fileURLToPath(new URL('../uploads/', import.meta.url)));

export const resolveUpload = (url) => {
    if (typeof url !== 'string' || !/^\/uploads\/(resumes|profile-photos|responses)\/[a-zA-Z0-9_.-]+$/.test(url)) return null;
    const parts = url.slice('/uploads/'.length).split('/');
    if (parts.some(part => part === '.' || part === '..' || part.startsWith('.'))) return null;
    return path.join(UPLOAD_ROOT, ...parts);
};
