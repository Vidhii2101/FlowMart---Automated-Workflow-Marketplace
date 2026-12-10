-- Wallet credits: buyers pay credits to run workflows and top up through Razorpay.
-- wallets holds the balance; credit_transactions is the ledger of every change;
-- credit_topups records each Razorpay top-up. Existing buyers get the 10-credit
-- welcome bonus that new sign-ups receive.

-- migrate:up
CREATE TABLE IF NOT EXISTS wallets (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    balance INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_wallets_user_id (user_id),
    CONSTRAINT ck_wallets_balance_non_negative CHECK (balance >= 0),
    CONSTRAINT fk_wallets_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS credit_transactions (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    amount INT NOT NULL,
    balance_after INT NOT NULL,
    type VARCHAR(30) NOT NULL,
    reference_id VARCHAR(64) NULL,
    description VARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_credit_transactions_type_reference (type, reference_id),
    KEY ix_credit_transactions_user_id (user_id, created_at),
    CONSTRAINT fk_credit_transactions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS credit_topups (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    credits INT NOT NULL,
    amount_paise INT NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    status VARCHAR(20) NOT NULL DEFAULT 'created',
    razorpay_order_id VARCHAR(64) NOT NULL,
    razorpay_payment_id VARCHAR(64) NULL,
    razorpay_signature VARCHAR(256) NULL,
    method VARCHAR(30) NULL,
    error_code VARCHAR(100) NULL,
    error_description VARCHAR(500) NULL,
    raw_payload JSON NULL,
    paid_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_credit_topups_razorpay_order_id (razorpay_order_id),
    UNIQUE KEY uq_credit_topups_razorpay_payment_id (razorpay_payment_id),
    KEY ix_credit_topups_user_id (user_id),
    CONSTRAINT fk_credit_topups_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO wallets (user_id, balance)
SELECT id, 10 FROM users WHERE role = 'buyer';

INSERT INTO credit_transactions (user_id, amount, balance_after, type, reference_id, description)
SELECT id, 10, 10, 'signup_bonus', CAST(id AS CHAR), 'Welcome bonus' FROM users WHERE role = 'buyer';

-- migrate:down
DROP TABLE IF EXISTS credit_topups;
DROP TABLE IF EXISTS credit_transactions;
DROP TABLE IF EXISTS wallets;
