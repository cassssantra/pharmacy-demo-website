-- Idempotent schema; keeps existing medicine rows.
CREATE TABLE IF NOT EXISTS medicines (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL,
 form TEXT, quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0), updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS licenses (
 id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, number TEXT NOT NULL, holder TEXT NOT NULL,
 authority TEXT NOT NULL, issue TEXT NOT NULL, expiry TEXT NOT NULL, address TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'Sample record', document_key TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS pharmacists (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, qualification TEXT NOT NULL,
 registration TEXT NOT NULL, authority TEXT NOT NULL, status TEXT NOT NULL, hours TEXT NOT NULL,
 photo_key TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS pharmacy_info (
 id INTEGER PRIMARY KEY CHECK(id=1), address TEXT NOT NULL, hours TEXT NOT NULL, sunday TEXT NOT NULL,
 email TEXT NOT NULL, phone TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS admin_sessions (
 token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_sessions_expiry ON admin_sessions(expires_at);
CREATE TABLE IF NOT EXISTS login_attempts (
 client_key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, window_start INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, entity TEXT NOT NULL, record_ref TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO pharmacy_info(id,address,hours,sunday,email,phone) VALUES(1,'Demo storefront, Greater Noida, Uttar Pradesh, India','Monday–Saturday: 8 AM–9 PM','Sunday: 9 AM–2 PM','Demo only — no live mailbox','Demo only — no live phone');
