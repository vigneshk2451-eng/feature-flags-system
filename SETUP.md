# Setup & Running Guide

Step-by-step instructions to get the Feature Flag Management System running on your machine.

---

## Prerequisites

Make sure the following are installed before you begin:

| Software  | Minimum Version | Check Command         |
|-----------|-----------------|-----------------------|
| Node.js   | 18.x            | `node --version`      |
| npm       | 9.x             | `npm --version`       |
| MySQL     | 8.x             | `mysql --version`     |

---

## 1. Clone or Download the Project

If you have the project as a ZIP, extract it. If using git:

```bash
git clone <repository-url>
cd feature-flags
```

Your folder should look like this:

```
feature-flags/
├── backend/
│   ├── server.js
│   └── package.json
└── public/
    ├── super-admin/index.html
    ├── admin/index.html
    └── user/index.html
```

---

## 2. Set Up MySQL

### 2a. Start MySQL server

Make sure your MySQL server is running. On Windows you can start it from Services or run:

```bash
# Windows (if installed as a service)
net start MySQL80

# macOS (Homebrew)
brew services start mysql

# Linux
sudo systemctl start mysql
```

### 2b. Create the database

Open the MySQL shell:

```bash
mysql -u root -p
```

Then run:

```sql
CREATE DATABASE feature_flags;
EXIT;
```

> The application creates all tables automatically on first start — you only need to create the database.

---

## 3. Install Node.js Dependencies

```bash
cd backend
npm install
```

Expected output:

```
added 96 packages, and audited 96 packages
found 0 vulnerabilities
```

---

## 4. Configure Environment Variables

The server uses sensible defaults, but you must set your MySQL credentials.

### Option A — Inline (quickest)

Pass variables directly when starting the server:

```bash
DB_USER=root DB_PASSWORD=yourpassword npm start
```

### Option B — .env file (recommended)

Create a file called `.env` inside the `backend/` folder:

```
PORT=3000
JWT_SECRET=change-this-to-a-long-random-string

SUPER_ADMIN_EMAIL=superadmin@system.com
SUPER_ADMIN_PASSWORD=superadmin123

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=yourpassword
DB_NAME=feature_flags
```

Then install `dotenv` and load it, or use a tool like `dotenv-cli`:

```bash
npm install dotenv-cli --save-dev
```

Update `package.json` scripts:

```json
"scripts": {
  "start": "dotenv -e .env node server.js",
  "dev":   "dotenv -e .env npx nodemon server.js"
}
```

Then simply run:

```bash
npm start
```

### All Available Environment Variables

| Variable              | Default                       | Description                        |
|-----------------------|-------------------------------|------------------------------------|
| `PORT`                | `3000`                        | Port the server listens on         |
| `JWT_SECRET`          | `ff-jwt-secret-change-in-prod`| Secret used to sign JWT tokens     |
| `SUPER_ADMIN_EMAIL`   | `superadmin@system.com`       | Super admin login email            |
| `SUPER_ADMIN_PASSWORD`| `superadmin123`               | Super admin login password         |
| `DB_HOST`             | `localhost`                   | MySQL server hostname              |
| `DB_PORT`             | `3306`                        | MySQL server port                  |
| `DB_USER`             | `root`                        | MySQL username                     |
| `DB_PASSWORD`         | *(empty)*                     | MySQL password                     |
| `DB_NAME`             | `feature_flags`               | MySQL database name                |

---

## 5. Start the Server

### Production mode

```bash
cd backend
DB_USER=root DB_PASSWORD=yourpassword npm start
```

### Development mode (auto-restarts on file changes)

```bash
cd backend
DB_USER=root DB_PASSWORD=yourpassword npm run dev
```

### Expected startup output

```
Feature Flags System  →  http://localhost:3000
  Super Admin UI  →  http://localhost:3000/super-admin
  Admin UI        →  http://localhost:3000/admin
  User UI         →  http://localhost:3000/user

Super Admin credentials
  email:    superadmin@system.com
  password: superadmin123
```

> On first run, the server automatically creates the `organizations`, `users`, and `flags` tables in MySQL.

---

## 6. Open the Application

Open your browser and navigate to the relevant page for your role:

| Role        | URL                                    | Purpose                         |
|-------------|----------------------------------------|---------------------------------|
| Super Admin | http://localhost:3000/super-admin      | Create and manage organizations |
| Org Admin   | http://localhost:3000/admin            | Manage feature flags            |
| End User    | http://localhost:3000/user             | Check if a flag is enabled      |

---

## 7. First-Time Usage

Follow these steps in order on a fresh setup:

### Step 1 — Login as Super Admin

- Go to `http://localhost:3000/super-admin`
- Login with:
  - Email: `superadmin@system.com`
  - Password: `superadmin123`

### Step 2 — Create an Organization

- Enter a name (e.g. `Acme Corp`) and click **Create**
- Note the Organization ID shown in the table — you'll need it for signup

### Step 3 — Sign Up as Org Admin

- Go to `http://localhost:3000/admin`
- Click the **Sign Up** tab
- Select your organization from the dropdown
- Enter an email and password, then click **Create Account**

### Step 4 — Create a Feature Flag

- After login, enter a feature key (e.g. `dark_mode`) in the **Add Feature Flag** form
- Optionally check **Enable immediately**
- Click **Add Flag**

### Step 5 — Check a Flag

- Go to `http://localhost:3000/user`
- Select your organization
- Type `dark_mode` and click **Check Feature**

---

## 8. Verify MySQL Tables

After first run, confirm the tables were created:

```bash
mysql -u root -p feature_flags
```

```sql
SHOW TABLES;
-- organizations
-- users
-- flags

DESCRIBE flags;
DESCRIBE organizations;
DESCRIBE users;
```

---

## 9. Running on a Different Port

```bash
PORT=8080 DB_USER=root DB_PASSWORD=yourpassword npm start
```

Then access the app at `http://localhost:8080`.

---

## 10. Stopping the Server

Press `Ctrl + C` in the terminal where the server is running.

---

## Troubleshooting

### `Error: connect ECONNREFUSED 127.0.0.1:3306`
MySQL is not running. Start it with:
```bash
# Windows
net start MySQL80

# macOS
brew services start mysql

# Linux
sudo systemctl start mysql
```

### `Access denied for user 'root'@'localhost'`
Wrong MySQL credentials. Double-check `DB_USER` and `DB_PASSWORD`.

### `Error: listen EADDRINUSE :::3000`
Port 3000 is already in use. Either stop the other process or use a different port:
```bash
PORT=3001 DB_USER=root DB_PASSWORD=yourpassword npm start
```

### `Unknown database 'feature_flags'`
The database hasn't been created yet. Run:
```sql
CREATE DATABASE feature_flags;
```

### `Cannot find module 'mysql2'`
Dependencies not installed. Run:
```bash
cd backend && npm install
```
