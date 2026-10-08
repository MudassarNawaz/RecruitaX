// backend/utils/websocket.js
import { WebSocketServer } from 'ws';
import { authenticateToken } from '../middleware/auth.js';

export const wsClients = new Map();

export const broadcastNotification = (userId, payload) => {
    const sockets = wsClients.get(userId);
    if (!sockets) return;
    const data = JSON.stringify(payload);
    for (const ws of sockets) {
        // Revalidate before every delivery; revoked accounts must not keep
        // receiving private notifications through a previously-open socket.
        if (ws.readyState === 1) authenticateToken(ws.accessToken).then(() => {
            if (ws.readyState === 1) ws.send(data);
        }).catch(() => ws.close(4401, 'Session expired'));
    }
};

export const initializeWebSocket = (httpServer) => {
    const wss = new WebSocketServer({ server: httpServer, maxPayload: 8192 });
    // The HTTP server can emit an error before WebSocket connections exist (for
    // example, when another process already owns the configured port). Without
    // a listener, ws re-emits that event and Node terminates with an unhandled
    // error instead of showing the actual remediation.
    wss.on('error', (error) => {
        console.error('[websocket]', error.message);
    });
    wss.on('connection', (ws, req) => {
        const match = /^\/ws\/notifications\/([a-f0-9-]{36})$/i.exec(req.url || '');
        if (!match) { ws.close(4400, 'Invalid notification path'); return; }
        const userId = match[1];
        const timer = setTimeout(() => ws.close(4401, 'Authentication required'), 5000);
        timer.unref();
        let authenticating = false;
        ws.on('error', () => ws.close());
        ws.on('message', async (message) => {
            if (authenticating || ws.accessToken) return;
            authenticating = true;
            try {
                const request = JSON.parse(message.toString());
                if (request.type !== 'authenticate' || typeof request.token !== 'string') throw new Error('Authentication required');
                const user = await authenticateToken(request.token);
                if (user.userId !== userId) throw new Error('Identity mismatch');
                if (ws.readyState !== 1) return;
                clearTimeout(timer);
                ws.accessToken = request.token;
                if (!wsClients.has(userId)) wsClients.set(userId, new Set());
                wsClients.get(userId).add(ws);
                ws.send(JSON.stringify({ type: 'authenticated' }));
            } catch { ws.close(4401, 'Invalid session'); }
        });

        ws.on('close', () => {
            clearTimeout(timer);
            wsClients.get(userId)?.delete(ws);
            if (wsClients.get(userId)?.size === 0) wsClients.delete(userId);
        });
    });
    return wss;
};
