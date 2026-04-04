-- Seed data for testing History & Trends end-to-end.
-- Login after seeding:
--   email: test@gmail.com
--   password: sahar123

START TRANSACTION;

-- Upsert test user and force known credentials.
INSERT INTO users (name, email, password_hash, role, is_active, created_at, updated_at)
VALUES (
  'Test User',
  'test@gmail.com',
  '$2b$10$ewHo7B1ed.Aze61LcfynK.4vW/IBV2W8nrjFWQVAEd9/Q7rhL3NgO',
  'user',
  TRUE,
  NOW(),
  NOW()
)
ON DUPLICATE KEY UPDATE
  id = LAST_INSERT_ID(id),
  name = VALUES(name),
  password_hash = VALUES(password_hash),
  role = VALUES(role),
  is_active = VALUES(is_active),
  updated_at = NOW();

SET @user_id = LAST_INSERT_ID();

-- Clean old test rows for repeatable seeding.
DELETE FROM ai_recommendation_history WHERE user_id = @user_id;
DELETE FROM health_metrics WHERE user_id = @user_id;
DELETE FROM stress_input_details WHERE user_id = @user_id;
DELETE FROM voice_recordings WHERE user_id = @user_id;
DELETE FROM sentiment_entries WHERE user_id = @user_id;
DELETE FROM stress_predictions WHERE user_id = @user_id;

-- 90 days of health metrics for actual mood/sleep measures.
WITH RECURSIVE seq AS (
  SELECT 0 AS n
  UNION ALL
  SELECT n + 1 FROM seq WHERE n < 89
)
INSERT INTO health_metrics (
  user_id,
  sleep_hours,
  water_intake_liters,
  steps,
  calories_burned,
  mood,
  recorded_at
)
SELECT
  @user_id,
  ROUND(5.5 + MOD(n, 6) * 0.45, 1) AS sleep_hours,
  ROUND(1.6 + MOD(n, 5) * 0.35, 1) AS water_intake_liters,
  4200 + MOD(n * 211, 5200) AS steps,
  1700 + MOD(n * 23, 550) AS calories_burned,
  CASE
    WHEN MOD(n, 10) IN (0, 1) THEN '2'
    WHEN MOD(n, 10) IN (2, 3, 4, 5) THEN '3'
    WHEN MOD(n, 10) IN (6, 7) THEN '4'
    ELSE '5'
  END AS mood,
  TIMESTAMP(
    DATE_SUB(CURDATE(), INTERVAL (89 - n) DAY),
    MAKETIME(6 + MOD(n, 3), MOD(n * 6, 60), 0)
  )
FROM seq;

-- 90 days of stress predictions (includes today).
WITH RECURSIVE seq AS (
  SELECT 0 AS n
  UNION ALL
  SELECT n + 1 FROM seq WHERE n < 89
)
INSERT INTO stress_predictions (user_id, stress_level, model_used, created_at)
SELECT
  @user_id,
  CASE
    WHEN MOD(n, 10) IN (0, 1) THEN 2
    WHEN MOD(n, 10) IN (2, 3, 4, 5) THEN 1
    ELSE 0
  END AS stress_level,
  'stress_model_dataset1',
  TIMESTAMP(
    DATE_SUB(CURDATE(), INTERVAL (89 - n) DAY),
    MAKETIME(8 + MOD(n, 9), MOD(n * 7, 60), 0)
  )
FROM seq;

-- 90 days of sentiment entries.
WITH RECURSIVE seq AS (
  SELECT 0 AS n
  UNION ALL
  SELECT n + 1 FROM seq WHERE n < 89
)
INSERT INTO sentiment_entries (
  user_id,
  journal_text,
  predicted_sentiment,
  confidence_score,
  model_used,
  created_at
)
SELECT
  @user_id,
  CONCAT('Daily journal entry #', n + 1, ' for trend testing.'),
  CASE
    WHEN MOD(n, 10) IN (0, 1) THEN 'negative'
    WHEN MOD(n, 10) IN (2, 3, 4, 5) THEN 'neutral'
    ELSE 'positive'
  END AS predicted_sentiment,
  ROUND(0.68 + (MOD(n, 7) * 0.04), 2) AS confidence_score,
  'survey_model_dataset1',
  TIMESTAMP(
    DATE_SUB(CURDATE(), INTERVAL (89 - n) DAY),
    MAKETIME(10 + MOD(n, 6), MOD(n * 9, 60), 0)
  )
FROM seq;

-- 90 days of voice recordings with realistic stress scores.
WITH RECURSIVE seq AS (
  SELECT 0 AS n
  UNION ALL
  SELECT n + 1 FROM seq WHERE n < 89
)
INSERT INTO voice_recordings (
  user_id,
  audio_file_path,
  duration_seconds,
  mfcc_features_json,
  predicted_label,
  predicted_score,
  model_used,
  created_at
)
SELECT
  @user_id,
  CONCAT('uploads/voice/test-', LPAD(n + 1, 3, '0'), '.wav'),
  ROUND(8.5 + MOD(n, 5) * 1.2, 2) AS duration_seconds,
  JSON_ARRAY(0.11, 0.23, 0.31, 0.44, 0.52),
  CASE
    WHEN MOD(n, 10) IN (0, 1) THEN 'high_stress'
    WHEN MOD(n, 10) IN (2, 3, 4, 5) THEN 'moderate_stress'
    ELSE 'low_stress'
  END AS predicted_label,
  CASE
    WHEN MOD(n, 10) IN (0, 1) THEN 80 + MOD(n, 15)
    WHEN MOD(n, 10) IN (2, 3, 4, 5) THEN 55 + MOD(n, 10)
    ELSE 20 + MOD(n, 20)
  END AS predicted_score,
  'voice_model_dataset1',
  TIMESTAMP(
    DATE_SUB(CURDATE(), INTERVAL (89 - n) DAY),
    MAKETIME(14 + MOD(n, 5), MOD(n * 11, 60), 0)
  )
FROM seq;

-- 90 days of stress input details for lifestyle graphs.
WITH RECURSIVE seq AS (
  SELECT 0 AS n
  UNION ALL
  SELECT n + 1 FROM seq WHERE n < 89
)
INSERT INTO stress_input_details (
  user_id,
  stress_prediction_id,
  inputs_json,
  feature_vector_json,
  created_at
)
SELECT
  @user_id,
  NULL,
  JSON_OBJECT(
    'anxiety', CAST(2 + MOD(n, 4) AS UNSIGNED),
    'depression', CAST(1 + MOD(n, 4) AS UNSIGNED),
    'stress', CAST(2 + MOD(n, 4) AS UNSIGNED),
    'sleep_quality', CAST(1 + MOD(n, 5) AS UNSIGNED),
    'social_support', CAST(1 + MOD(n + 2, 5) AS UNSIGNED),
    'study_load', CAST(1 + MOD(n + 3, 5) AS UNSIGNED),
    'basic_needs', CAST(1 + MOD(n + 1, 5) AS UNSIGNED)
  ),
  JSON_ARRAY(
    2 + MOD(n, 4),
    1 + MOD(n, 4),
    2 + MOD(n, 4),
    1 + MOD(n, 5),
    1 + MOD(n + 2, 5),
    1 + MOD(n + 3, 5),
    1 + MOD(n + 1, 5)
  ),
  TIMESTAMP(
    DATE_SUB(CURDATE(), INTERVAL (89 - n) DAY),
    MAKETIME(7 + MOD(n, 4), MOD(n * 13, 60), 0)
  )
FROM seq;

-- Recommendation snapshots every 3 days to validate recommendation history retrieval.
WITH RECURSIVE seq AS (
  SELECT 0 AS n
  UNION ALL
  SELECT n + 1 FROM seq WHERE n < 89
)
INSERT INTO ai_recommendation_history (
  user_id,
  trigger_type,
  trigger_record_id,
  source_model,
  recommendations_json,
  created_at
)
SELECT
  @user_id,
  'dashboard_summary',
  NULL,
  'rule-based',
  CASE
    WHEN MOD(n, 10) IN (0, 1) THEN JSON_ARRAY(
      JSON_OBJECT('title', 'Short breathing break', 'detail', 'Do 4-7-8 breathing for 3 minutes.'),
      JSON_OBJECT('title', 'Reduce evening workload', 'detail', 'Move one intense task to tomorrow morning.'),
      JSON_OBJECT('title', 'Reach out to support', 'detail', 'Share how you are feeling with a trusted friend.')
    )
    WHEN MOD(n, 10) IN (2, 3, 4, 5) THEN JSON_ARRAY(
      JSON_OBJECT('title', 'Hydration check', 'detail', 'Drink water and take a 5-minute walk.'),
      JSON_OBJECT('title', 'Focus block', 'detail', 'Use one 25-minute focused session with no notifications.')
    )
    ELSE JSON_ARRAY(
      JSON_OBJECT('title', 'Maintain routine', 'detail', 'Keep current sleep and study schedule today.'),
      JSON_OBJECT('title', 'Light activity', 'detail', 'Add 15 minutes of stretching or walking.')
    )
  END,
  TIMESTAMP(
    DATE_SUB(CURDATE(), INTERVAL (89 - n) DAY),
    MAKETIME(18, MOD(n * 5, 60), 0)
  )
FROM seq
WHERE MOD(n, 3) = 0;

COMMIT;

-- Quick verification.
SELECT id, name, email, role, created_at
FROM users
WHERE email = 'test@gmail.com';

SELECT
  (SELECT COUNT(*) FROM stress_predictions WHERE user_id = @user_id) AS stress_rows,
  (SELECT COUNT(*) FROM sentiment_entries WHERE user_id = @user_id) AS sentiment_rows,
  (SELECT COUNT(*) FROM voice_recordings WHERE user_id = @user_id) AS voice_rows,
  (SELECT COUNT(*) FROM health_metrics WHERE user_id = @user_id) AS health_metric_rows,
  (SELECT COUNT(*) FROM stress_input_details WHERE user_id = @user_id) AS stress_input_rows,
  (SELECT COUNT(*) FROM ai_recommendation_history WHERE user_id = @user_id) AS recommendation_rows;
