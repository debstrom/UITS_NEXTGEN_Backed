// ============================================================
//  middleware/auth.js  —  JWT Token Verification
// ============================================================

const jwt = require('jsonwebtoken');

/**
 * verifyToken — protects any route that requires login
 * Checks Authorization: Bearer <token>
 */
const verifyToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // "Bearer TOKEN"

  if (!token) {
    return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { id, role, email }
    next();
  } catch (err) {
    return res.status(403).json({ success: false, message: 'Invalid or expired token.' });
  }
};

/**
 * requireRole — restrict route to a specific role
 * Usage: router.get('/...', verifyToken, requireRole('admin'), handler)
 */
const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user?.role)) {
    return res.status(403).json({ success: false, message: 'Access forbidden for your role.' });
  }
  next();
};

module.exports = { verifyToken, requireRole };