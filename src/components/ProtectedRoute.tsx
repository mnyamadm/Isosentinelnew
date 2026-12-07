import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const RequireAdmin = ({ children }: { children: React.ReactNode }) => {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-cyber-bg text-gray-300">
        <Loader2 className="w-10 h-10 text-cyber-cyan animate-spin mb-4" />
        <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Validating Admin Clearance...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-cyber-bg p-6 text-center">
        <div className="glass border border-red-500/30 rounded-3xl p-10 max-w-md w-full">
          <ShieldAlert className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <h1 className="text-xl font-black text-white uppercase mb-2">Restricted Command Area</h1>
          <p className="text-sm text-gray-400 mb-6">
            Your signed-in account ({user.email}) does not hold active administrator permissions.
          </p>
          <a
            href="/"
            className="inline-block px-6 py-3 rounded-xl bg-cyber-cyan text-cyber-bg font-bold text-xs uppercase tracking-widest"
          >
            Return to Public Academy
          </a>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
