const path = require("path");
const db = require("../config/db");
const mlService = require("../services/mlService");
const { storeRecommendationsSnapshot } = require("../services/recommendationLogService");

function normalizeScore(value) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return null;
  }

  if (value >= 0 && value <= 100) {
    return Math.round(value);
  }

  return Math.round(Math.max(0, Math.min(100, value * 100)));
}

function classifyScore(score) {
  if (score === null) {
    return "Unavailable";
  }

  if (score < 34) {
    return "Low";
  }

  if (score < 67) {
    return "Moderate";
  }

  return "High";
}

async function insertVoiceRecording(insertSql, values) {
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

exports.analyzeVoiceRecording = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Audio file is required" });
    }

    const userId = Number(req.body.user_id) || 1;
    const audioFilePath = path.resolve(req.file.path);

    const prediction = await mlService.predictVoiceFromFile(audioFilePath);
    const predictedScore = normalizeScore(prediction.voice_score ?? prediction.voice_prediction);
    const predictedLabel = prediction.voice_label || classifyScore(predictedScore);
    const mfccFeatures = prediction.mfcc_features || null;
    const durationSeconds = prediction.duration_seconds ?? null;

    const insertSql = `
      INSERT INTO voice_recordings
      (user_id, audio_file_path, duration_seconds, mfcc_features_json, predicted_label, predicted_score, model_used)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    let recordingId = null;
    let storageError = null;

    try {
      const result = await insertVoiceRecording(insertSql, [
        userId,
        audioFilePath,
        durationSeconds,
        mfccFeatures ? JSON.stringify(mfccFeatures) : null,
        predictedLabel,
        predictedScore,
        "voice_model_dataset1"
      ]);

      recordingId = result ? result.insertId : null;

      if (recordingId) {
        try {
          await storeRecommendationsSnapshot({
            userId,
            triggerType: "voice",
            triggerRecordId: recordingId
          });
        } catch (recommendationError) {
          console.error("Failed to store recommendation snapshot:", recommendationError.message);
        }
      }
    } catch (dbError) {
      storageError = dbError.message;
      console.error("Failed to store voice recording:", dbError.message);
    }

    return res.json({
      message: "Voice analyzed successfully",
      recording_id: recordingId,
      user_id: userId,
      audio_file_path: audioFilePath,
      voice_score: predictedScore,
      voice_label: predictedLabel,
      duration_seconds: durationSeconds,
      mfcc_features: mfccFeatures,
      storage_error: storageError
    });
  } catch (error) {
    return res.status(500).json({
      message: "Voice analysis failed",
      details: error.message
    });
  }
};
