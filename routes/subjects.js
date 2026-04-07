const express = require("express");
const {
  getSubjectsByUser,
  getConceptsBySubject,
  getSubjectByIdForUser,
  insertSubject,
  insertConcept,
  updateSubject,
  deleteSubject,
} = require("../db/database");
// For AI concept generation
const { callExternalAssistant } = require("./assistant");
const { authMiddleware } = require("../middleware/auth");
const {
  isNonEmptyString,
  parsePositiveInt,
  isHexColor,
  badRequest,
} = require("../middleware/validation");

function parseConceptList(text, max = 4) {
  if (!text) return [];
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[\u2022•*-]\s*/g, "")
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, max);
}

function buildFallbackConcepts(subjectName, max = 4) {
  const normalized = subjectName.trim();
  return [
    `Introduction to ${normalized}`,
    `Core principles of ${normalized}`,
    `${normalized} practice and application`,
    `Advanced ${normalized} topics`,
  ].slice(0, max);
}

const router = express.Router();
router.use(authMiddleware);

// GET /api/subjects - list all subjects (with concept counts)
router.get("/", async (req, res) => {
  try {
    const subjects = getSubjectsByUser(req.userId);
    res.json({ subjects });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// GET /api/subjects/:id/concepts
router.get("/:id/concepts", async (req, res) => {
  try {
    const subjectId = parsePositiveInt(req.params.id);
    if (!subjectId) return badRequest(res, "Invalid subject id");

    const subject = getSubjectByIdForUser(subjectId, req.userId);
    if (!subject) return res.status(404).json({ error: "Subject not found or not yours" });

    const concepts = getConceptsBySubject(subjectId);
    res.json({ concepts });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// POST /api/subjects
router.post("/", async (req, res) => {
  try {
    const { name, color = "#E8C547", icon = "</>" } = req.body;
    if (!isNonEmptyString(name, { min: 2, max: 80 })) {
      return badRequest(res, "name is required");
    }
    if (!isHexColor(color)) return badRequest(res, "color must be a valid hex code");
    if (!isNonEmptyString(icon, { min: 1, max: 10 })) return badRequest(res, "icon is required");

    // 1. Create the subject
    const result = insertSubject(req.userId, name.trim(), color, icon.trim());
    const subjectId = result.id;

    // 2. Generate exactly 4 concepts using AI
    let aiConcepts = [];
    try {
      const aiPrompt = `List exactly 4 important topics for the subject \"${name}\". Return only the topic names, no numbering, no explanations, and separate them with commas.`;
      const aiResponse = await callExternalAssistant({ message: aiPrompt });
      aiConcepts = parseConceptList(aiResponse, 4);
    } catch (e) {
      console.error("AI concept generation failed:", e);
    }

    if (aiConcepts.length < 4) {
      aiConcepts = buildFallbackConcepts(name, 4);
    }

    // 3. Insert concepts into DB
    const createdConcepts = [];
    for (const conceptName of aiConcepts) {
      try {
        const concept = insertConcept(subjectId, conceptName);
        createdConcepts.push({ id: concept.id, name: conceptName });
      } catch (e) {
        // skip duplicates or errors
      }
    }

    res.status(201).json({
      subject: { id: subjectId, user_id: req.userId, name: name.trim(), color, icon: icon.trim() },
      concepts: createdConcepts,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// PUT /api/subjects/:id
router.put("/:id", async (req, res) => {
  try {
    const { name, color, icon } = req.body;
    const subjectId = parsePositiveInt(req.params.id);
    if (!subjectId) return badRequest(res, "Invalid subject id");
    if (!isNonEmptyString(name, { min: 2, max: 80 })) return badRequest(res, "name is required");
    if (!isHexColor(color)) return badRequest(res, "color must be a valid hex code");
    if (!isNonEmptyString(icon, { min: 1, max: 10 })) return badRequest(res, "icon is required");

    const rowCount = updateSubject(name.trim(), color, icon.trim(), subjectId, req.userId);
    if (rowCount === 0) {
      return res.status(404).json({ error: "Subject not found or not yours" });
    }
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// DELETE /api/subjects/:id
router.delete("/:id", async (req, res) => {
  try {
    const subjectId = parsePositiveInt(req.params.id);
    if (!subjectId) return badRequest(res, "Invalid subject id");

    const rowCount = deleteSubject(subjectId, req.userId);
    if (rowCount === 0) {
      return res.status(404).json({ error: "Subject not found or not yours" });
    }
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
