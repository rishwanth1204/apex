const express = require("express");
const {
  insertSession,
  getSessionsByUser,
  getWeeklyActivity,
  getConceptByIdForUser,
  updateConceptMastery,
  masteryToStatus,
  getStats,
} = require("../db/database");
const { authMiddleware } = require("../middleware/auth");
const {
  isIntegerInRange,
  isOptionalString,
  parsePositiveInt,
  badRequest,
} = require("../middleware/validation");

const router = express.Router();
router.use(authMiddleware);

// GET /api/sessions - recent sessions
router.get("/", async (req, res) => {
  try {
    const sessions = getSessionsByUser(req.userId);
    res.json({ sessions });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// GET /api/sessions/weekly - activity for past 7 days
router.get("/weekly", async (req, res) => {
  try {
    const data = getWeeklyActivity(req.userId);
    res.json({ weekly: data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// GET /api/sessions/stats - overall stats
router.get("/stats", async (req, res) => {
  try {
    const stats = getStats(req.userId);
    res.json({ stats });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// POST /api/sessions - log a study session
router.post("/", async (req, res) => {
  try {
    const { concept_id, duration = 30, score, notes = "" } = req.body;
    const conceptId = parsePositiveInt(concept_id);
    if (!conceptId) return badRequest(res, "concept_id is required");
    if (!isIntegerInRange(score, 0, 100)) return badRequest(res, "score must be 0-100");
    if (!isIntegerInRange(duration, 1, 480)) return badRequest(res, "duration must be 1-480");
    if (!isOptionalString(notes, { max: 1000 })) return badRequest(res, "notes is too long");

    const concept = getConceptByIdForUser(conceptId, req.userId);
    if (!concept) return res.status(404).json({ error: "Concept not found" });

    // Weighted rolling average: new mastery = 70% old + 30% new score
    const newMastery = Math.round(concept.mastery * 0.7 + score * 0.3);
    const newStatus = masteryToStatus(newMastery);

    const session = insertSession(req.userId, conceptId, duration, score, notes);
    updateConceptMastery(newMastery, newStatus, conceptId);

    res.status(201).json({
      session: { id: session.id, concept_id: conceptId, duration, score, notes },
      concept: { id: conceptId, mastery: newMastery, status: newStatus },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
