
-- ==================================
-- USERS
-- ==================================
CREATE TABLE users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'user',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    email_verified_at TIMESTAMP NULL,
    age INT,
    gender VARCHAR(20),
    last_login_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);


-- ==================================
-- USER PROFILES
-- ==================================
CREATE TABLE user_profiles (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    height_cm FLOAT,
    weight_kg FLOAT,
    fitness_goal VARCHAR(100),
    activity_level VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id)
);


-- ==================================
-- TEXT JOURNAL / SENTIMENT ANALYSIS
-- ==================================
CREATE TABLE sentiment_entries (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    journal_text TEXT NOT NULL,
    predicted_sentiment VARCHAR(50) NOT NULL,
    confidence_score FLOAT,
    model_used VARCHAR(50) DEFAULT 'survey_model_dataset1',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id)
);


-- ==================================
-- STRESS MODEL PREDICTIONS
-- ==================================
CREATE TABLE stress_predictions (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    stress_level INT NOT NULL,
    model_used VARCHAR(50) DEFAULT 'stress_model_dataset1',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id)
);


-- ==================================
-- STRESS INPUT DETAILS
-- Stores full form payload and ordered feature vector for each prediction.
-- ==================================
CREATE TABLE stress_input_details (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    stress_prediction_id INT NULL,
    inputs_json JSON NOT NULL,
    feature_vector_json JSON NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (stress_prediction_id) REFERENCES stress_predictions(id)
);


-- ==================================
-- VOICE RECORDINGS
-- Stores uploaded audio and extracted features for the voice model.
-- ==================================
CREATE TABLE voice_recordings (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    audio_file_path TEXT NOT NULL,
    duration_seconds FLOAT,
    mfcc_features_json JSON,
    predicted_label VARCHAR(50),
    predicted_score INT,
    model_used VARCHAR(50) DEFAULT 'voice_model_dataset1',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id)
);


-- ==================================
-- POSTURE MONITORING
-- ==================================
CREATE TABLE posture_logs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    posture_status VARCHAR(50) NOT NULL,
    duration_minutes INT,
    camera_session_id VARCHAR(100),
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id)
);


-- ==================================
-- DAILY HEALTH METRICS
-- ==================================
CREATE TABLE health_metrics (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    sleep_hours FLOAT,
    water_intake_liters FLOAT,
    steps INT,
    calories_burned INT,
    mood VARCHAR(50),
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id)
);


-- ==================================
-- AI RECOMMENDATIONS
-- ==================================
CREATE TABLE ai_recommendations (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    recommendation_type VARCHAR(100) NOT NULL,
    recommendation_text TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id)
);


-- ==================================
-- AI RECOMMENDATION HISTORY
-- Stores recommendation snapshots generated after each analysis event.
-- ==================================
CREATE TABLE ai_recommendation_history (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    trigger_type VARCHAR(30) NOT NULL,
    trigger_record_id INT NULL,
    source_model VARCHAR(50) DEFAULT 'rule-based',
    recommendations_json JSON NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id)
);


-- ==================================
-- NOTIFICATIONS
-- ==================================
CREATE TABLE notifications (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id)
);


-- ==================================
-- USER REVIEWS
-- Stores rating and optional feedback from the Settings page.
-- ==================================
CREATE TABLE user_reviews (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    rating TINYINT NOT NULL,
    feedback_text TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_user_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    KEY idx_user_reviews_user_id_created_at (user_id, created_at),
    FOREIGN KEY (user_id) REFERENCES users(id)
);


-- ==================================
-- WELLNESS REPORTS
-- ==================================
CREATE TABLE wellness_reports (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    sentiment VARCHAR(50),
    stress_level INT,
    voice_label VARCHAR(50),
    posture_status VARCHAR(50),
    wellness_score FLOAT,
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id)
);


-- ==================================
-- AUTH TOKENS (OPTIONAL)
-- Use if you implement refresh tokens / session revocation.
-- ==================================
CREATE TABLE refresh_tokens (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    revoked_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uniq_token_hash (token_hash),
    KEY idx_refresh_tokens_user_id (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);