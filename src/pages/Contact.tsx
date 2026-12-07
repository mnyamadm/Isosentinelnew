import React, { useState } from 'react';
import { motion } from 'motion/react';
import { MapPin, Send, MessageCircle, Instagram, Facebook, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { useContent } from '@/src/context/ContentContext';
import { apiRequest } from '@/src/services/lmsService';

export const Contact = () => {
  const { siteSettings } = useContent();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('General Inquiry');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      await apiRequest('/api/contact', {
        method: 'POST',
        requireAuthToken: false,
        body: JSON.stringify({ name, email, subject, message }),
      });
      setName('');
      setEmail('');
      setMessage('');
      setSuccessMsg('Your inquiry has been stored in the ISOSENTINEL Command Queue for administrator review.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pt-32 pb-20 container mx-auto px-6">
      <div className="max-w-4xl mb-20">
        <h1 className="text-4xl md:text-5xl font-bold mb-6">Contact Command Center</h1>
        <p className="text-gray-400 text-lg">
          Have questions or want to collaborate? Reach out to our team of security experts. We're here to help you navigate the complex world of cybersecurity.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Contact Info */}
        <div className="lg:col-span-5 space-y-8">
          {[
            {
              icon: MessageCircle,
              label: 'WhatsApp',
              value: siteSettings.contactWhatsApp || '+255 626 425 950',
              color: 'text-[#25D366]',
              link: `https://wa.me/${(siteSettings.contactWhatsApp || '255626425950').replace(/[^0-9]/g, '')}`,
            },
            {
              icon: MapPin,
              label: 'Headquarters',
              value: siteSettings.headquarters || 'Arusha, Tanzania',
              color: 'text-cyber-pink',
            },
          ].map((item, i) => (
            <motion.a
              key={i}
              href={item.link}
              target={item.link ? '_blank' : undefined}
              rel={item.link ? 'noopener noreferrer' : undefined}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.1 }}
              className={cn(
                'flex items-start gap-6 p-6 rounded-2xl bg-white/[0.02] border border-white/5 hover:border-white/10 transition-all',
                item.link && 'cursor-pointer hover:bg-white/[0.05]'
              )}
            >
              <div className={`p-4 rounded-xl bg-white/5 ${item.color}`}>
                <item.icon className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">{item.label}</div>
                <div className="text-lg font-bold text-white">{item.value}</div>
              </div>
            </motion.a>
          ))}

          <div className="pt-8">
            <h4 className="text-sm font-bold text-white uppercase tracking-widest mb-6">Social Networks</h4>
            <div className="flex gap-4">
              {[
                { icon: MessageCircle, url: 'https://wa.me/255626425950', color: 'hover:text-[#25D366] hover:border-[#25D366] text-[#25D366]/70' },
                { icon: Instagram, url: 'https://www.instagram.com/deogratius_malingula?igsh=YmZ5MmFlaHdwOW1m', color: 'hover:text-[#E4405F] hover:border-[#E4405F] text-[#E4405F]/70' },
                { icon: Facebook, url: 'https://www.facebook.com/share/14fbsZXc6i1/', color: 'hover:text-[#1877F2] hover:border-[#1877F2] text-[#1877F2]/70' },
              ].map((social, i) => (
                <a
                  key={i}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn('w-12 h-12 rounded-xl flex items-center justify-center glass border-white/10 transition-all', social.color)}
                >
                  <social.icon className="w-6 h-6" />
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* Contact Form */}
        <div className="lg:col-span-7">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass p-8 md:p-10 rounded-3xl border-white/10 relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-cyber-cyan/5 rounded-full blur-3xl" />

            {successMsg && (
              <div className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form className="space-y-6 relative z-10" onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">Full Name</label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="John Doe"
                    className="w-full glass border-white/10 rounded-xl px-6 py-4 text-white focus:border-cyber-cyan/50 focus:outline-none transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">Email Source</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="john@example.com"
                    className="w-full glass border-white/10 rounded-xl px-6 py-4 text-white focus:border-cyber-cyan/50 focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">Subject</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full glass border-white/10 rounded-xl px-6 py-4 text-white focus:border-cyber-cyan/50 focus:outline-none transition-all appearance-none"
                >
                  <option className="bg-cyber-bg">General Inquiry</option>
                  <option className="bg-cyber-bg">Course Support</option>
                  <option className="bg-cyber-bg">Partnership</option>
                  <option className="bg-cyber-bg">Security Report</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">Message</label>
                <textarea
                  required
                  minLength={5}
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="How can we help you?"
                  className="w-full glass border-white/10 rounded-xl px-6 py-4 text-white focus:border-cyber-cyan/50 focus:outline-none transition-all resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-5 bg-cyber-cyan text-cyber-bg font-bold rounded-xl glow-cyan hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-3 group disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                {submitting ? 'TRANSMITTING...' : 'ESTABLISH CONNECTION'}
              </button>
            </form>
          </motion.div>
        </div>
      </div>

      {/* FAQ Section */}
      <section className="mt-32">
        <h2 className="text-3xl font-bold mb-12 text-center uppercase tracking-tighter">Frequently Asked Questions</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            { q: 'Is the platform free for beginners?', a: 'Yes, our foundation modules and select labs are completely free. Register an account to track cloud progress.' },
            { q: 'Do you offer certifications?', a: 'Yes! Passing graded assessments issues verifiable Certificates of Completion checkable on our public registry.' },
            { q: 'Can I suggest a new course topic?', a: 'Absolutely! Use the contact form above and select "General Inquiry" to suggest new content.' },
            { q: 'Are the labs safe to run?', a: 'All curriculum labs emphasize ethical security practices and sandboxed verification workflows.' },
          ].map((item, i) => (
            <div key={i} className="p-8 rounded-2xl glass border-white/10">
              <h3 className="text-lg font-bold mb-4 flex items-center gap-3">
                <div className="w-1.5 h-1.5 rounded-full bg-cyber-pink glow-pink" />
                {item.q}
              </h3>
              <p className="text-gray-400 text-sm leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
