-- Razorpay payments: orders start as 'pending' and become 'completed' once paid.
-- payments holds one row per Razorpay order (checkout attempt);
-- payment_webhook_events makes webhook handling idempotent.

-- migrate:up
ALTER TABLE orders
    ADD COLUMN currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    ADD COLUMN razorpay_order_id VARCHAR(64) NULL,
    ADD COLUMN paid_at DATETIME NULL,
    ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    ADD UNIQUE KEY uq_orders_razorpay_order_id (razorpay_order_id);

UPDATE orders SET paid_at = created_at WHERE status = 'completed' AND paid_at IS NULL;

CREATE TABLE IF NOT EXISTS payments (
    id INT NOT NULL AUTO_INCREMENT,
    order_id INT NOT NULL,
    razorpay_order_id VARCHAR(64) NOT NULL,
    razorpay_payment_id VARCHAR(64) NULL,
    razorpay_signature VARCHAR(256) NULL,
    amount_paise INT NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    status VARCHAR(20) NOT NULL DEFAULT 'created',
    method VARCHAR(30) NULL,
    error_code VARCHAR(100) NULL,
    error_description VARCHAR(500) NULL,
    raw_payload JSON NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_payments_razorpay_order_id (razorpay_order_id),
    UNIQUE KEY uq_payments_razorpay_payment_id (razorpay_payment_id),
    KEY ix_payments_order_id (order_id),
    CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS payment_webhook_events (
    id INT NOT NULL AUTO_INCREMENT,
    event_id VARCHAR(64) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    payload JSON NULL,
    processed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_payment_webhook_events_event_id (event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- migrate:down
DROP TABLE IF EXISTS payment_webhook_events;
DROP TABLE IF EXISTS payments;
ALTER TABLE orders
    DROP INDEX uq_orders_razorpay_order_id,
    DROP COLUMN updated_at,
    DROP COLUMN paid_at,
    DROP COLUMN razorpay_order_id,
    DROP COLUMN currency;
