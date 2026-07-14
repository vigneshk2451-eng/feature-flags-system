'use strict';

const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'ff-jwt-secret-change-in-prod';

const SUPER_ADMIN_EMAIL    = process.env.SUPER_ADMIN_EMAIL    || 'superadmin@system.com';
const SUPER_ADMIN_PASSWORD = process.env.SUPER_ADMIN_PASSWORD || 'superadmin123';

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------
const pool = mysql.createPool({
  host:             process.env.DB_HOST     || 'localhost',
  port:             process.env.DB_PORT     || 3306,
  user:             process.env.DB_USER     || 'root',
  password:         process.env.DB_PASSWORD || '',
  database:         process.env.DB_NAME     || 'feature_flags',
  waitForConnections: true,
  connectionLimit:  10,
});

async function initSchema() {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS organizations (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      name        VARCHAR(255) UNIQUE NOT NULL,
      created_at  VARCHAR(30)  NOT NULL
    )
  `);
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      email         VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      role          VARCHAR(50)  NOT NULL DEFAULT 'org_admin',
      org_id        INT          NOT NULL,
      created_at    VARCHAR(30)  NOT NULL
    )
  `);
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS flags (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      org_id      INT          NOT NULL,
      feature_key VARCHAR(255) NOT NULL,
      enabled     TINYINT(1)   NOT NULL DEFAULT 0,
      created_at  VARCHAR(30)  NOT NULL,
      updated_at  VARCHAR(30)  NOT NULL,
      UNIQUE KEY uq_org_flag (org_id, feature_key)
    )
  `);
}

function now() { return new Date().toISOString(); }

const fmtOrg  = d => ({ id: d.id, name: d.name, created_at: d.created_at });
const fmtFlag = d => ({
  id: d.id, org_id: d.org_id, feature_key: d.feature_key,
  enabled: d.enabled === 1, created_at: d.created_at, updated_at: d.updated_at,
});

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

function requireAuth(...roles) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
    try {
      const payload = jwt.verify(header.slice(7), JWT_SECRET);
      if (roles.length && !roles.includes(payload.role)) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      req.user = payload;
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });

  if (email === SUPER_ADMIN_EMAIL && password === SUPER_ADMIN_PASSWORD) {
    const token = jwt.sign({ role: 'super_admin', email }, JWT_SECRET, { expiresIn: '8h' });
    return res.json({ token, role: 'super_admin' });
  }

  const [[user]] = await pool.execute('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = jwt.sign(
    { id: user.id, role: user.role, orgId: user.org_id, email: user.email },
    JWT_SECRET, { expiresIn: '8h' }
  );
  res.json({ token, role: user.role, orgId: user.org_id });
});

app.post('/api/auth/signup', async (req, res) => {
  const { email, password, orgId } = req.body || {};
  if (!email || !password || !orgId) {
    return res.status(400).json({ error: 'email, password, and orgId required' });
  }

  const [[org]] = await pool.execute('SELECT id FROM organizations WHERE id = ?', [orgId]);
  if (!org) return res.status(404).json({ error: 'Organization not found' });

  const hash = bcrypt.hashSync(password, 10);
  try {
    const [result] = await pool.execute(
      'INSERT INTO users (email, password_hash, role, org_id, created_at) VALUES (?, ?, ?, ?, ?)',
      [email, hash, 'org_admin', orgId, now()]
    );
    const token = jwt.sign(
      { id: result.insertId, role: 'org_admin', orgId, email },
      JWT_SECRET, { expiresIn: '8h' }
    );
    res.status(201).json({ token, role: 'org_admin', orgId });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Email already registered' });
    throw e;
  }
});

// ---------------------------------------------------------------------------
// Super Admin — Organizations
// ---------------------------------------------------------------------------
app.get('/api/organizations', requireAuth('super_admin'), async (_req, res) => {
  const [orgs] = await pool.execute('SELECT * FROM organizations ORDER BY created_at DESC');
  res.json(orgs.map(fmtOrg));
});

app.post('/api/organizations', requireAuth('super_admin'), async (req, res) => {
  const name = ((req.body || {}).name || '').trim();
  if (!name) return res.status(400).json({ error: 'name required' });

  try {
    const [result] = await pool.execute(
      'INSERT INTO organizations (name, created_at) VALUES (?, ?)',
      [name, now()]
    );
    const [[org]] = await pool.execute('SELECT * FROM organizations WHERE id = ?', [result.insertId]);
    res.status(201).json(fmtOrg(org));
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Organization name already exists' });
    throw e;
  }
});

// ---------------------------------------------------------------------------
// Org Admin — Feature Flags
// ---------------------------------------------------------------------------
app.get('/api/flags', requireAuth('org_admin'), async (req, res) => {
  const [flags] = await pool.execute(
    'SELECT * FROM flags WHERE org_id = ? ORDER BY created_at DESC',
    [req.user.orgId]
  );
  res.json(flags.map(fmtFlag));
});

app.post('/api/flags', requireAuth('org_admin'), async (req, res) => {
  const featureKey = ((req.body || {}).featureKey || '').trim().toLowerCase();
  if (!featureKey) return res.status(400).json({ error: 'featureKey required' });

  const enabled = (req.body || {}).enabled ? 1 : 0;
  try {
    const [result] = await pool.execute(
      'INSERT INTO flags (org_id, feature_key, enabled, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [req.user.orgId, featureKey, enabled, now(), now()]
    );
    const [[flag]] = await pool.execute('SELECT * FROM flags WHERE id = ?', [result.insertId]);
    res.status(201).json(fmtFlag(flag));
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Feature key already exists for this organization' });
    throw e;
  }
});

app.patch('/api/flags/:id', requireAuth('org_admin'), async (req, res) => {
  const [[flag]] = await pool.execute(
    'SELECT * FROM flags WHERE id = ? AND org_id = ?',
    [req.params.id, req.user.orgId]
  );
  if (!flag) return res.status(404).json({ error: 'Flag not found' });

  const enabled = (req.body || {}).enabled ? 1 : 0;
  await pool.execute(
    'UPDATE flags SET enabled = ?, updated_at = ? WHERE id = ?',
    [enabled, now(), flag.id]
  );
  const [[updated]] = await pool.execute('SELECT * FROM flags WHERE id = ?', [flag.id]);
  res.json(fmtFlag(updated));
});

app.delete('/api/flags/:id', requireAuth('org_admin'), async (req, res) => {
  const [[flag]] = await pool.execute(
    'SELECT id FROM flags WHERE id = ? AND org_id = ?',
    [req.params.id, req.user.orgId]
  );
  if (!flag) return res.status(404).json({ error: 'Flag not found' });

  await pool.execute('DELETE FROM flags WHERE id = ?', [flag.id]);
  res.status(204).end();
});

// ---------------------------------------------------------------------------
// Public — End User
// ---------------------------------------------------------------------------
app.get('/api/public/organizations', async (_req, res) => {
  const [orgs] = await pool.execute('SELECT id, name FROM organizations ORDER BY name ASC');
  res.json(orgs);
});

app.post('/api/public/check-flag', async (req, res) => {
  const { orgId, featureKey } = req.body || {};
  if (!orgId || !featureKey) return res.status(400).json({ error: 'orgId and featureKey required' });

  const [[org]] = await pool.execute('SELECT id, name FROM organizations WHERE id = ?', [orgId]);
  if (!org) return res.status(404).json({ error: 'Organization not found' });

  const key = String(featureKey).trim().toLowerCase();
  const [[flag]] = await pool.execute(
    'SELECT * FROM flags WHERE org_id = ? AND feature_key = ?',
    [orgId, key]
  );

  res.json({
    featureKey: key,
    enabled:      flag ? flag.enabled === 1 : false,
    exists:       !!flag,
    organization: org.name,
    message: flag
      ? `"${key}" is ${flag.enabled ? 'ENABLED' : 'DISABLED'} for "${org.name}"`
      : `"${key}" does not exist for "${org.name}"`,
  });
});

// ---------------------------------------------------------------------------
// SPA routes
// ---------------------------------------------------------------------------
app.get('/super-admin', (_req, res) =>
  res.sendFile(path.resolve(__dirname, '../public/super-admin/index.html')));
app.get('/admin', (_req, res) =>
  res.sendFile(path.resolve(__dirname, '../public/admin/index.html')));
app.get('/user', (_req, res) =>
  res.sendFile(path.resolve(__dirname, '../public/user/index.html')));

// Global error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
initSchema()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`\nFeature Flags System  →  http://localhost:${PORT}`);
      console.log(`  Super Admin UI  →  http://localhost:${PORT}/super-admin`);
      console.log(`  Admin UI        →  http://localhost:${PORT}/admin`);
      console.log(`  User UI         →  http://localhost:${PORT}/user`);
      console.log(`\nSuper Admin credentials`);
      console.log(`  email:    ${SUPER_ADMIN_EMAIL}`);
      console.log(`  password: ${SUPER_ADMIN_PASSWORD}`);
    });
  })
  .catch(err => {
    console.error('Failed to initialize database schema:', err.message);
    process.exit(1);
  });
