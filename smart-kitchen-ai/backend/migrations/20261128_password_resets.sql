CREATE TABLE IF NOT EXISTS password_resets (
  user_id BIGINT NOT NULL PRIMARY KEY,
  challenge_id CHAR(64) NULL UNIQUE,
  channel ENUM('email') NOT NULL DEFAULT 'email',
  destination VARCHAR(254) NULL,
  code_digest CHAR(64) NULL,
  reset_digest CHAR(64) NULL,
  password_hash_snapshot VARCHAR(255) NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  last_sent_at DATETIME NULL,
  expires_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id)
    REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
