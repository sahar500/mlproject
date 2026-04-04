const db = require("../config/db");
const bcrypt = require("bcryptjs");
const { generateRecommendations } = require("../services/recommendationService");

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

function formatLocalDateKey(dateInput) {
  const date = new Date(dateInput);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toNullableNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : null;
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

exports.getReviews = async (req, res) => {
  const userId = req.user?.sub;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const requestedLimit = Number(req.query.limit);
  const limit = Number.isInteger(requestedLimit)
    ? Math.max(1, Math.min(requestedLimit, 50))
    : 10;

  try {
    const rows = await queryAsync(
      `SELECT id, rating, feedback_text, created_at
       FROM user_reviews
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
      [userId, limit]
    );

    return res.json({
      items: rows.map((row) => ({
        id: row.id,
        rating: Number(row.rating) || 0,
        feedback: row.feedback_text || "",
        created_at: row.created_at
      }))
    });
  } catch (_error) {
    return res.status(500).json({ message: "Failed to load reviews" });
  }
};

exports.createReview = async (req, res) => {
  const userId = req.user?.sub;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const rating = Number(req.body?.rating);
  const feedback = String(req.body?.feedback || "").trim();

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ message: "Rating must be an integer between 1 and 5" });
  }

  if (!feedback) {
    return res.status(400).json({ message: "Feedback is required" });
  }

  try {
    const result = await queryAsync(
      `INSERT INTO user_reviews (user_id, rating, feedback_text)
       VALUES (?, ?, ?)`,
      [userId, rating, feedback]
    );

    const insertedRows = await queryAsync(
      `SELECT id, rating, feedback_text, created_at
       FROM user_reviews
       WHERE id = ? LIMIT 1`,
      [result.insertId]
    );

    const inserted = insertedRows[0] || null;
    return res.status(201).json({
      message: "Review saved",
      item: inserted
        ? {
          id: inserted.id,
          rating: Number(inserted.rating) || rating,
          feedback: inserted.feedback_text || feedback,
          created_at: inserted.created_at
        }
        : null
    });
  } catch (_error) {
    return res.status(500).json({ message: "Failed to save review" });
  }
};

exports.changePassword = async (req, res) => {
  const userId = req.user?.sub;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const currentPassword = String(req.body?.currentPassword || "");
  const newPassword = String(req.body?.newPassword || "");

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: "Current and new password are required" });
  }

  if (newPassword.length < 8) {
    return res.status(400).json({ message: "New password must be at least 8 characters" });
  }

  try {
    const userRows = await queryAsync(
      "SELECT id, password_hash FROM users WHERE id = ? LIMIT 1",
      [userId]
    );

    const user = userRows[0];
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const matches = await bcrypt.compare(currentPassword, user.password_hash);
    if (!matches) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    const sameAsCurrent = await bcrypt.compare(newPassword, user.password_hash);
    if (sameAsCurrent) {
      return res.status(400).json({ message: "New password must be different from current password" });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await queryAsync(
      "UPDATE users SET password_hash = ? WHERE id = ?",
      [newHash, userId]
    );

    return res.json({ message: "Password updated successfully" });
  } catch (_error) {
    return res.status(500).json({ message: "Failed to update password" });
  }
};

exports.getDashboardSummary = async (req, res) => {
  const userId = req.user?.sub;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const requestedRange = String(req.query.range || "1w").toLowerCase();
  const allowedRanges = new Set(["1w", "1m"]);
  const selectedRange = allowedRanges.has(requestedRange) ? requestedRange : "1w";
  const rangeDays = {
    "1w": 6,
    "1m": 29
  }[selectedRange];

  const rangeFilterSql = rangeDays === null ? "" : " AND created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)";
  const rangeFilterRecordedSql = rangeDays === null ? "" : " AND recorded_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)";
  const rangeFilterParams = rangeDays === null ? [] : [rangeDays];

  try {
    const [
      userRows,
      stressRows,
      sentimentRows,
      voiceRows,
      todayStressInputRows,
      latestRecommendationRows,
      weeklyCombinedRows,
      moodTrendRows,
      healthMetricTrendRows,
      lifestyleTrendRows,
      todayStressAggregateRows,
      todayVoiceAggregateRows,
      todaySentimentAggregateRows,
      aggregateStressRows,
      aggregateVoiceRows,
      aggregateSentimentRows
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
        `SELECT sid.inputs_json, sid.feature_vector_json, sid.created_at
         FROM stress_input_details sid
         WHERE sid.user_id = ? AND DATE(sid.created_at) = CURDATE()
         ORDER BY sid.created_at DESC
         LIMIT 1`,
        [userId]
      ),
      queryAsync(
        `SELECT recommendations_json, source_model, created_at
         FROM ai_recommendation_history
         WHERE user_id = ? AND DATE(created_at) = CURDATE()
         ORDER BY created_at DESC
         LIMIT 1`,
        [userId]
      ),
      queryAsync(
        `SELECT day, ROUND(AVG(score_value)) AS avg_risk
         FROM (
           SELECT
             DATE(created_at) AS day,
             CASE stress_level
               WHEN 2 THEN 90
               WHEN 1 THEN 60
               WHEN 0 THEN 30
               ELSE 50
             END AS score_value
           FROM stress_predictions
           WHERE user_id = ?
             ${rangeFilterSql}

           UNION ALL

           SELECT DATE(created_at) AS day, predicted_score AS score_value
           FROM voice_recordings
           WHERE user_id = ?
             AND predicted_score IS NOT NULL
             ${rangeFilterSql}

           UNION ALL

           SELECT
             DATE(created_at) AS day,
             CASE LOWER(predicted_sentiment)
               WHEN 'negative' THEN 80
               WHEN 'neutral' THEN 50
               WHEN 'positive' THEN 20
               ELSE 50
             END AS score_value
           FROM sentiment_entries
           WHERE user_id = ?
             ${rangeFilterSql}
         ) AS trend_union
         GROUP BY day
         ORDER BY day ASC`,
        [
          userId,
          ...rangeFilterParams,
          userId,
          ...rangeFilterParams,
          userId,
          ...rangeFilterParams
        ]
      ),
      queryAsync(
        `SELECT
           DATE(created_at) AS day,
           ROUND(
             AVG(
               CASE stress_level
                 WHEN 2 THEN 1
                 WHEN 1 THEN 3
                 WHEN 0 THEN 5
                 ELSE 3
               END
             ),
             2
           ) AS avg_mood,
           SUM(CASE WHEN stress_level = 2 THEN 1 ELSE 0 END) AS high_stress_events
         FROM stress_predictions
         WHERE user_id = ?
           ${rangeFilterSql}
         GROUP BY DATE(created_at)
         ORDER BY day ASC`,
        [userId, ...rangeFilterParams]
      ),
      queryAsync(
        `SELECT
           DATE(recorded_at) AS day,
           ROUND(
             AVG(
               CASE
                 WHEN TRIM(mood) REGEXP '^[0-9]+(\\.[0-9]+)?$' THEN CAST(TRIM(mood) AS DECIMAL(10,2))
                 WHEN LOWER(TRIM(mood)) IN ('excellent', 'very good', 'great') THEN 5
                 WHEN LOWER(TRIM(mood)) IN ('good', 'happy') THEN 4
                 WHEN LOWER(TRIM(mood)) IN ('neutral', 'okay', 'ok') THEN 3
                 WHEN LOWER(TRIM(mood)) IN ('low', 'tired', 'anxious') THEN 2
                 WHEN LOWER(TRIM(mood)) IN ('bad', 'stressed', 'sad') THEN 1
                 ELSE NULL
               END
             ),
             2
           ) AS avg_mood,
           ROUND(AVG(sleep_hours), 2) AS avg_sleep_hours
         FROM health_metrics
         WHERE user_id = ?
           ${rangeFilterRecordedSql}
         GROUP BY DATE(recorded_at)
         ORDER BY day ASC`,
        [userId, ...rangeFilterParams]
      ),
      queryAsync(
        `SELECT
           DATE(created_at) AS day,
           ROUND(AVG(CAST(JSON_UNQUOTE(JSON_EXTRACT(inputs_json, '$.sleep_quality')) AS DECIMAL(10,2))), 2) AS avg_sleep,
           ROUND(AVG(CAST(JSON_UNQUOTE(JSON_EXTRACT(inputs_json, '$.social_support')) AS DECIMAL(10,2))), 2) AS avg_support,
           ROUND(AVG(CAST(JSON_UNQUOTE(JSON_EXTRACT(inputs_json, '$.study_load')) AS DECIMAL(10,2))), 2) AS avg_study,
           ROUND(AVG(CAST(JSON_UNQUOTE(JSON_EXTRACT(inputs_json, '$.basic_needs')) AS DECIMAL(10,2))), 2) AS avg_needs
         FROM stress_input_details
         WHERE user_id = ?
           ${rangeFilterSql}
         GROUP BY DATE(created_at)
         ORDER BY day ASC`,
        [userId, ...rangeFilterParams]
      ),
      queryAsync(
        `SELECT
           AVG(
             CASE stress_level
               WHEN 2 THEN 90
               WHEN 1 THEN 60
               WHEN 0 THEN 30
               ELSE 50
             END
           ) AS avg_stress,
           COUNT(*) AS count_stress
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
      ),
      queryAsync(
        `SELECT
           AVG(
             CASE LOWER(predicted_sentiment)
               WHEN 'negative' THEN 80
               WHEN 'neutral' THEN 50
               WHEN 'positive' THEN 20
               ELSE 50
             END
           ) AS avg_sentiment_risk,
           COUNT(*) AS count_sentiment
         FROM sentiment_entries
         WHERE user_id = ? AND DATE(created_at) = CURDATE()`,
        [userId]
      ),
      queryAsync(
        `SELECT
           AVG(
             CASE stress_level
               WHEN 2 THEN 90
               WHEN 1 THEN 60
               WHEN 0 THEN 30
               ELSE 50
             END
           ) AS avg_stress,
           COUNT(*) AS count_stress
         FROM stress_predictions
         WHERE user_id = ?`,
        [userId]
      ),
      queryAsync(
        `SELECT AVG(predicted_score) AS avg_voice, COUNT(predicted_score) AS count_voice
         FROM voice_recordings
         WHERE user_id = ?
           AND predicted_score IS NOT NULL`,
        [userId]
      ),
      queryAsync(
        `SELECT
           AVG(
             CASE LOWER(predicted_sentiment)
               WHEN 'negative' THEN 80
               WHEN 'neutral' THEN 50
               WHEN 'positive' THEN 20
               ELSE 50
             END
           ) AS avg_sentiment_risk,
           COUNT(*) AS count_sentiment
         FROM sentiment_entries
         WHERE user_id = ?`,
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
    const latestTodayStressInputs = todayStressInputRows[0] || null;

    const todayStressAggregate = todayStressAggregateRows[0] || {};
    const todayVoiceAggregate = todayVoiceAggregateRows[0] || {};
    const todaySentimentAggregate = todaySentimentAggregateRows[0] || {};

    const stressCount = Number(todayStressAggregate.count_stress) || 0;
    const voiceCount = Number(todayVoiceAggregate.count_voice) || 0;
    const sentimentCount = Number(todaySentimentAggregate.count_sentiment) || 0;
    const stressAvg = Number(todayStressAggregate.avg_stress);
    const voiceAvg = Number(todayVoiceAggregate.avg_voice);
    const sentimentAvg = Number(todaySentimentAggregate.avg_sentiment_risk);

    const currentStressComponents = [
      stressCount > 0 && Number.isFinite(stressAvg) ? { value: stressAvg, weight: stressCount } : null,
      voiceCount > 0 && Number.isFinite(voiceAvg) ? { value: voiceAvg, weight: voiceCount } : null,
      sentimentCount > 0 && Number.isFinite(sentimentAvg) ? { value: sentimentAvg, weight: sentimentCount } : null
    ].filter(Boolean);

    const currentStress = currentStressComponents.length > 0
      ? Math.round(
        currentStressComponents.reduce(
          (sum, component) => sum + (component.value * component.weight),
          0
        ) / currentStressComponents.reduce((sum, component) => sum + component.weight, 0)
      )
      : null;

    const todayCounts = {
      stress: stressRows.filter((row) => new Date(row.created_at).toDateString() === new Date().toDateString()).length,
      sentiment: sentimentRows.filter((row) => new Date(row.created_at).toDateString() === new Date().toDateString()).length,
      voice: voiceRows.filter((row) => new Date(row.created_at).toDateString() === new Date().toDateString()).length
    };

    const trendMap = new Map();
    weeklyCombinedRows.forEach((row) => {
      const dayKey = formatLocalDateKey(row.day);
      trendMap.set(dayKey, Number(row.avg_risk) || 0);
    });

    const parseDayKey = (dayKey) => {
      const [year, month, day] = String(dayKey).split("-").map((value) => Number(value));
      return new Date(year, (month || 1) - 1, day || 1);
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let startDate = new Date(today);
    let endDate = new Date(today);

    if (rangeDays === null) {
      const trendDays = Array.from(trendMap.keys()).sort();
      if (trendDays.length > 0) {
        startDate = parseDayKey(trendDays[0]);
        endDate = parseDayKey(trendDays[trendDays.length - 1]);
      } else {
        startDate.setDate(startDate.getDate() - 6);
      }
    } else {
      startDate.setDate(startDate.getDate() - rangeDays);
    }

    const totalDays = Math.max(1, Math.floor((endDate - startDate) / (24 * 60 * 60 * 1000)) + 1);
    const weeklyTrend = [];
    for (let index = 0; index < totalDays; index += 1) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + index);

      const dayKey = formatLocalDateKey(date);
      const dayLabel = totalDays > 14
        ? date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : date.toLocaleDateString("en-US", { weekday: "short" });

      weeklyTrend.push({
        day: dayKey,
        day_label: dayLabel,
        value: trendMap.get(dayKey) ?? 0
      });
    }

    const moodMap = new Map();
    const sleepHoursMap = new Map();
    const highStressMap = new Map();
    moodTrendRows.forEach((row) => {
      const dayKey = formatLocalDateKey(row.day);
      highStressMap.set(dayKey, Number(row.high_stress_events) || 0);
    });

    healthMetricTrendRows.forEach((row) => {
      const dayKey = formatLocalDateKey(row.day);
      const moodValue = toNullableNumber(row.avg_mood);
      const sleepValue = toNullableNumber(row.avg_sleep_hours);

      if (Number.isFinite(moodValue)) {
        moodMap.set(dayKey, moodValue);
      }

      if (Number.isFinite(sleepValue)) {
        sleepHoursMap.set(dayKey, sleepValue);
      }
    });

    const sleepMap = new Map();
    const supportMap = new Map();
    const studyMap = new Map();
    const needsMap = new Map();

    lifestyleTrendRows.forEach((row) => {
      const dayKey = formatLocalDateKey(row.day);
      const sleepValue = toNullableNumber(row.avg_sleep);
      const supportValue = toNullableNumber(row.avg_support);
      const studyValue = toNullableNumber(row.avg_study);
      const needsValue = toNullableNumber(row.avg_needs);

      if (Number.isFinite(sleepValue)) sleepMap.set(dayKey, sleepValue);
      if (Number.isFinite(supportValue)) supportMap.set(dayKey, supportValue);
      if (Number.isFinite(studyValue)) studyMap.set(dayKey, studyValue);
      if (Number.isFinite(needsValue)) needsMap.set(dayKey, needsValue);
    });

    const historyTrends = {
      labels: weeklyTrend.map((row) => row.day_label),
      stress: weeklyTrend.map((row) => Number(row.value) || 0),
      mood: weeklyTrend.map((row) => {
        const value = moodMap.get(row.day);
        return Number.isFinite(value) ? Number(value) : null;
      }),
      sleep: weeklyTrend.map((row) => {
        const value = sleepHoursMap.has(row.day) ? sleepHoursMap.get(row.day) : sleepMap.get(row.day);
        return Number.isFinite(value) ? Number(value) : null;
      }),
      support: weeklyTrend.map((row) => {
        const value = supportMap.get(row.day);
        return Number.isFinite(value) ? Number(value) : null;
      }),
      study: weeklyTrend.map((row) => {
        const value = studyMap.get(row.day);
        return Number.isFinite(value) ? Number(value) : null;
      }),
      needs: weeklyTrend.map((row) => {
        const value = needsMap.get(row.day);
        return Number.isFinite(value) ? Number(value) : null;
      }),
      high_stress: weeklyTrend.map((row) => highStressMap.get(row.day) ?? 0)
    };

    const aggregateStress = aggregateStressRows[0] || {};
    const aggregateVoice = aggregateVoiceRows[0] || {};
    const aggregateSentiment = aggregateSentimentRows[0] || {};

    const avgStressScore = Number.isFinite(Number(aggregateStress.avg_stress))
      ? Math.round(Number(aggregateStress.avg_stress))
      : null;
    const avgVoiceScore = Number.isFinite(Number(aggregateVoice.avg_voice))
      ? Math.round(Number(aggregateVoice.avg_voice))
      : null;
    const avgSentimentRisk = Number.isFinite(Number(aggregateSentiment.avg_sentiment_risk))
      ? Math.round(Number(aggregateSentiment.avg_sentiment_risk))
      : null;

    const riskValues = [avgStressScore, avgVoiceScore, avgSentimentRisk].filter(
      (value) => typeof value === "number" && Number.isFinite(value)
    );

    const overallRisk = riskValues.length > 0
      ? Math.round(riskValues.reduce((sum, value) => sum + value, 0) / riskValues.length)
      : null;

    const latestRecommendation = latestRecommendationRows[0] || null;

    let recommendations = null;

    if (latestRecommendation?.recommendations_json) {
      let storedItems = latestRecommendation.recommendations_json;

      if (typeof storedItems === "string") {
        try {
          storedItems = JSON.parse(storedItems);
        } catch (_parseError) {
          storedItems = [];
        }
      }

      recommendations = {
        source: latestRecommendation.source_model || "rule-based",
        items: Array.isArray(storedItems) ? storedItems : []
      };
    } else {
      recommendations = await generateRecommendations({
        todayStressScore: stressCount > 0 && Number.isFinite(stressAvg) ? Math.round(stressAvg) : null,
        todayVoiceScore: voiceCount > 0 && Number.isFinite(voiceAvg) ? Math.round(voiceAvg) : null,
        todaySentimentRisk: Number.isFinite(Number(todaySentimentAggregate.avg_sentiment_risk))
          ? Math.round(Number(todaySentimentAggregate.avg_sentiment_risk))
          : null,
        todayStressInputs: latestTodayStressInputs?.inputs_json || null,
        todayAnalysisCount: stressCount + voiceCount + sentimentCount
      });
    }

    return res.json({
      user,
      current_stress: currentStress,
      today_stress_inputs: latestTodayStressInputs?.inputs_json || null,
      average_scores: {
        stress: avgStressScore,
        voice: avgVoiceScore,
        sentiment_risk: avgSentimentRisk,
        overall_risk: overallRisk
      },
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
      range: selectedRange,
      weekly_trend: weeklyTrend,
      history_trends: historyTrends,
      ai_recommendations: recommendations
    });
  } catch (_error) {
    return res.status(500).json({ message: "Failed to load dashboard summary" });
  }
};