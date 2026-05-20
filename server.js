// ============================================================
//  UITS NEXTGEN — Express API Server
//  Run: node server.js   (or: npm start)
// ============================================================

const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const rateLimit  = require('express-rate-limit');
require('dotenv').config();

const authRoutes     = require('./routes/auth');
const studentRoutes  = require('./routes/student');
const teacherRoutes  = require('./routes/teacher');
const adminRoutes    = require('./routes/admin');
const { verifyToken } = require('./middleware/auth');

const app  = express();
const PORT = process.env.PORT || 5000;

// ─── Security & Middleware ───────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limiting — 100 requests per 15 min per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { success: false, message: 'Too many requests. Please try again later.' }
});
app.use(limiter);

// Stricter limit on auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many login attempts. Try again in 15 minutes.' }
});

// ─── Routes ─────────────────────────────────────────────────
app.use('/api/auth',    authLimiter, authRoutes);
app.use('/api/student', verifyToken, studentRoutes);
app.use('/api/teacher', verifyToken, teacherRoutes);
app.use('/api/admin',   verifyToken, adminRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'UITS NEXTGEN API is running', timestamp: new Date() });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Server Error:', err.stack);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`✅  UITS NEXTGEN API running on http://localhost:${PORT}`);
});

module.exports = app;