const jwt = require("jsonwebtoken");
const JWT_SECRET = process.env.JWT_SECRET || "apex_secret_change_in_production";

async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "No token provided" });
  }
  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.id;
    // For role-based checks, we also need to fetch the user or populate req.user.
    // The easiest is just to query the DB or attach it here.
    const { getUserById } = require("../db/database");
    const user = await getUserById(decoded.id);
    if (!user) return res.status(401).json({ error: "User not found" });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
}

// We also need to export requireAuth for routes that expect req.user
module.exports = { authMiddleware, requireAuth: authMiddleware, signToken };
