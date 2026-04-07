require("dotenv").config();

const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");

const { initDB, getUserByEmail, upsertUser } = require("./db/database");
const { securityHeaders } = require("./middleware/securityHeaders");
const authRoutes = require("./routes/auth");
const subjectRoutes = require("./routes/subjects");
const conceptRoutes = require("./routes/concepts");
const sessionRoutes = require("./routes/sessions");
const taskRoutes = require("./routes/tasks");
const staffRoutes = require("./routes/staff");
const assistantRoutes = require("./routes/assistant");

const app = express();
const PORT = process.env.PORT || 4000;
app.disable("x-powered-by");

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.FRONTEND_URL || "*",
  credentials: true,
}));
app.use(securityHeaders);
app.use(express.json());

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/concepts", conceptRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/assistant", assistantRoutes);

// Health check
app.get("/api/health", (_, res) => res.json({ status: "ok", ts: new Date().toISOString() }));

// 404 fallback
app.use((req, res) => res.status(404).json({ error: "Not found" }));

// Global error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

// ─── Start ────────────────────────────────────────────────────────────────────
(async () => {
  try {
    initDB();
    
    // Auto-seed default user on first run
    const defaultUser = getUserByEmail("staff@example.com");
    if (!defaultUser) {
      const hashedPassword = await bcrypt.hash("password123", 10);
      upsertUser("Staff User", "staff@example.com", hashedPassword, "staff");
      console.log("✅ Default staff user created");
    }
    
    app.listen(PORT, () => {
      console.log(`\n🚀 APEX Tracker API running at http://localhost:${PORT}`);
      console.log(`   Health: http://localhost:${PORT}/api/health\n`);
    });
  } catch (err) {
    console.error("❌ Failed to initialize database:", err);
    process.exit(1);
  }
})();
