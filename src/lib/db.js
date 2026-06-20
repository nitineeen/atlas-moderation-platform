import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'cjp-cam.db');

const db = new Database(DB_PATH, { verbose: console.log });

db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS channels (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    active_submission_id INTEGER,
    viewer_snapshot INTEGER
  );

  CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT NOT NULL,
    channel_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING_MODERATION', -- PENDING_MODERATION, APPROVED, REJECTED
    auto_approved INTEGER NOT NULL DEFAULT 0,
    moderator_snapshot INTEGER,
    viewer_snapshot INTEGER,
    displayed INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(channel_id) REFERENCES channels(id)
  );

  CREATE TABLE IF NOT EXISTS votes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    submission_id INTEGER NOT NULL,
    user_id TEXT NOT NULL, -- unique ID representing the moderator or viewer
    vote_type TEXT NOT NULL, -- upvote, downvote
    voted_at INTEGER NOT NULL, -- ms timestamp for cooldown enforcement
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(submission_id) REFERENCES submissions(id) ON DELETE CASCADE,
    UNIQUE(submission_id, user_id)
  );
`);

// Seed channels if empty
const stmt = db.prepare('SELECT COUNT(*) as count FROM channels');
const row = stmt.get();
if (row.count === 0) {
  const insertChannel = db.prepare('INSERT INTO channels (id, name) VALUES (?, ?)');
  insertChannel.run(1, 'Channel 1');
  insertChannel.run(2, 'Channel 2');
  insertChannel.run(3, 'Channel 3');
}

export default db;
