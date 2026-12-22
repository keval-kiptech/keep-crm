import initSqlJs from 'sql.js';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { generateSecretToken, normalizePhone, formatPhoneWithPlus91, composeRawNote } from './utils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? '/tmp/keepleads-data' : path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'keepleads.sqlite');

let db = null;
let initPromise = null;

export function saveDb() {
  if (!db) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const data = db.export();
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    fs.renameSync(tmpPath, DB_PATH);
  } catch (err) {
    console.warn('saveDb skipped:', err.message);
  }
}

export function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

export function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows[0] || null;
}

export function runSql(sql, params = [], autoSave = true) {
  db.run(sql, params);
  const lastIdRow = queryOne('SELECT last_insert_rowid() AS id');
  if (autoSave) saveDb();
  return lastIdRow ? Number(lastIdRow.id) : null;
}

export function getSetting(key, fallback = '') {
  const row = queryOne('SELECT value FROM settings WHERE key = ?', [key]);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  db.run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, String(value)]
  );
  saveDb();
}

export function generateNextLeadId() {
  const current = parseInt(getSetting('lead_seq', '0'), 10) || 0;
  const next = current + 1;
  db.run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    ['lead_seq', String(next)]
  );
  const year = new Date().getFullYear();
  return `LD-${year}-${String(next).padStart(4, '0')}`;
}

export function initDatabase() {
  if (db) return Promise.resolve(db);
  if (initPromise) return initPromise;
  initPromise = _initDatabaseInternal().catch((err) => {
    initPromise = null;
    throw err;
  });
  return initPromise;
}

async function _initDatabaseInternal() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // ignore read-only mkdir issues
  }

  const wasmCandidates = [
    path.resolve(__dirname, '../node_modules/sql.js/dist/sql-wasm.wasm'),
    path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm'),
  ];
  const wasmPath = wasmCandidates.find((p) => fs.existsSync(p));
  const SQL = await initSqlJs(wasmPath ? { locateFile: () => wasmPath } : undefined);

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA foreign_keys = ON;');

  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'user')) DEFAULT 'user',
      active INTEGER NOT NULL DEFAULT 1,
      avatar_color TEXT NOT NULL DEFAULT '#1A73E8',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL DEFAULT '#5F6368',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      phone_canonical TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      enquiry TEXT NOT NULL DEFAULT '',
      raw_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('Open', 'Closed', 'Not Interested')) DEFAULT 'Open',
      source TEXT NOT NULL CHECK(source IN ('Manual', 'Justdial', 'IndiaMART')) DEFAULT 'Manual',
      external_id TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT 'default',
      pinned INTEGER NOT NULL DEFAULT 0,
      assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_leads_phone_canonical ON leads(phone_canonical);
    CREATE INDEX IF NOT EXISTS idx_leads_external_id ON leads(external_id);
    CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
    CREATE INDEX IF NOT EXISTS idx_leads_source ON leads(source);

    CREATE TABLE IF NOT EXISTS lead_tags (
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (lead_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      assigned_to INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      due_at TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('Pending', 'Completed')) DEFAULT 'Pending',
      completed_at TEXT,
      outcome_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reminders_due_at ON reminders(due_at);
    CREATE INDEX IF NOT EXISTS idx_reminders_status ON reminders(status);
    CREATE INDEX IF NOT EXISTS idx_reminders_assigned ON reminders(assigned_to);

    CREATE TABLE IF NOT EXISTS lead_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT NOT NULL DEFAULT 'System',
      action TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sub_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT NOT NULL DEFAULT 'User',
      content TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sub_notes_lead_id ON sub_notes(lead_id);

    CREATE TABLE IF NOT EXISTS integration_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      method TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('imported', 'duplicate_skipped', 'error')),
      external_id TEXT NOT NULL DEFAULT '',
      lead_code TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  // Initialize integration defaults if not present
  if (!getSetting('indiamart_webhook_secret')) {
    setSetting('indiamart_webhook_secret', generateSecretToken(16));
  }
  if (!getSetting('justdial_webhook_secret')) {
    setSetting('justdial_webhook_secret', generateSecretToken(16));
  }
  if (!getSetting('indiamart_crm_key')) {
    setSetting('indiamart_crm_key', '');
  }
  if (!getSetting('indiamart_auto_sync')) {
    setSetting('indiamart_auto_sync', 'false');
  }
  if (!getSetting('indiamart_last_sync')) {
    setSetting('indiamart_last_sync', '');
  }
  if (!getSetting('justdial_last_sync')) {
    setSetting('justdial_last_sync', '');
  }

  // Seed initial demo data only if users table is empty
  const userCount = queryOne('SELECT COUNT(*) AS count FROM users');
  if (!userCount || Number(userCount.count) === 0) {
    seedDemoData();
  }

  // Seed sample sub-notes once on existing or fresh demo DB
  const subNoteCount = queryOne('SELECT COUNT(*) AS count FROM sub_notes');
  if (!subNoteCount || Number(subNoteCount.count) === 0) {
    const firstLead = queryOne("SELECT id FROM leads WHERE lead_code = 'LD-2026-0001'");
    const secondLead = queryOne("SELECT id FROM leads WHERE lead_code = 'LD-2026-0002'");
    const priya = queryOne("SELECT id, name FROM users WHERE email = 'priya@keepleads.app'");
    const admin = queryOne("SELECT id, name FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1");
    const nowIso = new Date().toISOString();

    if (firstLead && priya) {
      runSql(
        `INSERT INTO sub_notes (lead_id, user_id, user_name, content, completed, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)`,
        [firstLead.id, priya.id, priya.name, 'Confirmed 5-ply GSM spec with warehouse team', nowIso, nowIso],
        false
      );
      runSql(
        `INSERT INTO sub_notes (lead_id, user_id, user_name, content, completed, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        [firstLead.id, priya.id, priya.name, 'Send printed sample photos on WhatsApp', nowIso, nowIso],
        false
      );
    }
    if (secondLead && admin) {
      runSql(
        `INSERT INTO sub_notes (lead_id, user_id, user_name, content, completed, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        [secondLead.id, admin.id, admin.name, 'Prepare quote for 24 ergonomic mesh chairs + oak desks', nowIso, nowIso],
        false
      );
    }
  }

  saveDb();
  // Safe migration for existing SQLite databases created before raw_note existed
  const cols = queryAll('PRAGMA table_info(leads)');
  if (!cols.some((c) => c.name === 'raw_note')) {
    db.run("ALTER TABLE leads ADD COLUMN raw_note TEXT NOT NULL DEFAULT ''");
  }

  // Backfill raw_note verbatim and ensure +91 phone prefix on existing rows
  const allLeads = queryAll('SELECT id, name, phone, company, city, enquiry, raw_note FROM leads');
  let migratedAny = false;
  for (const row of allLeads) {
    const formattedPhone = formatPhoneWithPlus91(row.phone) || row.phone;
    const nextRaw = row.raw_note && row.raw_note.trim()
      ? row.raw_note
      : composeRawNote({
          name: row.name,
          phone: formattedPhone,
          company: row.company,
          city: row.city,
          enquiry: row.enquiry,
        });
    if (nextRaw !== row.raw_note || formattedPhone !== row.phone) {
      db.run('UPDATE leads SET raw_note = ?, phone = ? WHERE id = ?', [nextRaw, formattedPhone, row.id]);
      migratedAny = true;
    }
  }
  if (migratedAny || !cols.some((c) => c.name === 'raw_note')) {
    saveDb();
  }
  return db;
}

function seedDemoData() {
  const now = new Date();
  const iso = (d) => d.toISOString();
  const offsetHours = (h) => new Date(now.getTime() + h * 60 * 60 * 1000);
  const offsetDays = (d, hour = 11, min = 0) => {
    const dt = new Date(now.getTime() + d * 24 * 60 * 60 * 1000);
    dt.setHours(hour, min, 0, 0);
    return dt;
  };

  const adminHash = bcrypt.hashSync('admin123', 10);
  const userHash = bcrypt.hashSync('user123', 10);

  const adminId = runSql(
    `INSERT INTO users (name, email, password_hash, role, active, avatar_color, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`,
    ['Keval Admin', 'admin@keepleads.app', adminHash, 'admin', '#1A73E8', iso(offsetDays(-14))],
    false
  );
  const priyaId = runSql(
    `INSERT INTO users (name, email, password_hash, role, active, avatar_color, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`,
    ['Priya Sharma', 'priya@keepleads.app', userHash, 'user', '#0F9D58', iso(offsetDays(-12))],
    false
  );
  const rahulId = runSql(
    `INSERT INTO users (name, email, password_hash, role, active, avatar_color, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`,
    ['Rahul Verma', 'rahul@keepleads.app', userHash, 'user', '#E37400', iso(offsetDays(-10))],
    false
  );

  const tagDefs = [
    ['Hot Lead', '#D93025'],
    ['Follow-up', '#F29900'],
    ['Bulk Order', '#1A73E8'],
    ['Quote Sent', '#188038'],
    ['Mumbai', '#7B1FA2'],
    ['Delhi', '#00838F'],
    ['Repeat Client', '#3949AB'],
    ['Callback', '#C2185B'],
  ];
  const tagMap = {};
  for (const [name, color] of tagDefs) {
    tagMap[name] = runSql(
      'INSERT INTO tags (name, color, created_at) VALUES (?, ?, ?)',
      [name, color, iso(offsetDays(-10))],
      false
    );
  }

  const demoLeads = [
    {
      name: 'Rajesh Patel',
      phone: '+91 98201 44510',
      email: 'rajesh@patelenterprises.in',
      company: 'Patel Enterprises',
      city: 'Mumbai, Maharashtra',
      enquiry: 'Product: Industrial Packaging Boxes (5,000 units)\nLooking for custom printed corrugated boxes. Needs delivery within 2 weeks. Asked for GST invoice and sample.',
      status: 'Open',
      source: 'IndiaMART',
      external_id: 'IM-8842101',
      color: 'sand',
      pinned: 1,
      assigned_to: priyaId,
      created_by: adminId,
      created_at: iso(offsetDays(-3, 10, 20)),
      tags: ['Hot Lead', 'Bulk Order', 'Mumbai'],
      reminder: { due: offsetHours(2), note: 'Confirm final box dimensions and share quotation PDF', status: 'Pending', assigned_to: priyaId },
      history: [
        { action: 'Imported', user: 'System', details: 'Auto-imported via IndiaMART official Pull API (QUERY_ID: 8842101)', at: offsetDays(-3, 10, 20) },
        { action: 'Follow-up Note', user: 'Priya Sharma', details: 'Spoke on call. Customer requested 5000 qty rate slab for 5-ply boxes.', at: offsetDays(-2, 14, 15) },
      ],
    },
    {
      name: 'Ananya Deshmukh',
      phone: '9876543210',
      email: 'ananya.d@creativespace.co',
      company: 'Creative Space Interiors',
      city: 'Pune, Maharashtra',
      enquiry: 'Category: Modular Office Furniture\nSetting up a 24-seat studio in Baner. Wants ergonomic chairs and oak desks. Budget approx ₹3.5L.',
      status: 'Open',
      source: 'Justdial',
      external_id: 'JD-5520914',
      color: 'mint',
      pinned: 1,
      assigned_to: adminId,
      created_by: adminId,
      created_at: iso(offsetDays(-2, 15, 0)),
      tags: ['Quote Sent', 'Hot Lead'],
      reminder: { due: offsetHours(-2), note: 'Overdue callback: Review brochure & book site visit', status: 'Pending', assigned_to: adminId },
      history: [
        { action: 'Imported', user: 'System', details: 'Received via Justdial official webhook push (parentid: 5520914)', at: offsetDays(-2, 15, 0) },
        { action: 'WhatsApp Sent', user: 'Keval Admin', details: 'Opened WhatsApp chat to send office chair catalog.', at: offsetDays(-1, 12, 30) },
      ],
    },
    {
      name: 'Vikram Singh',
      phone: '+91 98111 22088',
      email: 'vikram@singhtraders.in',
      company: 'Singh Traders',
      city: 'New Delhi',
      enquiry: 'Walk-in referral from existing distributor. Interested in annual maintenance contract (AMC) for 12 units.',
      status: 'Open',
      source: 'Manual',
      external_id: '',
      color: 'sky',
      pinned: 0,
      assigned_to: rahulId,
      created_by: rahulId,
      created_at: iso(offsetDays(-4, 9, 45)),
      tags: ['Delhi', 'Follow-up', 'Repeat Client'],
      reminder: { due: offsetDays(1, 11, 30), note: 'Follow up on AMC contract approval from finance team', status: 'Pending', assigned_to: rahulId },
      history: [
        { action: 'Created', user: 'Rahul Verma', details: 'Lead added manually from phone referral.', at: offsetDays(-4, 9, 45) },
      ],
    },
    {
      name: 'Meera Nair',
      phone: '94470 55123',
      email: 'meera@keralaspices.org',
      company: 'Malabar Organics',
      city: 'Kochi, Kerala',
      enquiry: 'Product: Stainless Steel Sealing Machine\nPurchased 2 semi-automatic units. Advance payment received and invoice #INV-4092 issued.',
      status: 'Closed',
      source: 'IndiaMART',
      external_id: 'IM-8839004',
      color: 'default',
      pinned: 0,
      assigned_to: priyaId,
      created_by: adminId,
      created_at: iso(offsetDays(-9, 13, 10)),
      tags: ['Quote Sent', 'Repeat Client'],
      reminder: { due: offsetDays(-5, 16, 0), note: 'Confirm dispatch tracking number', status: 'Completed', assigned_to: priyaId, outcome: 'Tracking ID shared on WhatsApp; deal closed!' },
      history: [
        { action: 'Imported', user: 'System', details: 'Imported via IndiaMART Pull API.', at: offsetDays(-9, 13, 10) },
        { action: 'Status Changed', user: 'Priya Sharma', details: 'Changed status from Open to Closed (Order confirmed).', at: offsetDays(-5, 17, 10) },
      ],
    },
    {
      name: 'Suresh Iyer',
      phone: '98402 77891',
      email: '',
      company: 'Iyer Hardware',
      city: 'Chennai, Tamil Nadu',
      enquiry: 'Category: Solar Street Lights\nEnquired for 100 units for gated community project. Deal finalized and PO signed.',
      status: 'Closed',
      source: 'Justdial',
      external_id: 'JD-5518820',
      color: 'lavender',
      pinned: 0,
      assigned_to: adminId,
      created_by: adminId,
      created_at: iso(offsetDays(-7, 11, 20)),
      tags: ['Bulk Order'],
      reminder: null,
      history: [
        { action: 'Imported', user: 'System', details: 'Imported from Justdial webhook.', at: offsetDays(-7, 11, 20) },
        { action: 'Status Changed', user: 'Keval Admin', details: 'Changed status from Open to Closed.', at: offsetDays(-3, 18, 0) },
      ],
    },
    {
      name: 'Karan Malhotra',
      phone: '99100 63412',
      email: 'karan.m@example.com',
      company: '',
      city: 'Gurugram, Haryana',
      enquiry: 'Was comparing prices for a small single-unit requirement. Out of our MOQ range right now.',
      status: 'Not Interested',
      source: 'Manual',
      external_id: '',
      color: 'peach',
      pinned: 0,
      assigned_to: rahulId,
      created_by: rahulId,
      created_at: iso(offsetDays(-6, 16, 40)),
      tags: ['Delhi'],
      reminder: null,
      history: [
        { action: 'Created', user: 'Rahul Verma', details: 'Added manually from cold enquiry call.', at: offsetDays(-6, 16, 40) },
        { action: 'Status Changed', user: 'Rahul Verma', details: 'Marked as Not Interested — below minimum order quantity.', at: offsetDays(-5, 10, 15) },
      ],
    },
    {
      name: 'Deepika Joshi',
      phone: '97640 88219',
      email: 'deepika@joshibuilders.in',
      company: 'Joshi Builders',
      city: 'Nashik, Maharashtra',
      enquiry: 'Product: Waterproofing Chemical Drums (200L x 15)\nNeeds delivery next Monday at site. Requested technical datasheet on WhatsApp.',
      status: 'Open',
      source: 'IndiaMART',
      external_id: 'IM-8843590',
      color: 'default',
      pinned: 0,
      assigned_to: adminId,
      created_by: adminId,
      created_at: iso(offsetDays(-1, 14, 10)),
      tags: ['Hot Lead', 'Callback', 'Mumbai'],
      reminder: { due: offsetDays(0, now.getHours() + 1 > 22 ? 22 : now.getHours() + 1, 30), note: 'Send technical datasheet and confirm Monday slot', status: 'Pending', assigned_to: adminId },
      history: [
        { action: 'Imported', user: 'System', details: 'Received via IndiaMART Push API webhook.', at: offsetDays(-1, 14, 10) },
      ],
    },
    {
      name: 'Amitabh Roy',
      phone: '98300 19284',
      email: 'amit@roylogistics.in',
      company: 'Roy Logistics',
      city: 'Kolkata, West Bengal',
      enquiry: 'Category: Barcode Thermal Printers\nAsked for pricing on 4 desktop printers and ribbons. Checking with IT team.',
      status: 'Open',
      source: 'Justdial',
      external_id: 'JD-5521008',
      color: 'sage',
      pinned: 0,
      assigned_to: rahulId,
      created_by: adminId,
      created_at: iso(offsetDays(-1, 10, 0)),
      tags: ['Follow-up', 'Quote Sent'],
      reminder: { due: offsetDays(3, 15, 0), note: 'Check IT team approval status', status: 'Pending', assigned_to: rahulId },
      history: [
        { action: 'Imported', user: 'System', details: 'Received via Justdial webhook.', at: offsetDays(-1, 10, 0) },
      ],
    },
    {
      name: 'Neha Kulkarni',
      phone: '98222 77005',
      email: 'neha@nkdesign.in',
      company: 'NK Design Studio',
      city: 'Mumbai, Maharashtra',
      enquiry: 'Enquired last month for custom signage. Already hired a local vendor before we received the enquiry.',
      status: 'Not Interested',
      source: 'Justdial',
      external_id: 'JD-5516201',
      color: 'default',
      pinned: 0,
      assigned_to: priyaId,
      created_by: priyaId,
      created_at: iso(offsetDays(-8, 12, 0)),
      tags: ['Mumbai'],
      reminder: null,
      history: [
        { action: 'Imported', user: 'System', details: 'Received via Justdial webhook.', at: offsetDays(-8, 12, 0) },
        { action: 'Status Changed', user: 'Priya Sharma', details: 'Changed status to Not Interested (already purchased elsewhere).', at: offsetDays(-7, 9, 30) },
      ],
    },
  ];

  for (const item of demoLeads) {
    const code = generateNextLeadId();
    const norm = normalizePhone(item.phone);
    const leadId = runSql(
      `INSERT INTO leads (
        lead_code, name, phone, phone_canonical, email, company, city, enquiry,
        status, source, external_id, color, pinned, assigned_to, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code,
        item.name,
        item.phone,
        norm.canonical,
        item.email,
        item.company,
        item.city,
        item.enquiry,
        item.status,
        item.source,
        item.external_id,
        item.color,
        item.pinned,
        item.assigned_to,
        item.created_by,
        item.created_at,
        item.created_at,
      ],
      false
    );

    for (const tagName of item.tags) {
      if (tagMap[tagName]) {
        db.run('INSERT OR IGNORE INTO lead_tags (lead_id, tag_id) VALUES (?, ?)', [leadId, tagMap[tagName]]);
      }
    }

    if (item.reminder) {
      const remCreated = item.created_at;
      runSql(
        `INSERT INTO reminders (lead_id, assigned_to, created_by, due_at, note, status, completed_at, outcome_note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          leadId,
          item.reminder.assigned_to,
          item.created_by,
          iso(item.reminder.due),
          item.reminder.note,
          item.reminder.status,
          item.reminder.status === 'Completed' ? iso(offsetDays(-5, 16, 30)) : null,
          item.reminder.outcome || '',
          remCreated,
          remCreated,
        ],
        false
      );
    }

    for (const h of item.history) {
      runSql(
        `INSERT INTO lead_history (lead_id, user_id, user_name, action, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [leadId, item.assigned_to, h.user, h.action, h.details, iso(h.at)],
        false
      );
    }
  }

  // Sample integration logs
  runSql(
    `INSERT INTO integration_logs (source, method, status, external_id, lead_code, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['IndiaMART', 'Pull API', 'imported', 'IM-8842101', 'LD-2026-0001', 'Rajesh Patel — Industrial Packaging Boxes', iso(offsetDays(-3, 10, 20))],
    false
  );
  runSql(
    `INSERT INTO integration_logs (source, method, status, external_id, lead_code, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['Justdial', 'Webhook', 'imported', 'JD-5520914', 'LD-2026-0002', 'Ananya Deshmukh — Modular Office Furniture', iso(offsetDays(-2, 15, 0))],
    false
  );
  runSql(
    `INSERT INTO integration_logs (source, method, status, external_id, lead_code, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['IndiaMART', 'Push API', 'duplicate_skipped', 'IM-8842101', 'LD-2026-0001', 'Duplicate phone/query ID skipped (Rajesh Patel)', iso(offsetDays(-1, 18, 5))],
    false
  );
}
