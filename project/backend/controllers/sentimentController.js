const db = require("../config/db");
const mlService = require("../services/mlService");
const { storeRecommendationsSnapshot } = require("../services/recommendationLogService");

async function insertSentimentEntry(insertSql, values) {
  if (db && typeof db.query === "function") {
    return new Promise((resolve, reject) => {
      db.query(insertSql, values, (err, result) => {
        if (err) {
          reject(err);
          return;
        }

        resolve(result);
      });
    });
  }

  if (db && typeof db.execute === "function") {
    const [result] = await db.execute(insertSql, values);
    return result;
  }

  if (db && typeof db.promise === "function") {
    const [result] = await db.promise().query(insertSql, values);
    return result;
  }

  throw new Error("Database client is not configured with query/execute methods");
}

exports.analyzeSentiment = async (req, res) => {
  try {
    const { user_id, journal_text } = req.body;

    const prediction = await mlService.predictSentiment(journal_text);

    const sentiment = prediction.sentiment || "Unavailable";
    const confidenceScore = typeof prediction.confidence_score === "number" ? prediction.confidence_score : null;

    const sql = `
      INSERT INTO sentiment_entries
      (user_id, journal_text, predicted_sentiment, confidence_score, model_used)
      VALUES (?,?,?,?,?)
    `;

    let entryId = null;
    let storageError = null;

    try {
      const result = await insertSentimentEntry(sql, [
        user_id,
        journal_text,
        sentiment,
        confidenceScore,
        prediction.model_used || "vader_sentiment"
      ]);

      entryId = result ? result.insertId : null;

      if (entryId) {
        try {
          await storeRecommendationsSnapshot({
            userId: user_id,
            triggerType: "sentiment",
            triggerRecordId: entryId
          });
        } catch (recommendationError) {
          console.error("Failed to store recommendation snapshot:", recommendationError.message);
        }
      }
    } catch (dbError) {
      storageError = dbError.message;
      console.error("Failed to store sentiment entry:", dbError.message);
    }

    res.json({
      message: "Sentiment analyzed successfully",
      entry_id: entryId,
      sentiment,
      confidence_score: confidenceScore,
      model_used: prediction.model_used || "vader_sentiment",
      storage_error: storageError
    });

  } catch (error) {
    res.status(500).json({
      message: "Sentiment analysis failed",
      details: error.message
    });
  }
};