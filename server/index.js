import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  initDatabase,
  queryAll,
  queryOne,
  runSql,
  getSetting,
  setSetting,
  generateNextLeadId,
  saveDb,
} from './db.js';
import { requireAuth, requireAdmin, signToken, sanitizeUser } from './auth.js';
import {
  normalizePhone,
  formatPhoneWithPlus91,
  composeRawNote,
  parseFreeformNote,
  generateSecretToken,
  formatIndiaMartDate,
  parseIndiaMartRecord,
  parseJustdialRecord,
  parseCsvText,
  VALID_STATUSES,
  VALID_SOURCES,
} from './utils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3001;

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Helpers
function addHistory(leadId, user, action, details = '') {
  runSql(
    `INSERT INTO lead_history (lead_id, user_id, user_name, action, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [leadId, user?.id || null, user?.name || 'System', action, details, new Date().toISOString()]
  );
}

function logIntegration(source, method, status, externalId = '', leadCode = '', summary = '') {
  runSql(
    `INSERT INTO integration_logs (source, method, status, external_id, lead_code, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [source, method, status, externalId, leadCode, summary, new Date().toISOString()]
  );
}

function getLeadTags(leadIds) {
  if (!leadIds.length) return {};
  const placeholders = leadIds.map(() => '?').join(',');
  const rows = queryAll(
    `SELECT lt.lead_id, t.id, t.name, t.color
     FROM lead_tags lt
     JOIN tags t ON t.id = lt.tag_id
     WHERE lt.lead_id IN (${placeholders})
     ORDER BY t.name ASC`,
    leadIds
  );
  const map = {};
  for (const row of rows) {
    if (!map[row.lead_id]) map[row.lead_id] = [];
    map[row.lead_id].push({ id: row.id, name: row.name, color: row.color });
  }
  return map;
}

function getNextPendingReminders(leadIds) {
  if (!leadIds.length) return {};
  const placeholders = leadIds.map(() => '?').join(',');
  const rows = queryAll(
    `SELECT r.*, u.name AS assigned_name, u.avatar_color AS assigned_color
     FROM reminders r
     JOIN users u ON u.id = r.assigned_to
     WHERE r.lead_id IN (${placeholders}) AND r.status = 'Pending'
     ORDER BY r.due_at ASC`,
    leadIds
  );
  const map = {};
  for (const row of rows) {
    if (!map[row.lead_id]) map[row.lead_id] = row;
  }
  return map;
}

function syncLeadTags(leadId, tagIdsOrNames) {
  if (!Array.isArray(tagIdsOrNames)) return;
  runSql('DELETE FROM lead_tags WHERE lead_id = ?', [leadId], false);
  const now = new Date().toISOString();
  for (const entry of tagIdsOrNames) {
    let tagId = null;
    if (typeof entry === 'number' || /^\d+$/.test(String(entry))) {
      const existing = queryOne('SELECT id FROM tags WHERE id = ?', [Number(entry)]);
      if (existing) tagId = existing.id;
    } else if (typeof entry === 'string' && entry.trim()) {
      const name = entry.trim();
      const existing = queryOne('SELECT id FROM tags WHERE LOWER(name) = LOWER(?)', [name]);
      if (existing) {
        tagId = existing.id;
      } else {
        tagId = runSql(
          'INSERT INTO tags (name, color, created_at) VALUES (?, ?, ?)',
          [name, '#5F6368', now],
          false
        );
      }
    }
    if (tagId) {
      runSql('INSERT OR IGNORE INTO lead_tags (lead_id, tag_id) VALUES (?, ?)', [leadId, tagId], false);
    }
  }
  saveDb();
}

function getLeadSubNotes(leadIds) {
  if (!leadIds.length) return {};
  const placeholders = leadIds.map(() => '?').join(',');
  const rows = queryAll(
    `SELECT * FROM sub_notes
     WHERE lead_id IN (${placeholders})
     ORDER BY created_at ASC, id ASC`,
    leadIds
  );
  const map = {};
  for (const row of rows) {
    if (!map[row.lead_id]) map[row.lead_id] = [];
    map[row.lead_id].push({
      ...row,
      completed: Boolean(row.completed),
    });
  }
  return map;
}

function hydrateLeads(rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const tagsMap = getLeadTags(ids);
  const remMap = getNextPendingReminders(ids);
  const subNotesMap = getLeadSubNotes(ids);
  return rows.map((row) => {
    const norm = normalizePhone(row.phone);
    const subNotes = subNotesMap[row.id] || [];
    return {
      ...row,
      pinned: Boolean(row.pinned),
      whatsapp_number: norm.whatsapp,
      tags: tagsMap[row.id] || [],
      next_reminder: remMap[row.id] || null,
      sub_notes: subNotes,
      sub_notes_count: subNotes.length,
    };
  });
}

function findDuplicateLead(phone, externalId = '') {
  if (externalId && externalId.trim()) {
    const byExt = queryOne('SELECT id, lead_code, name, phone, source FROM leads WHERE external_id = ?', [externalId.trim()]);
    if (byExt) return { reason: 'external_id', lead: byExt };
  }
  const norm = normalizePhone(phone);
  if (norm.canonical && norm.canonical.length >= 7) {
    const byPhone = queryOne(
      'SELECT id, lead_code, name, phone, source FROM leads WHERE phone_canonical = ?',
      [norm.canonical]
    );
    if (byPhone) return { reason: 'phone', lead: byPhone };
  }
  return null;
}

function ingestExternalLead(parsed, method) {
  if (!parsed) {
    return { status: 'error', error: 'Empty payload' };
  }
  const cleanPhone = String(parsed.phone || '').trim();
  if (!cleanPhone && !parsed.name) {
    return { status: 'error', error: 'Missing customer name and phone number' };
  }

  const dup = findDuplicateLead(cleanPhone, parsed.external_id);
  if (dup) {
    logIntegration(
      parsed.source,
      method,
      'duplicate_skipped',
      parsed.external_id || '',
      dup.lead.lead_code,
      `Duplicate (${dup.reason}) skipped: ${parsed.name} (${cleanPhone || 'no phone'}) matches ${dup.lead.lead_code}`
    );
    return {
      status: 'duplicate_skipped',
      reason: dup.reason,
      existing_lead: dup.lead,
    };
  }

  // Assign imported lead to first active admin
  const defaultOwner = queryOne("SELECT id FROM users WHERE role = 'admin' AND active = 1 ORDER BY id ASC LIMIT 1");
  const ownerId = defaultOwner ? defaultOwner.id : null;
  const now = new Date().toISOString();
  const leadCode = generateNextLeadId();
  const formattedPhone = formatPhoneWithPlus91(cleanPhone) || cleanPhone || '';
  const norm = normalizePhone(formattedPhone || cleanPhone);
  const rawNote = composeRawNote({
    name: parsed.name || `${parsed.source} Enquiry`,
    phone: formattedPhone,
    company: parsed.company || '',
    city: parsed.city || '',
    enquiry: parsed.enquiry || '',
  });

  const colorBySource = parsed.source === 'IndiaMART' ? 'sand' : parsed.source === 'Justdial' ? 'mint' : 'default';

  const leadId = runSql(
    `INSERT INTO leads (
      lead_code, name, phone, phone_canonical, email, company, city, enquiry, raw_note,
      status, source, external_id, color, pinned, assigned_to, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?, ?, 0, ?, ?, ?, ?)`,
    [
      leadCode,
      parsed.name || `${parsed.source} Enquiry`,
      formattedPhone,
      norm.canonical,
      parsed.email || '',
      parsed.company || '',
      parsed.city || '',
      parsed.enquiry || '',
      rawNote,
      parsed.source,
      parsed.external_id || '',
      colorBySource,
      ownerId,
      ownerId,
      now,
      now,
    ]
  );

  addHistory(
    leadId,
    null,
    'Imported',
    `Auto-imported from ${parsed.source} via ${method}${parsed.external_id ? ` (Ref: ${parsed.external_id})` : ''}.`
  );

  logIntegration(
    parsed.source,
    method,
    'imported',
    parsed.external_id || '',
    leadCode,
    `${parsed.name} — ${parsed.raw_summary || cleanPhone}`.slice(0, 180)
  );

  if (parsed.source === 'IndiaMART') {
    setSetting('indiamart_last_sync', now);
  } else if (parsed.source === 'Justdial') {
    setSetting('justdial_last_sync', now);
  }

  return {
    status: 'imported',
    lead_id: leadId,
    lead_code: leadCode,
    name: parsed.name,
  };
}

function getLocalDayBounds() {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return { now, startOfToday, endOfToday };
}

// ============================================================
// PUBLIC AUTH ROUTES
// ============================================================

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const user = queryOne('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [String(email).trim()]);
  if (!user || !user.active) {
    return res.status(401).json({ error: 'Invalid credentials or deactivated account' });
  }
  const valid = bcrypt.compareSync(String(password), user.password_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = signToken(user);
  return res.json({ token, user: sanitizeUser(user) });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

// ============================================================
// PUBLIC OFFICIAL WEBHOOK ENDPOINTS (Protected by Secret Token)
// ============================================================

// IndiaMART Push API Webhook (HTTPS POST JSON)
app.post('/api/webhooks/indiamart', (req, res) => {
  const secret = getSetting('indiamart_webhook_secret');
  const provided = String(req.query.secret || req.headers['x-webhook-secret'] || '').trim();
  if (!secret || provided !== secret) {
    return res.status(401).json({ CODE: 401, STATUS: 'ERROR', MESSAGE: 'Invalid webhook secret token' });
  }

  // IndiaMART Push API may send { RESPONSE: { ... } } or direct flat JSON object
  const payload = req.body?.RESPONSE && typeof req.body.RESPONSE === 'object' ? req.body.RESPONSE : req.body;
  const items = Array.isArray(payload) ? payload : [payload];
  const results = items.map((item) => ingestExternalLead(parseIndiaMartRecord(item), 'Push API'));

  // Always return 200 OK for valid webhook calls so IndiaMART does not disable the endpoint
  return res.status(200).json({
    CODE: 200,
    STATUS: 'SUCCESS',
    PROCESSED: results.length,
    RESULTS: results,
  });
});

// Justdial Real-Time Lead Push Webhook (supports BOTH GET query params and POST body)
function handleJustdialWebhook(req, res) {
  const secret = getSetting('justdial_webhook_secret');
  const provided = String(req.query.secret || req.query.token || req.headers['x-webhook-secret'] || '').trim();
  if (!secret || provided !== secret) {
    return res.status(401).json({ status: 'error', message: 'Invalid webhook secret token' });
  }

  const raw = req.method === 'GET' ? req.query : { ...req.query, ...(req.body || {}) };
  const parsed = parseJustdialRecord(raw);
  const result = ingestExternalLead(parsed, 'Webhook');
  return res.status(200).json({ status: 'ok', result });
}

app.get('/api/webhooks/justdial', handleJustdialWebhook);
app.post('/api/webhooks/justdial', handleJustdialWebhook);

// ============================================================
// PROTECTED ROUTES
// ============================================================

app.get('/api/stats', requireAuth, (req, res) => {
  const statusRows = queryAll('SELECT status, COUNT(*) AS count FROM leads GROUP BY status');
  const counts = { open: 0, closed: 0, not_interested: 0, total: 0 };
  for (const r of statusRows) {
    const c = Number(r.count) || 0;
    counts.total += c;
    if (r.status === 'Open') counts.open = c;
    else if (r.status === 'Closed') counts.closed = c;
    else if (r.status === 'Not Interested') counts.not_interested = c;
  }

  const sourceRows = queryAll('SELECT source, COUNT(*) AS count FROM leads GROUP BY source');
  const bySource = { Manual: 0, Justdial: 0, IndiaMART: 0 };
  for (const r of sourceRows) {
    bySource[r.source] = Number(r.count) || 0;
  }

  const { now, endOfToday } = getLocalDayBounds();
  const isAdmin = req.user.role === 'admin';
  const pendingRems = queryAll(
    isAdmin
      ? "SELECT due_at FROM reminders WHERE status = 'Pending'"
      : "SELECT due_at FROM reminders WHERE status = 'Pending' AND assigned_to = ?",
    isAdmin ? [] : [req.user.id]
  );

  let remindersOverdue = 0;
  let remindersToday = 0;
  let remindersUpcoming = 0;

  for (const r of pendingRems) {
    const due = new Date(r.due_at);
    if (due < now) remindersOverdue++;
    else if (due <= endOfToday) remindersToday++;
    else remindersUpcoming++;
  }

  return res.json({
    ...counts,
    by_source: bySource,
    reminders_overdue: remindersOverdue,
    reminders_today: remindersToday,
    reminders_upcoming: remindersUpcoming,
    reminders_attention: remindersOverdue + remindersToday,
  });
});

// Directory (available to all signed-in users for assignee badges/pickers)
app.get('/api/users/directory', requireAuth, (req, res) => {
  const users = queryAll(
    'SELECT id, name, email, role, active, avatar_color FROM users WHERE active = 1 ORDER BY name ASC'
  );
  return res.json({ users: users.map((u) => ({ ...u, active: Boolean(u.active) })) });
});

// Admin User Management
app.get('/api/users', requireAuth, requireAdmin, (req, res) => {
  const users = queryAll(`
    SELECT
      u.id, u.name, u.email, u.role, u.active, u.avatar_color, u.created_at,
      (SELECT COUNT(*) FROM leads l WHERE l.assigned_to = u.id) AS assigned_leads_count,
      (SELECT COUNT(*) FROM leads l WHERE l.created_by = u.id) AS created_leads_count,
      (SELECT COUNT(*) FROM reminders r WHERE r.assigned_to = u.id AND r.status = 'Pending') AS pending_reminders_count
    FROM users u
    ORDER BY u.role ASC, u.name ASC
  `);
  return res.json({ users: users.map((u) => ({ ...u, active: Boolean(u.active) })) });
});

app.post('/api/users', requireAuth, requireAdmin, (req, res) => {
  const { name, email, password, role = 'user', avatar_color = '#1A73E8' } = req.body || {};
  if (!name?.trim() || !email?.trim() || !password || String(password).length < 6) {
    return res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) are required' });
  }
  if (!['admin', 'user'].includes(role)) {
    return res.status(400).json({ error: 'Role must be admin or user' });
  }
  const existing = queryOne('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', [email.trim()]);
  if (existing) {
    return res.status(409).json({ error: 'A user with this email already exists' });
  }
  const hash = bcrypt.hashSync(String(password), 10);
  const id = runSql(
    `INSERT INTO users (name, email, password_hash, role, active, avatar_color, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`,
    [name.trim(), email.trim().toLowerCase(), hash, role, avatar_color, new Date().toISOString()]
  );
  const created = queryOne('SELECT * FROM users WHERE id = ?', [id]);
  return res.status(201).json({ user: sanitizeUser(created) });
});

app.put('/api/users/:id', requireAuth, requireAdmin, (req, res) => {
  const targetId = Number(req.params.id);
  const existing = queryOne('SELECT * FROM users WHERE id = ?', [targetId]);
  if (!existing) {
    return res.status(404).json({ error: 'User not found' });
  }

  const name = req.body?.name?.trim() || existing.name;
  const email = req.body?.email?.trim().toLowerCase() || existing.email;
  const role = req.body?.role ?? existing.role;
  const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : existing.active;
  const avatarColor = req.body?.avatar_color || existing.avatar_color;

  if (!['admin', 'user'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }

  // Prevent removing or deactivating the last active admin
  if (existing.role === 'admin' && (role !== 'admin' || !active)) {
    const adminCount = queryOne("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND active = 1");
    if (Number(adminCount.count) <= 1) {
      return res.status(400).json({ error: 'At least one active Admin user is required' });
    }
  }

  const duplicateEmail = queryOne('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?', [email, targetId]);
  if (duplicateEmail) {
    return res.status(409).json({ error: 'Another user already uses this email' });
  }

  let passwordHash = existing.password_hash;
  if (req.body?.password && String(req.body.password).trim().length > 0) {
    if (String(req.body.password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    passwordHash = bcrypt.hashSync(String(req.body.password), 10);
  }

  runSql(
    `UPDATE users SET name = ?, email = ?, role = ?, active = ?, avatar_color = ?, password_hash = ?
     WHERE id = ?`,
    [name, email, role, active, avatarColor, passwordHash, targetId]
  );

  const updated = queryOne('SELECT * FROM users WHERE id = ?', [targetId]);
  return res.json({ user: sanitizeUser(updated) });
});

app.delete('/api/users/:id', requireAuth, requireAdmin, (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own account' });
  }
  const existing = queryOne('SELECT * FROM users WHERE id = ?', [targetId]);
  if (!existing) {
    return res.status(404).json({ error: 'User not found' });
  }
  if (existing.role === 'admin') {
    const adminCount = queryOne("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND active = 1");
    if (Number(adminCount.count) <= 1) {
      return res.status(400).json({ error: 'Cannot delete the last active Admin' });
    }
  }
  runSql('DELETE FROM users WHERE id = ?', [targetId]);
  return res.json({ ok: true });
});

// Tags / Labels
app.get('/api/tags', requireAuth, (req, res) => {
  const tags = queryAll(`
    SELECT t.id, t.name, t.color, t.created_at,
           COUNT(lt.lead_id) AS lead_count
    FROM tags t
    LEFT JOIN lead_tags lt ON lt.tag_id = t.id
    GROUP BY t.id
    ORDER BY t.name ASC
  `);
  return res.json({ tags });
});

app.post('/api/tags', requireAuth, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const color = String(req.body?.color || '#5F6368').trim();
  if (!name) return res.status(400).json({ error: 'Label name is required' });
  const existing = queryOne('SELECT * FROM tags WHERE LOWER(name) = LOWER(?)', [name]);
  if (existing) return res.status(409).json({ error: 'Label already exists' });
  const id = runSql(
    'INSERT INTO tags (name, color, created_at) VALUES (?, ?, ?)',
    [name, color, new Date().toISOString()]
  );
  const tag = queryOne('SELECT *, 0 AS lead_count FROM tags WHERE id = ?', [id]);
  return res.status(201).json({ tag });
});

app.put('/api/tags/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = queryOne('SELECT * FROM tags WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Label not found' });
  const name = req.body?.name?.trim() || existing.name;
  const color = req.body?.color?.trim() || existing.color;
  const dup = queryOne('SELECT id FROM tags WHERE LOWER(name) = LOWER(?) AND id != ?', [name, id]);
  if (dup) return res.status(409).json({ error: 'Another label already has this name' });
  runSql('UPDATE tags SET name = ?, color = ? WHERE id = ?', [name, color, id]);
  const updated = queryOne(
    `SELECT t.*, COUNT(lt.lead_id) AS lead_count FROM tags t
     LEFT JOIN lead_tags lt ON lt.tag_id = t.id WHERE t.id = ? GROUP BY t.id`,
    [id]
  );
  return res.json({ tag: updated });
});

app.delete('/api/tags/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  runSql('DELETE FROM tags WHERE id = ?', [id]);
  return res.json({ ok: true });
});

// Leads
app.get('/api/leads', requireAuth, (req, res) => {
  const { search = '', status = '', source = '', tags = '', pinned = '', assigned_to = '', sort = 'newest' } = req.query;
  const where = [];
  const params = [];

  if (status && VALID_STATUSES.includes(status)) {
    where.push('l.status = ?');
    params.push(status);
  }
  if (source && VALID_SOURCES.includes(source)) {
    where.push('l.source = ?');
    params.push(source);
  }
  if (pinned === '1' || pinned === 'true') {
    where.push('l.pinned = 1');
  }
  if (assigned_to && /^\d+$/.test(String(assigned_to))) {
    where.push('l.assigned_to = ?');
    params.push(Number(assigned_to));
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    const phoneDigits = String(search).replace(/\D/g, '');
    if (phoneDigits.length >= 3) {
      where.push(`(
        LOWER(l.lead_code) LIKE ? OR LOWER(l.name) LIKE ? OR LOWER(l.phone) LIKE ?
        OR l.phone_canonical LIKE ? OR LOWER(l.company) LIKE ? OR LOWER(l.city) LIKE ?
        OR LOWER(l.enquiry) LIKE ? OR LOWER(l.raw_note) LIKE ? OR LOWER(l.email) LIKE ? OR LOWER(l.source) LIKE ?
        OR EXISTS (
          SELECT 1 FROM lead_tags lt JOIN tags t ON t.id = lt.tag_id
          WHERE lt.lead_id = l.id AND LOWER(t.name) LIKE ?
        )
        OR EXISTS (
          SELECT 1 FROM sub_notes sn
          WHERE sn.lead_id = l.id AND LOWER(sn.content) LIKE ?
        )
      )`);
      params.push(q, q, q, `%${phoneDigits}%`, q, q, q, q, q, q, q, q);
    } else {
      where.push(`(
        LOWER(l.lead_code) LIKE ? OR LOWER(l.name) LIKE ? OR LOWER(l.phone) LIKE ?
        OR LOWER(l.company) LIKE ? OR LOWER(l.city) LIKE ? OR LOWER(l.enquiry) LIKE ?
        OR LOWER(l.raw_note) LIKE ? OR LOWER(l.email) LIKE ? OR LOWER(l.source) LIKE ?
        OR EXISTS (
          SELECT 1 FROM lead_tags lt JOIN tags t ON t.id = lt.tag_id
          WHERE lt.lead_id = l.id AND LOWER(t.name) LIKE ?
        )
        OR EXISTS (
          SELECT 1 FROM sub_notes sn
          WHERE sn.lead_id = l.id AND LOWER(sn.content) LIKE ?
        )
      )`);
      params.push(q, q, q, q, q, q, q, q, q, q, q);
    }
  }

  if (tags && String(tags).trim()) {
    const tagIds = String(tags)
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    for (const tid of tagIds) {
      where.push('EXISTS (SELECT 1 FROM lead_tags lt WHERE lt.lead_id = l.id AND lt.tag_id = ?)');
      params.push(tid);
    }
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  let orderBy = 'l.pinned DESC, l.created_at DESC';
  if (sort === 'updated') orderBy = 'l.pinned DESC, l.updated_at DESC';
  else if (sort === 'name') orderBy = 'l.pinned DESC, LOWER(l.name) ASC';

  const rows = queryAll(
    `SELECT l.*,
            au.name AS assigned_name, au.avatar_color AS assigned_color,
            cu.name AS created_by_name
     FROM leads l
     LEFT JOIN users au ON au.id = l.assigned_to
     LEFT JOIN users cu ON cu.id = l.created_by
     ${whereSql}
     ORDER BY ${orderBy}`,
    params
  );

  let hydrated = hydrateLeads(rows);

  if (sort === 'followup') {
    hydrated.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const da = a.next_reminder ? new Date(a.next_reminder.due_at).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.next_reminder ? new Date(b.next_reminder.due_at).getTime() : Number.MAX_SAFE_INTEGER;
      return da - db;
    });
  }

  return res.json({ leads: hydrated });
});

app.get('/api/leads/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = queryOne(
    `SELECT l.*,
            au.name AS assigned_name, au.avatar_color AS assigned_color,
            cu.name AS created_by_name
     FROM leads l
     LEFT JOIN users au ON au.id = l.assigned_to
     LEFT JOIN users cu ON cu.id = l.created_by
     WHERE l.id = ?`,
    [id]
  );
  if (!row) return res.status(404).json({ error: 'Lead not found' });

  const [lead] = hydrateLeads([row]);
  const reminders = queryAll(
    `SELECT r.*, u.name AS assigned_name, u.avatar_color AS assigned_color
     FROM reminders r
     JOIN users u ON u.id = r.assigned_to
     WHERE r.lead_id = ?
     ORDER BY CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END, r.due_at ASC`,
    [id]
  );
  const history = queryAll(
    `SELECT * FROM lead_history WHERE lead_id = ? ORDER BY created_at DESC`,
    [id]
  );

  return res.json({ lead, reminders, history });
});

app.post('/api/leads', requireAuth, (req, res) => {
  const {
    raw_note,
    name: rawName,
    phone: rawPhone,
    email: rawEmail,
    company: rawCompany,
    city: rawCity,
    enquiry: rawEnquiry,
    status = 'Open',
    source = 'Manual',
    color = 'default',
    pinned = false,
    assigned_to,
    tags = [],
    reminder_due_at = '',
    reminder_note = '',
    force_duplicate = false,
  } = req.body || {};

  const hasRawNote = raw_note !== undefined;
  const verbatimNote = hasRawNote ? String(raw_note) : '';
  const parsed = hasRawNote ? parseFreeformNote(verbatimNote) : {};

  const finalName = String(rawName !== undefined && rawName !== '' ? rawName : parsed.name || '').trim() || 'Untitled Note';
  const rawPhoneCandidate = String(rawPhone !== undefined && rawPhone !== '' ? rawPhone : parsed.phone || '').trim();
  const formattedPhone = rawPhoneCandidate ? formatPhoneWithPlus91(rawPhoneCandidate) : '';
  const finalEmail = String(rawEmail !== undefined && rawEmail !== '' ? rawEmail : parsed.email || '').trim();
  const finalCompany = String(rawCompany !== undefined && rawCompany !== '' ? rawCompany : parsed.company || '').trim();
  const finalCity = String(rawCity !== undefined && rawCity !== '' ? rawCity : parsed.city || '').trim();
  const finalEnquiry = String(rawEnquiry !== undefined && rawEnquiry !== '' ? rawEnquiry : parsed.enquiry || '').trim();

  const storedRawNote = hasRawNote
    ? verbatimNote
    : composeRawNote({
        name: finalName,
        phone: formattedPhone,
        company: finalCompany,
        city: finalCity,
        enquiry: finalEnquiry,
      });

  const safeStatus = VALID_STATUSES.includes(status) ? status : 'Open';
  const safeSource = VALID_SOURCES.includes(source) ? source : 'Manual';

  // Warn about duplicate phone only if a phone number was detected/provided
  if (!force_duplicate && formattedPhone) {
    const dup = findDuplicateLead(formattedPhone);
    if (dup) {
      return res.status(409).json({
        error: `A lead with this phone number already exists (${dup.lead.lead_code} — ${dup.lead.name}).`,
        duplicate: dup.lead,
      });
    }
  }

  const assignedId =
    req.user.role === 'admin' && assigned_to ? Number(assigned_to) : req.user.id;
  const now = new Date().toISOString();
  const leadCode = generateNextLeadId();
  const norm = normalizePhone(formattedPhone);

  const leadId = runSql(
    `INSERT INTO leads (
      lead_code, name, phone, phone_canonical, email, company, city, enquiry, raw_note,
      status, source, external_id, color, pinned, assigned_to, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?)`,
    [
      leadCode,
      finalName,
      formattedPhone,
      norm.canonical,
      finalEmail,
      finalCompany,
      finalCity,
      finalEnquiry,
      storedRawNote,
      safeStatus,
      safeSource,
      color || 'default',
      pinned ? 1 : 0,
      assignedId,
      req.user.id,
      now,
      now,
    ]
  );

  if (Array.isArray(tags) && tags.length) {
    syncLeadTags(leadId, tags);
  }

  addHistory(leadId, req.user, 'Created', `Note ${leadCode} created (${safeSource}).`);

  if (reminder_due_at) {
    const dueDate = new Date(reminder_due_at);
    if (!Number.isNaN(dueDate.getTime())) {
      runSql(
        `INSERT INTO reminders (lead_id, assigned_to, created_by, due_at, note, status, outcome_note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'Pending', '', ?, ?)`,
        [leadId, assignedId, req.user.id, dueDate.toISOString(), String(reminder_note || 'Follow-up call').trim(), now, now]
      );
      addHistory(leadId, req.user, 'Reminder Set', `Scheduled follow-up: ${String(reminder_note || 'Follow-up call').trim()}`);
    }
  }

  const createdRow = queryOne(
    `SELECT l.*, au.name AS assigned_name, au.avatar_color AS assigned_color, cu.name AS created_by_name
     FROM leads l
     LEFT JOIN users au ON au.id = l.assigned_to
     LEFT JOIN users cu ON cu.id = l.created_by
     WHERE l.id = ?`,
    [leadId]
  );
  const [hydrated] = hydrateLeads([createdRow]);
  return res.status(201).json({ lead: hydrated });
});

app.put('/api/leads/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = queryOne('SELECT * FROM leads WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Lead not found' });

  const hasRawNoteUpdate = req.body?.raw_note !== undefined;
  const rawNote = hasRawNoteUpdate ? String(req.body.raw_note) : existing.raw_note;
  const shouldReparse = hasRawNoteUpdate && Boolean(req.body?.reparse);
  const parsed = shouldReparse ? parseFreeformNote(rawNote) : null;

  const name = shouldReparse
    ? (parsed.name || 'Untitled Note')
    : req.body?.name !== undefined
    ? String(req.body.name).trim() || 'Untitled Note'
    : existing.name;

  const rawPhoneInput = shouldReparse
    ? parsed.phone
    : req.body?.phone !== undefined
    ? String(req.body.phone).trim()
    : existing.phone;
  const phone = rawPhoneInput ? formatPhoneWithPlus91(rawPhoneInput) : '';

  const email = shouldReparse
    ? (parsed.email || existing.email)
    : req.body?.email !== undefined
    ? String(req.body.email).trim()
    : existing.email;

  const company = shouldReparse
    ? parsed.company
    : req.body?.company !== undefined
    ? String(req.body.company).trim()
    : existing.company;

  const city = shouldReparse
    ? parsed.city
    : req.body?.city !== undefined
    ? String(req.body.city).trim()
    : existing.city;

  const enquiry = shouldReparse
    ? parsed.enquiry
    : req.body?.enquiry !== undefined
    ? String(req.body.enquiry).trim()
    : existing.enquiry;

  const status = req.body?.status && VALID_STATUSES.includes(req.body.status) ? req.body.status : existing.status;
  const source = req.body?.source && VALID_SOURCES.includes(req.body.source) ? req.body.source : existing.source;
  const color = req.body?.color !== undefined ? String(req.body.color) : existing.color;
  const pinned = req.body?.pinned !== undefined ? (req.body.pinned ? 1 : 0) : existing.pinned;
  const assignedTo =
    req.user.role === 'admin' && req.body?.assigned_to !== undefined
      ? req.body.assigned_to ? Number(req.body.assigned_to) : null
      : existing.assigned_to;

  const norm = normalizePhone(phone);
  const now = new Date().toISOString();

  runSql(
    `UPDATE leads
     SET name = ?, phone = ?, phone_canonical = ?, email = ?, company = ?, city = ?, enquiry = ?, raw_note = ?,
         status = ?, source = ?, color = ?, pinned = ?, assigned_to = ?, updated_at = ?
     WHERE id = ?`,
    [name, phone, norm.canonical, email, company, city, enquiry, rawNote, status, source, color, pinned, assignedTo, now, id]
  );

  if (Array.isArray(req.body?.tags)) {
    syncLeadTags(id, req.body.tags);
  }

  const changes = [];
  if (existing.status !== status) changes.push(`Status: ${existing.status} → ${status}`);
  if (existing.raw_note !== rawNote) changes.push(`Note text updated`);
  if (existing.name !== name) changes.push(`Name updated`);
  if (existing.phone !== phone) changes.push(`Phone updated`);
  if (existing.company !== company) changes.push(`Company updated`);
  if (existing.city !== city) changes.push(`City updated`);
  if (existing.source !== source) changes.push(`Source: ${existing.source} → ${source}`);
  if (existing.assigned_to !== assignedTo) changes.push(`Assignee changed`);
  if (!hasRawNoteUpdate && existing.enquiry !== enquiry) changes.push(`Categorized note updated`);

  if (changes.length > 0) {
    addHistory(id, req.user, existing.status !== status ? 'Status Changed' : 'Updated', changes.join(' • '));
  }

  const updatedRow = queryOne(
    `SELECT l.*, au.name AS assigned_name, au.avatar_color AS assigned_color, cu.name AS created_by_name
     FROM leads l
     LEFT JOIN users au ON au.id = l.assigned_to
     LEFT JOIN users cu ON cu.id = l.created_by
     WHERE l.id = ?`,
    [id]
  );
  const [hydrated] = hydrateLeads([updatedRow]);
  return res.json({ lead: hydrated });
});

app.patch('/api/leads/:id/quick', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = queryOne('SELECT * FROM leads WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Lead not found' });

  const status = req.body?.status && VALID_STATUSES.includes(req.body.status) ? req.body.status : existing.status;
  const pinned = req.body?.pinned !== undefined ? (req.body.pinned ? 1 : 0) : existing.pinned;
  const color = req.body?.color !== undefined ? String(req.body.color) : existing.color;
  const now = new Date().toISOString();

  runSql('UPDATE leads SET status = ?, pinned = ?, color = ?, updated_at = ? WHERE id = ?', [
    status,
    pinned,
    color,
    now,
    id,
  ]);

  if (existing.status !== status) {
    addHistory(id, req.user, 'Status Changed', `${existing.status} → ${status}`);
  }

  const updatedRow = queryOne(
    `SELECT l.*, au.name AS assigned_name, au.avatar_color AS assigned_color, cu.name AS created_by_name
     FROM leads l
     LEFT JOIN users au ON au.id = l.assigned_to
     LEFT JOIN users cu ON cu.id = l.created_by
     WHERE l.id = ?`,
    [id]
  );
  const [hydrated] = hydrateLeads([updatedRow]);
  return res.json({ lead: hydrated });
});

app.post('/api/leads/:id/history', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = queryOne('SELECT id FROM leads WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Lead not found' });

  const action = String(req.body?.action || 'Follow-up Note').trim();
  const details = String(req.body?.details || '').trim();
  if (!details) return res.status(400).json({ error: 'Note details are required' });

  addHistory(id, req.user, action, details);
  runSql('UPDATE leads SET updated_at = ? WHERE id = ?', [new Date().toISOString(), id]);

  const history = queryAll('SELECT * FROM lead_history WHERE lead_id = ? ORDER BY created_at DESC', [id]);
  return res.status(201).json({ history });
});

// Sub-notes under a lead (Google Keep-style nested checklist / sub-notes)
app.post('/api/leads/:id/sub-notes', requireAuth, (req, res) => {
  const leadId = Number(req.params.id);
  const existing = queryOne('SELECT id FROM leads WHERE id = ?', [leadId]);
  if (!existing) return res.status(404).json({ error: 'Lead not found' });

  const content = String(req.body?.content || '').trim();
  if (!content) return res.status(400).json({ error: 'Sub-note content is required' });

  const now = new Date().toISOString();
  const id = runSql(
    `INSERT INTO sub_notes (lead_id, user_id, user_name, content, completed, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)`,
    [leadId, req.user.id, req.user.name, content, now, now]
  );

  addHistory(leadId, req.user, 'Sub-note Added', content.slice(0, 140));
  runSql('UPDATE leads SET updated_at = ? WHERE id = ?', [now, leadId]);

  const subNote = queryOne('SELECT * FROM sub_notes WHERE id = ?', [id]);
  return res.status(201).json({ sub_note: { ...subNote, completed: Boolean(subNote.completed) } });
});

app.put('/api/leads/:id/sub-notes/:subNoteId', requireAuth, (req, res) => {
  const leadId = Number(req.params.id);
  const subNoteId = Number(req.params.subNoteId);
  const existing = queryOne('SELECT * FROM sub_notes WHERE id = ? AND lead_id = ?', [subNoteId, leadId]);
  if (!existing) return res.status(404).json({ error: 'Sub-note not found' });

  const content = req.body?.content !== undefined ? String(req.body.content).trim() : existing.content;
  if (!content) return res.status(400).json({ error: 'Sub-note content cannot be empty' });

  const completed = req.body?.completed !== undefined ? (req.body.completed ? 1 : 0) : existing.completed;
  const now = new Date().toISOString();

  runSql(
    'UPDATE sub_notes SET content = ?, completed = ?, updated_at = ? WHERE id = ?',
    [content, completed, now, subNoteId]
  );
  runSql('UPDATE leads SET updated_at = ? WHERE id = ?', [now, leadId]);

  const updated = queryOne('SELECT * FROM sub_notes WHERE id = ?', [subNoteId]);
  return res.json({ sub_note: { ...updated, completed: Boolean(updated.completed) } });
});

app.delete('/api/leads/:id/sub-notes/:subNoteId', requireAuth, (req, res) => {
  const leadId = Number(req.params.id);
  const subNoteId = Number(req.params.subNoteId);
  const existing = queryOne('SELECT * FROM sub_notes WHERE id = ? AND lead_id = ?', [subNoteId, leadId]);
  if (!existing) return res.status(404).json({ error: 'Sub-note not found' });

  // Admins can delete any sub-note; regular users can only delete their own sub-note
  if (req.user.role !== 'admin' && existing.user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete sub-notes that you created' });
  }

  runSql('DELETE FROM sub_notes WHERE id = ?', [subNoteId]);
  runSql('UPDATE leads SET updated_at = ? WHERE id = ?', [new Date().toISOString(), leadId]);
  return res.json({ ok: true });
});

// STRICT RBAC: Only Admin can delete leads
app.delete('/api/leads/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = queryOne('SELECT id, lead_code FROM leads WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Lead not found' });

  runSql('DELETE FROM leads WHERE id = ?', [id]);
  return res.json({ ok: true, deleted_code: existing.lead_code });
});

// Reminders
app.get('/api/reminders', requireAuth, (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const { bucket = 'all', user_id = '' } = req.query;

  const where = [];
  const params = [];

  if (isAdmin) {
    if (user_id && /^\d+$/.test(String(user_id))) {
      where.push('r.assigned_to = ?');
      params.push(Number(user_id));
    }
  } else {
    where.push('r.assigned_to = ?');
    params.push(req.user.id);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = queryAll(
    `SELECT r.*,
            l.lead_code, l.name AS lead_name, l.phone AS lead_phone, l.status AS lead_status,
            l.source AS lead_source, l.company AS lead_company,
            u.name AS assigned_name, u.avatar_color AS assigned_color
     FROM reminders r
     JOIN leads l ON l.id = r.lead_id
     JOIN users u ON u.id = r.assigned_to
     ${whereSql}
     ORDER BY CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END, r.due_at ASC`,
    params
  );

  const { now, endOfToday } = getLocalDayBounds();
  const enriched = rows.map((r) => {
    const due = new Date(r.due_at);
    const norm = normalizePhone(r.lead_phone);
    let computedBucket = 'completed';
    if (r.status === 'Pending') {
      if (due < now) computedBucket = 'overdue';
      else if (due <= endOfToday) computedBucket = 'today';
      else computedBucket = 'upcoming';
    }
    return {
      ...r,
      bucket: computedBucket,
      whatsapp_number: norm.whatsapp,
    };
  });

  const filtered = bucket === 'all' ? enriched : enriched.filter((r) => r.bucket === bucket);
  const summary = {
    overdue: enriched.filter((r) => r.bucket === 'overdue').length,
    today: enriched.filter((r) => r.bucket === 'today').length,
    upcoming: enriched.filter((r) => r.bucket === 'upcoming').length,
    completed: enriched.filter((r) => r.bucket === 'completed').length,
  };

  return res.json({ reminders: filtered, summary });
});

app.get('/api/reminders/alerts', requireAuth, (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const rows = queryAll(
    `SELECT r.*,
            l.lead_code, l.name AS lead_name, l.phone AS lead_phone, l.source AS lead_source,
            u.name AS assigned_name
     FROM reminders r
     JOIN leads l ON l.id = r.lead_id
     JOIN users u ON u.id = r.assigned_to
     WHERE r.status = 'Pending' ${isAdmin ? '' : 'AND r.assigned_to = ?'}
     ORDER BY r.due_at ASC`,
    isAdmin ? [] : [req.user.id]
  );

  const { now, endOfToday } = getLocalDayBounds();
  const dueNow = [];
  const dueToday = [];

  for (const r of rows) {
    const due = new Date(r.due_at);
    const norm = normalizePhone(r.lead_phone);
    const item = { ...r, whatsapp_number: norm.whatsapp, is_overdue: due < now };
    if (due <= new Date(now.getTime() + 15 * 60 * 1000)) {
      dueNow.push(item);
    } else if (due <= endOfToday) {
      dueToday.push(item);
    }
  }

  return res.json({ due_now: dueNow, due_today: dueToday, total_attention: dueNow.length + dueToday.length });
});

app.post('/api/reminders', requireAuth, (req, res) => {
  const { lead_id, due_at, note = '', assigned_to } = req.body || {};
  const lead = queryOne('SELECT * FROM leads WHERE id = ?', [Number(lead_id)]);
  if (!lead) return res.status(404).json({ error: 'Lead not found' });

  const dueDate = new Date(due_at);
  if (!due_at || Number.isNaN(dueDate.getTime())) {
    return res.status(400).json({ error: 'Valid follow-up date and time required' });
  }

  const targetUser =
    req.user.role === 'admin' && assigned_to ? Number(assigned_to) : req.user.id;
  const now = new Date().toISOString();
  const remNote = String(note).trim() || 'Follow-up call';

  const id = runSql(
    `INSERT INTO reminders (lead_id, assigned_to, created_by, due_at, note, status, outcome_note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'Pending', '', ?, ?)`,
    [lead.id, targetUser, req.user.id, dueDate.toISOString(), remNote, now, now]
  );

  addHistory(
    lead.id,
    req.user,
    'Reminder Set',
    `Scheduled for ${dueDate.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} — ${remNote}`
  );
  runSql('UPDATE leads SET updated_at = ? WHERE id = ?', [now, lead.id]);

  const created = queryOne(
    `SELECT r.*, u.name AS assigned_name, u.avatar_color AS assigned_color
     FROM reminders r JOIN users u ON u.id = r.assigned_to WHERE r.id = ?`,
    [id]
  );
  return res.status(201).json({ reminder: created });
});

app.put('/api/reminders/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = queryOne('SELECT * FROM reminders WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Reminder not found' });

  // Non-admins can only update reminders assigned to them or created by them
  if (req.user.role !== 'admin' && existing.assigned_to !== req.user.id && existing.created_by !== req.user.id) {
    return res.status(403).json({ error: 'You do not have permission to update this reminder' });
  }

  const now = new Date().toISOString();
  let newStatus = existing.status;
  let newDueAt = existing.due_at;
  let newNote = existing.note;
  let completedAt = existing.completed_at;
  let outcomeNote = existing.outcome_note;
  let assignedTo = existing.assigned_to;

  if (req.body?.note !== undefined) newNote = String(req.body.note).trim() || existing.note;
  if (req.user.role === 'admin' && req.body?.assigned_to) {
    assignedTo = Number(req.body.assigned_to);
  }
  if (req.body?.due_at) {
    const parsedDue = new Date(req.body.due_at);
    if (Number.isNaN(parsedDue.getTime())) {
      return res.status(400).json({ error: 'Invalid date/time for reschedule' });
    }
    newDueAt = parsedDue.toISOString();
    if (req.body?.status === undefined) {
      newStatus = 'Pending';
      completedAt = null;
    }
  }
  if (req.body?.status && ['Pending', 'Completed'].includes(req.body.status)) {
    newStatus = req.body.status;
    completedAt = newStatus === 'Completed' ? now : null;
  }
  if (req.body?.outcome_note !== undefined) {
    outcomeNote = String(req.body.outcome_note).trim();
  }

  runSql(
    `UPDATE reminders
     SET due_at = ?, note = ?, status = ?, completed_at = ?, outcome_note = ?, assigned_to = ?, updated_at = ?
     WHERE id = ?`,
    [newDueAt, newNote, newStatus, completedAt, outcomeNote, assignedTo, now, id]
  );

  if (existing.status !== 'Completed' && newStatus === 'Completed') {
    addHistory(
      existing.lead_id,
      req.user,
      'Reminder Completed',
      `Completed "${newNote}"${outcomeNote ? ` — Outcome: ${outcomeNote}` : ''}`
    );
  } else if (existing.due_at !== newDueAt) {
    const dtStr = new Date(newDueAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    addHistory(existing.lead_id, req.user, 'Reminder Rescheduled', `Moved "${newNote}" to ${dtStr}`);
  }

  const updated = queryOne(
    `SELECT r.*, u.name AS assigned_name, u.avatar_color AS assigned_color
     FROM reminders r JOIN users u ON u.id = r.assigned_to WHERE r.id = ?`,
    [id]
  );
  return res.json({ reminder: updated });
});

app.delete('/api/reminders/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  runSql('DELETE FROM reminders WHERE id = ?', [id]);
  return res.json({ ok: true });
});

// ============================================================
// OFFICIAL INTEGRATIONS (Justdial & IndiaMART)
// ============================================================

app.get('/api/integrations', requireAuth, (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const crmKey = getSetting('indiamart_crm_key', '');
  const maskedKey = crmKey ? `${crmKey.slice(0, 4)}••••••••${crmKey.slice(-4)}` : '';
  const sourceRows = queryAll('SELECT source, COUNT(*) AS count FROM leads GROUP BY source');
  const counts = { Manual: 0, Justdial: 0, IndiaMART: 0 };
  for (const r of sourceRows) counts[r.source] = Number(r.count) || 0;

  const logs = queryAll('SELECT * FROM integration_logs ORDER BY created_at DESC LIMIT 40');

  return res.json({
    counts,
    indiamart: {
      configured: Boolean(crmKey),
      masked_key: maskedKey,
      auto_sync: getSetting('indiamart_auto_sync', 'false') === 'true',
      last_sync: getSetting('indiamart_last_sync', ''),
      webhook_secret: isAdmin ? getSetting('indiamart_webhook_secret', '') : 'admin-only',
      webhook_path: '/api/webhooks/indiamart',
      official_pull_endpoint: 'https://mapi.indiamart.com/wservce/crm/crmListing/v2/',
      requirements: {
        tier: 'Paid Seller Account required (LMS Leads API add-on)',
        mode: 'Self-integration (DIY) — official JSON Pull API & Push API Webhook',
        pull_limits: 'Max 7-day range per call, up to 365 days history. Avoid >5 calls/min. Key expires after 7 idle days.',
        push_limits: 'Requires public HTTPS endpoint returning HTTP 200 OK. Auto-disables after 48h continuous failure.',
        scraping_policy: 'Strictly no unauthorized scraping.',
      },
    },
    justdial: {
      configured: true,
      last_sync: getSetting('justdial_last_sync', ''),
      webhook_secret: isAdmin ? getSetting('justdial_webhook_secret', '') : 'admin-only',
      webhook_path: '/api/webhooks/justdial',
      requirements: {
        tier: 'Active Justdial Business Listing with Lead Push enabled',
        mode: 'Official Webhook configured by Justdial Account Manager / Support (no self-service API portal)',
        protocol: 'HTTP GET query parameters (or POST JSON/form-encoded) pushed in real time',
        fields: 'Flexible field mapping: name/sendername, mobileno/phone, email, city/area, category/searchtext, leadid/parentid',
        scraping_policy: 'Strictly no unauthorized scraping.',
      },
    },
    logs,
  });
});

app.put('/api/integrations/indiamart', requireAuth, requireAdmin, (req, res) => {
  if (req.body?.crm_key !== undefined) {
    setSetting('indiamart_crm_key', String(req.body.crm_key).trim());
  }
  if (req.body?.auto_sync !== undefined) {
    setSetting('indiamart_auto_sync', req.body.auto_sync ? 'true' : 'false');
  }
  if (req.body?.regenerate_secret) {
    setSetting('indiamart_webhook_secret', generateSecretToken(16));
  }
  return res.json({
    ok: true,
    configured: Boolean(getSetting('indiamart_crm_key', '')),
    auto_sync: getSetting('indiamart_auto_sync', 'false') === 'true',
    webhook_secret: getSetting('indiamart_webhook_secret', ''),
  });
});

app.put('/api/integrations/justdial', requireAuth, requireAdmin, (req, res) => {
  if (req.body?.regenerate_secret) {
    setSetting('justdial_webhook_secret', generateSecretToken(16));
  }
  return res.json({
    ok: true,
    webhook_secret: getSetting('justdial_webhook_secret', ''),
  });
});

// Live IndiaMART Official Pull API Sync
app.post('/api/integrations/indiamart/sync', requireAuth, requireAdmin, async (req, res) => {
  const crmKey = getSetting('indiamart_crm_key', '');
  if (!crmKey) {
    return res.status(400).json({
      error: 'No IndiaMART GLUSR_CRM_KEY configured. Add your official Paid Seller Pull API key first, or use Test Sample / CSV Import.',
    });
  }

  const days = Math.min(7, Math.max(1, Number(req.body?.days) || 3));
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);
  const url = `https://mapi.indiamart.com/wservce/crm/crmListing/v2/?glusr_crm_key=${encodeURIComponent(
    crmKey
  )}&start_time=${encodeURIComponent(formatIndiaMartDate(startDate))}&end_time=${encodeURIComponent(
    formatIndiaMartDate(endDate)
  )}`;

  try {
    const response = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
    const data = await response.json();

    if (!response.ok || (data?.CODE && Number(data.CODE) !== 200)) {
      const msg = data?.MESSAGE || `IndiaMART API responded with HTTP ${response.status}`;
      logIntegration('IndiaMART', 'Pull API', 'error', '', '', msg);
      return res.status(502).json({ error: msg, raw_code: data?.CODE });
    }

    const list = Array.isArray(data?.RESPONSE) ? data.RESPONSE : [];
    let imported = 0;
    let duplicates = 0;
    let errors = 0;

    for (const item of list) {
      const result = ingestExternalLead(parseIndiaMartRecord(item), 'Pull API');
      if (result.status === 'imported') imported++;
      else if (result.status === 'duplicate_skipped') duplicates++;
      else errors++;
    }

    setSetting('indiamart_last_sync', new Date().toISOString());
    return res.json({
      ok: true,
      fetched: list.length,
      imported,
      duplicates,
      errors,
    });
  } catch (err) {
    const message = err?.message || 'Network error calling IndiaMART Pull API';
    logIntegration('IndiaMART', 'Pull API', 'error', '', '', message);
    return res.status(502).json({ error: message });
  }
});

// Safe webhook simulator to verify parser, unique Lead ID generation, source tracking & deduplication
app.post('/api/integrations/simulate/:source', requireAuth, requireAdmin, (req, res) => {
  const sourceParam = String(req.params.source || '').toLowerCase();
  const duplicateTest = Boolean(req.body?.duplicate);

  if (sourceParam === 'indiamart') {
    const sample = duplicateTest
      ? {
          UNIQUE_QUERY_ID: '8842101',
          SENDER_NAME: 'Rajesh Patel',
          SENDER_MOBILE: '9820144510',
          SENDER_COMPANY: 'Patel Enterprises',
          SENDER_CITY: 'Mumbai',
          SENDER_STATE: 'Maharashtra',
          QUERY_PRODUCT_NAME: 'Industrial Packaging Boxes (5,000 units)',
          QUERY_MESSAGE: 'Duplicate test enquiry matching existing IndiaMART lead.',
        }
      : {
          UNIQUE_QUERY_ID: String(Math.floor(9000000 + Math.random() * 900000)),
          SENDER_NAME: 'Rohan Mehta',
          SENDER_MOBILE: `9820${Math.floor(100000 + Math.random() * 899999)}`,
          SENDER_EMAIL: 'rohan@mehtaengineering.in',
          SENDER_COMPANY: 'Mehta Engineering Works',
          SENDER_CITY: 'Ahmedabad',
          SENDER_STATE: 'Gujarat',
          QUERY_PRODUCT_NAME: 'Hydraulic Press Valve Assembly',
          QUERY_MESSAGE: 'Require 25 units quote with delivery timeline to Vatva GIDC.',
        };
    const result = ingestExternalLead(parseIndiaMartRecord(sample), 'Push API (Test)');
    return res.json({ ok: true, sample, result });
  }

  if (sourceParam === 'justdial') {
    const sample = duplicateTest
      ? {
          leadid: '5520914',
          name: 'Ananya Deshmukh',
          mobileno: '9876543210',
          city: 'Pune',
          category: 'Modular Office Furniture',
          remarks: 'Duplicate test enquiry matching existing Justdial lead.',
        }
      : {
          leadid: String(Math.floor(6000000 + Math.random() * 900000)),
          sendername: 'Sneha Kulkarni',
          phone: `9765${Math.floor(100000 + Math.random() * 899999)}`,
          email: 'sneha@kulkarnistudio.in',
          area: 'Indiranagar',
          city: 'Bengaluru',
          searchtext: 'Commercial Interior Acoustic Panels',
          remarks: 'Looking for soundproofing panels for 3 meeting rooms. Urgent call requested.',
        };
    const result = ingestExternalLead(parseJustdialRecord(sample), 'Webhook (Test)');
    return res.json({ ok: true, sample, result });
  }

  return res.status(400).json({ error: 'Unknown source. Use indiamart or justdial.' });
});

// Authorized CSV / JSON Import (for exported dashboard files)
app.post('/api/integrations/import', requireAuth, requireAdmin, (req, res) => {
  const { source = 'IndiaMART', format = 'csv', content = '' } = req.body || {};
  if (!['IndiaMART', 'Justdial', 'Manual'].includes(source)) {
    return res.status(400).json({ error: 'Invalid source selected' });
  }
  if (!content || !String(content).trim()) {
    return res.status(400).json({ error: 'Paste CSV or JSON enquiry data first' });
  }

  let records = [];
  try {
    if (format === 'json') {
      const parsedJson = JSON.parse(content);
      records = Array.isArray(parsedJson)
        ? parsedJson
        : Array.isArray(parsedJson?.RESPONSE)
        ? parsedJson.RESPONSE
        : [parsedJson];
    } else {
      records = parseCsvText(content);
    }
  } catch (err) {
    return res.status(400).json({ error: `Could not parse ${format.toUpperCase()} input: ${err.message}` });
  }

  if (!records.length) {
    return res.status(400).json({ error: 'No valid rows found in imported data' });
  }

  let imported = 0;
  let duplicates = 0;
  let errors = 0;
  const details = [];

  for (const raw of records) {
    const parsed =
      source === 'IndiaMART'
        ? parseIndiaMartRecord(raw)
        : source === 'Justdial'
        ? parseJustdialRecord(raw)
        : {
            source: 'Manual',
            external_id: raw.external_id || raw.id || '',
            name: raw.name || raw.customer_name || raw.Name || 'Imported Lead',
            phone: raw.phone || raw.mobile || raw.Phone || raw.mobileno || '',
            email: raw.email || raw.Email || '',
            company: raw.company || raw.Company || '',
            city: raw.city || raw.City || '',
            enquiry: raw.enquiry || raw.details || raw.notes || raw.message || '',
            raw_summary: raw.enquiry || raw.name || '',
          };

    const result = ingestExternalLead(parsed, `${format.toUpperCase()} Import`);
    details.push(result);
    if (result.status === 'imported') imported++;
    else if (result.status === 'duplicate_skipped') duplicates++;
    else errors++;
  }

  return res.json({ ok: true, total: records.length, imported, duplicates, errors, details });
});

// Serve built frontend in production
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API route not found' });
    }
    return res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Start server after DB initialization
initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`KeepLeads CRM API running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
