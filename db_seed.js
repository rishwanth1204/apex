require("dotenv").config();
const bcrypt = require("bcrypt");
const { initDB, upsertUser } = require("./db/database");

(async () => {
  try {
    await initDB();
    const hash = await bcrypt.hash("password123", 10);
    await upsertUser("Staff User", "staff@example.com", hash, "staff");
    console.log("✅ Staff user created/updated successfully");
  } catch (err) {
    console.error("❌ Error creating staff user:", err);
  } finally {
    process.exit(0);
  }
})();

