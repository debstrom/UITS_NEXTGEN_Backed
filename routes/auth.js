// ============================================================
//  routes/auth.js  —  Login / Signup / Forgot Password
// ============================================================

const express  = require('express');
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const crypto   = require('crypto');
const db       = require('../config/db');
const router   = express.Router();

// ─── POST /api/auth/login ────────────────────────────────────
// Body: { identifier, password, role }
// identifier = student_id OR email
router.post('/login', async (req, res) => {
  const { identifier, password, role } = req.body;

  if (!identifier || !password || !role) {
    return res.status(400).json({ success: false, message: 'All fields are required.' });
  }

  try {
    let user = null;

    if (role === 'student') {
      // Search by student_id or email
      const [rows] = await db.query(
        `SELECT * FROM students WHERE student_id = ? OR email = ? LIMIT 1`,
        [identifier, identifier]
      );
      user = rows[0];
    } else if (role === 'teacher') {
      const [rows] = await db.query(
        `SELECT * FROM teachers WHERE employee_id = ? OR email = ? LIMIT 1`,
        [identifier, identifier]
      );
      user = rows[0];
    } else if (role === 'admin') {
      const [rows] = await db.query(
        `SELECT * FROM admins WHERE email = ? LIMIT 1`,
        [identifier]
      );
      user = rows[0];
    } else {
      return res.status(400).json({ success: false, message: 'Invalid role.' });
    }

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    // Check account is active
    if (user.status !== 'active') {
      return res.status(403).json({ success: false, message: 'Account is inactive. Contact admin.' });
    }

    // Compare hashed password
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    // Generate JWT (expires in 8 hours)
    const token = jwt.sign(
      { id: user.id, role, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    );

    // Remove sensitive fields before sending
    delete user.password_hash;
    delete user.reset_token;
    delete user.reset_token_expiry;

    res.json({
      success: true,
      message: 'Login successful.',
      token,
      user: { ...user, role }
    });

  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'Server error during login.' });
  }
});


// ─── POST /api/auth/signup ───────────────────────────────────
// Students only (teachers are created by admin)
// Body: { firstName, lastName, email, studentId, department, password }
router.post('/signup', async (req, res) => {
  const { firstName, lastName, email, studentId, department, password } = req.body;

  if (!firstName || !lastName || !email || !studentId || !department || !password) {
    return res.status(400).json({ success: false, message: 'All fields are required.' });
  }

  if (password.length < 8) {
    return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
  }

  try {
    // Check if student_id or email already exists
    const [existing] = await db.query(
      `SELECT id FROM students WHERE email = ? OR student_id = ? LIMIT 1`,
      [email, studentId]
    );

    if (existing.length > 0) {
      return res.status(409).json({ success: false, message: 'Email or Student ID already registered.' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(password, salt);

    // Insert student
    const [result] = await db.query(
      `INSERT INTO students (first_name, last_name, email, student_id, department, password_hash, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', NOW())`,
      [firstName, lastName, email, studentId, department, passwordHash]
    );

    res.status(201).json({
      success: true,
      message: 'Account created successfully. You can now log in.',
      studentId: result.insertId
    });

  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ success: false, message: 'Server error during registration.' });
  }
});


// ─── POST /api/auth/forgot-password ─────────────────────────
// Body: { email }
router.post('/forgot-password', async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ success: false, message: 'Email is required.' });
  }

  try {
    // Check students table
    const [rows] = await db.query(
      `SELECT id FROM students WHERE email = ? LIMIT 1`, [email]
    );

    // Always respond with success to prevent email enumeration
    if (rows.length === 0) {
      return res.json({ success: true, message: 'If this email exists, a reset link has been sent.' });
    }

    // Generate secure token
    const token = crypto.randomBytes(32).toString('hex');
    const expiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await db.query(
      `UPDATE students SET reset_token = ?, reset_token_expiry = ? WHERE id = ?`,
      [token, expiry, rows[0].id]
    );

    // TODO: Send email using nodemailer
    // sendResetEmail(email, token);
    console.log(`Password reset token for ${email}: ${token}`);

    res.json({ success: true, message: 'If this email exists, a reset link has been sent.' });

  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});


// ─── POST /api/auth/reset-password ──────────────────────────
// Body: { token, newPassword }
router.post('/reset-password', async (req, res) => {
  const { token, newPassword } = req.body;

  if (!token || !newPassword) {
    return res.status(400).json({ success: false, message: 'Token and new password required.' });
  }

  try {
    const [rows] = await db.query(
      `SELECT id FROM students WHERE reset_token = ? AND reset_token_expiry > NOW() LIMIT 1`,
      [token]
    );

    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid or expired reset token.' });
    }

    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    await db.query(
      `UPDATE students SET password_hash = ?, reset_token = NULL, reset_token_expiry = NULL WHERE id = ?`,
      [passwordHash, rows[0].id]
    );

    res.json({ success: true, message: 'Password reset successful. You can now log in.' });

  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});


// ─── GET /api/auth/verify ────────────────────────────────────
// Validate token (called on page load to check session)
const { verifyToken } = require('../middleware/auth');
router.get('/verify', verifyToken, (req, res) => {
  res.json({ success: true, user: req.user });
});

module.exports = router;