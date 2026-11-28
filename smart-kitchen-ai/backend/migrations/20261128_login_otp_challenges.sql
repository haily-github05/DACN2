CREATE TABLE IF NOT EXISTS login_otp_challenges (
  challenge_id CHAR(64) NOT NULL PRIMARY KEY,
  user_id BIGINT NULL,
  code_digest CHAR(64) NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  verified_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_login_otp_user_created (user_id, created_at),
  CONSTRAINT fk_login_otp_user FOREIGN KEY (user_id)
    REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
