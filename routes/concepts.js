const express = require("express");
const {
  insertConcept,
  updateConceptMastery,
  deleteConcept,
  getConceptByIdForUser,
  getSubjectByIdForUser,
  masteryToStatus,
} = require("../db/database");
const { authMiddleware } = require("../middleware/auth");
const {
  isNonEmptyString,
  isIntegerInRange,
  parsePositiveInt,
  badRequest,
} = require("../middleware/validation");

const router = express.Router();
router.use(authMiddleware);

// POST /api/concepts - create concept under a subject
router.post("/", async (req, res) => {
  try {
    const { subject_id, name } = req.body;
    const subjectId = parsePositiveInt(subject_id);
    if (!subjectId || !isNonEmptyString(name, { min: 2, max: 120 })) {
      return badRequest(res, "subject_id and name are required");
    }

    const subject = getSubjectByIdForUser(subjectId, req.userId);
    if (!subject) return res.status(404).json({ error: "Subject not found or not yours" });

    const result = insertConcept(subjectId, name.trim());
    res.status(201).json({
      concept: { id: result.id, subject_id: subjectId, name: name.trim(), mastery: 0, status: "new" },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// PATCH /api/concepts/:id/mastery - update mastery score
router.patch("/:id/mastery", async (req, res) => {
  try {
    const conceptId = parsePositiveInt(req.params.id);
    const { mastery } = req.body;
    if (!conceptId || !isIntegerInRange(mastery, 0, 100)) {
      return badRequest(res, "mastery must be 0-100");
    }

    const concept = getConceptByIdForUser(conceptId, req.userId);
    if (!concept) return res.status(404).json({ error: "Concept not found" });

    const status = masteryToStatus(mastery);
    updateConceptMastery(mastery, status, conceptId);
    res.json({ id: conceptId, mastery, status });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// DELETE /api/concepts/:id
router.delete("/:id", async (req, res) => {
  try {
    const conceptId = parsePositiveInt(req.params.id);
    if (!conceptId) return badRequest(res, "Invalid concept id");

    const rowCount = deleteConcept(conceptId, req.userId);
    if (rowCount === 0) {
      return res.status(404).json({ error: "Concept not found or not yours" });
    }
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
