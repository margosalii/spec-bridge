CREATE TABLE app_users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(160) NOT NULL UNIQUE,
    full_name VARCHAR(160) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE api_specifications (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    version VARCHAR(64) NOT NULL,
    raw_yaml LONGTEXT NOT NULL,
    extracted_constraints_count INT NOT NULL,
    uploaded_by VARCHAR(160) NOT NULL,
    uploaded_at TIMESTAMP(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_stories (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(64) NOT NULL UNIQUE,
    jira_issue_key VARCHAR(64),
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    acceptance_criteria TEXT NOT NULL,
    status VARCHAR(32) NOT NULL,
    revision_number INT NOT NULL DEFAULT 1,
    updated_at TIMESTAMP(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE story_revisions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    story_id BIGINT NOT NULL,
    revision_number INT NOT NULL,
    previous_description TEXT NOT NULL,
    new_description TEXT NOT NULL,
    resolution_summary VARCHAR(512) NOT NULL,
    approved_by VARCHAR(160) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT fk_rev_story FOREIGN KEY (story_id) REFERENCES user_stories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE context_beliefs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    story_id BIGINT,
    spec_id BIGINT,
    context_owner VARCHAR(32) NOT NULL,
    predicate_key VARCHAR(160) NOT NULL,
    fol_expression VARCHAR(512) NOT NULL,
    source_text TEXT NOT NULL,
    status VARCHAR(32) NOT NULL,
    confidence DOUBLE NOT NULL,
    global_invariant BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE discrepancy_alerts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    story_id BIGINT NOT NULL,
    alert_code VARCHAR(32) NOT NULL,
    z3_status VARCHAR(32) NOT NULL,
    unsat_core_formula TEXT NOT NULL,
    abduced_assumption_delta TEXT NOT NULL,
    customer_explanation TEXT NOT NULL,
    developer_explanation TEXT NOT NULL,
    resolved BOOLEAN NOT NULL DEFAULT FALSE,
    chosen_resolution VARCHAR(64),
    explanation_rating INT,
    z3_latency_ms BIGINT NOT NULL,
    total_latency_ms BIGINT NOT NULL,
    proof_hash VARCHAR(64) NOT NULL,
    detected_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT fk_alert_story FOREIGN KEY (story_id) REFERENCES user_stories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE chat_messages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    story_id BIGINT NOT NULL,
    sender_name VARCHAR(160) NOT NULL,
    sender_role VARCHAR(32) NOT NULL,
    content TEXT NOT NULL,
    masked_content TEXT,
    extracted_fol VARCHAR(512),
    linked_alert_id BIGINT,
    channel VARCHAR(32) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT fk_msg_story FOREIGN KEY (story_id) REFERENCES user_stories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_records (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    story_id BIGINT,
    pipeline_stage VARCHAR(64) NOT NULL,
    actor VARCHAR(160) NOT NULL,
    input_data TEXT NOT NULL,
    output_data TEXT NOT NULL,
    latency_ms BIGINT NOT NULL,
    sha256_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
