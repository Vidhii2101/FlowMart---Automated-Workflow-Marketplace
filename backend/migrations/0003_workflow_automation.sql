-- Workflow automation: the workflow itself is the automation (schedule flow).
-- Adds the prompt/runbook columns to workflows, plus connected apps,
-- the admin test installation, and run history.

-- migrate:up
ALTER TABLE workflows
    ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'published',
    ADD COLUMN prompt TEXT NULL,
    ADD COLUMN automation_status VARCHAR(30) NULL,
    ADD COLUMN field_schema JSON NULL,
    ADD COLUMN admin_field_values JSON NULL,
    ADD COLUMN required_tools JSON NULL,
    ADD COLUMN runbook TEXT NULL,
    ADD COLUMN llm_model VARCHAR(150) NULL,
    ADD COLUMN last_tested_execution_id VARCHAR(36) NULL,
    ADD COLUMN published_at DATETIME NULL,
    ADD COLUMN created_by INT NULL,
    ADD COLUMN updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

CREATE TABLE IF NOT EXISTS user_tool_connections (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    toolkit_slug VARCHAR(100) NOT NULL,
    connected_account_id VARCHAR(100) NOT NULL,
    account_label VARCHAR(150) NULL,
    status INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_user_tool_connections_account (connected_account_id),
    KEY ix_user_tool_connections_user_toolkit (user_id, toolkit_slug),
    CONSTRAINT fk_user_tool_connections_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS workflow_installations (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    workflow_id INT NOT NULL,
    is_admin_test TINYINT(1) NOT NULL DEFAULT 0,
    field_values JSON NULL,
    connected_accounts JSON NULL,
    connected_toolkits JSON NULL,
    tool_connection_status JSON NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'needs_connection',
    last_run_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_installation_user_workflow (user_id, workflow_id),
    KEY ix_workflow_installations_workflow_id (workflow_id),
    CONSTRAINT fk_installations_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_installations_workflow FOREIGN KEY (workflow_id) REFERENCES workflows (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS workflow_executions (
    id VARCHAR(36) NOT NULL,
    workflow_id INT NOT NULL,
    installation_id INT NOT NULL,
    user_id INT NOT NULL,
    trigger_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'queued',
    success TINYINT(1) NULL,
    inputs_snapshot JSON NULL,
    result JSON NULL,
    message TEXT NULL,
    error TEXT NULL,
    token_usage JSON NULL,
    tool_call_count INT NOT NULL DEFAULT 0,
    running_lock INT NULL,
    queued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    started_at DATETIME NULL,
    completed_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_workflow_executions_running_lock (running_lock),
    KEY ix_workflow_executions_installation (installation_id, queued_at),
    KEY ix_workflow_executions_workflow (workflow_id, queued_at),
    CONSTRAINT fk_executions_workflow FOREIGN KEY (workflow_id) REFERENCES workflows (id) ON DELETE CASCADE,
    CONSTRAINT fk_executions_installation FOREIGN KEY (installation_id) REFERENCES workflow_installations (id) ON DELETE CASCADE,
    CONSTRAINT fk_executions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- migrate:down
DROP TABLE IF EXISTS workflow_executions;
DROP TABLE IF EXISTS workflow_installations;
DROP TABLE IF EXISTS user_tool_connections;
ALTER TABLE workflows
    DROP COLUMN updated_at,
    DROP COLUMN created_by,
    DROP COLUMN published_at,
    DROP COLUMN last_tested_execution_id,
    DROP COLUMN llm_model,
    DROP COLUMN runbook,
    DROP COLUMN required_tools,
    DROP COLUMN admin_field_values,
    DROP COLUMN field_schema,
    DROP COLUMN automation_status,
    DROP COLUMN prompt,
    DROP COLUMN status;
