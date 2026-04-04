const db = require("../config/db");
const { generateRecommendations } = require("./recommendationService");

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

const createRecommendationHistoryTableSql = `
  CREATE TABLE IF NOT EXISTS ai_recommendation_history (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    trigger_type VARCHAR(30) NOT NULL,
    trigger_record_id INT NULL,
    source_model VARCHAR(50) DEFAULT 'rule-based',
    recommendations_json JSON NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )
`;

async function buildTodayRecommendationPayload(userId) {
  const [todayStressRows, todayVoiceRows, todaySentimentRows, todayInputRows] = await Promise.all([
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
      `SELECT inputs_json
       FROM stress_input_details
       WHERE user_id = ? AND DATE(created_at) = CURDATE()
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId]
    )
  ]);

  const todayStress = todayStressRows[0] || {};
  const todayVoice = todayVoiceRows[0] || {};
  const todaySentiment = todaySentimentRows[0] || {};

  const stressCount = Number(todayStress.count_stress) || 0;
  const voiceCount = Number(todayVoice.count_voice) || 0;
  const sentimentCount = Number(todaySentiment.count_sentiment) || 0;

  const stressAvg = Number(todayStress.avg_stress);
  const voiceAvg = Number(todayVoice.avg_voice);
  const sentimentAvg = Number(todaySentiment.avg_sentiment_risk);

  return {
    todayStressScore: stressCount > 0 && Number.isFinite(stressAvg) ? Math.round(stressAvg) : null,
    todayVoiceScore: voiceCount > 0 && Number.isFinite(voiceAvg) ? Math.round(voiceAvg) : null,
    todaySentimentRisk: sentimentCount > 0 && Number.isFinite(sentimentAvg) ? Math.round(sentimentAvg) : null,
    todayStressInputs: todayInputRows[0]?.inputs_json || null,
    todayAnalysisCount: stressCount + voiceCount + sentimentCount
  };
}

exports.storeRecommendationsSnapshot = async ({ userId, triggerType, triggerRecordId = null }) => {
  if (!userId) return null;

  await queryAsync(createRecommendationHistoryTableSql);

  const recommendationInput = await buildTodayRecommendationPayload(userId);
  const recommendations = await generateRecommendations(recommendationInput);

  const insertResult = await queryAsync(
    `INSERT INTO ai_recommendation_history
      (user_id, trigger_type, trigger_record_id, source_model, recommendations_json)
     VALUES (?, ?, ?, ?, CAST(? AS JSON))`,
    [
      userId,
      String(triggerType || "analysis"),
      triggerRecordId,
      recommendations?.source || "rule-based",
      JSON.stringify(Array.isArray(recommendations?.items) ? recommendations.items : [])
    ]
  );

  return {
    id: insertResult.insertId,
    source: recommendations?.source || "rule-based",
    items: Array.isArray(recommendations?.items) ? recommendations.items : []
  };
};
