require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");

const app = express();
const port = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "http://localhost:5500,http://127.0.0.1:5500,https://yamsew.github.io")
  .split(",").map((origin) => origin.trim()).filter(Boolean);

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET must be set to a random value of at least 32 characters.");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS"));
  },
  credentials: true
}));
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false }));

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected", mode: "demo" });
  } catch (_error) {
    res.status(503).json({ status: "degraded", database: "unavailable" });
  }
});

// Only fictitious demonstration records are stored in PostgreSQL.
app.get("/api/demo/results/:studentId", async (req, res) => {
  const studentId = String(req.params.studentId || "").trim().toUpperCase();
  if (!/^[A-Z0-9-]{3,30}$/.test(studentId)) {
    return res.status(400).json({ message: "Invalid demo student ID." });
  }
  try {
    const result = await pool.query(
      "SELECT student_code, display_name, grade, total_percent FROM demo_records WHERE student_code = $1",
      [studentId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Demo student record not found." });
    }
    const record = result.rows[0];
    return res.json({
      demo: true,
      student: { id: record.student_code, name: record.display_name, grade: record.grade },
      result: {
        total: Number(record.total_percent),
        unit: "percent",
        status: Number(record.total_percent) >= 50 ? "Pass" : "Needs review",
        remark: "Demonstration record only"
      }
    });
  } catch (_error) {
    return res.status(503).json({ message: "Demo results are temporarily unavailable." });
  }
});

function requireAdmin(req, res, next) {
  const token = req.cookies?.admin_token || req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ message: "Admin sign-in required." });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.role !== "admin") return res.status(403).json({ message: "Access denied." });
    req.admin = payload;
    return next();
  } catch (_error) {
    return res.status(401).json({ message: "Session expired. Please sign in again." });
  }
}

// Admin credentials are supplied only through Render environment variables.
app.post("/api/admin/login", rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: "draft-7", legacyHeaders: false }), async (req, res) => {
  const username = String(req.body?.username || "");
  const password = String(req.body?.password || "");
  const expectedUsername = process.env.ADMIN_USERNAME || "";
  const passwordHash = process.env.ADMIN_PASSWORD_HASH || "";
  if (!expectedUsername || !passwordHash) {
    return res.status(503).json({ message: "Admin login is not configured yet." });
  }
  const validPassword = await bcrypt.compare(password, passwordHash).catch(() => false);
  if (username !== expectedUsername || !validPassword) {
    return res.status(401).json({ message: "Invalid username or password." });
  }
  const token = jwt.sign({ role: "admin", sub: username }, process.env.JWT_SECRET, { expiresIn: "2h" });
  res.cookie("admin_token", token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "strict",
    maxAge: 2 * 60 * 60 * 1000,
    path: "/"
  });
  return res.json({ message: "Admin signed in.", expiresIn: "2h" });
});

app.post("/api/admin/logout", (_req, res) => {
  res.clearCookie("admin_token", { httpOnly: true, secure: isProduction, sameSite: isProduction ? "none" : "strict", path: "/" });
  res.json({ message: "Signed out." });
});

app.get("/api/admin/overview", requireAdmin, async (_req, res) => {
  try {
    const result = await pool.query("SELECT COUNT(*)::int AS demo_records FROM demo_records");
    res.json({ mode: "demo", demoRecords: result.rows[0].demo_records, notice: "No real student information is stored." });
  } catch (_error) {
    res.status(503).json({ message: "Database is not initialized. See README setup instructions." });
  }
});

// Public registration is deliberately disabled until school authorization and privacy
// arrangements are confirmed. This prevents the demo site collecting real student data.
app.post("/api/registrations", (_req, res) => {
  res.status(403).json({ message: "Online registration is disabled in demo mode." });
});

app.use((err, _req, res, _next) => {
  if (err.message === "Origin is not allowed by CORS") return res.status(403).json({ message: "Request origin is not allowed." });
  console.error(err);
  return res.status(500).json({ message: "Unexpected server error." });
});

async function start() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS demo_records (
      id SERIAL PRIMARY KEY,
      student_code VARCHAR(30) UNIQUE NOT NULL,
      display_name VARCHAR(80) NOT NULL,
      grade VARCHAR(20) NOT NULL,
      total_percent NUMERIC(5,2) NOT NULL CHECK (total_percent >= 0 AND total_percent <= 100),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    `INSERT INTO demo_records (student_code, display_name, grade, total_percent)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (student_code) DO NOTHING`,
    ["AGSS-101", "Demo Student", "Grade 10", 88]
  );
  app.listen(port, () => console.log(`Agew Gimjabet demo API listening on port ${port}`));
}

start().catch((error) => {
  console.error("Could not start API:", error.message);
  process.exit(1);
});
