const db = require("../config/db");
const bcrypt = require("bcryptjs");

function queryAsync(sql, values = []) {
  return new Promise((resolve, reject) => {
    db.query(sql, values, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }

      resolve(rows);
    });
  });
}

exports.createUser = (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const age = req.body.age ?? null;
  const gender = req.body.gender ?? null;

  if (!name) return res.status(400).json({ message: "Name is required" });
  if (!email) return res.status(400).json({ message: "Email is required" });
  if (!password || password.length < 8) {
    return res.status(400).json({ message: "Password must be at least 8 characters" });
  }

  db.query("SELECT id FROM users WHERE email = ? LIMIT 1", [email], async (checkErr, rows) => {
    if (checkErr) return res.status(500).json({ message: "Database error" });
    if (rows && rows.length > 0) return res.status(409).json({ message: "Email already exists" });

    try {
      const passwordHash = await bcrypt.hash(password, 10);
      const sql = `
        INSERT INTO users (name, email, password_hash, age, gender)
        VALUES (?, ?, ?, ?, ?)
      `;

      db.query(sql, [name, email, passwordHash, age, gender], (err, result) => {
        if (err) return res.status(500).json({ message: "Database error" });

        res.status(201).json({
          message: "User created",
          userId: result.insertId,
        });
      });
    } catch {
      return res.status(500).json({ message: "Hashing error" });
    }
  });
};

exports.getUsers = (req, res) => {
  db.query(
    "SELECT id, name, email, age, gender, created_at FROM users ORDER BY id DESC",
    (err, results) => {
      if (err) return res.status(500).json({ message: "Database error" });
      res.json(results);
    }
  );
};

exports.getDashboardSummary = async (req, res) => {
  const userId = req.user?.sub;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const [
      userRows,
      stressRows,
      sentimentRows,
      voiceRows,
      weeklyStressRows,
      todayStressAggregateRows,
      todayVoiceAggregateRows
    ] = await Promise.all([
      queryAsync("SELECT id, name, email FROM users WHERE id = ? LIMIT 1", [userId]),
      queryAsync(
        `SELECT stress_level, created_at
         FROM stress_predictions
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 20`,
        [userId]
      ),
      queryAsync(
        `SELECT predicted_sentiment, confidence_score, created_at
         FROM sentiment_entries
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 20`,
        [userId]
      ),
      queryAsync(
        `SELECT predicted_label, predicted_score, created_at
         FROM voice_recordings
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 20`,
        [userId]
      ),
      queryAsync(
        `SELECT DATE(created_at) AS day, ROUND(AVG(stress_level)) AS avg_stress
         FROM stress_predictions
         WHERE user_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
         GROUP BY DATE(created_at)
         ORDER BY day ASC`,
        [userId]
      ),
      queryAsync(
        `SELECT AVG(stress_level) AS avg_stress, COUNT(*) AS count_stress
         FROM stress_predictions
         WHERE user_id = ? AND DATE(created_at) = CURDATE()`,
        [userId]
      ),
      queryAsync(
        `SELECT AVG(predicted_score) AS avg_voice, COUNT(predicted_score) AS count_voice
         FROM voice_recordings
         WHERE user_id = ?
           AND DATE(created_at) = CURDATE()
           AND predicted_score IS NOT NULL`,
        [userId]
      )
    ]);

    const user = userRows[0] || null;
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const latestStress = stressRows[0] || null;
    const latestVoice = voiceRows[0] || null;
    const latestSentiment = sentimentRows[0] || null;

    const todayStressAggregate = todayStressAggregateRows[0] || {};
    const todayVoiceAggregate = todayVoiceAggregateRows[0] || {};

    const stressCount = Number(todayStressAggregate.count_stress) || 0;
    const voiceCount = Number(todayVoiceAggregate.count_voice) || 0;
    const stressAvg = Number(todayStressAggregate.avg_stress);
    const voiceAvg = Number(todayVoiceAggregate.avg_voice);

    const weightedNumerator =
      (stressCount > 0 && Number.isFinite(stressAvg) ? stressAvg * stressCount : 0) +
      (voiceCount > 0 && Number.isFinite(voiceAvg) ? voiceAvg * voiceCount : 0);
    const weightedDenominator = stressCount + voiceCount;

    const currentStress =
      weightedDenominator > 0
        ? Math.round(weightedNumerator / weightedDenominator)
        : null;

    const todayCounts = {
      stress: stressRows.filter((row) => new Date(row.created_at).toDateString() === new Date().toDateString()).length,
      sentiment: sentimentRows.filter((row) => new Date(row.created_at).toDateString() === new Date().toDateString()).length,
      voice: voiceRows.filter((row) => new Date(row.created_at).toDateString() === new Date().toDateString()).length
    };

    const weeklyTrend = weeklyStressRows.map((row) => ({
      day: row.day,
      value: Number(row.avg_stress)
    }));

    return res.json({
      user,
      current_stress: currentStress,
      latest: {
        stress: latestStress,
        sentiment: latestSentiment,
        voice: latestVoice
      },
      totals: {
        stress: stressRows.length,
        sentiment: sentimentRows.length,
        voice: voiceRows.length
      },
      today: todayCounts,
      weekly_trend: weeklyTrend
    });
  } catch (_error) {
    return res.status(500).json({ message: "Failed to load dashboard summary" });
  }
};