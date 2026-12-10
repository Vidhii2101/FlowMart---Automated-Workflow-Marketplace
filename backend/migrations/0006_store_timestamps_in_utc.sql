-- Store every timestamp in UTC.
-- Columns the database filled in itself (created_at / updated_at defaults and
-- ON UPDATE) were written in the server's local time zone, while columns the
-- app sets (paid_at, started_at, completed_at, ...) were already UTC. The app
-- now sets each connection's time_zone to UTC; this shifts the old local-time
-- values to UTC. TIMESTAMP columns are stored as UTC by the database already.
-- The offset is read from this session, so on a server already on UTC this
-- changes nothing.

-- migrate:up
SET @offset_sec = TIME_TO_SEC(TIMEDIFF(NOW(), UTC_TIMESTAMP()));

UPDATE users SET created_at = created_at - INTERVAL @offset_sec SECOND;
UPDATE newsletter_subscriptions SET created_at = created_at - INTERVAL @offset_sec SECOND;
UPDATE password_reset_tokens SET created_at = created_at - INTERVAL @offset_sec SECOND;
UPDATE credit_transactions SET created_at = created_at - INTERVAL @offset_sec SECOND;
UPDATE payment_webhook_events SET created_at = created_at - INTERVAL @offset_sec SECOND;
UPDATE workflows SET updated_at = updated_at - INTERVAL @offset_sec SECOND WHERE updated_at IS NOT NULL;
UPDATE orders SET created_at = created_at - INTERVAL @offset_sec SECOND, updated_at = updated_at - INTERVAL @offset_sec SECOND;
UPDATE payments SET created_at = created_at - INTERVAL @offset_sec SECOND, updated_at = updated_at - INTERVAL @offset_sec SECOND;
UPDATE wallets SET created_at = created_at - INTERVAL @offset_sec SECOND, updated_at = updated_at - INTERVAL @offset_sec SECOND;
UPDATE credit_topups SET created_at = created_at - INTERVAL @offset_sec SECOND, updated_at = updated_at - INTERVAL @offset_sec SECOND;
UPDATE user_tool_connections SET created_at = created_at - INTERVAL @offset_sec SECOND, updated_at = updated_at - INTERVAL @offset_sec SECOND;
UPDATE workflow_installations SET created_at = created_at - INTERVAL @offset_sec SECOND, updated_at = updated_at - INTERVAL @offset_sec SECOND;

-- migrate:down
SET @offset_sec = TIME_TO_SEC(TIMEDIFF(NOW(), UTC_TIMESTAMP()));

UPDATE users SET created_at = created_at + INTERVAL @offset_sec SECOND;
UPDATE newsletter_subscriptions SET created_at = created_at + INTERVAL @offset_sec SECOND;
UPDATE password_reset_tokens SET created_at = created_at + INTERVAL @offset_sec SECOND;
UPDATE credit_transactions SET created_at = created_at + INTERVAL @offset_sec SECOND;
UPDATE payment_webhook_events SET created_at = created_at + INTERVAL @offset_sec SECOND;
UPDATE workflows SET updated_at = updated_at + INTERVAL @offset_sec SECOND WHERE updated_at IS NOT NULL;
UPDATE orders SET created_at = created_at + INTERVAL @offset_sec SECOND, updated_at = updated_at + INTERVAL @offset_sec SECOND;
UPDATE payments SET created_at = created_at + INTERVAL @offset_sec SECOND, updated_at = updated_at + INTERVAL @offset_sec SECOND;
UPDATE wallets SET created_at = created_at + INTERVAL @offset_sec SECOND, updated_at = updated_at + INTERVAL @offset_sec SECOND;
UPDATE credit_topups SET created_at = created_at + INTERVAL @offset_sec SECOND, updated_at = updated_at + INTERVAL @offset_sec SECOND;
UPDATE user_tool_connections SET created_at = created_at + INTERVAL @offset_sec SECOND, updated_at = updated_at + INTERVAL @offset_sec SECOND;
UPDATE workflow_installations SET created_at = created_at + INTERVAL @offset_sec SECOND, updated_at = updated_at + INTERVAL @offset_sec SECOND;
