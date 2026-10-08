// backend/middleware/role.js — role-based access control middleware
export const requireRole = (...roles) => (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ detail: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
        return res.status(403).json({ detail: `Access denied. Required role: ${roles.join(' or ')}.` });
    }
    next();
};
