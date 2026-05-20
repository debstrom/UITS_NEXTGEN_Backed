// ============================================================
//  routes/student.js  —  Student Dashboard APIs
//  All routes require verifyToken middleware (set in server.js)
// ============================================================

const express = require('express');
const db      = require('../config/db');
const { requireRole } = require('../middleware/auth');
const router  = express.Router();

// Ensure only students (or admins) access these routes
router.use(requireRole('student', 'admin'));


// ─── GET /api/student/profile ────────────────────────────────
router.get('/profile', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT id, first_name, last_name, email, student_id, department,
              phone, address, date_of_birth, profile_picture, status, created_at
       FROM students WHERE id = ?`,
      [req.user.id]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('Profile fetch error:', err);
    res.status(500).json({ success: false, message: 'Error fetching profile.' });
  }
});


// ─── PUT /api/student/profile ────────────────────────────────
// Body: { phone, address, date_of_birth }
router.put('/profile', async (req, res) => {
  const { phone, address, date_of_birth } = req.body;

  try {
    await db.query(
      `UPDATE students SET phone = ?, address = ?, date_of_birth = ? WHERE id = ?`,
      [phone, address, date_of_birth, req.user.id]
    );

    res.json({ success: true, message: 'Profile updated successfully.' });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ success: false, message: 'Error updating profile.' });
  }
});


// ─── GET /api/student/attendance ─────────────────────────────
// Query: ?semester=Spring2025&course_id=optional
router.get('/attendance', async (req, res) => {
  const { semester, course_id } = req.query;

  try {
    let query = `
      SELECT
        a.id,
        c.course_code,
        c.course_name,
        a.date,
        a.status,
        a.remarks,
        t.first_name AS teacher_first_name,
        t.last_name  AS teacher_last_name
      FROM attendance a
      JOIN courses c ON a.course_id = c.id
      JOIN teachers t ON c.teacher_id = t.id
      WHERE a.student_id = ?
    `;
    const params = [req.user.id];

    if (semester) {
      query += ` AND a.semester = ?`;
      params.push(semester);
    }
    if (course_id) {
      query += ` AND a.course_id = ?`;
      params.push(course_id);
    }

    query += ` ORDER BY a.date DESC`;

    const [rows] = await db.query(query, params);

    // Calculate summary per course
    const summary = {};
    rows.forEach(row => {
      if (!summary[row.course_code]) {
        summary[row.course_code] = { total: 0, present: 0, absent: 0, late: 0, course_name: row.course_name };
      }
      summary[row.course_code].total++;
      summary[row.course_code][row.status]++;
    });

    res.json({ success: true, data: rows, summary });
  } catch (err) {
    console.error('Attendance fetch error:', err);
    res.status(500).json({ success: false, message: 'Error fetching attendance.' });
  }
});


// ─── GET /api/student/results ────────────────────────────────
// Query: ?semester=Spring2025
router.get('/results', async (req, res) => {
  const { semester } = req.query;

  try {
    let query = `
      SELECT
        r.id,
        c.course_code,
        c.course_name,
        c.credit_hours,
        r.semester,
        r.midterm_marks,
        r.final_marks,
        r.assignment_marks,
        r.total_marks,
        r.grade,
        r.grade_point,
        r.remarks
      FROM results r
      JOIN courses c ON r.course_id = c.id
      WHERE r.student_id = ?
    `;
    const params = [req.user.id];

    if (semester) {
      query += ` AND r.semester = ?`;
      params.push(semester);
    }

    query += ` ORDER BY r.semester DESC, c.course_code ASC`;

    const [rows] = await db.query(query, params);

    // Calculate CGPA
    let totalCredits = 0, totalPoints = 0;
    rows.forEach(r => {
      if (r.grade_point !== null) {
        totalCredits += r.credit_hours;
        totalPoints  += r.grade_point * r.credit_hours;
      }
    });
    const cgpa = totalCredits > 0 ? (totalPoints / totalCredits).toFixed(2) : null;

    res.json({ success: true, data: rows, cgpa });
  } catch (err) {
    console.error('Results fetch error:', err);
    res.status(500).json({ success: false, message: 'Error fetching results.' });
  }
});


// ─── GET /api/student/schedule ───────────────────────────────
// Returns current semester timetable
router.get('/schedule', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
         s.id,
         c.course_code,
         c.course_name,
         s.day_of_week,
         s.start_time,
         s.end_time,
         s.room_number,
         s.building,
         t.first_name AS teacher_first_name,
         t.last_name  AS teacher_last_name
       FROM schedules s
       JOIN enrollments e ON e.course_id = s.course_id
       JOIN courses c     ON s.course_id = c.id
       JOIN teachers t    ON c.teacher_id = t.id
       WHERE e.student_id = ? AND e.semester = (
         SELECT MAX(semester) FROM enrollments WHERE student_id = ?
       )
       ORDER BY FIELD(s.day_of_week,'Saturday','Sunday','Monday','Tuesday','Wednesday','Thursday'), s.start_time`,
      [req.user.id, req.user.id]
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Schedule fetch error:', err);
    res.status(500).json({ success: false, message: 'Error fetching schedule.' });
  }
});


// ─── GET /api/student/enrolled-courses ───────────────────────
router.get('/enrolled-courses', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT
         c.id,
         c.course_code,
         c.course_name,
         c.credit_hours,
         c.description,
         e.semester,
         e.enrolled_at,
         t.first_name AS teacher_first_name,
         t.last_name  AS teacher_last_name
       FROM enrollments e
       JOIN courses c  ON e.course_id = c.id
       JOIN teachers t ON c.teacher_id = t.id
       WHERE e.student_id = ?
       ORDER BY e.semester DESC`,
      [req.user.id]
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Enrolled courses error:', err);
    res.status(500).json({ success: false, message: 'Error fetching courses.' });
  }
});

module.exports = router;