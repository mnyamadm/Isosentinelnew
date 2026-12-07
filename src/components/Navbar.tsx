import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Menu, X, ChevronRight, Lock } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { useAuth } from '../context/AuthContext';

const NAV_LINKS = [
  { name: 'Home', path: '/' },
  { name: 'Notes', path: '/notes' },
  { name: 'Tutorial Videos', path: '/videos' },
  { name: 'Tutorial Qns', path: '/quizzes' },
  { name: 'Verify Cert', path: '/verify-certificate' },
  { name: 'Contact', path: '/contact' },
];

export const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const { isAdmin } = useAuth();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const adminTarget = isAdmin ? '/admin/dashboard' : '/admin/login';
  const adminLabel = isAdmin ? 'Admin Console' : 'Admin';

  return (
    <nav
      className={cn(
        'fixed top-0 left-0 right-0 z-50 transition-all duration-300',
        scrolled ? 'glass py-3' : 'bg-[#030712]/80 backdrop-blur-md py-4 border-b border-white/5'
      )}
    >
      <div className="container mx-auto px-4 md:px-6 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2 group shrink-0">
          <div className="relative">
            <Shield className="w-7 h-7 md:w-8 md:h-8 text-cyber-cyan glow-cyan transition-transform group-hover:scale-110" />
            <div className="absolute inset-0 bg-cyber-cyan/20 blur-lg rounded-full animate-pulse" />
          </div>
          <span className="text-lg md:text-xl font-bold tracking-tighter text-white">
            ISO<span className="text-cyber-cyan">SENTINEL</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <div className="hidden lg:flex items-center gap-6">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={cn(
                'relative text-sm font-medium transition-colors hover:text-cyber-cyan whitespace-nowrap',
                location.pathname === link.path ? 'text-cyber-cyan' : 'text-gray-400'
              )}
            >
              {link.name}
              {location.pathname === link.path && (
                <motion.div
                  layoutId="nav-underline"
                  className="absolute -bottom-1 left-0 right-0 h-0.5 bg-cyber-cyan glow-cyan"
                />
              )}
            </Link>
          ))}
        </div>

        {/* Desktop Admin Action */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          <Link
            to={adminTarget}
            className="px-3.5 py-2 rounded-xl bg-cyber-cyan/15 border border-cyber-cyan/50 hover:bg-cyber-cyan hover:text-cyber-bg text-xs font-black uppercase tracking-wider text-cyber-cyan flex items-center gap-1.5 transition shadow-[0_0_15px_rgba(0,242,255,0.18)]"
          >
            <Lock className="w-3.5 h-3.5" />
            {adminLabel}
          </Link>
        </div>

        {/* Compact Mobile / Tablet Actions — Admin Button Always Visible */}
        <div className="flex lg:hidden items-center gap-2">
          <Link
            to={adminTarget}
            className="px-2.5 py-1.5 rounded-lg bg-cyber-cyan/20 border border-cyber-cyan/60 text-[11px] font-black uppercase tracking-wider text-cyber-cyan flex items-center gap-1 shadow-[0_0_12px_rgba(0,242,255,0.2)]"
          >
            <Lock className="w-3 h-3" />
            <span>{isAdmin ? 'Console' : 'Admin'}</span>
          </Link>

          <button
            className="p-1.5 text-gray-300 hover:text-white"
            onClick={() => setIsOpen(!isOpen)}
            aria-label="Toggle navigation menu"
          >
            {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="lg:hidden glass border-b border-white/10 overflow-hidden bg-[#030712]/95"
          >
            <div className="flex flex-col p-6 gap-3">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={() => setIsOpen(false)}
                  className={cn(
                    'flex items-center justify-between group py-2',
                    location.pathname === link.path ? 'text-cyber-cyan' : 'text-gray-300'
                  )}
                >
                  <span className="text-base font-medium">{link.name}</span>
                  <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100 transition-opacity" />
                </Link>
              ))}

              <div className="pt-3 mt-2 border-t border-white/10 flex flex-col gap-2.5">
                <Link
                  to={adminTarget}
                  onClick={() => setIsOpen(false)}
                  className="w-full py-3 rounded-xl bg-cyber-cyan text-cyber-bg font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" /> {adminLabel}
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};
