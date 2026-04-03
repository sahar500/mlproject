-- Migration for auth/authz only.
-- Does NOT touch AI-model tables.

-- 1) Add auth/authz columns to users
ALTER TABLE users
  MODIFY password_hash VARCHAR(255) NOT NULL,
  ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user',
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN email_verified_at TIMESTAMP NULL,
  ADD COLUMN last_login_at TIMESTAMP NULL,
  ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

-- 2) Optional: refresh tokens table
CREATE TABLE IF NOT EXISTS refresh_tokens (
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

-- 3) Optional: make a user admin (replace email)
-- UPDATE users SET role='admin' WHERE email='admin@example.com';
