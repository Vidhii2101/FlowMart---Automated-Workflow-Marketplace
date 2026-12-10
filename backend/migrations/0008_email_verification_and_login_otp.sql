-- Email verification for new accounts and a one-time code (OTP) step at login.
-- Accounts that already exist are marked verified so nobody is locked out.

-- migrate:up
ALTER TABLE users
    ADD COLUMN email_verified TINYINT(1) NOT NULL DEFAULT 0,
    ADD COLUMN email_verified_at DATETIME NULL;

UPDATE users SET email_verified = 1, email_verified_at = created_at;

CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_email_verification_tokens_token_hash (token_hash),
    KEY ix_email_verification_tokens_user_id (user_id),
    CONSTRAINT fk_email_verification_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One pending login code per user. A new login or a resend overwrites the
-- row, so only the most recent code works.
CREATE TABLE IF NOT EXISTS login_otps (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    challenge_hash VARCHAR(64) NOT NULL,
    otp_hash VARCHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    last_sent_at DATETIME NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_login_otps_user_id (user_id),
    UNIQUE KEY uq_login_otps_challenge_hash (challenge_hash),
    CONSTRAINT fk_login_otps_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- migrate:down
DROP TABLE IF EXISTS login_otps;
DROP TABLE IF EXISTS email_verification_tokens;
ALTER TABLE users
    DROP COLUMN email_verified_at,
    DROP COLUMN email_verified;
