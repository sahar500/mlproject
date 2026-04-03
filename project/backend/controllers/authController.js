const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../config/db");

function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET not set");

  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role || "user",
  };

  return jwt.sign(payload, secret, { expiresIn: "2h" });
}

function normalizeEmail(email) {
  return String(email || "")
    .trim()
    .toLowerCase();
}

function isBadFieldError(err) {
  // MySQL error code when selecting a non-existent column.
  return err && (err.code === "ER_BAD_FIELD_ERROR" || err.errno === 1054);
}

function selectUserByEmail(email, cb) {
  const withRole =
    "SELECT id, name, email, password_hash, age, gender, role FROM users WHERE email = ? LIMIT 1";
  const withoutRole =
    "SELECT id, name, email, password_hash, age, gender FROM users WHERE email = ? LIMIT 1";

  db.query(withRole, [email], (err, rows) => {
    if (err && isBadFieldError(err)) {
      return db.query(withoutRole, [email], cb);
    }
    return cb(err, rows);
  });
}

function selectUserById(id, cb) {
  const withRole =
    "SELECT id, name, email, age, gender, role, created_at FROM users WHERE id = ? LIMIT 1";
  const withoutRole =
    "SELECT id, name, email, age, gender, created_at FROM users WHERE id = ? LIMIT 1";

  db.query(withRole, [id], (err, rows) => {
    if (err && isBadFieldError(err)) {
      return db.query(withoutRole, [id], cb);
    }
    return cb(err, rows);
  });
}

exports.register = (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");
  const age = req.body.age ?? null;
  const gender = req.body.gender ?? null;

  if (!name) return res.status(400).json({ message: "Name is required" });
  if (!email) return res.status(400).json({ message: "Email is required" });
  if (!password || password.length < 8) {
    return res.status(400).json({ message: "Password must be at least 8 characters" });
  }

  db.query("SELECT id FROM users WHERE email = ? LIMIT 1", [email], async (err, rows) => {
    if (err) return res.status(500).json({ message: "Database error" });
    if (rows && rows.length > 0) return res.status(409).json({ message: "Email already registered" });

    try {
      const passwordHash = await bcrypt.hash(password, 10);

      const sql = `
        INSERT INTO users (name, email, password_hash, age, gender)
        VALUES (?, ?, ?, ?, ?)
      `;

      db.query(sql, [name, email, passwordHash, age, gender], (insertErr, result) => {
        if (insertErr) return res.status(500).json({ message: "Database error" });

        const user = {
          id: result.insertId,
          name,
          email,
          age,
          gender,
          role: "user",
        };

        let token;
        try {
          token = signToken(user);
        } catch (e) {
          return res.status(500).json({ message: e.message || "Token error" });
        }

        return res.status(201).json({ token, user });
      });
    } catch {
      return res.status(500).json({ message: "Hashing error" });
    }
  });
};

exports.login = (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");

  if (!email) return res.status(400).json({ message: "Email is required" });
  if (!password) return res.status(400).json({ message: "Password is required" });

  selectUserByEmail(email, async (err, rows) => {
    if (err) return res.status(500).json({ message: "Database error" });
    const userRow = rows && rows[0];
    if (!userRow) return res.status(401).json({ message: "Invalid email or password" });

    try {
      const ok = await bcrypt.compare(password, userRow.password_hash);
      if (!ok) return res.status(401).json({ message: "Invalid email or password" });

      const user = {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        age: userRow.age,
        gender: userRow.gender,
        role: userRow.role || "user",
      };

      let token;
      try {
        token = signToken(user);
      } catch (e) {
        return res.status(500).json({ message: e.message || "Token error" });
      }

      return res.json({ token, user });
    } catch {
      return res.status(500).json({ message: "Auth error" });
    }
  });
};

exports.me = (req, res) => {
  const userId = req.user?.sub;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  selectUserById(userId, (err, rows) => {
    if (err) return res.status(500).json({ message: "Database error" });
    const user = rows && rows[0];
    if (!user) return res.status(404).json({ message: "User not found" });
    if (!user.role) user.role = "user";
    return res.json({ user });
  });
};
