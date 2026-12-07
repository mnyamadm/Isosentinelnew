import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Award, CheckCircle2, Loader2, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../services/lmsService';
import { CertificateRecord } from '../types/lms';

export const VerifyCertificate = () => {
  const { certificateId: routeCertId } = useParams<{ certificateId: string }>();
  const navigate = useNavigate();

  const [queryId, setQueryId] = useState(routeCertId || '');
  const [loading, setLoading] = useState(Boolean(routeCertId));
  const [record, setRecord] = useState<CertificateRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const performLookup = async (idToCheck: string) => {
    const clean = idToCheck.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setRecord(null);
    try {
      const res = await apiRequest<CertificateRecord>(
        `/api/certificates/verify/${encodeURIComponent(clean)}`,
        { requireAuthToken: false }
      );
      setRecord(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Certificate record not found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (routeCertId) {
      setQueryId(routeCertId);
      void performLookup(routeCertId);
    }
  }, [routeCertId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryId.trim()) return;
    navigate(`/verify-certificate/${encodeURIComponent(queryId.trim())}`);
  };

  return (
    <div className="pt-32 pb-20 container mx-auto px-6 max-w-3xl min-h-[80vh]">
      <div className="text-center mb-12">
        <div className="inline-flex p-4 rounded-2xl bg-cyber-cyan/10 text-cyber-cyan border border-cyber-cyan/20 mb-4">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <h1 className="text-3xl md:text-5xl font-black text-white uppercase tracking-tight mb-3">
          Verify Certificate
        </h1>
        <p className="text-sm text-gray-400 max-w-xl mx-auto">
          Enter an official ISOSENTINEL Certificate ID (e.g., CERT-ISO-2026-XXXXXX) to verify credential authenticity.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="glass border border-white/10 rounded-2xl p-3 flex flex-col sm:flex-row gap-3 mb-10">
        <div className="relative flex-grow">
          <Search className="w-4 h-4 text-gray-500 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryId}
            onChange={(e) => setQueryId(e.target.value)}
            placeholder="CERT-ISO-2026-..."
            className="w-full bg-black/40 border border-white/10 rounded-xl pl-11 pr-4 py-3.5 text-sm font-mono text-white outline-none focus:border-cyber-cyan"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-7 py-3.5 rounded-xl bg-cyber-cyan text-cyber-bg font-black text-xs uppercase tracking-widest disabled:opacity-50"
        >
          {loading ? 'Checking...' : 'Verify ID'}
        </button>
      </form>

      {loading && (
        <div className="glass border border-white/10 rounded-3xl p-12 text-center">
          <Loader2 className="w-8 h-8 text-cyber-cyan animate-spin mx-auto mb-3" />
          <p className="text-xs font-mono text-gray-400 uppercase">Querying Verification Ledger...</p>
        </div>
      )}

      {error && !loading && (
        <div className="glass border border-red-500/30 rounded-3xl p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-red-400 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-white mb-1">Credential Not Verified</h3>
          <p className="text-xs text-red-300">{error}</p>
        </div>
      )}

      {record && !loading && (
        <div className="glass border border-emerald-500/30 rounded-3xl p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-white/10">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-400" />
              <div>
                <div className="text-xs font-mono uppercase text-emerald-400">
                  Status: {record.verificationStatus.toUpperCase()}
                </div>
                <div className="text-lg font-black text-white">{record.certificateId}</div>
              </div>
            </div>
            <Link
              to={`/certificate/${record.certificateId}`}
              className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
            >
              <Award className="w-4 h-4" /> Open Certificate
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="p-4 rounded-xl bg-white/5">
              <div className="text-[10px] font-mono text-gray-400 uppercase">Recipient</div>
              <div className="font-bold text-white mt-1">{record.studentName}</div>
            </div>
            <div className="p-4 rounded-xl bg-white/5">
              <div className="text-[10px] font-mono text-gray-400 uppercase">Assessment / Vector</div>
              <div className="font-bold text-white mt-1">{record.courseTitle}</div>
            </div>
            <div className="p-4 rounded-xl bg-white/5">
              <div className="text-[10px] font-mono text-gray-400 uppercase">Verified Score</div>
              <div className="font-bold text-cyber-cyan mt-1">{record.score}%</div>
            </div>
            <div className="p-4 rounded-xl bg-white/5">
              <div className="text-[10px] font-mono text-gray-400 uppercase">Issue Date</div>
              <div className="font-bold text-white mt-1">
                {record.issueDate ? new Date(record.issueDate).toLocaleDateString() : 'Verified'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
