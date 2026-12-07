import '../config/env.js';
import crypto from 'crypto';
import readline from 'readline';
import { db } from '../db/sqlite.js';
import { hashPassword } from '../middleware/auth.js';
import { cleanString, isValidEmail } from '../validators/lmsValidators.js';

function parseArg(flag: string): string {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return '';
}

function promptQuestion(rl: readline.Interface, query: string): Promise<string> {
  return new Promise((resolve) => rl.question(query, resolve));
}

async function run() {
  let fullName = cleanString(parseArg('--name') || process.env.ADMIN_NAME, 120);
  let email = cleanString(parseArg('--email') || process.env.ADMIN_EMAIL, 254).toLowerCase();
  let password = parseArg('--password') || process.env.ADMIN_PASSWORD || '';

  if (!fullName || !email || !password) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      if (!fullName) {
        fullName = cleanString(await promptQuestion(rl, 'Administrator Full Name: '), 120) || 'ISOSENTINEL Administrator';
      }
      if (!email) {
        email = cleanString(await promptQuestion(rl, 'Administrator Email: '), 254).toLowerCase();
      }
      if (!password) {
        password = await promptQuestion(rl, 'Administrator Password (min 8 chars): ');
      }
    } finally {
      rl.close();
    }
  }

  if (!isValidEmail(email)) {
    console.error('Error: Valid administrator email is required.');
    process.exit(1);
  }
  if (password.length < 8) {
    console.error('Error: Administrator password must be at least 8 characters long.');
    process.exit(1);
  }

  const ts = new Date().toISOString();
  const tx = db.transaction(() => {
    const existing = db.prepare('SELECT uid FROM users WHERE LOWER(email) = ?').get(email) as
      | { uid: string }
      | undefined;

    const uid = existing?.uid || `adm_${crypto.randomBytes(8).toString('hex')}`;
    const pwHash = hashPassword(password);

    if (existing) {
      db.prepare(
        "UPDATE users SET fullName = ?, passwordHash = ?, role = 'admin', accountStatus = 'active', updatedAt = ? WHERE uid = ?"
      ).run(fullName, pwHash, ts, uid);
    } else {
      db.prepare(
        `INSERT INTO users (uid, fullName, email, passwordHash, photoURL, role, accountStatus, bio, adminNotes, enrolledCourseIds, createdAt, updatedAt, lastLoginAt)
         VALUES (?, ?, ?, ?, '', 'admin', 'active', '', '', '[]', ?, ?, ?)`
      ).run(uid, fullName, email, pwHash, ts, ts, ts);
    }

    db.prepare(
      `INSERT OR REPLACE INTO admins (uid, email, fullName, role, status, createdBy, createdAt, updatedAt)
       VALUES (?, ?, ?, 'admin', 'active', 'cli', ?, ?)`
    ).run(uid, email, fullName, ts, ts);

    const setup = db.prepare('SELECT initialized FROM bootstrap_config WHERE id = ?').get('adminSetup') as
      | { initialized: number }
      | undefined;
    if (!setup?.initialized) {
      db.prepare(
        `INSERT OR REPLACE INTO bootstrap_config (id, initialized, firstAdminUid, firstAdminEmail, lockedAt)
         VALUES ('adminSetup', 1, ?, ?, ?)`
      ).run(uid, email, ts);
    }

    db.prepare(
      `INSERT INTO activity_logs (id, actorId, actorEmail, action, resourceType, resourceId, details, createdAt)
       VALUES (?, ?, ?, 'ADMIN_CLI_PROVISIONED', 'admin', ?, 'Administrator created/updated via server CLI and bootstrap locked.', ?)`
    ).run(`log_${crypto.randomBytes(8).toString('hex')}`, uid, email, uid, ts);

    return uid;
  });

  const uid = tx();
  console.log(`Administrator provisioned successfully (uid=${uid}, email=${email}). Initial web bootstrap is locked.`);
}

run().catch((err) => {
  console.error('Failed to provision administrator:', err);
  process.exit(1);
});
