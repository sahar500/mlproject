const db = require("../config/db");
const mlService = require("../services/mlService");
const { storeRecommendationsSnapshot } = require("../services/recommendationLogService");
const { buildStressFeatureVector, stressInputSchema } = require("../schemas/stressInputSchema");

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

const createInputLogTableSql = `
  CREATE TABLE IF NOT EXISTS stress_input_details (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    stress_prediction_id INT NULL,
    inputs_json JSON NOT NULL,
    feature_vector_json JSON NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (stress_prediction_id) REFERENCES stress_predictions(id)
  )
`;

const relaxInputLogForeignKeySql = `
  ALTER TABLE stress_input_details
  MODIFY COLUMN stress_prediction_id INT NULL
`;

function interpretStressLabel(stressLevel) {
  if (stressLevel === 0) return "Low";
  if (stressLevel === 1) return "Moderate";
  if (stressLevel === 2) return "High";
  return "Unknown";
}

async function ensureInputLogSchema() {
  await queryAsync(createInputLogTableSql);
  try {
    await queryAsync(relaxInputLogForeignKeySql);
  } catch (_error) {
    // Column may already be nullable depending on current schema state.
  }
}

exports.saveStressInputs = async (req, res) => {
  try {
    const { user_id, inputs, features } = req.body;

    if (!user_id) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const featureVector = buildStressFeatureVector(inputs || features);

    const inputPayload = inputs && typeof inputs === "object"
      ? inputs
      : stressInputSchema.reduce((accumulator, field, index) => {
        accumulator[field.key] = featureVector[index];
        return accumulator;
      }, {});

    await ensureInputLogSchema();

    const insertResult = await queryAsync(
      `INSERT INTO stress_input_details (user_id, stress_prediction_id, inputs_json, feature_vector_json)
       VALUES (?, NULL, CAST(? AS JSON), CAST(? AS JSON))`,
      [
        user_id,
        JSON.stringify(inputPayload),
        JSON.stringify(featureVector)
      ]
    );

    return res.json({
      message: "Stress form values saved",
      stress_input_id: insertResult.insertId,
      submitted_inputs: inputPayload,
      feature_schema: stressInputSchema.map((field) => ({
        key: field.key,
        label: field.label
      }))
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Failed to save stress form values"
    });
  }
};

exports.predictStress = async (req, res) => {
  try {
    const { user_id, features, inputs } = req.body;

    if (!user_id) {
      return res.status(400).json({ message: "user_id is required" });
    }

    const featureVector = buildStressFeatureVector(inputs || features);

    const result = await mlService.predictStress(featureVector);

    const stress = result.stress_prediction;

    await ensureInputLogSchema();

    const predictionInsert = await queryAsync(
      `INSERT INTO stress_predictions (user_id, stress_level) VALUES (?, ?)` ,
      [user_id, stress]
    );

    const stressPredictionId = predictionInsert.insertId;

    const inputPayload = inputs && typeof inputs === "object"
      ? inputs
      : stressInputSchema.reduce((accumulator, field, index) => {
        accumulator[field.key] = featureVector[index];
        return accumulator;
      }, {});

    await queryAsync(
      `INSERT INTO stress_input_details (user_id, stress_prediction_id, inputs_json, feature_vector_json)
       VALUES (?, ?, CAST(? AS JSON), CAST(? AS JSON))`,
      [
        user_id,
        stressPredictionId,
        JSON.stringify(inputPayload),
        JSON.stringify(featureVector)
      ]
    );

    try {
      await storeRecommendationsSnapshot({
        userId: user_id,
        triggerType: "stress",
        triggerRecordId: stressPredictionId
      });
    } catch (recommendationError) {
      console.error("Failed to store recommendation snapshot:", recommendationError.message);
    }

    res.json({
      stress_level: stress,
      stress_label: interpretStressLabel(stress),
      stress_prediction_id: stressPredictionId,
      submitted_inputs: inputPayload,
      feature_schema: stressInputSchema.map((field) => ({
        key: field.key,
        label: field.label
      }))
    });

  } catch (error) {
    const statusCode = error?.response?.status >= 400 ? error.response.status : 400;
    const upstreamMessage = error?.response?.data?.error || error?.response?.data?.message;

    res.status(statusCode).json({
      message: upstreamMessage || error.message || "Failed to process stress input"
    });
  }
};