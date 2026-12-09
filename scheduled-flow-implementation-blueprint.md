# End-to-End Scheduled Automation Flow Blueprint

This document is a build-ready plan for implementing a reliable scheduled-automation system in another backend. It is derived from the schedule flow in this repository and is written so that an engineer or another LLM can implement the same behavior in a different stack.

The system supports:

- Creating an automation from a title and natural-language prompt.
- Discovering required input fields and external tools.
- Connecting or selecting the user's external accounts.
- Generating and storing a deterministic runbook.
- Translating natural-language timing into validated cron plus timezone.
- Running automatically when the schedule is due.
- Running the same automation immediately with a **Run now** action.
- Persisting every attempt in execution history.
- Preventing duplicate execution across workers.
- Handling credits, failures, restarts, soft deletion, and recovery.

Sections 8–11 cover the parts that are specific to this stack: connected apps and tool requirements (Composio), runbook generation, storage and replay, and the agent runtime (OpenAI Agents SDK plus the Composio Tool Router).

## 1. Reference architecture

Use these logical components, regardless of framework:

1. **Task API** — creates the user-owned task definition.
2. **Schedule API** — owns setup, requirements, schedule activation, stop, run-now, and history endpoints.
3. **Schedule domain service** — owns state transitions and orchestration. Controllers should not implement scheduling rules.
4. **Requirement analyzer** — determines required fields, defaults, and external tools.
5. **Connection resolver** — finds existing accounts, creates OAuth links when needed, and validates selected connections.
6. **Runbook generator** — converts the user prompt into an executable, tool-aware instruction set.
7. **Schedule parser** — converts natural language to cron, timezone, and readable text.
8. **Scheduler worker** — periodically claims due schedules.
9. **Execution worker/runner** — invokes the agent or job engine and records the outcome.
10. **Credit/billing service** — checks balance before work and charges actual usage after work.
11. **History and reporting service** — exposes execution records and optional summaries.

Recommended production deployment:

```text
Client
  |
  v
Schedule API ---> SQL database <--- Scheduler workers
  |                    ^                    |
  |                    |                    v
  +--> OAuth/tools ----+------------> Execution queue/workers
                                            |
                                            v
                                      Agent/tool providers
```

The current reference implementation runs the scheduler loop inside the API process and polls every 30 seconds. This is acceptable for a small deployment, but a separate worker or durable queue is safer once multiple API replicas or long-running executions are introduced.

## 2. Core data model

Keep the task definition, schedule configuration, and execution attempt as separate records. This separation is essential: stopping or editing a schedule must not erase history.

### 2.1 Task definition

`automation_tasks`

| Field | Purpose |
|---|---|
| `id` | Stable task identifier exposed to the UI and used for access checks. |
| `title` | User-facing name. Enforce uniqueness according to product scope. |
| `prompt` | Original user intent. |
| `execution_type` | Manual, scheduled, or another supported mode. |
| `created_by` | Owner/billing user. |
| `model_id` | Default model. |
| `is_scheduled` | Denormalized UI flag; never use it as the only source of truth. |
| `visibility`, `organization_id`, `department_id` | Sharing and authorization scope. |
| `deleted_at` | Soft deletion timestamp. |
| `created_at`, `updated_at` | Audit timestamps. |

### 2.2 Schedule flow

`scheduled_flows`

| Field | Purpose |
|---|---|
| `id` | Stable flow/version identifier. |
| `task_id` | Foreign key to the task definition. |
| `owner_id` | Identity used for tools and billing lookup. |
| `title`, `user_prompt` | Snapshot of the task at flow creation. |
| `required_field_schema` | JSON schema/list describing required inputs. |
| `required_fields` | Resolved values/defaults used by the runbook. Never store secrets here. |
| `required_tools` | Normalized toolkit requirements. |
| `tool_connection_status` | Connection/selection status for setup UI. |
| `connected_accounts` | Selected external account identifiers. |
| `connected_toolkits` | Toolkits available at execution time. |
| `runbook` | Generated executable instructions. Version it if runbooks can change. |
| `cron` | Validated five-field cron expression, or equivalent schedule representation. |
| `timezone` | IANA timezone, for example `Asia/Kolkata`. |
| `human_readable_schedule` | Display text. It is not the execution source of truth. |
| `status` | Lifecycle state described below. |
| `last_run_at` | Last attempted execution time. |
| `next_run_at` | Next occurrence stored in UTC for efficient polling. |
| `last_error` | Sanitized setup or execution error. |
| `deleted_at` | Soft deletion timestamp. |
| `created_at`, `updated_at` | Audit timestamps. |

Recommended indexes:

```sql
INDEX scheduled_due (status, next_run_at, deleted_at)
INDEX scheduled_task (task_id, deleted_at)
INDEX scheduled_owner (owner_id, deleted_at)
```

Enforce at most one active flow per task. If drafts are allowed, permit multiple draft versions only when all older drafts are explicitly retired and no active flow exists.

### 2.3 Execution attempt

`scheduled_flow_executions`

| Field | Purpose |
|---|---|
| `id` | Unique attempt ID. |
| `flow_id`, `task_id` | Foreign keys for lookup and history. |
| `owner_id` | Billing/audit identity snapshot. |
| `trigger_type` | `scheduled`, `run_now`, `retry`, or `manual`. |
| `status` | `queued`, `running`, `completed`, `failed`, `skipped`, `cancelled`. |
| `success` | Business success, separate from transport completion. |
| `started_at`, `completed_at` | Timing. |
| `result` | Structured output, tool trace summary, and usage metadata. Redact secrets. |
| `message` | User-facing summary. |
| `error` | Sanitized failure details. |
| `attempt_key` | Optional idempotency key for deduplication. |
| `created_at`, `updated_at`, `deleted_at` | Audit and soft-delete support. |

Do not overwrite an execution record for a later attempt. One trigger occurrence equals one execution record.

## 3. State machine

### 3.1 Setup states

```text
created task
    |
    v
needs_connection <-----------------------+
    |                                     |
    v                                     |
needs_requirements ----------------------+  (missing input/connection)
    |
    v
runbook_ready
    |
    v
needs_schedule ---> needs_clarification
    |                       |
    +-----------------------+ (corrected schedule)
    |
    v
active ---> running ---> active       (scheduled flow)
  |          |             |
  |          +-----------> failed
  v
paused / deleted
```

Use these states or equivalent:

- `needs_connection`: at least one required toolkit has no usable selected connection.
- `needs_requirements`: required user inputs are missing.
- `runbook_ready`: runbook exists, but schedule has not been activated.
- `needs_schedule`: requirements and runbook are complete.
- `needs_clarification`: the schedule text is ambiguous.
- `active`: cron and timezone are valid and `next_run_at` is populated.
- `running`: one execution currently owns the flow lock.
- `failed`: the last execution failed; decide whether the schedule remains active or requires repair. The reference flow changes to `failed` on an unexpected execution exception, so the reactivation policy must be explicit.
- `paused`: schedule intentionally stopped or disabled.
- `needs_credits`: optional but recommended state when a due run cannot start because the owner has no balance.

### 3.2 State invariants

Implement and test these invariants:

1. `active` requires a non-null valid cron, timezone, and `next_run_at`.
2. `running` must have an associated running execution.
3. A task cannot be edited while its active schedule exists, or edits must create a new flow version.
4. A soft-deleted flow is never picked by the scheduler.
5. A stopped flow has no `next_run_at` and no longer has an active task flag.
6. An execution is terminal only when `completed`, `failed`, `skipped`, or `cancelled`.
7. `execution.status == completed` does not necessarily mean `success == true`; business success is a separate classification.
8. Every terminal execution has `completed_at`.

## 4. End-to-end setup flow

### Step 0 — Create the task

`POST /manual-tasks/create`

Request:

```json
{
  "title": "Send a weekly sales summary",
  "execution_type": "scheduled",
  "prompt": "Read the sales spreadsheet, summarize the previous week, and send it to the finance channel.",
  "model_id": "optional-model-id",
  "visibility": "private-or-department-or-organization"
}
```

Validate title, prompt, model, visibility, ownership, organization membership, and duplicate title rules. Store the task first so it has a stable ID that can be referenced by the entire setup wizard.

### Step 1 — Analyze the task

`POST /schedules`

Request:

```json
{
  "task_id": "task-uuid",
  "model_id": "optional-model-id"
}
```

Actions:

1. Authorize the caller against the task.
2. Check the wallet before paid LLM analysis.
3. Lock/recheck the task so two setup requests cannot create competing active flows.
4. Create a flow ID.
5. Ask the requirement analyzer for strict JSON:

```json
{
  "required_fields": [
    {"key": "recipient", "label": "Recipient", "type": "string", "required": true, "reason": "..."}
  ],
  "detected_values": {},
  "detected_defaults": {},
  "required_tools": [
    {"toolkit": "slack", "required_connection": true, "reason": "..."}
  ]
}
```

6. Normalize aliases and reject malformed/unknown toolkits.
7. Resolve existing connections under the real user identity (section 8.3).
8. Return a `connection_required` item for toolkits with no account; the client connects through the connections API (section 8.4).
9. Return setup data to the UI, including missing fields, connection options, logos, and the flow ID.
10. Persist the flow as `needs_connection`, `needs_requirements`, or `runbook_ready`.

Persist the complete internal connection status, even if the response intentionally hides internal fields.

### Step 2 — Submit fields and connections

`POST /schedules/requirements`

Request:

```json
{
  "flow_id": "flow-uuid",
  "fields": {"recipient": "#finance"},
  "connection_ids": ["user-connection-row-id"]
}
```

Actions:

1. Authorize access to the flow and verify the caller can manage it.
2. Merge submitted values over detected/default values.
3. Validate every required field server-side. Do not trust the client-generated form.
4. Resolve connections again and validate that each selected connection belongs to the user and the required toolkit.
5. If anything is missing, keep the flow in `needs_connection` or `needs_requirements` and return actionable setup data.
6. Generate the runbook using the original prompt, resolved fields, and connected toolkit list.
7. Store the runbook and resolved configuration.
8. Transition to `needs_schedule`.

See section 8 for connection resolution and section 9 for runbook generation and storage. The generated runbook should be deterministic and self-contained enough for unattended execution. It should specify tool order, required inputs, success criteria, failure behavior, and a compact completion report format.

### Step 3 — Set and activate the schedule

`POST /schedules/schedule`

Request:

```json
{
  "flow_id": "flow-uuid",
  "schedule_text": "Every Monday at 9:00 AM",
  "timezone": "Asia/Kolkata",
  "model_id": "optional-model-id"
}
```

Actions:

1. Authorize the flow.
2. Require a stored runbook.
3. Validate the timezone using the IANA timezone database.
4. Ask a schedule parser for strict JSON:

```json
{
  "status": "parsed",
  "cron": "0 9 * * 1",
  "timezone": "Asia/Kolkata",
  "human_readable": "Every Monday at 9:00 AM"
}
```

For ambiguous text, return `needs_clarification` and ask the client for a more precise time. Never activate a schedule from an invalid or guessed cron.

5. Validate the returned cron with a real cron parser.
6. Calculate the next occurrence in the requested timezone.
7. Convert `next_run_at` to UTC for storage.
8. In one transaction, save cron/timezone/readable text/next run, set flow status to `active`, and set the task's denormalized scheduled flag.

The user-facing readable schedule is for display only. The scheduler must use the validated cron and timezone.

## 5. Scheduler loop and due-run claiming

A scheduler tick should be cheap and safe to run from multiple workers.

Pseudo-code:

```python
async def scheduler_tick(limit=10):
    now = utc_now()
    due_flows = db.query(Flow).join(Task).where(
        Flow.status == "active",
        Flow.next_run_at <= now,
        Flow.deleted_at.is_(None),
        Task.deleted_at.is_(None),
    ).order_by(Flow.next_run_at.asc()).limit(limit)

    for flow in due_flows:
        await run_due(flow.id)
```

For a low-volume system, the due query plus a database/distributed lock is sufficient. For a production queue, atomically claim the occurrence first:

```sql
UPDATE scheduled_flows
SET claim_token = :worker_token,
    claim_until = :lease_until
WHERE id = :flow_id
  AND status = 'active'
  AND next_run_at <= :now
  AND (claim_until IS NULL OR claim_until < :now);
```

Only the worker that updated one row may enqueue/execute the run. Use a lease so a crashed worker can be recovered.

The reference implementation uses a MySQL named lock (`GET_LOCK('scheduled-flow:<flow_id>', 0)`) held for the entire execution. If using another database, replace it with a provider-supported advisory lock, Redis lock with lease/renewal, or a queue-level unique claim. The lock must cover both execution and recovery.

### Due execution rules

1. Re-read the flow after acquiring the lock.
2. Skip if deleted, paused, not active, or no longer due.
3. Check credits before creating expensive work.
4. If credits are insufficient, create a failed/blocked execution record, set `needs_credits`, store a clear error, and do not run the agent.
5. Create an execution record with `trigger_type = scheduled` and `status = running`.
6. Mark the flow `running`.
7. Execute the runbook.
8. On completion, classify business success independently from transport completion.
9. Set the next occurrence from the original cron and timezone, not from the current wall-clock plus an interval.
10. Return the flow to `active` if recurring, or to `runbook_ready` for one-shot/non-cron flows.

Avoid a fixed `next_run_at += interval` calculation because it mishandles daylight-saving changes, missed ticks, and irregular cron expressions.

## 6. Run now behavior

Expose a dedicated action:

`POST /schedules/run-now`

Request:

```json
{
  "task_id": "task-uuid"
}
```

The endpoint may accept `flow_id` instead; accepting `task_id` is convenient for the UI because the task list already has it. Resolve the active/non-deleted flow for that task, then use the same execution function as scheduled runs.

### Required semantics

- Run now is an immediate execution of the stored runbook.
- It must not change the configured cron or `next_run_at`.
- It must appear in execution history with `trigger_type = run_now`.
- It must use the same tool connections, model selection, credit charging, output validation, reporting, and cleanup as a scheduled run.
- It must acquire the same per-flow lock. If a scheduled run is already running, return a conflict or a clear `skipped/already_running` result; never start a second concurrent run accidentally.
- It should work for any flow with a valid runbook, even if the schedule is currently paused, if product policy permits. If the product requires `active`, enforce that explicitly and document it.
- It must not require the next cron occurrence to be due.
- It must return an execution ID so the client can poll history or a separate execution endpoint.

### Run-now sequence

```text
Client presses Run now
        |
        v
Authorize task/flow + check credits
        |
        v
Resolve flow and acquire flow lock
        |
        +--> lock unavailable: return already_running
        |
        v
Create execution(trigger=run_now, status=running)
        |
        v
Execute stored runbook with current-date context
        |
        v
Charge actual usage + classify result
        |
        v
Persist terminal execution result
        |
        v
Return execution_id, status, summary
```

Section 9.3 shows how the reference replays the stored runbook for Run now, and section 9.4 lists where it differs from these semantics.

Do not implement Run now by setting `next_run_at = now` and waiting for the polling loop. That creates race conditions, poor latency, incorrect history, and can alter the user's schedule.

## 7. Shared execution engine

Use one function with a trigger parameter:

```python
async def execute_flow(flow_id: str, trigger_type: str) -> ExecutionResult:
    with flow_lock(flow_id) as acquired:
        if not acquired:
            return skipped("already_running")

        flow = load_current_flow(flow_id)
        validate_executable(flow, trigger_type)
        check_and_reserve_credits(flow.owner_id)
        execution = create_running_execution(flow, trigger_type)
        mark_flow_running(flow)

        try:
            result = await agent.run(
                runbook=add_current_date_context(flow.runbook, flow.timezone),
                tools=flow.connected_toolkits,
                accounts=flow.connected_accounts,
                strict=True,
                correlation_id=execution.id,
            )
            usage = result.usage
            charge_actual_usage(flow.owner_id, usage)
            success, failure_reason = classify_result(result)
            save_completed_execution(execution, result, success, failure_reason)
            restore_flow_after_success(flow)
            return completed(execution, result)
        except Exception as exc:
            charge_usage_if_available(exc)
            save_failed_execution(execution, sanitized_error(exc))
            mark_flow_failed_or_reactivate(flow, policy="explicit")
            return failed(execution)
        finally:
            cleanup_agent_session(execution.id)
```

The reference flow uses a unique chat/session ID per execution, such as `scheduled_flow:<flow_id>:<execution_id>`, and clears it in `finally`. Keep this pattern to prevent context leakage between runs and unbounded session-cache growth.

Include current-date context in the runbook at execution time. A stored runbook may say “previous week” or “today”; it must be interpreted relative to the configured timezone and the actual execution date.

## 8. Connected apps and tool requirements

A scheduled run has no user present, so every external account it touches must be decided at setup time and pinned onto the flow. This section describes how required tools are discovered, how they map to the user's connected accounts, and what is stored so an unattended run (scheduled or Run now) uses exactly those accounts.

### 8.1 Concepts

| Concept | What it is | Where it lives |
|---|---|---|
| **Toolkit** | An external app the agent can act on (Gmail, Google Sheets, Slack, Jira, …). Identified by the Composio toolkit slug, for example `gmail` or `googlesheets`. | `toolkits` catalog table (seeded from Composio; `is_enabled`, `no_auth`, `logo_url`, `auth_schemes`). |
| **Connected account** | One OAuth-authorized account of one toolkit, owned by one user, for example a specific Gmail inbox. Composio issues its ID (`ca_...`). | Composio is the source of truth for whether it still works. The app's ownership record is `user_tool_connections`. |
| **Composio user ID** | The namespace Composio files connected accounts under. Exactly one per app user: `user_<app_user_id>`. | Derived by `composio_user_id()`; never stored separately and never derived from a task, chat, or client value. |
| **Connection row** | The app's record that *this* user owns *this* connected account for *this* toolkit, with a label and status. A user may have several per toolkit. | `user_tool_connections` (`user_id`, `toolkit_slug`, `connected_account_id`, `identity_name`, `account_label`, `status`). |

Key design rule: **one Composio identity per app user, shared by chat, code chat and schedules.** An account connected anywhere in the product is reusable by a schedule without a new OAuth round-trip. Multiple accounts for the same toolkit coexist under that one identity through Composio's multi-account support. They are told apart by `connected_account_id`, not by a separate identity.

Connection row status values (`ConnectionStatus`): `0 INITIATED` (OAuth link issued, popup not finished), `1 ACTIVE` (verified with Composio; the only status that counts as connected), `2 DISCONNECTED` (row kept for history), `3–5 EXPIRED/FAILED/REVOKED` (reserved for a future sync).

### 8.2 Detecting what a task needs

During `POST /schedules`, the requirement analyzer LLM call returns `required_tools` together with `required_fields`. The rules that matter for tools:

1. Base `required_tools` on the **description only**, never the title; titles are cosmetic and often reused.
2. Classify every value the workflow consumes as `user_input`, `detected_value`, `default`, `tool_output`, `llm_generated` or `runtime_context`. Only an absent `user_input` becomes a required field. For example, a sheet ID the user must name is a field, but email bodies that an earlier Gmail step reads are not.
3. A toolkit is required only when the description asks for an action on it, not merely because it is connected.

Then normalize on the server, never trusting the LLM output as-is:

```python
def normalize_required_tools(items):
    out, seen = [], set()
    for item in items:
        tool = canonical_tool(item.get("toolkit"))      # aliases: mail→gmail, google_sheets→sheets, ...
        if tool not in SUPPORTED_TOOLS or tool in seen:  # allowlist of schedulable toolkits
            continue
        seen.add(tool)
        out.append({"toolkit": tool, "reason": item.get("reason"),
                    "required_connection": item.get("required_connection", True)})
    return out
```

Keep two name spaces explicit and convert at the boundary:

- **Internal short alias** (`sheets`, `calendar`, `gmail`) used in the flow's `required_tools`, `connected_accounts` keys and `connected_toolkits`.
- **Real Composio slug** (`googlesheets`, `googlecalendar`, `gmail`) used for the catalog, `user_tool_connections.toolkit_slug`, the connections API and the Tool Router session. Convert with `SUPPORTED_TOOLS[alias].lower()`.

Sending an alias where a real slug is expected fails silently. For example, `POST /connections/connect` with `sheets` returns 404 because the catalog only has `googlesheets`.

### 8.3 Resolving each required toolkit to an account

For every normalized required tool, the connection resolver produces exactly one of four outcomes:

| Outcome | Condition | Returned to UI | Flow effect |
|---|---|---|---|
| **Connected** | The user has ACTIVE rows for the toolkit **and** one of the submitted `connection_ids` matches one of them. | `connected: true`, `connected_account_id`. | Added to `connected_accounts[toolkit] = [ca_id]` and `connected_toolkits`. |
| **Needs selection** | The user has ≥1 ACTIVE row but none was picked yet (or the earlier pick is no longer active). | `needs_selection: true`, `accounts: [{connection_id, label}]`. | Stays `needs_connection`. |
| **Zero connections** | No ACTIVE row for the toolkit. | A `connection_required` item: real slug, logo, message, `callback_url` carrying `flow_id`. | Stays `needs_connection`. |
| **Unsupported / error** | Toolkit not in the allowlist, or link creation failed. | `error` text. | Stays `needs_connection`. |

Always ask the user to pick, even when exactly one account exists. Auto-selecting silently is how a schedule ends up mailing from the wrong inbox after the user adds a second account.

`connection_ids` are **`user_tool_connections` row IDs**, not Composio account IDs and not keyed by toolkit. The server matches each ID to whichever toolkit's ACTIVE-account list contains it, so the client never has to say which toolkit an ID belongs to, and an ID that belongs to another user can never match.

### 8.4 Connecting a missing account (OAuth)

The setup UI uses the same connections API as the integrations page and chat:

```text
UI: connection_required item for toolkit "gmail"
   |
   v
POST /connections/connect {toolkit: "gmail", identity_name?}
   |  - toolkit must be enabled in the catalog
   |  - per-toolkit active-account cap enforced
   |  - stale INITIATED rows for this user/toolkit purged (Composio + DB)
   |  - Composio Tool Router session -> COMPOSIO_MANAGE_CONNECTIONS -> redirect_url
   |  - insert user_tool_connections row, status INITIATED
   v
{connection_id, connection_url}  --> browser opens connection_url (provider OAuth)
   |
   v
OAuth provider -> Composio -> OAUTH_REDIRECT_URI?task_id=...&tool=...&flow_id=...
   |
   v
POST /connections/connect {connection_id}       (finalize)
   |  - GET Composio /connected_accounts/{id}; if ACTIVE -> row status ACTIVE
   v
UI calls POST /schedules/requirements again with connection_ids=[...]
   -> the toolkit now resolves as "needs selection"/"connected"
```

Rules:

- Create links through the **Tool Router** (`composio.create(...).tools()` → `COMPOSIO_MANAGE_CONNECTIONS`), the same mechanism the agent later uses to *see* the account. Accounts created through the plain `connected_accounts.link()` API start as `INITIATED` and are not reliably recognized by a Tool Router session, even when the Connected Accounts API reports them `ACTIVE`.
- Insert the connection row **before** redirecting, and only mark it ACTIVE after verifying with Composio. Never trust the callback query string as proof of success.
- The flow does not change on OAuth completion by itself. The client re-submits requirements, and the resolver re-reads ACTIVE rows. This keeps one code path for “already connected” and “just connected”.

### 8.5 What is stored on the flow

After a successful `POST /schedules/requirements`:

```json
{
  "required_tools": [{"toolkit": "sheets", "reason": "...", "required_connection": true},
                     {"toolkit": "gmail",  "reason": "...", "required_connection": true}],
  "tool_connection_status": [ /* full resolver output, including internal fields */ ],
  "connected_accounts": {"sheets": ["ca_8f2..."], "gmail": ["ca_41b..."]},
  "connected_toolkits": ["sheets", "gmail"]
}
```

- `connected_accounts` stores **Composio connected-account IDs only**, never tokens. The tokens stay in Composio.
- `connected_toolkits` is the exact list the runbook was generated against and the list the executor declares on the Tool Router session.
- `tool_connection_status` is persisted unfiltered, even though the API response hides zero-connection entries in favour of `connection_required`.

### 8.6 Connections at execution time

Every run, scheduled or Run now, builds a Composio session pinned to the stored accounts:

```python
session = composio.create(
    user_id=composio_user_id(flow.user_id),
    toolkits=router_slugs(flow.connected_toolkits),             # ["googlesheets", "gmail"]
    connected_accounts=router_accounts(flow.connected_accounts), # {"googlesheets": ["ca_8f2..."], ...}
    manage_connections={"callback_url": ...},
)
```

The agent can only act through toolkits declared on the session and the accounts pinned for them. It never picks an account by itself during an unattended run.

### 8.7 Keeping connections and schedules consistent

| Event | Required behavior | Reference status |
|---|---|---|
| User disconnects an account | Delete it on Composio, set the row `DISCONNECTED`, then **stop every non-deleted flow whose `connected_accounts` contains that ID** (`JSON_SEARCH(connected_accounts, 'one', :ca_id)`). Stopping happens after the disconnect commits; a failure to stop one flow is logged, not raised. | Implemented in `disconnect_connection_service`. |
| Token expired or revoked at the provider | Before running, verify each pinned account is still ACTIVE (`GET /connected_accounts/{id}`). If one is not, record a failed execution with a “reconnect <toolkit>” message and move the flow to `needs_connection` instead of letting the agent fail mid-run. | **Not implemented.** The run proceeds, the tool call fails, and result classification marks it unsuccessful. Recommended addition. |
| User adds a second account for a toolkit | No effect on existing flows; they stay pinned to the chosen account. | Implemented by pinning. |
| Toolkit disabled in the catalog | Block new setups. For existing flows, decide explicitly whether to stop them. | Not handled. |

## 9. Runbook: generation, storage, and replay

The runbook is the compiled, self-contained instruction set that every execution replays. It is the reason Run now and scheduled runs behave identically: neither re-reads the original prompt or re-analyzes requirements. Both replay the stored runbook against the stored accounts.

### 9.1 Generation

The runbook is generated once, at the end of `POST /schedules/requirements`, only after all required fields are present and every required toolkit resolved to a connected account.

Generator input (sent as JSON in the user message):

```json
{
  "title": "Send a weekly sales summary",
  "user_prompt": "Read the sales spreadsheet, summarize the previous week, and send it to the finance channel.",
  "connected_tools": ["googlesheets", "slack"],
  "required_fields": {"spreadsheet": "Sales 2026", "channel": "#finance"}
}
```

The generator system prompt (`RUNBOOK_GENERATOR_SYSTEM_PROMPT`) requires the output to:

- be plain text, executable as-is, needing **zero user input**, with no unresolved placeholders;
- use only the supplied field values and only the connected tools;
- name, for every tool-output dependency, the exact source step, target step and copied fields;
- tell the executor to **fail** on empty or malformed source data rather than use sample data;
- give exact headers and column mapping for tabular writes, and keep headers separate from data rows;
- state an idempotency rule: append, upsert, clear-and-rewrite, skip duplicates, or create-new-every-run;
- include a dedicated step that produces the full text of any generated content (summary, email body);
- contain the title, the original request, the connected tools, the field values, step-by-step instructions, a no-user-interaction rule and a failure-handling rule.

Settings: text completion, temperature `0.2`, using the flow's selected model unless `SCHEDULE_RUNBOOK_LLM_MODEL` overrides it. Record its token usage against the flow.

### 9.2 Storage

| Column | Content |
|---|---|
| `scheduled_flows.runbook` | The generated runbook text (`TEXT`). |
| `scheduled_flows.required_fields` | The merged field values the runbook was compiled with. |
| `scheduled_flows.connected_accounts` / `connected_toolkits` | The accounts and toolkits the runbook was compiled against. |
| `scheduled_flows.llm_model_id` | The model used for setup and execution (falls back to the task's `model_id`). |
| `scheduled_flows.title` / `user_prompt` | Snapshot of the task at flow creation. |

Treat these five as **one versioned unit**. A runbook is only valid together with the fields and accounts it was compiled against. Changing any of them should regenerate the runbook, which in practice means creating a new flow version.

The reference stores the runbook in place with no version number. Editing an active schedule is prevented rather than versioned. If your product allows edits, add `runbook_version` and copy it onto each execution record so history shows which runbook produced which result.

The runbook must not contain secrets. It may contain user-supplied business values (recipients, sheet names), so treat it as user data when logging.

### 9.3 Replay: Run now and scheduled runs

Both triggers call the same execution routine (`_execute_flow_now`), so they replay the runbook identically:

```text
                     POST /schedules/run-now                 scheduler tick (every 30s)
                     {scheduled_and_manual_tasks_id}         due flows: active, next_run_at <= now
                               |                                        |
                    auth + org + wallet check                           |
                               |                                        |
                    resolve non-deleted flow by task id                 |
                               v                                        v
                         _run_flow_now(scheduled=False)     _run_flow_now(scheduled=True)
                               |                                        |
                               +-------> GET_LOCK('scheduled-flow:<id>', 0) <--------+
                                              |  not acquired -> {"status":"skipped"}
                                              v
                      re-read flow (skip if deleted; Run now refuses status=running,
                      scheduled run requires status=active and next_run_at <= now)
                                              |
                              scheduled only: credit preflight -> needs_credits
                                              v
                                       _execute_flow_now
                    1. require flow.runbook, else "Runbook is not ready"
                    2. insert execution(status=running)
                    3. resolve billing user (task.created_by) and model config
                    4. flow.status = running
                    5. message = add_current_date_context(runbook, flow.timezone)
                               + "Execute this task without asking me any questions."
                    6. agent_chat_service.run(message, SCHEDULED_RUNBOOK_INSTRUCTIONS,
                               connected_toolkits, connected_accounts,
                               chatroom_id="scheduled_flow:<flow>:<execution>",
                               temperature=0, max_turns=30, max_tokens=3000)
                    7. charge execution tokens + tool calls
                    8. parse completion JSON, validate the tool log, classify success
                    9. optional reporting summary + user-facing status summary (charged)
                   10. execution -> completed (success true/false) or failed
                   11. flow -> active (recompute next_run_at) or runbook_ready if no cron
                   12. finally: clear the per-execution agent session
```

**Date context.** `add_current_date_context` prepends today, yesterday, tomorrow and the days either side in the flow's timezone, but only when the runbook contains relative-date language. The executor instructions make that block authoritative and require explicit ISO dates in tool calls. That is how one stored runbook saying “previous week” works on every run.

**Executor contract.** `SCHEDULED_RUNBOOK_INSTRUCTIONS` forces the agent to finish with one JSON object:

```json
{
  "agent_response": "User-readable result including generated content and links",
  "task_complete": true,
  "completion_reason": "Brief explanation",
  "completed_outcomes": [{"outcome": "Summary posted to #finance", "evidence_step_keys": ["step_3_slack"]}],
  "incomplete_outcomes": []
}
```

`evidence_step_keys` must refer to real step keys from this run's tool execution log, so a claimed side effect is traceable to an actual tool call.

**Result validation**, in order:

1. `parse_scheduled_completion` splits `agent_response` from the completion report.
2. `scheduled_runbook_failure_reason` checks the extracted tool log. It fails when no tool ran but toolkits were required, when only failed calls exist, or when a required connected toolkit never had a successful call.
3. `_classify_task_success` accepts `task_complete: true` directly. Otherwise, or when no report exists, it asks an LLM classifier to compare the request, the runbook and the actual tool inputs and outputs.
4. The execution row records `status=completed` with `success` true or false and a user-facing `message`. Uncaught exceptions record `status=failed`.

### 9.4 Run now: reference specifics and gaps

What the reference does today, against the target semantics in section 6:

| Aspect | Reference behavior | Recommendation |
|---|---|---|
| Request | `POST /schedules/run-now` with `{"scheduled_and_manual_tasks_id": "..."}`. | Fine. Optionally also accept `flow_id`. |
| Eligibility | Any non-deleted flow with a runbook. Allowed when `active`, `failed`, `runbook_ready` or `needs_schedule`. Rejected when `running` (“requires recovery”). | Document this. Note that a successful Run now on a `failed` flow with a cron **reactivates** it (status → `active`). |
| Concurrency | Same MySQL named lock as scheduled runs. Returns `skipped` if held. | Map `skipped` to HTTP 409 `already_running` instead of a generic failure. |
| Credits | Wallet checked in the route only. The locked path re-checks credits only for scheduled runs. | Repeat the check inside the lock for Run now too (section 12). |
| Sync vs async | The HTTP request awaits the entire agent run (up to 30 turns). | Return `execution_id` immediately and run in a worker. Long runs will hit proxy timeouts. |
| Trigger type | `scheduled_flow_executions` has **no `trigger_type` column**, so history cannot tell Run now from scheduled runs. | Add `trigger_type` (and `runbook_version`). |
| `next_run_at` | Recomputed from cron after every run, including Run now. This normally yields the same next occurrence. | Leave `next_run_at` untouched on Run now. |
| Connection check | None before running. | Add the account preflight from section 8.7. |

## 10. Agent runtime: OpenAI Agents SDK + Composio

### 10.1 Libraries

| Package | Version | Used for |
|---|---|---|
| `openai-agents` | 0.17.4 | `Agent`, `Runner`, `RunConfig`, `ModelSettings`, `SQLiteSession`, `FunctionTool`, tool input guardrails, `set_default_openai_client`, `set_default_openai_api`. |
| `openai` | latest | `AsyncOpenAI` client for OpenAI or OpenRouter. |
| `composio` | 0.13.1 | `Composio` client: Tool Router sessions, connected accounts, tool catalog, direct tool execution. |
| `composio-openai-agents` | 0.13.1 | `OpenAIAgentsProvider`, which makes `session.tools()` return OpenAI Agents SDK `FunctionTool`s. |
| `langchain-openai` / `langchain-core` | latest | `ChatOpenAI` for the **setup-time** LLM calls (requirement analyzer, runbook generator, schedule parser, classifier). Not used for execution. |

Two LLM paths exist on purpose. Setup calls are single-shot JSON or text completions (LangChain `ChatOpenAI.ainvoke` with temperature fallback). Execution is a multi-turn tool-calling agent (OpenAI Agents SDK). A new backend can use one client for both as long as the setup calls stay single-shot and strictly parsed.

### 10.2 Model client setup

```python
from openai import AsyncOpenAI
from agents import set_default_openai_client, set_default_openai_api

if provider == "openrouter":
    client = AsyncOpenAI(api_key=OPENROUTER_API_KEY,
                         base_url="https://openrouter.ai/api/v1",
                         default_headers={"HTTP-Referer": ..., "X-Title": ...})
    set_default_openai_client(client)
    set_default_openai_api("chat_completions")   # OpenRouter has no Responses API
else:
    set_default_openai_client(AsyncOpenAI(api_key=OPENAI_API_KEY))
```

The provider and model come from the flow's `llm_model_id` (table `llm_models`: `provider`, `model`, pricing, `billing_multiplier`). For OpenRouter the model ID is prefixed so the SDK routes it through the chat-completions model wrapper.

### 10.3 Building the agent for a scheduled run

```python
from composio import Composio
from composio_openai_agents import OpenAIAgentsProvider
from agents import Agent, Runner, RunConfig, SQLiteSession

composio = Composio(provider=OpenAIAgentsProvider())   # reads COMPOSIO_API_KEY

session = composio.create(                              # Composio Tool Router session
    user_id=f"user_{owner_id}",
    toolkits=["googlesheets", "slack"],                 # from flow.connected_toolkits
    connected_accounts={"googlesheets": ["ca_..."], "slack": ["ca_..."]},
    manage_connections={"callback_url": oauth_callback},
)
tools = session.tools()          # FunctionTools: the Composio meta tools below
tools = wrap_with_guardrails(tools)   # placeholder-argument guard, account guard, ...

agent = Agent(
    name="Composio Assistant",
    instructions=SCHEDULED_RUNBOOK_INSTRUCTIONS,
    tools=tools,
    model=model_name,
    model_settings=ModelSettings(max_tokens=3000, temperature=0.0),
)

result = await Runner.run(
    agent,
    input=dated_runbook + "\n\nExecute this task without asking me any questions.",
    session=SQLiteSession(session_id=f"scheduled_flow:{flow_id}:{execution_id}", db_path=...),
    run_config=RunConfig(model=..., workflow_name="scheduled-runbook-via-chat",
                         trace_metadata={"flow_id": flow_id, "mode": "scheduled"},
                         tracing_disabled=True),
    max_turns=30,
)
```

Composio Tool Router meta tools the agent receives:

| Tool | Purpose in a scheduled run |
|---|---|
| `COMPOSIO_SEARCH_TOOLS` | Find the right action slug for a step (for example `GOOGLESHEETS_VALUES_GET`). |
| `COMPOSIO_GET_TOOL_SCHEMAS` | Fetch the input schema for an action, so arguments come from the schema rather than guesses. |
| `COMPOSIO_MULTI_EXECUTE_TOOL` | Execute one or more actions against the pinned connected accounts. This is where side effects happen. |
| `COMPOSIO_MANAGE_CONNECTIONS` | Create or inspect connections. Not expected during unattended runs; a call here means an account is missing. |
| `COMPOSIO_REMOTE_WORKBENCH` / `COMPOSIO_REMOTE_BASH_TOOL` | Sandbox for processing large tool outputs. |

The reference also appends its own function tools (`REPORT_PENDING_QUESTION`, `SELECT_TOOLKIT_CONNECTION`, …) and wraps every tool with guardrails. One guardrail rejects fabricated placeholder arguments. Others enforce account confirmation for multi-account toolkits. For schedules the accounts are already pinned, so those account notices do not fire.

### 10.4 After the run

- **Tool trace.** `extract_turn_tool_state(result)` walks the SDK's `ToolCallItem` and `ToolCallOutputItem` objects. It unpacks each `COMPOSIO_MULTI_EXECUTE_TOOL` call into per-action entries `{step_key, tool, slug, status, input, output}` (the `execution_log`) and counts router/meta calls (`router_tool_call_count`). This log is the evidence used by result validation and billing.
- **Usage.** `result.turn_usage` gives input and output tokens. The charge is `log_and_deduct_token_usage_for_user_id(task.created_by, ..., source="scheduled_flow_execution", tool_call_count=len(execution_log) + router_tool_call_count)`, priced from the `llm_models` row.
- **Session cleanup.** The per-execution `SQLiteSession` is cleared in `finally` so run N never sees run N-1's conversation.

### 10.5 Notes for a port

- `strict=True` is passed by the scheduler into `agent_chat_service.run` but is **not read anywhere** in agent construction. Tool restriction comes only from the session's `toolkits=` list. Either implement strict mode (for example, reject any action whose toolkit is not in `connected_toolkits` with a tool input guardrail) or drop the flag.
- Keep `temperature=0`, a bounded `max_turns` and a bounded `max_tokens` for unattended runs. They are configurable through `SCHEDULE_AGENT_RUN_MAX_TURNS` and `SCHEDULE_AGENT_RUN_MAX_TOKENS`.
- Use a fresh Composio session and a fresh agent memory session per execution. Do not reuse a chat's session ID.

## 11. Other Composio integration points

| Capability | How the reference does it | Notes |
|---|---|---|
| **Identity** | `composio_user_id(app_user_id)` → `user_<id>`; idempotent on already-prefixed input; raises on empty. | Never fall back to a shared or empty namespace. That would pool users' credentials. |
| **Auth configs** | `get_or_create_auth_config(toolkit)`: `GET /auth_configs?toolkit_slug=` and pick an `ENABLED` one, else `POST /auth_configs` with `use_composio_managed_auth`. A 409 is retried as a fetch. | Only used by the legacy link path. The Tool Router path manages auth configs itself. Use custom auth configs if you need your own OAuth app branding or scopes. |
| **Connection link (preferred)** | `generate_connection_link_via_router`: `composio.create(user_id, toolkits=[slug], manage_connections={callback_url}, multi_account={"enable": True})` → invoke `COMPOSIO_MANAGE_CONNECTIONS` → `redirect_url`, then `connected_accounts.list(user_ids, toolkit_slugs)` to get the pending account ID. | Used by `POST /connections/connect`. |
| **Connection link (legacy)** | `generate_connection_link`: `connected_accounts.link(user_id, auth_config_id, callback_url, allow_multiple=True)`. | Still called by schedule setup for zero-connection toolkits. The URL is stored in `tool_connection_status` but filtered out of the response in favour of `connection_required`, so it mostly creates an unused `INITIATED` account. **Recommended:** remove this call from schedule setup and rely on `/connections/connect`. |
| **Find an active account** | `check_active_connection`: `GET /connected_accounts?user_ids=&toolkit_slugs=` (plural, otherwise the filter is ignored). | Schedules resolve accounts from `user_tool_connections` instead, which also gives labels and ownership. |
| **Verify an account** | `verify_connection(ca_id)`: `GET /connected_accounts/{id}`, active when `status == "ACTIVE"`. | Used when finalizing a connection. Use it for the pre-run check in section 8.7 too. |
| **Delete an account** | `composio.connected_accounts.delete(ca_id)`; a `NotFoundError` counts as success. | Followed by stopping the schedules that use it. |
| **Toolkit catalog and logos** | `toolkits` table seeded by a cron job from Composio; logos from `toolkits.logo_url`, then `composio_apps_list.json`, then `https://logos.composio.dev/api/<slug>`. | Return `logo_url` with every tool requirement so the UI needs no extra lookup. |
| **Direct execution (no agent)** | `execute_meta_tool(slug, ..., arguments)` → `composio.tools.execute(slug, user_id=..., arguments=..., dangerously_skip_version_check=True)`, with batch support for a list of argument sets. Schemas come from `composio.tools.get_raw_composio_tool_by_slug(slug)`. | Not used by schedules today. A good basis for a future deterministic replay mode that runs a recorded tool sequence without an LLM. |
| **Execution logging** | `print_composio_execution_log` prints a per-step table of tool, slug, status, input and output. | Redact before shipping to a log store (section 15). |

Environment variables:

| Variable | Purpose |
|---|---|
| `COMPOSIO_API_KEY` | Required for every Composio call. |
| `COMPOSIO_BASE_URL` | REST base, default `https://backend.composio.dev/api/v3.1`. |
| `OAUTH_REDIRECT_URI` | Where Composio sends the browser after OAuth; the frontend reads `task_id`, `tool` and `flow_id` from it. |
| `OPENAI_API_KEY` / `OPENROUTER_API_KEY` / `OPENROUTER_BASE_URL` | Model provider for the Agents SDK and LangChain. |
| `AGENT_LLM_MODEL`, `SCHEDULE_RUNBOOK_LLM_MODEL` | Default execution model; optional override for runbook generation. |
| `SCHEDULE_AGENT_RUN_MAX_TURNS`, `SCHEDULE_AGENT_RUN_MAX_TOKENS` | Bounds for unattended runs (defaults 30 and 3000). |

Allowlist drift: the schedulable toolkit allowlist (`SUPPORTED_TOOLS` in `app/tools/composio_client.py`, 14 toolkits) differs from the one in `app/handlers/composio_client.py` (5 toolkits, different aliases) and from the catalog (any enabled toolkit). Keep **one** allowlist, ideally a `schedulable` flag on the `toolkits` table, so a toolkit users can connect is not silently dropped by `normalize_required_tools`.

## 12. Credits and billing

Separate these two operations:

1. **Preflight** — determine whether the owner can start a run.
2. **Settlement** — charge actual input/output/tool usage after the run.

For scheduled execution, preflight must happen inside the locked execution path before invoking the agent. For Run now, the API can reject obviously empty wallets early, but the execution service must repeat the check to avoid races.

Store usage in the execution result:

```json
{
  "token_usage": {
    "execution": {"input_tokens": 0, "output_tokens": 0, "total_tokens": 0},
    "summary": {"input_tokens": 0, "output_tokens": 0, "total_tokens": 0},
    "total": {"input_tokens": 0, "output_tokens": 0, "total_tokens": 0}
  },
  "tool_call_count": 0
}
```

Make billing idempotent by keying the charge to `execution_id` and usage component. A retry of a network request must not double-charge.

## 13. Failure, retry, and restart policy

### Failure classes

- **Setup validation failure** — return a 4xx response; do not create an execution.
- **LLM analysis/parser failure** — keep the flow in its previous setup state and return a retryable error.
- **Missing connection/field** — persist the appropriate setup state and actionable data.
- **Insufficient credits** — create a visible blocked/failed attempt and move to `needs_credits` if that is the product policy.
- **Agent/tool failure** — create a failed execution with sanitized error and preserve diagnostics in logs/traces.
- **Business failure** — execution transport completed, but `success = false`; keep the recurrence policy explicit.
- **Worker crash** — recover abandoned `running` rows at startup or through a watchdog.

### Restart recovery

At worker startup:

1. Find flows with `status = running` and executions with `status = running`.
2. Acquire the same flow lock before changing anything.
3. Verify that another worker does not still hold the lock.
4. Mark abandoned executions failed with a restart reason.
5. Do not replay the same occurrence automatically when external side effects may already have happened.
6. For recurring flows, calculate the next future cron occurrence and set flow back to `active`.
7. For non-recurring flows, return to `runbook_ready` or an explicit recovery state.

If the business operation is idempotent, a retry policy may be added later. It must be a deliberate product decision, not an accidental replay after a process crash.

## 14. API contract

Minimum endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/manual-tasks/create` | Create the task definition. |
| `POST` | `/schedules` | Analyze prompt and create setup flow. |
| `POST` | `/schedules/requirements` | Submit fields and selected connections; generate runbook. |
| `POST` | `/schedules/schedule` | Parse and activate cron/timezone. |
| `POST` | `/schedules/run-now` | Immediately execute stored runbook. |
| `DELETE` | `/schedules/{task_id}` | Stop schedule using soft deletion/pause semantics. |
| `GET` | `/schedules/execution-history/{task_id}` | Paginated execution history with date filters. |
| `POST` | `/schedules/execution-history/delete` | Soft-delete selected history rows if allowed. |
| `GET` | `/schedules/{flow_id}` | Optional current setup/status endpoint. |
| `GET` | `/executions/{execution_id}` | Optional polling endpoint for asynchronous Run now. |

All endpoints must use the same authorization helper and task/flow ownership rules. A shared task may be readable by a department/organization while schedule management remains owner/admin-only.

Recommended response shape:

```json
{
  "success": true,
  "message": "...",
  "data": {
    "flow_id": "...",
    "task_id": "...",
    "status": "active",
    "execution_id": "...",
    "next_run_at": "2026-12-14T03:30:00Z"
  }
}
```

Never return provider secrets, OAuth tokens, raw internal stack traces, or unrestricted tool traces to the client.

## 15. Authorization and security checklist

- Authorize the task before loading its flow; never rely on a client-supplied owner ID.
- Distinguish read access from manage/stop/delete access.
- Validate selected connection IDs against both the authenticated user and required toolkit.
- Store external account IDs, not access tokens, in the flow record.
- Encrypt secrets in the connection subsystem.
- Redact credentials and personal data from logs, execution results, and LLM prompts where possible.
- Treat generated runbooks as untrusted generated content; tool invocation still needs allowlists and server-side validation.
- Apply rate limits to setup analysis, Run now, and connection-link creation.
- Add per-user and per-flow concurrency limits.
- Make delete/history actions soft-delete and auditable.

## 16. Observability

Every setup call and execution should carry:

- `request_id`
- `flow_id`
- `task_id`
- `execution_id`
- `owner_id` or a privacy-safe user reference
- `trigger_type`
- selected model/provider
- toolkit names, not secrets
- duration and outcome
- token/tool usage

Metrics:

- due flows found, claimed, skipped, and failed
- execution latency p50/p95/p99
- success rate by flow/toolkit/provider
- lock contention rate
- abandoned running executions
- insufficient-credit occurrences
- parser clarification rate
- queue age and worker health
- billing settlement failures

Alert on a growing due backlog, repeated lock failures, executions stuck in `running`, and billing failures.

## 17. Testing plan

### Unit tests

- Cron validation and next-occurrence calculation across timezones and DST.
- Natural-language parser accepted/rejected output normalization.
- Requirement-field merging and required-field validation.
- Toolkit alias normalization and connection selection.
- State transition guards and invariants.
- Result classification: transport success versus business success.
- Sanitization of errors and results.

### Integration tests

- Full setup: task → analysis → requirements → runbook → schedule activation.
- Missing field returns the correct setup state.
- Missing connection returns OAuth/selection instructions.
- Ambiguous schedule does not activate.
- Active schedule persists UTC `next_run_at`.
- Scheduler picks only due, active, non-deleted flows.
- Run now executes immediately without changing `next_run_at`.
- Run now creates a history record with `trigger_type = run_now`.
- Scheduled run creates a history record with `trigger_type = scheduled`.
- Stop prevents future scheduled execution while preserving history.
- History pagination, sorting, date filtering, and soft deletion.
- Insufficient credits do not invoke the agent.

### Concurrency and recovery tests

- Two scheduler workers claim the same due flow; exactly one executes.
- Run now races with a scheduled tick; exactly one executes.
- A second Run now while running returns `already_running`.
- Worker crash after creating an execution is recovered safely.
- Worker crash after an external side effect does not replay blindly.
- Schedule is edited/stopped while an execution is running; completion does not resurrect the old schedule.
- Billing settlement retry is idempotent.

### Contract tests

Test response fields and status codes used by the UI, especially setup states, connection options, `execution_id`, `next_run_at`, and wallet balance fields.

## 18. Implementation order

Build in this order:

1. Define enums, database tables, indexes, foreign keys, and soft-delete rules.
2. Implement task creation and authorization.
3. Implement flow setup state machine without LLM calls using fixtures.
4. Add requirement analysis with strict schema validation.
5. Add connection resolution and OAuth selection flow.
6. Add runbook generation and persistence.
7. Add schedule parsing, cron validation, timezone handling, and next-run calculation.
8. Implement the shared execution service and execution history.
9. Implement Run now through the shared execution service.
10. Implement scheduler polling/claiming and worker startup recovery.
11. Add credits, idempotent billing, reporting summaries, and observability.
12. Add concurrency/recovery tests and run a staged rollout.

## 19. Acceptance criteria

The implementation is complete when all of the following are true:

- A user can create a task and finish setup without manually writing cron.
- The API clearly identifies missing fields and missing connections.
- A valid schedule activates with a correct timezone and UTC next-run timestamp.
- A worker executes each due occurrence at most once under normal operation.
- The Run now button starts an immediate execution and does not alter the configured schedule.
- Both trigger types appear in execution history with distinct trigger metadata.
- A running flow cannot be concurrently executed by another worker or Run now request.
- Credits are checked before execution and actual usage is charged once.
- Failures are visible, sanitized, and do not silently leave flows stuck in `running`.
- Restart recovery prevents accidental replay of potentially side-effecting work.
- Stopping a schedule prevents future runs while preserving past executions.
- Authorization is enforced for every task, flow, connection, and history operation.
- The full flow is covered by unit, integration, concurrency, and recovery tests.

## 20. Mapping to this repository

The reference implementation is organized as follows:

| Concern | Reference location |
|---|---|
| Schedule HTTP routes and access checks | `app/api/schedules/routes.py` |
| Schedule request schemas | `app/api/schedules/schemas.py` |
| Task creation/listing/editing | `app/api/manual_task/` and `app/services/manual_task_service.py` |
| Task model | `app/models/scheduled_and_manual_task.py` |
| Flow model | `app/models/scheduled_flow.py` |
| Execution model | `app/models/scheduled_flow_execution.py` |
| Setup, parsing, runbook, stop, run-now, history | `app/services/schedule_runbook_service.py` |
| Due-flow selection and credit preflight | `app/scheduler/schedule_executor.py` |
| Polling loop and startup recovery | `app/scheduler/scheduler.py` |
| Cross-process flow lock | `app/scheduler/flow_lock.py` |
| Agent execution | `app/services/agent_chat_service.py` (`execute_scheduled_runbook`) |
| Database creation/migrations | `migrations/018_create_scheduled_flow_tables.py`, `migrations/031_add_columns_to_scheduled_flow_executions.py`, and later schedule migrations |
| Application startup/shutdown | `app/main.py` |
| Wallet checks and usage settlement | `app/services/wallet_service.py` |
| Composio user identity | `app/tools/composio_identity.py` |
| Composio SDK singletons, schedulable allowlist, direct execute | `app/tools/composio_client.py` |
| Link, verify, delete connected accounts; auth configs | `app/tools/connection_checker.py` |
| Connections API (connect, finalize, disconnect, stop affected schedules) | `app/api/connections/routes.py`, `app/services/tool_connection_service.py` |
| Toolkit catalog and connection rows | `app/models/toolkit.py`, `app/models/user_tool_connection.py`, `app/constants/connection_status.py` |
| Analyzer, runbook generator and parser prompts | `app/prompts/schedule_prompts.py` |
| Executor instructions (`SCHEDULED_RUNBOOK_INSTRUCTIONS`), agent and Tool Router session | `app/services/agent_chat_service.py` (`_build_agent`, `run`) |
| Tool-call log extraction from SDK results | `app/services/agent_tool_extractor.py` |
| Execution-time date context | `app/utils/date_context.py` |
| Setup-time LLM client (LangChain) | `app/llm/client.py` |

Important reference behaviors to preserve or consciously improve:

1. The worker polls due rows and uses a MySQL named lock held across the run.
2. Startup recovery uses the same lock and marks abandoned runs failed rather than replaying them.
3. Stopping a schedule soft-deletes the flow, clears the task schedule flag, and preserves execution history.
4. The current Run now endpoint resolves by scheduled task ID and invokes the same flow execution path without checking cron due time.
5. The current execution record can be `completed` while `success` is false; downstream clients must inspect both fields.
6. Scheduled credit exhaustion moves the flow to `needs_credits` and records a failed execution.
7. The scheduler is started from the API application's startup hook. For multiple API replicas, move claiming/execution to a dedicated worker or add a robust distributed claim mechanism.
8. The generated runbook and connection configuration are snapshots. If accounts, permissions, or models change, validate or refresh them before execution.
9. Disconnecting an account stops every flow pinned to it. Provider-side token expiry is not checked before a run (section 8.7).
10. Execution records have no `trigger_type`, and Run now executes synchronously inside the HTTP request (section 9.4).
11. `strict=True` is passed to the agent but has no effect (section 10.5). Schedule setup still creates an unused legacy Composio link for zero-connection toolkits (section 11).

This blueprint should be adapted to the target system's queue, database, authentication, agent runtime, and billing model, but the separation between task, flow, execution, scheduler, and Run now is the essential design.
