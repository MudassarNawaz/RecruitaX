// Bounded single-process protection. A production multi-instance deployment
// additionally needs a shared/edge limiter (documented in DEPLOYMENT_READINESS).
export const createRateLimit = ({ limit = 60, windowMs = 900000, maxKeys = 20000, now = Date.now } = {}) => {
    const buckets = new Map();
    let nextSweep = 0;
    return (req, res, next) => {
        const timestamp = now();
        if (timestamp >= nextSweep) {
            for (const [key, bucket] of buckets) if (bucket.ends <= timestamp) buckets.delete(key);
            nextSweep = timestamp + Math.min(windowMs, 60000);
        }
        const key = req.ip || req.socket?.remoteAddress || 'unknown';
        let bucket = buckets.get(key);
        if (!bucket || bucket.ends <= timestamp) {
            // Fail closed at capacity instead of evicting active limits.
            if (!bucket && buckets.size >= maxKeys) return res.status(503).json({ detail: 'Authentication is busy. Please retry shortly.' });
            bucket = { count: 0, ends: timestamp + windowMs };
            buckets.set(key, bucket);
        }
        bucket.count += 1;
        if (bucket.count > limit) {
            res.set('Retry-After', String(Math.ceil((bucket.ends - timestamp) / 1000)));
            return res.status(429).json({ detail: 'Too many authentication requests. Please try again later.' });
        }
        next();
    };
};
