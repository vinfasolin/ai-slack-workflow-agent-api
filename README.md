# AI Slack Workflow Agent — Back-end

AI-powered Slack workflow agent back-end built with **Node.js 22**, **TypeScript**, **Fastify**, **OpenAI**, **Neon PostgreSQL**, **Drizzle ORM**, **pgvector**, **Redis**, **BullMQ**, **Pino**, **Zod**, **Vitest** and **Docker**.

This project is designed as a professional back-end foundation for internal automation workflows, Slack AI assistants, prompt management, agent/bot configuration, authenticated dashboards and asynchronous AI processing.

> **Sanitized documentation**  
> This README intentionally uses placeholders and does **not** expose production secrets, real tokens, real database URLs, real public domains, real server IPs, real Slack IDs, real workspace names or private infrastructure identifiers.

---

## Table of contents

1. [Current status](#1-current-status)
2. [Validated production status](#2-validated-production-status)
3. [Main features](#3-main-features)
4. [Tech stack](#4-tech-stack)
5. [Architecture](#5-architecture)
6. [Folder structure](#6-folder-structure)
7. [Environment variables](#7-environment-variables)
8. [Local setup](#8-local-setup)
9. [Useful scripts](#9-useful-scripts)
10. [Database and migrations](#10-database-and-migrations)
11. [Data model](#11-data-model)
12. [Authentication architecture](#12-authentication-architecture)
13. [API response pattern](#13-api-response-pattern)
14. [Public and system endpoints](#14-public-and-system-endpoints)
15. [Auth endpoints](#15-auth-endpoints)
16. [Workspace endpoints](#16-workspace-endpoints)
17. [Agent config endpoints](#17-agent-config-endpoints)
18. [Workspace prompt endpoints](#18-workspace-prompt-endpoints)
19. [Internal endpoints](#19-internal-endpoints)
20. [Jobs and workers](#20-jobs-and-workers)
21. [Slack integration](#21-slack-integration)
22. [Slack app setup](#22-slack-app-setup)
23. [Production deployment model](#23-production-deployment-model)
24. [PM2 and systemd operations](#24-pm2-and-systemd-operations)
25. [Production validation checklist](#25-production-validation-checklist)
26. [PowerShell validation examples](#26-powershell-validation-examples)
27. [CORS and front-end contract](#27-cors-and-front-end-contract)
28. [Security rules](#28-security-rules)
29. [Troubleshooting](#29-troubleshooting)
30. [What is ready for the React front-end](#30-what-is-ready-for-the-react-front-end)
31. [Suggested future improvements](#31-suggested-future-improvements)

---

## 1. Current status

The back-end has been validated locally and deployed to a VPS-like production environment behind HTTPS reverse proxy.

### Local build validation

The project was validated with:

```bash
npm run check
```

This command runs:

```bash
npm run typecheck
npm run test
npm run build
```

Validated result:

```txt
TypeScript typecheck: OK
Vitest tests: OK
Build: OK
```

Current automated test coverage includes:

```txt
tests/unit/text.util.test.ts
tests/unit/slack-signature.service.test.ts
tests/integration/health.routes.test.ts
```

Validated result:

```txt
Test Files: 3 passed
Tests: 7 passed
```

### Local runtime validation

The following runtime flows were validated with `curl.exe` on PowerShell:

```txt
GET /health
User registration with e-mail/password
User login with e-mail/password
GET /api/auth/me using Bearer token
Refresh token rotation
Logout
Refresh token revoked after logout returning 401
Workspace creation without manual seed
Workspace listing for authenticated user
Workspace lookup by ID
Workspace update
Agent config creation inside a workspace
Prompt creation linked to agentConfigId
Prompt indexing
Prompt listing filtered by agentConfigId
Vector search filtered by agentConfigId
```

### Embeddings note

Local development can run with:

```env
OPENAI_MOCK_MODE=true
```

This mode allows testing AI and embedding infrastructure without calling the real OpenAI API.

With mock embeddings, exact-text search can return `score = 1`, but semantic similarity for different wording is not meaningful.

For real semantic behavior:

```env
OPENAI_MOCK_MODE=false
OPENAI_API_KEY=<OPENAI_API_KEY>
```

Then reindex prompts.

---

## 2. Validated production status

The production deployment was validated end-to-end with the API and worker running as separate PM2 processes behind an HTTPS reverse proxy.

### Production components validated

```txt
HTTPS reverse proxy: OK
Fastify API process: OK
Worker process: OK
Redis/BullMQ queue: OK
Neon PostgreSQL connectivity: OK
OpenAI real mode: OK
Slack Events API: OK
Slack Slash Commands: OK
Slack Interactivity endpoint protection: OK
PM2 process save: OK
systemd PM2 service: enabled and active
Existing Apache/PHP services: preserved
Existing Baileys/WhatsApp service: preserved
```

### Public route pattern

Use placeholders in documentation and code examples:

```txt
<PUBLIC_BASE_URL>/health
<PUBLIC_BASE_URL>/slack/events
<PUBLIC_BASE_URL>/slack/commands
<PUBLIC_BASE_URL>/slack/interactions
```

Example:

```txt
PUBLIC_BASE_URL=https://<YOUR_DOMAIN>/<YOUR_BASE_PATH>
```

The real production domain and IP are intentionally not documented here.

### Slack routes validated in production

```txt
/slack/events
  - Slack URL verification: OK
  - Real app_mention event: OK
  - Unsigned fake request rejected with 401: OK

/slack/commands
  - /ai-summary: OK
  - /ai-tasks: OK
  - /ai-brief: OK

/slack/interactions
  - Configured in Slack App: OK
  - Unsigned fake request rejected with 401: OK
```

### Worker validation

Worker logs confirmed successful jobs with:

```txt
queueName: slack-events
jobName: process-slack-event
msg: Job completed
metadata.mock: false
```

and:

```txt
queueName: slack-commands
jobName: process-slack-command
msg: Job completed
metadata.mock: false
```

### Known production warning

BullMQ emitted the following non-blocking warning:

```txt
It is highly recommended to use a minimum Redis version of 6.2.0
Current: 6.0.x
```

This warning did not block production validation, but upgrading Redis should be planned carefully in a separate maintenance step.

---

## 3. Main features

Already implemented:

```txt
Fastify HTTP API
Modular route registration
JWT authentication
Refresh token sessions
Password hashing with argon2
Google login endpoint prepared for browser validation
CORS configured for Vite front-end
Workspaces without manual seed
Workspace membership and roles
Agent/bot configuration per workspace
Prompt management per workspace
Prompt linkage by agentConfigId
Prompt indexing
pgvector-based prompt embeddings
Internal x-api-token protected endpoints
Slack Events route
Slack Slash Commands route
Slack Interactivity route
Slack signature verification
BullMQ/Redis job queue
Worker process
OpenAI real mode and mock mode
Generated files storage
Vitest tests
Production PM2 deployment
systemd restore after reboot
```

Designed for:

```txt
AI Slack assistant
Internal automation workflows
Prompt management dashboard
Multi-workspace SaaS-style isolation
Multiple agents/bots per workspace
Async AI jobs
Future multimodal workflows
```

---

## 4. Tech stack

```txt
Runtime:
- Node.js 22+

Language:
- TypeScript

HTTP:
- Fastify 5

Validation:
- Zod

Authentication:
- @fastify/jwt
- argon2
- google-auth-library

Database:
- Neon PostgreSQL
- Drizzle ORM
- pgvector

Queues:
- Redis
- BullMQ

Logging:
- Pino

Testing:
- Vitest

AI:
- OpenAI SDK
- Mock mode for local development

DevOps:
- Docker / Docker Compose for local Redis
- PM2
- systemd
- VPS-ready deployment
- Apache reverse proxy-ready
```

---

## 5. Architecture

### High-level architecture

```txt
Slack / Front-end / Internal integrations
  -> Fastify HTTP API
  -> Authentication / Token verification
  -> Workspace membership authorization
  -> Neon PostgreSQL persistence
  -> pgvector semantic search
  -> BullMQ job queue on Redis
  -> Worker process
  -> OpenAI services
  -> Slack Web API / generated output / API response
```

### Slack-specific architecture

```txt
Slack
  -> HTTPS reverse proxy
  -> Fastify Slack route
  -> Slack signature verification
  -> Fast acknowledgement
  -> Job enqueue
  -> Worker
  -> OpenAI service
  -> Slack Web API response
```

### Dashboard-specific architecture

```txt
React front-end
  -> JWT auth
  -> Fastify API
  -> app_users / app_user_sessions
  -> slack_workspaces as app workspace
  -> workspace_members for access control
  -> agent_configs
  -> workspace_prompts
  -> workspace_prompt_embeddings
```

Long-running AI work must stay out of HTTP request/response flows and be processed by workers.

---

## 6. Folder structure

```txt
src/
├── app.ts
├── server.ts
├── worker.ts
├── config/
│   ├── auth.ts
│   ├── env.ts
│   └── slack.ts
├── db/
│   ├── client.ts
│   ├── schema.ts
│   └── repositories/
│       ├── agent-configs.repository.ts
│       ├── app-user-sessions.repository.ts
│       ├── app-users.repository.ts
│       ├── workspace-members.repository.ts
│       ├── workspace-prompt-embeddings.repository.ts
│       ├── workspace-prompts.repository.ts
│       └── workspaces.repository.ts
├── modules/
│   ├── ai/
│   ├── auth/
│   │   └── auth.service.ts
│   ├── jobs/
│   ├── prompts/
│   │   └── workspace-prompts.service.ts
│   ├── slack/
│   │   ├── slack-commands.service.ts
│   │   ├── slack-events.service.ts
│   │   ├── slack-signature.service.ts
│   │   └── slack-web.service.ts
│   └── workflows/
├── routes/
│   ├── agent-configs.routes.ts
│   ├── auth.routes.ts
│   ├── health.routes.ts
│   ├── internal-jobs.routes.ts
│   ├── internal-prompts.routes.ts
│   ├── internal.routes.ts
│   ├── slack-commands.routes.ts
│   ├── slack-events.routes.ts
│   ├── slack-interactions.routes.ts
│   ├── workspace-prompts.routes.ts
│   └── workspaces.routes.ts
├── shared/
│   ├── errors/
│   └── security/
└── types/
```

---

## 7. Environment variables

Create:

```txt
.env
```

### Development example

```env
NODE_ENV=development
HOST=127.0.0.1
PORT=3002
APP_BASE_PATH=
PUBLIC_BASE_URL=http://127.0.0.1:3002

API_TOKEN=change-me-dev-token

JWT_SECRET=change-me-local-jwt-secret-at-least-32-characters
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_EXPIRES_DAYS=30

GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com

WEB_APP_URL=http://127.0.0.1:5173
CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173

DATABASE_URL=postgresql://user:password@host/database?sslmode=require
REDIS_URL=redis://127.0.0.1:6379

SLACK_BOT_TOKEN=
SLACK_SIGNING_SECRET=

OPENAI_MOCK_MODE=true
OPENAI_API_KEY=
OPENAI_TEXT_MODEL=gpt-5.4-mini
OPENAI_VISION_MODEL=gpt-5.4-mini
OPENAI_IMAGE_MODEL=gpt-image-2
OPENAI_TRANSCRIPTION_MODEL=gpt-4o-mini-transcribe
OPENAI_TTS_MODEL=gpt-4o-mini-tts
OPENAI_TTS_VOICE=alloy
OPENAI_TTS_FORMAT=mp3
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
OPENAI_EMBEDDING_DIMENSIONS=1536

AI_DEFAULT_LANGUAGE=en-US
AI_MAX_TEXT_INPUT_CHARS=12000
AI_MAX_CONTEXT_CHARS=20000
AI_MAX_AUDIO_INPUT_MB=25
AI_ALLOW_IMAGE_GENERATION=true
AI_ALLOW_IMAGE_ANALYSIS=true
AI_ALLOW_AUDIO_TRANSCRIPTION=true
AI_ALLOW_AUDIO_GENERATION=true
AI_ALLOW_SEMANTIC_PROMPT_SEARCH=true

VECTOR_INDEX_STORAGE_MODE=pgvector
VECTOR_INDEX_VERSION=v1-pgvector-prompts
VECTOR_SEARCH_TOP_K=5
VECTOR_SEARCH_MIN_SCORE=0.62
VECTOR_JSON_EXPORT_DIR=storage/vector-indexes

GENERATED_FILES_DIR=storage/generated
ENCRYPTION_KEY=change-me-dev-encryption-key-at-least-32-chars
LOG_LEVEL=info
```

### Production example with placeholders

```env
NODE_ENV=production
HOST=127.0.0.1
PORT=<APP_PORT>
APP_BASE_PATH=
PUBLIC_BASE_URL=https://<YOUR_DOMAIN>/<YOUR_BASE_PATH>

API_TOKEN=<STRONG_INTERNAL_API_TOKEN>
JWT_SECRET=<STRONG_JWT_SECRET>
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_EXPIRES_DAYS=30

GOOGLE_CLIENT_ID=<GOOGLE_CLIENT_ID>
WEB_APP_URL=https://<YOUR_FRONTEND_DOMAIN>
CORS_ORIGINS=https://<YOUR_FRONTEND_DOMAIN>

DATABASE_URL=<NEON_POSTGRESQL_URL>
REDIS_URL=redis://127.0.0.1:6379

SLACK_BOT_TOKEN=<SLACK_BOT_TOKEN>
SLACK_SIGNING_SECRET=<SLACK_SIGNING_SECRET>

OPENAI_MOCK_MODE=false
OPENAI_API_KEY=<OPENAI_API_KEY>
OPENAI_TEXT_MODEL=gpt-5.4-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
OPENAI_EMBEDDING_DIMENSIONS=1536

VECTOR_INDEX_STORAGE_MODE=pgvector
VECTOR_INDEX_VERSION=v1-pgvector-prompts
VECTOR_SEARCH_TOP_K=5
VECTOR_SEARCH_MIN_SCORE=0.62

GENERATED_FILES_DIR=storage/generated
ENCRYPTION_KEY=<STRONG_ENCRYPTION_KEY>
LOG_LEVEL=info
```

---

## 8. Local setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create `.env`

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

If `.env.example` does not exist yet, create `.env` manually using the example above.

### 3. Start Redis locally

```bash
docker compose up -d redis
```

Validate Redis container:

```bash
docker ps
```

Expected local Redis URL:

```txt
redis://127.0.0.1:6379
```

### 4. Apply database migrations

```bash
npm run db:migrate
```

### 5. Start API

```bash
npm run dev
```

Local API:

```txt
http://127.0.0.1:3002
```

### 6. Validate health

```bash
curl http://127.0.0.1:3002/health
```

Expected:

```json
{
  "ok": true,
  "service": "ai-slack-workflow-agent",
  "environment": "development",
  "timestamp": "..."
}
```

### 7. Start worker in another terminal

```bash
npm run dev:worker
```

---

## 9. Useful scripts

```bash
npm run dev          # API in watch mode
npm run dev:worker   # Worker in watch mode
npm run build        # TypeScript build
npm run start        # Run compiled API
npm run worker       # Run compiled worker
npm run typecheck    # TypeScript check only
npm run test         # Vitest tests
npm run check        # typecheck + test + build
npm run db:generate  # Generate Drizzle migrations
npm run db:migrate   # Apply Drizzle migrations
```

---

## 10. Database and migrations

Database:

```txt
PostgreSQL / Neon
```

Vector extension:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

Embedding model:

```txt
text-embedding-3-small
```

Dimensions:

```txt
1536
```

Vector storage mode:

```env
VECTOR_INDEX_STORAGE_MODE=pgvector
```

Important migrations already created/applied in this phase:

```txt
app_users
app_user_sessions
workspace_members
agent_configs
workspace_prompts.agent_config_id
workspace_prompt_embeddings
```

Prompt embeddings are stored in:

```txt
workspace_prompt_embeddings
```

---

## 11. Data model

### app_users

Stores application users.

Main fields:

```txt
id
name
email
email_normalized
password_hash
google_sub
avatar_url
role
is_active
email_verified
last_login_at
created_at
updated_at
```

Used for:

```txt
e-mail/password registration
e-mail/password login
Google login
profile data
account state
```

### app_user_sessions

Stores refresh-token sessions.

Main fields:

```txt
id
user_id
refresh_token_hash
user_agent
ip_address
expires_at
revoked_at
created_at
updated_at
```

Used for:

```txt
refresh token rotation
logout
invalidating expired/revoked sessions
```

### slack_workspaces

Base workspace table.

Main fields:

```txt
id
slack_team_id
team_name
bot_user_id
access_token_encrypted
installed_at
created_at
updated_at
```

Important note:

```txt
Even though the table is named slack_workspaces, it is currently also used as the application workspace table.
This keeps Slack compatibility and avoids adding another workspace table at this stage.
```

### workspace_members

Links users to workspaces.

Main fields:

```txt
id
workspace_id
user_id
role
is_active
created_at
updated_at
```

Roles:

```txt
owner
admin
member
```

Permission model:

```txt
owner:
  full access
  can edit/delete workspace
  can manage agent configs
  can manage prompts

admin:
  can edit workspace
  can manage agent configs
  can manage prompts

member:
  can view workspace data
  can view agent configs
  can view/search prompts
```

### agent_configs

Agent/bot settings by workspace.

Main fields:

```txt
id
workspace_id
key
name
description
default_language
timezone
response_style
system_instructions
default_text_model
default_vision_model
default_image_model
default_transcription_model
default_tts_model
default_tts_voice
default_embedding_model
default_embedding_dimensions
allow_image_generation
allow_image_analysis
allow_audio_transcription
allow_audio_generation
allow_semantic_prompt_search
is_default
is_active
metadata_json
created_at
updated_at
```

Used for:

```txt
multiple agents per workspace
custom model settings
custom system instructions
prompt grouping by agentConfigId
```

### workspace_prompts

Stores prompts by workspace and optionally by agent.

Main fields:

```txt
id
workspace_id
agent_config_id
key
title
description
content
prompt_type
scope
language
trigger_terms_json
metadata_json
priority
is_default
is_active
last_indexed_at
content_hash
created_at
updated_at
```

Important:

```txt
agent_config_id = null means a global workspace prompt.
agent_config_id = uuid means the prompt belongs to a specific agent config.
```

### workspace_prompt_embeddings

Stores vector chunks for prompt semantic search.

Main fields:

```txt
id
workspace_id
prompt_id
prompt_key
vector_index_id
embedding_model
dimensions
chunk_index
chunk_content
embedding
source_hash
content_hash
metadata_json
created_at
updated_at
```

Search filters currently supported:

```txt
workspaceId
agentConfigId
promptType
scope
language
activeOnly
limit
minScore
```

---

## 12. Authentication architecture

### Access token

JWT access token contains:

```txt
sub
userId
sessionId
email
role
type = access
iat
exp
```

Sent by the front-end as:

```txt
Authorization: Bearer ACCESS_TOKEN
```

### Refresh token

Refresh token is an opaque random token. The database stores only its hash.

Refresh flow:

```txt
1. Client sends refreshToken.
2. Back-end hashes the received token.
3. Back-end searches an active, non-expired, non-revoked session.
4. Back-end revokes the old session.
5. Back-end creates a new session.
6. Back-end returns a new accessToken and a new refreshToken.
```

Logout flow:

```txt
1. Client sends refreshToken.
2. Back-end hashes it.
3. Back-end revokes the matching session.
4. Further refresh attempts return 401.
```

### Google login flow

Endpoint is ready:

```txt
POST /api/auth/google
```

The browser front-end will:

```txt
1. Authenticate with Google.
2. Receive Google idToken.
3. Send idToken to this back-end.
4. Back-end validates idToken using GOOGLE_CLIENT_ID.
5. Back-end creates or links the user.
6. Back-end returns its own accessToken and refreshToken.
```

This will be validated during the React front-end phase.

---

## 13. API response pattern

### Success examples

```json
{
  "ok": true,
  "user": {}
}
```

```json
{
  "ok": true,
  "workspace": {},
  "membership": {}
}
```

```json
{
  "ok": true,
  "prompts": [],
  "total": 0
}
```

### Error example

```json
{
  "ok": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "field": "optionalField"
  }
}
```

### Validation error example

```json
{
  "ok": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request data.",
    "details": {
      "email": ["Invalid email"]
    }
  }
}
```

---

## 14. Public and system endpoints

### GET /health

Returns API health.

Local:

```bash
curl http://127.0.0.1:3002/health
```

Production placeholder:

```bash
curl <PUBLIC_BASE_URL>/health
```

Response:

```json
{
  "ok": true,
  "service": "ai-slack-workflow-agent",
  "environment": "development",
  "timestamp": "..."
}
```

---

## 15. Auth endpoints

Base:

```txt
/api/auth
```

### POST /api/auth/register

Registers a user with e-mail/password.

Body:

```json
{
  "name": "Tester",
  "email": "tester@example.com",
  "password": "Password123!"
}
```

Response:

```json
{
  "ok": true,
  "user": {
    "id": "uuid",
    "name": "Tester",
    "email": "tester@example.com",
    "emailNormalized": "tester@example.com",
    "avatarUrl": null,
    "role": "user",
    "isActive": true,
    "emailVerified": false,
    "hasPassword": true,
    "hasGoogleAccount": false,
    "lastLoginAt": "date",
    "createdAt": "date",
    "updatedAt": "date"
  },
  "accessToken": "jwt",
  "refreshToken": "opaque-refresh-token",
  "tokenType": "Bearer",
  "expiresIn": "15m",
  "refreshTokenExpiresAt": "date",
  "sessionId": "uuid"
}
```

### POST /api/auth/login

Logs in with e-mail/password.

Body:

```json
{
  "email": "tester@example.com",
  "password": "Password123!"
}
```

### POST /api/auth/google

Logs in with Google idToken.

Body:

```json
{
  "idToken": "google-id-token"
}
```

### GET /api/auth/me

Requires:

```txt
Authorization: Bearer ACCESS_TOKEN
```

### PATCH /api/auth/me

Updates authenticated user profile.

Requires:

```txt
Authorization: Bearer ACCESS_TOKEN
```

Body example:

```json
{
  "name": "New Name",
  "email": "new@email.com",
  "avatarUrl": "https://example.com/avatar.png"
}
```

### PATCH /api/auth/me/password

Changes password.

Requires:

```txt
Authorization: Bearer ACCESS_TOKEN
```

Body:

```json
{
  "currentPassword": "Password123!",
  "newPassword": "NewPassword123!"
}
```

### POST /api/auth/refresh

Body:

```json
{
  "refreshToken": "refresh-token"
}
```

### POST /api/auth/logout

Body:

```json
{
  "refreshToken": "refresh-token"
}
```

---

## 16. Workspace endpoints

Base:

```txt
/api/workspaces
```

All workspace endpoints require:

```txt
Authorization: Bearer ACCESS_TOKEN
```

### GET /api/workspaces

Lists workspaces for the authenticated user.

Query params:

```txt
isActive=true|false
search=workspace name
limit=50
offset=0
```

### POST /api/workspaces

Creates a workspace and links the current user as owner.

Body:

```json
{
  "teamName": "My Workspace"
}
```

Optional Slack team id:

```json
{
  "teamName": "My Workspace",
  "slackTeamId": "T123456"
}
```

### GET /api/workspaces/:workspaceId

Gets a workspace if the user is an active member.

### PATCH /api/workspaces/:workspaceId

Allowed roles:

```txt
owner
admin
```

Body:

```json
{
  "teamName": "Updated Workspace Name"
}
```

Also accepts:

```json
{
  "botUserId": "B123456",
  "installedAt": "2026-05-27T22:00:00.000Z"
}
```

### DELETE /api/workspaces/:workspaceId

Allowed role:

```txt
owner
```

Important:

```txt
Physical deletion may fail if related records exist and foreign keys do not cascade.
```

---

## 17. Agent config endpoints

Base:

```txt
/api/workspaces/:workspaceId/agent-configs
```

All endpoints require:

```txt
Authorization: Bearer ACCESS_TOKEN
```

### GET /api/workspaces/:workspaceId/agent-configs

Lists agent configs.

Query params:

```txt
isActive=true|false
isDefault=true|false
search=agent name
limit=50
offset=0
```

### GET /api/workspaces/:workspaceId/agent-configs/default

Gets the active default agent config.

### GET /api/workspaces/:workspaceId/agent-configs/:agentConfigId

Gets agent config by ID.

### POST /api/workspaces/:workspaceId/agent-configs

Allowed roles:

```txt
owner
admin
```

Body example:

```json
{
  "key": "support-agent",
  "name": "Support Agent",
  "description": "Customer support agent",
  "defaultLanguage": "pt-BR",
  "timezone": "America/Sao_Paulo",
  "responseStyle": "professional",
  "systemInstructions": "Responda de forma objetiva, profissional e útil.",
  "isDefault": true,
  "isActive": true
}
```

Accepted fields:

```txt
key
name
description
defaultLanguage
timezone
responseStyle
systemInstructions
defaultTextModel
defaultVisionModel
defaultImageModel
defaultTranscriptionModel
defaultTtsModel
defaultTtsVoice
defaultEmbeddingModel
defaultEmbeddingDimensions
allowImageGeneration
allowImageAnalysis
allowAudioTranscription
allowAudioGeneration
allowSemanticPromptSearch
isDefault
isActive
metadataJson
```

### PATCH /api/workspaces/:workspaceId/agent-configs/:agentConfigId

Allowed roles:

```txt
owner
admin
```

Partially updates an agent config.

### POST /api/workspaces/:workspaceId/agent-configs/:agentConfigId/default

Allowed roles:

```txt
owner
admin
```

Sets the selected agent as default and unsets the previous default for the workspace.

### POST /api/workspaces/:workspaceId/agent-configs/:agentConfigId/activate

Activates an agent config.

### POST /api/workspaces/:workspaceId/agent-configs/:agentConfigId/deactivate

Deactivates an agent config.

### DELETE /api/workspaces/:workspaceId/agent-configs/:agentConfigId

Deletes an agent config.

---

## 18. Workspace prompt endpoints

Base:

```txt
/api/workspaces/:workspaceId/prompts
```

All endpoints require:

```txt
Authorization: Bearer ACCESS_TOKEN
```

### GET /api/workspaces/:workspaceId/prompts

Lists prompts.

Query params:

```txt
agentConfigId=uuid
agentConfigId=global
agentConfigId=null
agentConfigId=none
isActive=true|false
promptType=faq
scope=slack
language=pt-BR
search=text
limit=50
offset=0
```

Important:

```txt
agentConfigId=global, null or none filters prompts where agent_config_id IS NULL.
agentConfigId=uuid filters prompts for a specific agent config.
```

### GET /api/workspaces/:workspaceId/prompts/active

Lists active prompts.

### GET /api/workspaces/:workspaceId/prompts/by-key/:key

Gets prompt by key.

### GET /api/workspaces/:workspaceId/prompts/:promptId

Gets prompt by ID.

### POST /api/workspaces/:workspaceId/prompts

Allowed roles:

```txt
owner
admin
```

Creates prompt.

Body example:

```json
{
  "agentConfigId": "uuid-do-agent",
  "key": "faq-shipping",
  "title": "FAQ Shipping",
  "description": "Prompt about delivery time",
  "content": "When the customer asks about delivery time, explain that it depends on the ZIP code, shipping method and product availability.",
  "promptType": "faq",
  "scope": "slack",
  "language": "pt-BR",
  "priority": 10,
  "isDefault": true,
  "isActive": true,
  "index": true
}
```

Global prompt example:

```json
{
  "agentConfigId": null,
  "key": "global-policy",
  "title": "Global Policy",
  "content": "General workspace instructions.",
  "index": true
}
```

### PUT /api/workspaces/:workspaceId/prompts

Upserts prompt.

### PATCH /api/workspaces/:workspaceId/prompts/:promptId

Partially updates prompt.

### POST /api/workspaces/:workspaceId/prompts/:promptId/index

Indexes prompt.

Body optional:

```json
{
  "force": true,
  "includeInactive": false,
  "maxChunkChars": 2000,
  "overlapChars": 200
}
```

### POST /api/workspaces/:workspaceId/prompts/:promptId/reindex

Forces reindexing.

### DELETE /api/workspaces/:workspaceId/prompts/:promptId/embeddings

Deletes prompt embeddings.

### POST /api/workspaces/:workspaceId/prompts/:promptId/default

Sets prompt as default within this group:

```txt
workspaceId
agentConfigId
promptType
scope
language
```

Body:

```json
{
  "agentConfigId": "uuid-do-agent",
  "promptType": "faq",
  "scope": "slack",
  "language": "pt-BR"
}
```

### POST /api/workspaces/:workspaceId/prompts/:promptId/deactivate

Deactivates prompt.

### DELETE /api/workspaces/:workspaceId/prompts/:promptId

Deletes prompt.

### POST /api/workspaces/:workspaceId/prompts/search

Semantic prompt search.

Body:

```json
{
  "agentConfigId": "uuid-do-agent",
  "query": "qual é o prazo de entrega?",
  "promptType": "faq",
  "scope": "slack",
  "language": "pt-BR",
  "activeOnly": true,
  "limit": 5,
  "minScore": 0
}
```

Response example:

```json
{
  "ok": true,
  "matches": [
    {
      "id": "uuid",
      "workspaceId": "uuid",
      "agentConfigId": "uuid",
      "promptId": "uuid",
      "promptKey": "faq-shipping",
      "promptTitle": "FAQ Shipping",
      "promptType": "faq",
      "scope": "slack",
      "language": "pt-BR",
      "score": 1,
      "chunkContent": "..."
    }
  ],
  "total": 1
}
```

### POST /api/workspaces/:workspaceId/prompts/context

Builds text context from semantic search results.

Body:

```json
{
  "agentConfigId": "uuid-do-agent",
  "query": "qual é o prazo de entrega?",
  "promptType": "faq",
  "scope": "slack",
  "language": "pt-BR",
  "activeOnly": true,
  "limit": 5,
  "minScore": 0,
  "maxContextChars": 12000
}
```

Response:

```json
{
  "ok": true,
  "content": "# Prompt 1: ...",
  "matches": [],
  "total": 1
}
```

---

## 19. Internal endpoints

Internal endpoints use:

```txt
x-api-token: API_TOKEN
```

They should not be called directly by the React front-end.

### Internal status

```bash
curl -H "x-api-token: <API_TOKEN>" http://127.0.0.1:<APP_PORT>/api/status
```

Returns service configuration status without exposing secret values.

Expected important flags:

```json
{
  "ok": true,
  "redisUrlConfigured": true,
  "databaseConfigured": true,
  "slackConfigured": true,
  "openAiConfigured": true,
  "openAiMockMode": false
}
```

### Internal prompts

Base:

```txt
/api/internal/prompts/:workspaceId
```

Routes:

```txt
GET    /api/internal/prompts/:workspaceId
GET    /api/internal/prompts/:workspaceId/active
GET    /api/internal/prompts/:workspaceId/by-key/:key
GET    /api/internal/prompts/:workspaceId/:promptId
POST   /api/internal/prompts/:workspaceId
PUT    /api/internal/prompts/:workspaceId
PATCH  /api/internal/prompts/:workspaceId/:promptId
POST   /api/internal/prompts/:workspaceId/:promptId/index
POST   /api/internal/prompts/:workspaceId/:promptId/reindex
DELETE /api/internal/prompts/:workspaceId/:promptId/embeddings
POST   /api/internal/prompts/:workspaceId/:promptId/default
POST   /api/internal/prompts/:workspaceId/:promptId/deactivate
DELETE /api/internal/prompts/:workspaceId/:promptId
POST   /api/internal/prompts/:workspaceId/search
POST   /api/internal/prompts/:workspaceId/context
```

These routes also support `agentConfigId`.

### Internal workflow test

Example:

```bash
curl -X POST http://127.0.0.1:<APP_PORT>/api/internal/workflows/brief \
  -H "content-type: application/json" \
  -H "x-api-token: <API_TOKEN>" \
  -d '{"prompt":"Build a landing page for an AI automation agency"}'
```

The route returns a `jobId`. The worker processes the job asynchronously.

---

## 20. Jobs and workers

The project supports asynchronous jobs using:

```txt
Redis
BullMQ
Worker process
```

Validated job types include:

```txt
Slack event processing
Slack slash command processing
AI brief
AI summary
AI task extraction
image
speech
image-analysis
audio-transcription
```

Worker command:

```bash
npm run dev:worker
```

Production worker command:

```bash
npm run worker
```

Generated mock files are stored in:

```txt
storage/generated
```

---

## 21. Slack integration

Slack routes registered in the API:

```txt
/slack/events
/slack/commands
/slack/interactions
```

Route files:

```txt
src/routes/slack-events.routes.ts
src/routes/slack-commands.routes.ts
src/routes/slack-interactions.routes.ts
```

Slack signature validation service:

```txt
src/modules/slack/slack-signature.service.ts
```

### Production Slack URLs with placeholders

```txt
<PUBLIC_BASE_URL>/slack/events
<PUBLIC_BASE_URL>/slack/commands
<PUBLIC_BASE_URL>/slack/interactions
```

### Production Slack commands validated

```txt
/ai-summary
/ai-tasks
/ai-brief
```

### Slack scopes configured

Bot Token Scopes:

```txt
app_mentions:read
chat:write
commands
```

### Slack app behavior validated

```txt
Mention bot in a channel:
  @Your Slack App teste real em produção

Slash commands:
  /ai-summary text to summarize
  /ai-tasks text to extract tasks from
  /ai-brief text to brief
```

Expected behavior:

```txt
1. API acknowledges Slack quickly.
2. API enqueues job in BullMQ.
3. Worker processes job with OpenAI.
4. Bot posts response back to Slack.
```

---

## 22. Slack app setup

### Create app

1. Go to Slack API apps page.
2. Create app **From scratch**.
3. Choose an app name.
4. Choose the target workspace.

### Get Signing Secret

1. Open **Basic Information**.
2. Find **Signing Secret**.
3. Copy it to the production `.env` as:

```env
SLACK_SIGNING_SECRET=<SLACK_SIGNING_SECRET>
```

Never commit this value.

### Configure bot scopes

Go to **OAuth & Permissions** and add:

```txt
app_mentions:read
chat:write
commands
```

Install the app to the workspace.

Copy **Bot User OAuth Token** and add it to `.env`:

```env
SLACK_BOT_TOKEN=<SLACK_BOT_TOKEN>
```

Never commit this value.

### Configure Event Subscriptions

Enable Events and set Request URL:

```txt
<PUBLIC_BASE_URL>/slack/events
```

Subscribe to bot event:

```txt
app_mention
```

Save changes.

### Configure Slash Commands

Create three slash commands using the same Request URL:

```txt
Request URL: <PUBLIC_BASE_URL>/slack/commands
```

Commands:

```txt
Command: /ai-summary
Short Description: Generate an AI summary
Usage Hint: [text to summarize]

Command: /ai-tasks
Short Description: Extract action items with AI
Usage Hint: [text to extract tasks from]

Command: /ai-brief
Short Description: Generate an AI brief
Usage Hint: [text to brief]
```

Leave **Escape channels, users, and links sent to your app** disabled unless the application is changed to expect escaped Slack references.

### Configure Interactivity

Enable **Interactivity & Shortcuts** and set:

```txt
<PUBLIC_BASE_URL>/slack/interactions
```

This prepares the app for future buttons, shortcuts and modals.

---

## 23. Production deployment model

Recommended production shape:

```txt
HTTPS reverse proxy
  -> 127.0.0.1:<APP_PORT> Fastify API
  -> Redis private
  -> Neon PostgreSQL
  -> Worker process
```

### Reverse proxy base path pattern

```txt
/<YOUR_BASE_PATH>/
```

External public base URL:

```txt
https://<YOUR_DOMAIN>/<YOUR_BASE_PATH>
```

Internal target:

```txt
http://127.0.0.1:<APP_PORT>/
```

### Production env pattern

```env
APP_BASE_PATH=
PUBLIC_BASE_URL=https://<YOUR_DOMAIN>/<YOUR_BASE_PATH>
```

In the validated deployment, the reverse proxy strips the external base path and forwards to the Node process without requiring `APP_BASE_PATH` internally.

If a different proxy strategy is used, configure `APP_BASE_PATH` consistently with the app registration.

---

## 24. PM2 and systemd operations

### Start API and worker with PM2

Run as the isolated application user:

```bash
cd <APP_DIR>
pm2 start dist/src/server.js --name ai-slack-agent-api
pm2 start dist/src/worker.js --name ai-slack-agent-worker
```

### Restart only this application

```bash
sudo -u <APP_LINUX_USER> bash -lc '
export NVM_DIR="/home/<APP_LINUX_USER>/.nvm"
. "$NVM_DIR/nvm.sh"
nvm use 22 >/dev/null

pm2 restart ai-slack-agent-api --update-env
pm2 restart ai-slack-agent-worker --update-env
pm2 list
'
```

### Save PM2 process list

```bash
sudo -u <APP_LINUX_USER> bash -lc '
export NVM_DIR="/home/<APP_LINUX_USER>/.nvm"
. "$NVM_DIR/nvm.sh"
nvm use 22 >/dev/null

pm2 save
pm2 list
'
```

### Validate systemd service

```bash
systemctl status <PM2_SYSTEMD_SERVICE_NAME> --no-pager -l
```

Expected state:

```txt
Loaded: enabled
Active: active (running)
PM2 restores processes from the user dump file
API process online
Worker process online
```

---

## 25. Production validation checklist

Use placeholders and never print secrets.

### Health

```bash
curl -i <PUBLIC_BASE_URL>/health
```

Expected:

```txt
HTTP 200
ok: true
```

### Internal status

Run from the VPS only:

```bash
TOKEN="$(grep '^API_TOKEN=' <APP_DIR>/.env | cut -d= -f2-)"

curl -s -i \
  -H "x-api-token: $TOKEN" \
  http://127.0.0.1:<APP_PORT>/api/status
```

Expected:

```json
{
  "ok": true,
  "redisUrlConfigured": true,
  "databaseConfigured": true,
  "slackConfigured": true,
  "openAiConfigured": true,
  "openAiMockMode": false
}
```

### Events endpoint must reject unsigned fake requests

```powershell
$jsonFile = "$env:TEMP\slack-event-callback-test.json"

[System.IO.File]::WriteAllText(
  $jsonFile,
  '{
    "type": "event_callback",
    "team_id": "T_TEST",
    "api_app_id": "A_TEST",
    "event": {
      "type": "app_mention",
      "user": "U_TEST",
      "text": "<@BOT_TEST> teste sem assinatura",
      "channel": "C_TEST",
      "ts": "1716920000.000000"
    },
    "event_id": "Ev_TEST_SEM_ASSINATURA",
    "event_time": 1716920000
  }',
  (New-Object System.Text.UTF8Encoding $false)
)

curl.exe -i `
  -X POST `
  -H "Content-Type: application/json" `
  --data-binary "@$jsonFile" `
  <PUBLIC_BASE_URL>/slack/events
```

Expected:

```txt
HTTP 401
Invalid Slack signature.
```

### Interactions endpoint must reject unsigned fake requests

```powershell
curl.exe -i `
  -X POST `
  -H "Content-Type: application/x-www-form-urlencoded" `
  --data "payload={""type"":""block_actions"",""user"":{""id"":""U_TEST""}}" `
  <PUBLIC_BASE_URL>/slack/interactions
```

Expected:

```txt
HTTP 401
Invalid Slack signature.
```

### Slack real tests

In Slack channel where the app is installed:

```txt
@Your Slack App teste real em produção
```

Expected:

```txt
AI Summary response from bot
```

Slash commands:

```txt
/ai-summary teste real do slash command em produção
/ai-tasks preciso revisar o deploy, atualizar o README e testar os logs da VPS
/ai-brief preciso preparar uma entrega técnica com deploy validado, logs revisados e documentação atualizada
```

Expected:

```txt
Got it. Processing /ai-summary...
AI Summary

Got it. Processing /ai-tasks...
AI Task List

Got it. Processing /ai-brief...
AI Project Brief
```

### Worker logs

```bash
sudo -u <APP_LINUX_USER> bash -lc '
echo "===== WORKER OUT FILTRADO ====="
tail -n 300 /home/<APP_LINUX_USER>/.pm2/logs/ai-slack-agent-worker-out.log | grep -E "process-slack-command|process-slack-event|Job completed|AI Summary|AI Task|AI Project|mock|returnvalue" || true

 echo
 echo "===== WORKER ERROR RECENTE ====="
tail -n 80 /home/<APP_LINUX_USER>/.pm2/logs/ai-slack-agent-worker-error.log
'
```

Expected:

```txt
process-slack-event -> Job completed
process-slack-command -> Job completed
metadata.mock:false
```

### Final smoke test pattern

```bash
curl -s -o /dev/null -w "main site -> HTTP %{http_code}\n" https://<YOUR_DOMAIN>
curl -s -o /dev/null -w "existing service health -> HTTP %{http_code}\n" https://<YOUR_DOMAIN>/<EXISTING_SERVICE_BASE_PATH>/health
curl -s -o /dev/null -w "ai slack health -> HTTP %{http_code}\n" <PUBLIC_BASE_URL>/health
```

Expected:

```txt
HTTP 200
HTTP 200
HTTP 200
```

---

## 26. PowerShell validation examples

### Helper for JSON without BOM

```powershell
function New-JsonTempFile {
  param([string]$Json)

  $file = New-TemporaryFile
  [System.IO.File]::WriteAllText(
    $file.FullName,
    $Json,
    [System.Text.UTF8Encoding]::new($false)
  )

  return $file.FullName
}
```

### Base variables

```powershell
$base = "http://127.0.0.1:3002"
$stamp = Get-Date -Format "yyyyMMddHHmmss"

$email = "tester+$stamp@example.com"
$password = "Password123!"
$name = "Tester $stamp"
```

### Register

```powershell
$registerJson = @"
{
  "name": "$name",
  "email": "$email",
  "password": "$password"
}
"@

$registerFile = New-JsonTempFile $registerJson

$registerResponse = curl.exe -s -X POST "$base/api/auth/register" `
  -H "Content-Type: application/json" `
  --data-binary "@$registerFile" | ConvertFrom-Json

Remove-Item $registerFile

$accessToken = $registerResponse.accessToken
$refreshToken = $registerResponse.refreshToken
$userId = $registerResponse.user.id
```

### Login

```powershell
$loginJson = @"
{
  "email": "$email",
  "password": "$password"
}
"@

$loginFile = New-JsonTempFile $loginJson

$loginResponse = curl.exe -s -X POST "$base/api/auth/login" `
  -H "Content-Type: application/json" `
  --data-binary "@$loginFile" | ConvertFrom-Json

Remove-Item $loginFile

$accessToken = $loginResponse.accessToken
$refreshToken = $loginResponse.refreshToken
```

### Me

```powershell
curl.exe -s -X GET "$base/api/auth/me" `
  -H "Authorization: Bearer $accessToken" | ConvertFrom-Json
```

### Create workspace without seed

```powershell
$workspaceJson = @"
{
  "teamName": "Workspace Frontend Test $stamp"
}
"@

$workspaceFile = New-JsonTempFile $workspaceJson

$workspaceResponse = curl.exe -s -X POST "$base/api/workspaces" `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer $accessToken" `
  --data-binary "@$workspaceFile" | ConvertFrom-Json

Remove-Item $workspaceFile

$workspaceId = $workspaceResponse.workspace.id
```

### Create agent config

```powershell
$agentJson = @"
{
  "key": "frontend-agent-$stamp",
  "name": "Frontend Agent $stamp",
  "description": "Agent criado sem seed manual",
  "defaultLanguage": "pt-BR",
  "timezone": "America/Sao_Paulo",
  "responseStyle": "professional",
  "systemInstructions": "Responda de forma objetiva, profissional e útil.",
  "isDefault": true,
  "isActive": true
}
"@

$agentFile = New-JsonTempFile $agentJson

$agentResponse = curl.exe -s -X POST "$base/api/workspaces/$workspaceId/agent-configs" `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer $accessToken" `
  --data-binary "@$agentFile" | ConvertFrom-Json

Remove-Item $agentFile

$agentConfigId = $agentResponse.agentConfig.id
```

### Create prompt linked to agentConfigId

```powershell
$promptJson = @"
{
  "agentConfigId": "$agentConfigId",
  "key": "frontend-faq-$stamp",
  "title": "Frontend FAQ $stamp",
  "description": "Prompt criado em workspace sem seed manual",
  "content": "Quando o cliente perguntar sobre atendimento, explique que o suporte responde em horário comercial e solicite nome, e-mail e descrição do problema.",
  "promptType": "faq",
  "scope": "slack",
  "language": "pt-BR",
  "priority": 10,
  "isDefault": true,
  "isActive": true,
  "index": true
}
"@

$promptFile = New-JsonTempFile $promptJson

$promptResponse = curl.exe -s -X POST "$base/api/workspaces/$workspaceId/prompts" `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer $accessToken" `
  --data-binary "@$promptFile" | ConvertFrom-Json

Remove-Item $promptFile

$promptId = $promptResponse.prompt.id
```

### Search prompt by agentConfigId

```powershell
$searchJson = @"
{
  "agentConfigId": "$agentConfigId",
  "query": "Quando o cliente perguntar sobre atendimento, explique que o suporte responde em horário comercial e solicite nome, e-mail e descrição do problema.",
  "promptType": "faq",
  "scope": "slack",
  "language": "pt-BR",
  "activeOnly": true,
  "limit": 5,
  "minScore": 0
}
"@

$searchFile = New-JsonTempFile $searchJson

$searchResponse = curl.exe -s -X POST "$base/api/workspaces/$workspaceId/prompts/search" `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer $accessToken" `
  --data-binary "@$searchFile" | ConvertFrom-Json

Remove-Item $searchFile

$searchResponse.matches | Select-Object promptKey, promptTitle, agentConfigId, score, chunkContent
```

---

## 27. CORS and front-end contract

The back-end is configured to accept local Vite front-end origins:

```env
CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
```

Expected React front-end local URL:

```txt
http://localhost:5173
```

or:

```txt
http://127.0.0.1:5173
```

Front-end `.env.local` example:

```env
VITE_API_BASE_URL=http://127.0.0.1:3002
VITE_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
```

Production front-end `.env` placeholder:

```env
VITE_API_BASE_URL=https://<YOUR_DOMAIN>/<YOUR_BASE_PATH>
VITE_GOOGLE_CLIENT_ID=<GOOGLE_CLIENT_ID>
```

The front-end should store:

```txt
accessToken
refreshToken
authenticated user
selected workspace
selected agentConfig
```

Recommended first front-end screens:

```txt
1. Login / Register
2. Dashboard
3. Workspaces
4. Agents / Bots
5. Prompts by Agent
6. Account settings
```

Recommended front-end module organization:

```txt
src/
├── app/
│   ├── App.tsx
│   ├── router.tsx
│   └── providers.tsx
├── config/
│   └── env.ts
├── features/
│   ├── auth/
│   ├── workspaces/
│   ├── agents/
│   ├── prompts/
│   └── dashboard/
├── services/
│   └── api/
└── shared/
    ├── components/
    ├── hooks/
    ├── types/
    └── utils/
```

---

## 28. Security rules

Never commit:

```txt
Real DATABASE_URL
Real OPENAI_API_KEY
Real API_TOKEN
Real JWT_SECRET
Real ENCRYPTION_KEY
Real SLACK_BOT_TOKEN
Real SLACK_SIGNING_SECRET
Production certificates
Private server IPs if the repository is public
Private deployment paths if the repository is public
Any private credential
```

In production:

```txt
Use a strong JWT_SECRET.
Use a strong API_TOKEN.
Use a strong ENCRYPTION_KEY.
Set OPENAI_MOCK_MODE=false only after configuring OPENAI_API_KEY.
Set SLACK_BOT_TOKEN from the Slack App OAuth page.
Set SLACK_SIGNING_SECRET from the Slack App Basic Information page.
Keep Redis private.
Keep PostgreSQL credentials private.
Put the API behind HTTPS.
Do not expose internal ports publicly.
Run API and worker as a non-root isolated user.
Keep PM2 per project/user isolated from other applications.
Back up configs before changing reverse proxy files.
Use configtest before reloading the web server.
Reload, do not restart, when possible.
```

---

## 29. Troubleshooting

### 401 on protected dashboard routes

Check:

```txt
Authorization header exists.
Header format is Bearer ACCESS_TOKEN.
Access token is not expired.
JWT_SECRET did not change after issuing the token.
```

### 401 on internal routes

Check:

```txt
x-api-token header exists.
Value matches API_TOKEN from .env.
```

### `slackConfigured: false` on `/api/status`

Check:

```txt
SLACK_BOT_TOKEN is present and has the expected Slack bot-token prefix.
SLACK_SIGNING_SECRET is present.
The PM2 process was restarted with --update-env.
The application user owns and can read .env.
```

Safe validation command:

```bash
ENV_FILE="<APP_DIR>/.env"

BOT_TOKEN="$(grep '^SLACK_BOT_TOKEN=' "$ENV_FILE" | tail -1 | cut -d= -f2-)"
SIGNING_SECRET="$(grep '^SLACK_SIGNING_SECRET=' "$ENV_FILE" | tail -1 | cut -d= -f2-)"

echo "SLACK_BOT_TOKEN length: ${#BOT_TOKEN}"
echo "SLACK_SIGNING_SECRET length: ${#SIGNING_SECRET}"
```

Do not print the real values.

### Slack URL verification fails

Check:

```txt
PUBLIC_BASE_URL is correct.
Reverse proxy forwards the base path to Node.
/slack/events exists.
SLACK_SIGNING_SECRET is correct.
API process was restarted after editing .env.
Server time is correct.
```

### Fake unsigned Slack request returns 200

This should not happen once `SLACK_SIGNING_SECRET` is configured.

Check:

```txt
/api/status shows slackConfigured: true.
NODE_ENV production/development behavior is understood.
PM2 was restarted with --update-env.
No empty duplicate SLACK_SIGNING_SECRET line exists later in .env.
```

### Refresh returns 401

Possible causes:

```txt
refresh token expired
refresh token already rotated
refresh token revoked by logout
app_user_sessions row does not exist
```

### Workspace routes return 403

Check:

```txt
user is listed in workspace_members
membership is active
role is owner/admin/member depending on route
```

### Agent or prompt creation returns 403

The user needs one of these roles:

```txt
owner
admin
```

### Prompt search returns no matches in mock mode

With:

```env
OPENAI_MOCK_MODE=true
```

semantic similarity is not real. Test with the exact indexed text or use real OpenAI embeddings.

### BullMQ Redis warning

If logs show:

```txt
It is highly recommended to use a minimum Redis version of 6.2.0
```

then the installed Redis version is below BullMQ's recommended minimum.

This may not block simple flows, but should be treated as a future infrastructure improvement.

Upgrade carefully, especially on shared VPS environments.

---

## 30. What is ready for the React front-end

The front-end can consume these flows without manual database seed:

```txt
Register
Login
Google login endpoint integration
/me
Refresh token
Logout
Create workspace
List workspaces
Select workspace
Create agent config
List agent configs
Select agent config
Create prompt linked to agentConfigId
List prompts filtered by agentConfigId
Search prompts filtered by agentConfigId
```

Recommended first front-end flow:

```txt
1. Login/Register page
2. AuthProvider with accessToken/refreshToken
3. Workspace selector
4. Dashboard summary
5. Agent config CRUD
6. Prompt CRUD by selected agent
7. Prompt indexing/reindexing actions
8. Semantic search playground
9. Account settings
```

Production Slack integration is already validated independently of the future dashboard.

The dashboard can later show:

```txt
Slack app configured status
Workspace/agent prompt count
Last indexed prompts
Semantic search test results
Recent job status
Recent Slack command usage
```

---

## 31. Suggested future improvements

### Auth

```txt
Password reset by e-mail
E-mail verification
Rate limiting for login/register
Account deletion
Session list/revoke all sessions
```

### Workspace

```txt
Invite users to workspace
Update member role
Remove member
Soft delete workspace instead of hard delete
```

### Agents

```txt
Clone agent config
Agent testing playground
Model/capability presets
Per-agent Slack behavior
Per-agent prompt context strategy
```

### Prompts

```txt
Prompt versioning
Prompt preview/test run
Better prompt import/export
Reindex all prompts by workspace
Bulk prompt upload
Prompt quality checks
```

### Slack

```txt
Interactive buttons
Shortcuts
Modals
Thread-aware responses
Channel-specific configuration
Workspace installation flow for multiple Slack workspaces
Slack event persistence and audit trail
```

### AI

```txt
Real semantic search with OpenAI embeddings
Prompt context composition per workflow
Multimodal image/audio/file processing
Model fallback strategy
Usage and cost tracking
```

### Infrastructure

```txt
Plan Redis upgrade to 6.2+ or newer
Structured log rotation
Health monitor
Queue dashboard
Backups
Deployment automation
Zero-downtime deploy strategy
```

### Tests

```txt
Integration tests for auth
Integration tests for workspaces
Integration tests for agent configs
Integration tests for prompts
Worker tests
Slack signature integration tests
Slack command handler tests
```

### Docs

```txt
OpenAPI/Swagger
Postman/Insomnia collection
Deployment guide
Front-end integration guide
Slack setup screenshots guide
Operational runbook
```

---

## Final note

The back-end is production-validated for Slack Events, Slash Commands and async OpenAI responses.

The only validation intentionally left for the React front-end phase is browser-based Google Login, because the Google `idToken` is naturally obtained in the browser and then sent to:

```txt
POST /api/auth/google
```

