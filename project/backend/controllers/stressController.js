const db = require("../config/db");
const mlService = require("../services/mlService");

exports.predictStress = async (req, res) => {
  try {
    const { user_id, features } = req.body;

    const result = await mlService.predictStress(features);

    const stress = result.stress_prediction;

    const sql = `
      INSERT INTO stress_predictions (user_id, stress_level)
      VALUES (?,?)
    `;

    db.query(sql, [user_id, stress], (err) => {
      if (err) return res.status(500).json(err);

      res.json({
        stress_level: stress
      });
    });

  } catch (error) {
    res.status(500).json(error);
  }
};