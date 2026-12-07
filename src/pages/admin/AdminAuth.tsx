import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, Mail, Lock, User, Loader2, AlertTriangle, CheckCircle2, KeyRound, ArrowRight, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/lmsService';

interface BootstrapStatus {
  initialized: boolean;
  lockedAt: string | null;
  bootstrapSecretConfigured?: boolean;
}

export const AdminAuthPage = ({ mode }: { mode: 'login' | 'setup' | 'forgot' }) => {
  const { user, isAdmin, loginWithEmail, completeAdminBootstrap } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [bootstrapSecret, setBootstrapSecret] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [bootstrapStatus, setBootstrapStatus] = useState<BootstrapStatus | null>(null);

  useEffect(() => {
    apiRequest<BootstrapStatus>('/api/admin/bootstrap/status', { requireAuthToken: false })
      .then((res) => setBootstrapStatus(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (mode === 'login' && user && isAdmin) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [mode, user, isAdmin, navigate]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      if (mode === 'forgot') {
        setMessage('Administrator credentials are hashed with PHP password_hash() inside MySQL. Reset credentials via `php database/create_admin.php` or update the `users` row through phpMyAdmin.');
        return;
      }
      const res = await loginWithEmail(email, password);
      if (res.isAdmin) {
        navigate('/admin/dashboard', { replace: true });
      } else {
        setError('Signed in, but this account does not have active Administrator clearance.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleProvisionFirstAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      if (password.length < 8) {
        throw new Error('Administrator password must be at least 8 characters long.');
      }
      if (!bootstrapSecret.trim()) {
        throw new Error('One-time ADMIN_BOOTSTRAP_SECRET is required.');
      }
      await completeAdminBootstrap(
        fullName.trim() || 'ISOSENTINEL Administrator',
        email.trim(),
        password,
        bootstrapSecret
      );
      setMessage('First administrator created in MySQL and setup locked! Entering Admin Console...');
      setTimeout(() => navigate('/admin/dashboard', { replace: true }), 800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bootstrap provisioning failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pt-32 pb-20 container mx-auto px-6 flex items-center justify-center min-h-[85vh]">
      <div className="w-full max-w-md glass border border-cyber-cyan/20 rounded-3xl p-8 md:p-10 relative overflow-hidden">
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-cyber-pink/10 blur-3xl rounded-full pointer-events-none" />

        <div className="text-center mb-8">
          <div className="inline-flex p-3.5 rounded-2xl bg-cyber-cyan/10 text-cyber-cyan border border-cyber-cyan/30 mb-4">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <span className="block text-[10px] font-mono uppercase tracking-[0.3em] text-cyber-pink mb-1">
            Command Clearance
          </span>
          <h1 className="text-2xl font-black text-white uppercase tracking-tight">
            {mode === 'login'
              ? 'Admin Console Sign In'
              : mode === 'setup'
              ? 'First Administrator Setup'
              : 'Admin Credential Recovery'}
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            {mode === 'setup'
              ? 'Protected one-time initialization to provision the primary administrator in MySQL.'
              : 'Restricted access for ISOSENTINEL curriculum directors and editors.'}
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {message && (
          <div className="mb-5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{message}</span>
          </div>
        )}

        {mode === 'setup' ? (
          bootstrapStatus?.initialized ? (
            <div className="space-y-5 text-center">
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                Administrator initialization is complete and permanently locked.
              </div>
              <Link
                to="/admin/login"
                className="w-full py-3.5 bg-cyber-cyan text-cyber-bg font-black rounded-xl text-xs uppercase tracking-widest flex items-center justify-center gap-2"
              >
                Proceed to Admin Login <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : bootstrapStatus && bootstrapStatus.bootstrapSecretConfigured === false ? (
            <div className="space-y-4 text-left">
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 shrink-0 text-amber-400 mt-0.5" />
                <div className="space-y-2">
                  <p className="font-bold text-white">Web Bootstrap Protected</p>
                  <p>
                    Public web initialization is disabled until <code className="text-cyber-cyan">ADMIN_BOOTSTRAP_SECRET</code> is set in <code className="text-cyber-cyan">config/config.php</code>, or you create the first administrator directly via PHP CLI / phpMyAdmin:
                  </p>
                  <pre className="p-2.5 rounded-lg bg-black/50 text-[11px] font-mono text-cyber-cyan overflow-x-auto">
                    php database/create_admin.php
                  </pre>
                </div>
              </div>
              <Link
                to="/admin/login"
                className="w-full py-3.5 bg-white/5 border border-white/10 hover:border-cyber-cyan/40 text-white font-bold rounded-xl text-xs uppercase tracking-widest flex items-center justify-center gap-2"
              >
                Proceed to Admin Login <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <form onSubmit={handleProvisionFirstAdmin} className="space-y-4">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">
                  One-Time Bootstrap Secret
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-cyber-pink absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={bootstrapSecret}
                    onChange={(e) => setBootstrapSecret(e.target.value)}
                    placeholder="ADMIN_BOOTSTRAP_SECRET"
                    className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">
                  Administrator Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Deogratius J Malingula"
                    className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">
                  Administrator Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="isosentinel@gmail.com"
                    className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">
                  Choose Password (8+ characters)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 bg-cyber-cyan text-cyber-bg font-black rounded-xl text-xs uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                Create &amp; Lock First Admin
              </button>
            </form>
          )
        ) : (
          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="isosentinel@gmail.com"
                  className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
                />
              </div>
            </div>

            {mode === 'login' && (
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:border-cyber-cyan outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 bg-cyber-cyan text-cyber-bg font-black rounded-xl text-xs uppercase tracking-widest hover:shadow-[0_0_25px_rgba(0,242,255,0.4)] transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login' ? 'Enter Admin Console' : 'View Recovery Guidance'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
          {mode === 'login' ? (
            <>
              <Link to="/admin/forgot-password" className="hover:text-cyber-cyan">
                Forgot password?
              </Link>
              {!bootstrapStatus?.initialized && (
                <Link to="/admin/setup" className="text-cyber-pink font-bold hover:underline">
                  First Admin Setup
                </Link>
              )}
            </>
          ) : (
            <Link to="/admin/login" className="text-cyber-cyan font-bold hover:underline">
              Back to Admin Login
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};
