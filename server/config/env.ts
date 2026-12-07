import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const nodeEnv = (process.env.NODE_ENV || 'development').trim();
const isProduction = nodeEnv === 'production';

function resolveSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim() || '';
  if (isProduction) {
    if (configured.length < 32) {
      throw new Error(
        'FATAL: SESSION_SECRET environment variable must be set to at least 32 characters when NODE_ENV=production.'
      );
    }
    return configured;
  }
  if (configured.length >= 16) {
    return configured;
  }
  // Ephemeral key is strictly restricted to local development/test runs.
  return crypto.randomBytes(32).toString('hex');
}

const rawDbPath = process.env.SQLITE_DB_PATH?.trim() || './data/isosentinel.db';
const sqliteDbPath = path.resolve(process.cwd(), rawDbPath);
const rawUploadPath = process.env.UPLOAD_STORAGE_PATH?.trim() || './data/uploads';
const uploadStoragePath = path.resolve(process.cwd(), rawUploadPath);
const backupStoragePath = path.resolve(path.dirname(sqliteDbPath), 'backups');

export const env = {
  NODE_ENV: nodeEnv,
  isProduction,
  PORT: Number(process.env.PORT || 3000) || 3000,
  SQLITE_DB_PATH: sqliteDbPath,
  UPLOAD_STORAGE_PATH: uploadStoragePath,
  BACKUP_STORAGE_PATH: backupStoragePath,
  SESSION_SECRET: resolveSessionSecret(),
  ADMIN_BOOTSTRAP_SECRET: process.env.ADMIN_BOOTSTRAP_SECRET?.trim() || '',
};
