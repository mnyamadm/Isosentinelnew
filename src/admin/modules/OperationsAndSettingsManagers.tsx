import React, { useEffect, useState } from 'react';
import { Activity, Bell, Check, Database, HardDriveDownload, MessageSquare, Settings, Shield, Trash2 } from 'lucide-react';
import {
  ActivityLog,
  AdminRecord,
  AppNotification,
  AppSettings,
  ContactMessage,
  formatBytes,
} from '../../types/lms';
import {
  DatabaseBackupInfo,
  deleteContactMessage,
  downloadMysqlBackupSql,
  fetchBackups,
  removeAdminMember,
  saveAdminMember,
  savePublicSettings,
  sendNotification,
  updateContactMessageStatus,
} from '../../services/lmsService';
import { useContent } from '../../context/ContentContext';
import { cn } from '../../lib/utils';

export const ContactMessagesManager = ({
  messages,
  onReload,
}: {
  messages: ContactMessage[];
  onReload: () => Promise<void>;
}) => {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-cyber-cyan" /> Contact Messages Inbox
        </h2>
        <p className="text-xs text-gray-400">Review inquiries submitted via the public Contact Command Center.</p>
      </div>

      {messages.length === 0 ? (
        <div className="glass border border-white/10 rounded-2xl p-10 text-center text-xs text-gray-500">Inbox is empty.</div>
      ) : (
        <div className="space-y-3">
          {messages.map((m) => (
            <div key={m.id} className="glass border border-white/10 rounded-2xl p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-bold text-white">{m.name}</span>
                  <span className="text-xs font-mono text-gray-400 ml-2">&lt;{m.email}&gt;</span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={m.status}
                    onChange={async (e) => {
                      await updateContactMessageStatus(m.id, e.target.value as 'unread' | 'read' | 'resolved');
                      await onReload();
                    }}
                    className="bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-xs text-cyber-cyan"
                  >
                    <option value="unread" className="bg-cyber-bg">Unread</option>
                    <option value="read" className="bg-cyber-bg">Read</option>
                    <option value="resolved" className="bg-cyber-bg">Resolved</option>
                  </select>
                  <button
                    onClick={async () => {
                      await deleteContactMessage(m.id);
                      await onReload();
                    }}
                    className="p-1.5 rounded-lg bg-white/5 hover:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="text-xs font-bold text-cyber-pink">{m.subject}</div>
              <p className="text-xs text-gray-300 leading-relaxed">{m.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const NotificationsManager = ({
  notifications,
  onReload,
}: {
  notifications: AppNotification[];
  onReload: () => Promise<void>;
}) => {
  const [recipientId] = useState('all');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<'info' | 'success' | 'warning' | 'security'>('info');
  const [sending, setSending] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    try {
      await sendNotification({ recipientId, title: title.trim(), message: message.trim(), type });
      setTitle('');
      setMessage('');
      await onReload();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
          <Bell className="w-5 h-5 text-cyber-cyan" /> Academy Announcements
        </h2>
        <p className="text-xs text-gray-400">Record internal operational notices and security advisories.</p>
      </div>

      <form onSubmit={handleSend} className="glass border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <input
            required
            placeholder="Announcement Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as 'info' | 'success' | 'warning' | 'security')}
            className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white"
          >
            <option value="info" className="bg-cyber-bg">Info</option>
            <option value="success" className="bg-cyber-bg">Success</option>
            <option value="warning" className="bg-cyber-bg">Warning</option>
            <option value="security" className="bg-cyber-bg">Security Alert</option>
          </select>
        </div>
        <textarea
          required
          rows={2}
          placeholder="Message body..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
        />
        <button disabled={sending} className="px-5 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black">
          {sending ? 'Dispatching...' : 'Send Notification'}
        </button>
      </form>

      <div className="space-y-2">
        {notifications.map((n) => (
          <div key={n.id} className="glass border border-white/10 rounded-xl p-4 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono uppercase text-cyber-cyan mr-2">[{n.type}]</span>
              <span className="text-xs font-bold text-white">{n.title}</span>
              <p className="text-xs text-gray-400 mt-1">{n.message}</p>
            </div>
            <span className="text-[10px] font-mono text-gray-500">{n.recipientId}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const ActivityLogsView = ({ logs }: { logs: ActivityLog[] }) => (
  <div className="space-y-6">
    <div>
      <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
        <Activity className="w-5 h-5 text-cyber-cyan" /> Immutable Audit Logs ({logs.length})
      </h2>
      <p className="text-xs text-gray-400">Append-only trace of administrative mutations and security events.</p>
    </div>
    <div className="space-y-2">
      {logs.map((log) => (
        <div key={log.id} className="glass border border-white/10 rounded-xl p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-white">{log.action}</div>
            <div className="text-xs text-gray-400">{log.details}</div>
            <div className="text-[10px] font-mono text-gray-500 mt-1">
              {log.actorEmail || log.actorId} • {log.resourceType}/{log.resourceId}
            </div>
          </div>
          <span className="text-[10px] font-mono text-gray-500">
            {log.createdAt ? new Date(log.createdAt).toLocaleString() : ''}
          </span>
        </div>
      ))}
    </div>
  </div>
);

export const WebsiteSettingsManager = () => {
  const { siteSettings } = useContent();
  const [form, setForm] = useState<AppSettings>(siteSettings);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setForm(siteSettings);
  }, [siteSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await savePublicSettings(form);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
          <Settings className="w-5 h-5 text-cyber-cyan" /> Website Settings
        </h2>
        <p className="text-xs text-gray-400">Control global branding, hero messaging, contact info, and student defaults.</p>
      </div>

      {saved && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-1.5"><Check className="w-4 h-4" /> Public website settings updated.</div>}

      <form onSubmit={handleSave} className="glass border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <input placeholder="Platform Name" value={form.platformName} onChange={(e) => setForm({ ...form, platformName: e.target.value })} className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white" />
          <input placeholder="Tagline" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white" />
          <input placeholder="Hero Heading" value={form.heroHeading} onChange={(e) => setForm({ ...form, heroHeading: e.target.value })} className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white" />
          <input placeholder="Headquarters" value={form.headquarters} onChange={(e) => setForm({ ...form, headquarters: e.target.value })} className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white" />
          <input placeholder="Contact Email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white" />
          <input placeholder="WhatsApp Number" value={form.contactWhatsApp} onChange={(e) => setForm({ ...form, contactWhatsApp: e.target.value })} className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white" />
        </div>
        <textarea rows={2} placeholder="Hero Subheading" value={form.heroSubheading} onChange={(e) => setForm({ ...form, heroSubheading: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white" />
        <div className="flex justify-end">
          <button disabled={saving} className="px-6 py-2.5 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black">
            {saving ? 'Saving...' : 'Publish Website Settings'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const AdminSettingsManager = ({
  admins,
  onReload,
}: {
  admins: AdminRecord[];
  onReload: () => Promise<void>;
}) => {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'instructor' | 'content_editor'>('instructor');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backups, setBackups] = useState<DatabaseBackupInfo[]>([]);
  const [backingUp, setBackingUp] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchBackups().then(setBackups).catch(() => {});
  }, []);

  const handleBackup = async () => {
    setBackingUp(true);
    setBackupMsg(null);
    setError(null);
    try {
      const fileName = await downloadMysqlBackupSql();
      const refreshed = await fetchBackups().catch(() => []);
      setBackups(refreshed);
      setBackupMsg(`Downloaded MySQL backup "${fileName}" cleanly.`);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MySQL export failed.');
    } finally {
      setBackingUp(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !fullName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await saveAdminMember({
        email: email.trim(),
        fullName: fullName.trim(),
        password: password || undefined,
        role,
        status: 'active',
      });
      setEmail('');
      setFullName('');
      setPassword('');
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save team member.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
          <Shield className="w-5 h-5 text-cyber-cyan" /> Admin Roles &amp; Team Access
        </h2>
        <p className="text-xs text-gray-400">
          Promote an existing account by email or create a new instructor/editor with an initial password.
        </p>
      </div>

      {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">{error}</div>}

      <form onSubmit={handleAdd} className="glass border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input required type="email" placeholder="User Email" value={email} onChange={(e) => setEmail(e.target.value)} className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
          <input required placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
          <input type="password" placeholder="Password (if new user)" value={password} onChange={(e) => setPassword(e.target.value)} className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
          <select value={role} onChange={(e) => setRole(e.target.value as 'admin' | 'instructor' | 'content_editor')} className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white">
            <option value="admin" className="bg-cyber-bg">Admin</option>
            <option value="instructor" className="bg-cyber-bg">Instructor</option>
            <option value="content_editor" className="bg-cyber-bg">Content Editor</option>
          </select>
        </div>
        <button disabled={saving} className="px-5 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black">
          {saving ? 'Granting...' : 'Grant Team Access'}
        </button>
      </form>

      <div className="space-y-3">
        {admins.map((a) => (
          <div key={a.uid} className="glass border border-white/10 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">{a.fullName}</span>
                <span className={cn('text-[10px] font-mono uppercase px-2 py-0.5 rounded', a.status === 'active' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300')}>
                  {a.role} ({a.status})
                </span>
              </div>
              <p className="text-xs text-gray-400 font-mono">{a.email} • {a.uid}</p>
            </div>
            <button
              onClick={async () => {
                await removeAdminMember(a.uid);
                await onReload();
              }}
              className="p-2 rounded-lg bg-white/5 hover:text-red-400"
              title="Remove admin member"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* MySQL Backup & SQL Export Panel */}
      <div className="pt-4 border-t border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-black text-white uppercase flex items-center gap-2">
              <Database className="w-5 h-5 text-cyber-cyan" /> MySQL Database Backups &amp; Export
            </h3>
            <p className="text-xs text-gray-400">
              Download a full <code className="text-cyber-cyan">.sql</code> dump directly from MySQL without storing large archive files on shared hosting.
            </p>
          </div>
          <button
            type="button"
            disabled={backingUp}
            onClick={handleBackup}
            className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
          >
            <HardDriveDownload className="w-4 h-4" /> {backingUp ? 'Exporting SQL...' : 'Download MySQL (.sql)'}
          </button>
        </div>

        {backupMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
            {backupMsg}
          </div>
        )}

        {backups.length === 0 ? (
          <div className="glass border border-white/10 rounded-xl p-6 text-center text-xs text-gray-500">
            No MySQL exports logged yet.
          </div>
        ) : (
          <div className="space-y-2">
            {backups.map((b) => (
              <div key={`${b.fileName}-${b.createdAt}`} className="glass border border-white/10 rounded-xl p-3.5 flex items-center justify-between text-xs">
                <span className="font-mono text-white">{b.fileName}</span>
                <span className="font-mono text-gray-400">
                  {b.size > 0 ? `${formatBytes(b.size)} • ` : ''}{new Date(b.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
