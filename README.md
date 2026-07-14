# Feature Flag Management System

A lightweight, self-hosted feature flag management system that lets organizations control which features are enabled or disabled for their users — without redeploying code.

---

## What Is a Feature Flag?

A feature flag (also called a feature toggle) is a named on/off switch stored in a database. Your application checks the flag at runtime:

- Flag is **ON** → show the feature
- Flag is **OFF** → hide the feature

This lets you deploy code but control who sees it, roll back features instantly without a new deployment, and test features with specific organizations before a full release.

---

## Project Structure

```
feature-flags/
├── backend/
│   ├── server.js          # Entire backend: Express API + MySQL + auth
│   ├── package.json       # Dependencies
│   └── node_modules/
└── public/
    ├── super-admin/
    │   └── index.html     # Super Admin UI
    ├── admin/
    │   └── index.html     # Org Admin UI
    └── user/
        └── index.html     # End User / App UI
```

---

## Tech Stack

| Layer    | Technology                          |
|----------|-------------------------------------|
| Server   | Node.js + Express                   |
| Database | MySQL 8.x (via `mysql2` driver)     |
| Auth     | JWT (jsonwebtoken) + bcrypt         |
| Frontend | Vanilla HTML / CSS / JavaScript     |

No build tools, no frontend frameworks, no external services required.

---

## Database Schema

Three tables in the `feature_flags` MySQL database:

### `organizations`
| Column     | Type         | Description              |
|------------|--------------|--------------------------|
| id         | INT (PK, AI) | Auto-increment ID        |
| name       | VARCHAR(255) | Unique org name          |
| created_at | VARCHAR(30)  | ISO timestamp            |

### `users`
| Column        | Type         | Description                  |
|---------------|--------------|------------------------------|
| id            | INT (PK, AI) | Auto-increment ID            |
| email         | VARCHAR(255) | Unique email address         |
| password_hash | VARCHAR(255) | bcrypt hashed password       |
| role          | VARCHAR(50)  | Always `org_admin`           |
| org_id        | INT          | Links to organizations.id    |
| created_at    | VARCHAR(30)  | ISO timestamp                |

### `flags`
| Column      | Type         | Description                              |
|-------------|--------------|------------------------------------------|
| id          | INT (PK, AI) | Auto-increment ID                        |
| org_id      | INT          | Links to organizations.id                |
| feature_key | VARCHAR(255) | Snake-case flag name e.g. `dark_mode`    |
| enabled     | TINYINT(1)   | 0 = disabled, 1 = enabled                |
| created_at  | VARCHAR(30)  | ISO timestamp                            |
| updated_at  | VARCHAR(30)  | ISO timestamp of last toggle             |

A `UNIQUE KEY uq_org_flag (org_id, feature_key)` constraint prevents duplicate flags per organization.

---

## Three User Roles

### 1. Super Admin
- Single system-level account (credentials set via environment variables)
- Creates and lists organizations
- Accessed at `/super-admin`

### 2. Org Admin
- One or more admins per organization
- Signs up by selecting an existing organization
- Creates, enables/disables, and deletes feature flags for their org
- Accessed at `/admin`

### 3. End User / Application
- No login required
- Queries whether a specific flag is enabled for a given org
- Accessed at `/user` (browser) or via the API directly (application integration)

---

## Authentication Flow

All protected routes use **JWT Bearer tokens**.

```
Client                          Server
  │                               │
  │  POST /api/auth/login         │
  │  { email, password }          │
  │ ─────────────────────────── ► │
  │                               │  Verify credentials
  │  { token, role, orgId }       │  Sign JWT (8h expiry)
  │ ◄ ─────────────────────────── │
  │                               │
  │  GET /api/flags               │
  │  Authorization: Bearer <token>│
  │ ─────────────────────────── ► │
  │                               │  Decode JWT → extract orgId + role
  │  [ ...flags ]                 │  Query DB for that org only
  │ ◄ ─────────────────────────── │
```

The JWT payload carries `{ role, email, id, orgId }`. The server always reads `orgId` from the token — never from the request body — so one org admin cannot access another org's flags.

---

## API Reference

### Auth

| Method | Endpoint           | Auth | Body                          | Description              |
|--------|--------------------|------|-------------------------------|--------------------------|
| POST   | /api/auth/login    | None | `{ email, password }`         | Login, returns JWT       |
| POST   | /api/auth/signup   | None | `{ email, password, orgId }`  | Register as org admin    |

### Organizations (Super Admin only)

| Method | Endpoint              | Auth         | Body          | Description         |
|--------|-----------------------|--------------|---------------|---------------------|
| GET    | /api/organizations    | super_admin  | —             | List all orgs       |
| POST   | /api/organizations    | super_admin  | `{ name }`    | Create an org       |

### Feature Flags (Org Admin only)

| Method | Endpoint          | Auth      | Body                        | Description           |
|--------|-------------------|-----------|-----------------------------|-----------------------|
| GET    | /api/flags        | org_admin | —                           | List flags for my org |
| POST   | /api/flags        | org_admin | `{ featureKey, enabled? }`  | Create a flag         |
| PATCH  | /api/flags/:id    | org_admin | `{ enabled: true\|false }`  | Toggle a flag         |
| DELETE | /api/flags/:id    | org_admin | —                           | Delete a flag         |

### Public (No Auth)

| Method | Endpoint                    | Body                        | Description                     |
|--------|-----------------------------|-----------------------------|----------------------------------|
| GET    | /api/public/organizations   | —                           | List org names (for dropdowns)   |
| POST   | /api/public/check-flag      | `{ orgId, featureKey }`     | Check if a flag is enabled       |

#### Example: Check a flag from your application

```javascript
const response = await fetch('http://localhost:3000/api/public/check-flag', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ orgId: 1, featureKey: 'dark_mode' })
});

const data = await response.json();
// {
//   featureKey: "dark_mode",
//   enabled: true,
//   exists: true,
//   organization: "Test Corp",
//   message: '"dark_mode" is ENABLED for "Test Corp"'
// }

if (data.enabled) {
  // show the feature
}
```

---

## Setup and Installation

### Prerequisites
- Node.js 18+
- MySQL 8.x or MariaDB running locally

### Step 1 — Create the database

```sql
CREATE DATABASE feature_flags;
```

### Step 2 — Install dependencies

```bash
cd backend
npm install
```

### Step 3 — Configure environment variables (optional)

| Variable           | Default                        | Description              |
|--------------------|--------------------------------|--------------------------|
| PORT               | 3000                           | Server port              |
| JWT_SECRET         | ff-jwt-secret-change-in-prod   | JWT signing secret       |
| SUPER_ADMIN_EMAIL  | superadmin@system.com          | Super admin login email  |
| SUPER_ADMIN_PASSWORD | superadmin123                | Super admin password     |
| DB_HOST            | localhost                      | MySQL host               |
| DB_PORT            | 3306                           | MySQL port               |
| DB_USER            | root                           | MySQL username           |
| DB_PASSWORD        |                                | MySQL password           |
| DB_NAME            | feature_flags                  | MySQL database name      |

### Step 4 — Start the server

```bash
# Production
DB_USER=root DB_PASSWORD=yourpassword npm start

# Development (auto-restarts on file changes)
DB_USER=root DB_PASSWORD=yourpassword npm run dev
```

The server creates all tables automatically on first start.

---

## Usage Walkthrough

### Step 1 — Super Admin creates an organization

1. Open `http://localhost:3000/super-admin`
2. Login with super admin credentials
3. Enter an organization name (e.g. `Acme Corp`) and click **Create**

### Step 2 — Org Admin registers and manages flags

1. Open `http://localhost:3000/admin`
2. Click **Sign Up**, select `Acme Corp`, enter email and password
3. After login, create a feature flag (e.g. `new_checkout`, `dark_mode`)
4. Toggle flags ON or OFF using the Enable / Disable buttons

### Step 3 — Application checks a flag

1. Open `http://localhost:3000/user` (browser demo)
2. Select `Acme Corp` from the dropdown
3. Type `dark_mode` and click **Check Feature**

Or call the API directly from any application (see API reference above).

---

## End-to-End Data Flow

```
Super Admin                  Org Admin                     App / User
     │                           │                              │
     │  1. Create "Acme Corp"    │                              │
     │──────────────────────►    │                              │
     │                           │  2. Sign up for "Acme Corp"  │
     │                           │  3. Create flag "dark_mode"  │
     │                           │     enabled = false          │
     │                           │  4. Toggle → enabled = true  │
     │                           │                              │
     │                           │        5. POST /api/public/check-flag
     │                           │           { orgId:1, featureKey:"dark_mode" }
     │                           │◄─────────────────────────────│
     │                           │        6. { enabled: true }  │
     │                           │─────────────────────────────►│
     │                           │          Show the feature     │
```

---

## Security Notes

The following defaults are intentionally simple for development. **Change them before deploying to production:**

- Set a strong `JWT_SECRET` environment variable
- Set secure `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD`
- Use a dedicated MySQL user with limited privileges instead of `root`
- Add HTTPS (TLS) in front of the server (nginx, caddy, or a cloud load balancer)
- Consider adding rate limiting (`express-rate-limit`) on auth endpoints
