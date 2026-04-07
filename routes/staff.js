const express = require("express");
const router = express.Router();
const { getAllUsersWithStats, getAllSubjects, getAllConcepts, getAllSessions } = require("../db/database");
const { requireAuth } = require("../middleware/auth");

function staffOnly(req, res) {
    if (req.user.role !== "staff") {
        res.status(403).json({ error: "Forbidden: Staff access only" });
        return false;
    }
    return true;
}

// GET /api/staff/users
router.get("/users", requireAuth, async (req, res) => {
    try {
        if (!staffOnly(req, res)) return;
        const users = await getAllUsersWithStats();
        res.json({ users });
    } catch (err) {
        console.error("GET /staff/users error:", err);
        res.status(500).json({ error: "Failed to fetch users" });
    }
});

// GET /api/staff/subjects
router.get("/subjects", requireAuth, async (req, res) => {
    try {
        if (!staffOnly(req, res)) return;
        const subjects = await getAllSubjects();
        res.json({ subjects });
    } catch (err) {
        console.error("GET /staff/subjects error:", err);
        res.status(500).json({ error: "Failed to fetch subjects" });
    }
});

// GET /api/staff/concepts
router.get("/concepts", requireAuth, async (req, res) => {
    try {
        if (!staffOnly(req, res)) return;
        const concepts = await getAllConcepts();
        res.json({ concepts });
    } catch (err) {
        console.error("GET /staff/concepts error:", err);
        res.status(500).json({ error: "Failed to fetch concepts" });
    }
});

// GET /api/staff/sessions
router.get("/sessions", requireAuth, async (req, res) => {
    try {
        if (!staffOnly(req, res)) return;
        const sessions = await getAllSessions();
        res.json({ sessions });
    } catch (err) {
        console.error("GET /staff/sessions error:", err);
        res.status(500).json({ error: "Failed to fetch sessions" });
    }
});

module.exports = router;
