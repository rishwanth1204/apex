const express = require("express");
const router = express.Router();
const db = require("../db/database");
const { requireAuth } = require("../middleware/auth");
const {
    isNonEmptyString,
    isOptionalString,
    parsePositiveInt,
    badRequest,
} = require("../middleware/validation");

// GET /api/tasks -> Get tasks for the current user (plus global tasks)
router.get("/", requireAuth, async (req, res) => {
    try {
        const tasks = await db.getTasks(req.user.id);
        res.json({ tasks });
    } catch (err) {
        console.error("GET /tasks error:", err);
        res.status(500).json({ error: "Failed to fetch tasks" });
    }
});

// GET /api/tasks/all -> Get all tasks (Staff only)
router.get("/all", requireAuth, async (req, res) => {
    try {
        if (req.user.role !== "staff") {
            return res.status(403).json({ error: "Forbidden: Staff access only" });
        }
        const tasks = await db.getAllTasks();
        res.json({ tasks });
    } catch (err) {
        console.error("GET /tasks/all error:", err);
        res.status(500).json({ error: "Failed to fetch all tasks" });
    }
});

// POST /api/tasks -> Create a new task (Staff only)
router.post("/", requireAuth, async (req, res) => {
    try {
        if (req.user.role !== "staff") {
            return res.status(403).json({ error: "Forbidden: Staff access only" });
        }
        const { title, description, assignedTo } = req.body;
        if (!isNonEmptyString(title, { min: 2, max: 120 })) {
            return badRequest(res, "Task title is required");
        }
        if (!isOptionalString(description, { max: 1000 })) {
            return badRequest(res, "Task description is too long");
        }

        const assignedToId = assignedTo === null || assignedTo === undefined || assignedTo === ""
            ? null
            : parsePositiveInt(assignedTo);
        if (assignedTo !== null && assignedTo !== undefined && assignedTo !== "" && !assignedToId) {
            return badRequest(res, "assignedTo must be a positive integer or null");
        }

        const task = await db.insertTask(title.trim(), description || "", assignedToId);
        res.status(201).json({ task });
    } catch (err) {
        console.error("POST /tasks error:", err);
        res.status(500).json({ error: "Failed to create task" });
    }
});

// PUT /api/tasks/:id/complete -> Mark task as completed (Student or Staff)
router.put("/:id/complete", requireAuth, async (req, res) => {
    try {
        const taskId = parsePositiveInt(req.params.id);
        if (!taskId) return badRequest(res, "Invalid task id");

        const count = await db.updateTaskStatus(taskId, "completed");
        if (count === 0) return res.status(404).json({ error: "Task not found" });
        res.json({ success: true, message: "Task marked as completed" });
    } catch (err) {
        console.error("PUT /tasks/:id/complete error:", err);
        res.status(500).json({ error: "Failed to update task status" });
    }
});

// DELETE /api/tasks/:id -> Delete a task (Staff only)
router.delete("/:id", requireAuth, async (req, res) => {
    try {
        if (req.user.role !== "staff") {
            return res.status(403).json({ error: "Forbidden: Staff access only" });
        }
        const taskId = parsePositiveInt(req.params.id);
        if (!taskId) return badRequest(res, "Invalid task id");

        const count = await db.deleteTask(taskId);
        if (count === 0) return res.status(404).json({ error: "Task not found" });
        res.json({ success: true, message: "Task deleted" });
    } catch (err) {
        console.error("DELETE /tasks/:id error:", err);
        res.status(500).json({ error: "Failed to delete task" });
    }
});

module.exports = router;
