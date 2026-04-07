const Database = require("better-sqlite3");
const path = require("path");

// Use persistent disk on Render, local db folder otherwise
const dbDir = process.env.NODE_ENV === "production" ? "/var/data" : __dirname;
const dbPath = path.join(dbDir, "apex.db");
const db = new Database(dbPath);

// Enable foreign keys
db.pragma("foreign_keys = ON");

// ─── Schema Init ───────────────────────────────────────────────────────────────

function initDB() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      name            TEXT    NOT NULL,
      email           TEXT    NOT NULL UNIQUE,
      password        TEXT,
      streak          INTEGER DEFAULT 0,
      last_login_date TEXT    DEFAULT NULL,
      profile_pic     TEXT    DEFAULT NULL,
      role            TEXT    DEFAULT 'student',
      created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS subjects (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name       TEXT    NOT NULL,
      color      TEXT    NOT NULL DEFAULT '#E8C547',
      icon       TEXT    NOT NULL DEFAULT '◎',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS concepts (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id  INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      name        TEXT    NOT NULL,
      mastery     INTEGER NOT NULL DEFAULT 0 CHECK(mastery BETWEEN 0 AND 100),
      status      TEXT    NOT NULL DEFAULT 'new'
                          CHECK(status IN ('new','learning','struggling','mastered')),
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS study_sessions (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      concept_id  INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
      duration    INTEGER NOT NULL DEFAULT 0,
      score       INTEGER NOT NULL DEFAULT 0 CHECK(score BETWEEN 0 AND 100),
      notes       TEXT DEFAULT '',
      studied_at  DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  console.log("✅ Database tables ready");
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function masteryToStatus(mastery) {
  if (mastery >= 80) return "mastered";
  if (mastery >= 60) return "learning";
  if (mastery >= 20) return "struggling";
  return "new";
}

function getUserByEmail(email) {
  const stmt = db.prepare("SELECT * FROM users WHERE email = ?");
  return stmt.get(email) || null;
}

function getUserById(id) {
  const stmt = db.prepare(
    "SELECT id, name, email, role, streak, last_login_date, profile_pic, created_at FROM users WHERE id = ?"
  );
  return stmt.get(id) || null;
}

function getAllUsersWithStats() {
  const stmt = db.prepare(`
    SELECT
       u.id,
       u.name,
       u.email,
       u.role,
       u.streak,
       u.created_at,
       COUNT(DISTINCT s.id)  AS subject_count,
       COUNT(DISTINCT c.id)  AS concept_count,
       COUNT(DISTINCT ss.id) AS session_count,
       COALESCE(SUM(ss.duration), 0) AS total_minutes
     FROM users u
     LEFT JOIN subjects s ON s.user_id = u.id
     LEFT JOIN concepts c ON c.subject_id = s.id
     LEFT JOIN study_sessions ss ON ss.user_id = u.id
     GROUP BY u.id
     ORDER BY u.created_at DESC
  `);
  return stmt.all();
}

function updateProfilePic(userId, profilePic) {
  const stmt = db.prepare("UPDATE users SET profile_pic = ? WHERE id = ?");
  stmt.run(profilePic, userId);
}

function insertUser(name, email, password) {
  const stmt = db.prepare("INSERT INTO users (name, email, password) VALUES (?, ?, ?)");
  const result = stmt.run(name, email, password);
  return { id: result.lastInsertRowid };
}

function upsertUser(name, email, password, role) {
  const stmt = db.prepare("INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)");
  const result = stmt.run(name, email, password, role);
  return { id: result.lastInsertRowid };
}

function upsertGoogleUser(name, email, profilePic) {
  const existing = getUserByEmail(email);
  if (existing) {
    const stmt = db.prepare(
      "UPDATE users SET name = ?, profile_pic = COALESCE(?, profile_pic) WHERE id = ?"
    );
    stmt.run(name, profilePic, existing.id);
    return existing;
  }
  const stmt = db.prepare("INSERT INTO users (name, email, profile_pic) VALUES (?, ?, ?)");
  const result = stmt.run(name, email, profilePic);
  return { id: result.lastInsertRowid };
}

function updateStreak(streak, lastLoginDate, id) {
  const stmt = db.prepare("UPDATE users SET streak = ?, last_login_date = ? WHERE id = ?");
  stmt.run(streak, lastLoginDate, id);
}

function getSubjectsByUser(userId) {
  const stmt = db.prepare(`
    SELECT s.*,
            COUNT(c.id) AS concept_count,
            COALESCE(ROUND(AVG(c.mastery)), 0) AS avg_mastery
     FROM subjects s
     LEFT JOIN concepts c ON c.subject_id = s.id
     WHERE s.user_id = ?
     GROUP BY s.id
     ORDER BY s.created_at ASC
  `);
  return stmt.all(userId);
}

function getConceptsBySubject(subjectId) {
  const stmt = db.prepare(`
    SELECT c.*,
            COUNT(ss.id) AS session_count,
            MAX(ss.studied_at) AS last_studied
     FROM concepts c
     LEFT JOIN study_sessions ss ON ss.concept_id = c.id
     WHERE c.subject_id = ?
     GROUP BY c.id
     ORDER BY c.created_at ASC
  `);
  return stmt.all(subjectId);
}

function getConceptById(id) {
  const stmt = db.prepare("SELECT * FROM concepts WHERE id = ?");
  return stmt.get(id) || null;
}

function getSubjectByIdForUser(subjectId, userId) {
  const stmt = db.prepare("SELECT * FROM subjects WHERE id = ? AND user_id = ?");
  return stmt.get(subjectId, userId) || null;
}

function getConceptByIdForUser(conceptId, userId) {
  const stmt = db.prepare(`
    SELECT c.*
     FROM concepts c
     JOIN subjects s ON s.id = c.subject_id
     WHERE c.id = ? AND s.user_id = ?
  `);
  return stmt.get(conceptId, userId) || null;
}

function getSessionsByUser(userId) {
  const stmt = db.prepare(`
    SELECT ss.*, c.name AS concept_name, s.name AS subject_name
     FROM study_sessions ss
     JOIN concepts c ON c.id = ss.concept_id
     JOIN subjects s ON s.id = c.subject_id
     WHERE ss.user_id = ?
     ORDER BY ss.studied_at DESC
     LIMIT 50
  `);
  return stmt.all(userId);
}

function getWeeklyActivity(userId) {
  const stmt = db.prepare(`
    SELECT DATE(studied_at) AS day,
            ROUND(AVG(score)) AS avg_score,
            COUNT(*) AS session_count,
            SUM(duration) AS total_minutes
     FROM study_sessions
     WHERE user_id = ?
       AND studied_at >= datetime('now', '-6 days')
     GROUP BY DATE(studied_at)
     ORDER BY day ASC
  `);
  return stmt.all(userId);
}

function getStats(userId) {
  const stmt = db.prepare(`
    SELECT COUNT(DISTINCT ss.id)                         AS total_sessions,
            COALESCE(SUM(ss.duration), 0)                AS total_minutes,
            COALESCE(ROUND(AVG(ss.score)), 0)            AS avg_score,
            COUNT(DISTINCT ss.concept_id)                 AS concepts_practiced
     FROM study_sessions ss
     WHERE ss.user_id = ?
  `);
  return stmt.get(userId);
}

function insertSubject(userId, name, color, icon) {
  const stmt = db.prepare(
    "INSERT INTO subjects (user_id, name, color, icon) VALUES (?, ?, ?, ?)"
  );
  const result = stmt.run(userId, name, color, icon);
  return { id: result.lastInsertRowid };
}

function insertConcept(subjectId, name) {
  const stmt = db.prepare("INSERT INTO concepts (subject_id, name) VALUES (?, ?)");
  const result = stmt.run(subjectId, name);
  return { id: result.lastInsertRowid };
}

function insertSession(userId, conceptId, duration, score, notes) {
  const stmt = db.prepare(
    "INSERT INTO study_sessions (user_id, concept_id, duration, score, notes) VALUES (?, ?, ?, ?, ?)"
  );
  const result = stmt.run(userId, conceptId, duration, score, notes);
  return { id: result.lastInsertRowid };
}

function updateConceptMastery(mastery, status, id) {
  const stmt = db.prepare("UPDATE concepts SET mastery = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
  stmt.run(mastery, status, id);
}

function updateSubject(name, color, icon, id, userId) {
  const stmt = db.prepare(
    "UPDATE subjects SET name = ?, color = ?, icon = ? WHERE id = ? AND user_id = ?"
  );
  const result = stmt.run(name, color, icon, id, userId);
  return result.changes;
}

function deleteConcept(id, userId) {
  const stmt = db.prepare(`
    DELETE FROM concepts WHERE id = ?
     AND subject_id IN (SELECT id FROM subjects WHERE user_id = ?)
  `);
  const result = stmt.run(id, userId);
  return result.changes;
}

function deleteSubject(id, userId) {
  const stmt = db.prepare("DELETE FROM subjects WHERE id = ? AND user_id = ?");
  const result = stmt.run(id, userId);
  return result.changes;
}

function getAllSubjects() {
  const stmt = db.prepare(`
    SELECT s.id, s.name, s.color, s.icon, s.created_at,
            u.id AS user_id, u.name AS user_name, u.email AS user_email,
            COUNT(c.id) AS concept_count,
            COALESCE(ROUND(AVG(c.mastery)), 0) AS avg_mastery
     FROM subjects s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN concepts c ON c.subject_id = s.id
     GROUP BY s.id, u.id
     ORDER BY s.created_at DESC
  `);
  return stmt.all();
}

function getAllConcepts() {
  const stmt = db.prepare(`
    SELECT c.id, c.name, c.mastery, c.status, c.created_at, c.updated_at,
            s.id AS subject_id, s.name AS subject_name,
            u.id AS user_id, u.name AS user_name,
            COUNT(ss.id) AS session_count
     FROM concepts c
     JOIN subjects s ON s.id = c.subject_id
     JOIN users u ON u.id = s.user_id
     LEFT JOIN study_sessions ss ON ss.concept_id = c.id
     GROUP BY c.id, s.id, u.id
     ORDER BY c.created_at DESC
  `);
  return stmt.all();
}

function getAllSessions() {
  const stmt = db.prepare(`
    SELECT ss.id, ss.duration, ss.score, ss.notes, ss.studied_at,
            u.id AS user_id, u.name AS user_name,
            c.id AS concept_id, c.name AS concept_name,
            s.id AS subject_id, s.name AS subject_name
     FROM study_sessions ss
     JOIN users u ON u.id = ss.user_id
     JOIN concepts c ON c.id = ss.concept_id
     JOIN subjects s ON s.id = c.subject_id
     ORDER BY ss.studied_at DESC
     LIMIT 200
  `);
  return stmt.all();
}

module.exports = {
  db,
  initDB,
  masteryToStatus,
  getUserByEmail,
  getUserById,
  getAllUsersWithStats,
  insertUser,
  upsertUser,
  upsertGoogleUser,
  updateStreak,
  updateProfilePic,
  getSubjectsByUser,
  getSubjectByIdForUser,
  getConceptsBySubject,
  getConceptById,
  getConceptByIdForUser,
  getSessionsByUser,
  getWeeklyActivity,
  getStats,
  insertSubject,
  insertConcept,
  insertSession,
  updateConceptMastery,
  updateSubject,
  deleteConcept,
  deleteSubject,
  getAllSubjects,
  getAllConcepts,
  getAllSessions,
};
