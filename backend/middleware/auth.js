// backend/middleware/auth.js
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'recruitax-secret-key-2026';

/**
 * Verifies JWT token from Authorization header.
 * Attaches decoded user to req.user
 */
export const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ detail: 'Authentication required. Please login.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { userId, email, role, name }
    next();
  } catch {
    return res.status(401).json({ detail: 'Invalid or expired token. Please login again.' });
  }
};

/**
 * Role-based access control middleware factory.
 * Usage: authorize('hr_manager', 'admin')
 */
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ detail: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ detail: `Access denied. Required roles: ${roles.join(', ')}` });
    }
    next();
  };
};
