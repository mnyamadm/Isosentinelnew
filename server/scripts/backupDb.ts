import '../config/env.js';
import { createDatabaseBackup } from '../db/sqlite.js';

async function run() {
  const backup = await createDatabaseBackup('cli');
  console.log(`SQLite backup created: ${backup.fileName} (${backup.size} bytes) at ${backup.createdAt}`);
}

run().catch((err) => {
  console.error('SQLite backup failed:', err);
  process.exit(1);
});
