import React, { useState } from 'react';
import { StickyNote, ShieldCheck, Users, MessageCircle, Bell, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { api, setToken } from '../api';

export default function LoginPage({ onLogin }) {
  const [email, setEmail] = useState('admin@keepleads.app');
  const [password, setPassword] = useState('admin123');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(email.trim(), password);
      setToken(res.token);
      onLogin(res.user);
    } catch (err) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail, demoPass) {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col lg:flex-row">
      {/* Left warm Keep-style showcase */}
      <div className="hidden lg:flex lg:w-[48%] bg-[#FFF8E1] border-r border-[#F2E0A6] p-12 flex-col justify-between relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FBBC04] shadow-sm flex items-center justify-center text-[#202124]">
              <StickyNote className="w-6 h-6" strokeWidth={2.2} />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#202124]">
                KeepLeads
              </h1>
              <p className="text-xs font-medium text-[#7A5900]">Simple CRM in a notepad</p>
            </div>
          </div>

          <h2 className="mt-14 font-display text-4xl font-bold text-[#202124] leading-[1.15] max-w-md">
            Capture, tag, and follow up every business lead — effortlessly.
          </h2>
          <p className="mt-4 text-[15px] text-[#5F5230] max-w-md leading-relaxed">
            Built with Google Keep simplicity and essential CRM power: permanent Lead IDs, one-tap WhatsApp chats, call reminders, role permissions, and official Justdial &amp; IndiaMART API sync.
          </p>

          <div className="mt-10 grid grid-cols-2 gap-4 max-w-lg">
            <div className="bg-white/85 backdrop-blur rounded-2xl border border-[#F0DFA5] p-4 shadow-sm">
              <MessageCircle className="w-5 h-5 text-[#16A34A]" />
              <p className="mt-2 font-semibold text-sm text-[#202124]">Direct WhatsApp</p>
              <p className="mt-0.5 text-xs text-[#5F6368]">Click phone numbers or icon to message instantly.</p>
            </div>
            <div className="bg-white/85 backdrop-blur rounded-2xl border border-[#F0DFA5] p-4 shadow-sm">
              <Bell className="w-5 h-5 text-[#E37400]" />
              <p className="mt-2 font-semibold text-sm text-[#202124]">Call Reminders</p>
              <p className="mt-0.5 text-xs text-[#5F6368]">Overdue alerts, rescheduling &amp; lead-wise history.</p>
            </div>
            <div className="bg-white/85 backdrop-blur rounded-2xl border border-[#F0DFA5] p-4 shadow-sm">
              <ShieldCheck className="w-5 h-5 text-[#1A73E8]" />
              <p className="mt-2 font-semibold text-sm text-[#202124]">Role Permissions</p>
              <p className="mt-0.5 text-xs text-[#5F6368]">Admins manage &amp; delete; team creates &amp; edits.</p>
            </div>
            <div className="bg-white/85 backdrop-blur rounded-2xl border border-[#F0DFA5] p-4 shadow-sm">
              <Users className="w-5 h-5 text-[#7B1FA2]" />
              <p className="mt-2 font-semibold text-sm text-[#202124]">Official API Ready</p>
              <p className="mt-0.5 text-xs text-[#5F6368]">IndiaMART &amp; Justdial webhooks with dedupe.</p>
            </div>
          </div>
        </div>

        {/* Subtle decorative stacked notes */}
        <div className="absolute -bottom-10 -right-10 w-56 h-40 rounded-3xl bg-[#E6F4EA] border border-[#B9DFC4] rotate-6 opacity-80" />
        <div className="absolute -bottom-14 right-24 w-48 h-36 rounded-3xl bg-[#E8F0FE] border border-[#C2D7FA] -rotate-6 opacity-80" />

        <p className="relative z-10 text-xs text-[#7A6838]">
          No unauthorized scraping • Official Pull/Push API &amp; Webhook architecture
        </p>
      </div>

      {/* Right login card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-[#FBBC04] flex items-center justify-center text-[#202124]">
              <StickyNote className="w-5 h-5" strokeWidth={2.2} />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-[#202124]">KeepLeads</h1>
              <p className="text-xs text-[#5F6368]">Google Keep-style Lead Manager</p>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-[#E0E2E6] shadow-sm p-7 sm:p-8">
            <h2 className="font-display text-2xl font-bold text-[#202124]">Sign in</h2>
            <p className="mt-1 text-sm text-[#5F6368]">
              Access your team’s leads, tags, and follow-up calls.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#3C4043] mb-1.5">Email address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DADCE0] bg-white text-sm text-[#202124] focus:outline-none focus:ring-2 focus:ring-[#FBBC04]/70 focus:border-[#E3A000] transition"
                  placeholder="you@company.com"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3C4043] mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#DADCE0] bg-white text-sm text-[#202124] focus:outline-none focus:ring-2 focus:ring-[#FBBC04]/70 focus:border-[#E3A000] transition"
                    placeholder="Enter password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5F6368] hover:text-[#202124] cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#FCE8E6] border border-[#F4C7C3] text-xs font-medium text-[#C5221F]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#202124] hover:bg-[#3C4043] text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Signing in...' : 'Sign in to KeepLeads'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            {/* Demo quick switch buttons */}
            <div className="mt-6 pt-5 border-t border-[#ECEEF0]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5F6368] mb-2.5">
                Quick-fill demo accounts (test permissions)
              </p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo('admin@keepleads.app', 'admin123')}
                  className="flex items-center justify-between px-3 py-2 rounded-xl border border-[#E0E2E6] hover:bg-[#F8F9FA] text-left transition cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">Keval Admin</p>
                    <p className="text-[11px] text-[#5F6368]">admin@keepleads.app • admin123</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E8F0FE] text-[#1967D2]">
                    Admin (Full)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('priya@keepleads.app', 'user123')}
                  className="flex items-center justify-between px-3 py-2 rounded-xl border border-[#E0E2E6] hover:bg-[#F8F9FA] text-left transition cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">Priya Sharma</p>
                    <p className="text-[11px] text-[#5F6368]">priya@keepleads.app • user123</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E6F4EA] text-[#137333]">
                    User (No Delete)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('rahul@keepleads.app', 'user123')}
                  className="flex items-center justify-between px-3 py-2 rounded-xl border border-[#E0E2E6] hover:bg-[#F8F9FA] text-left transition cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">Rahul Verma</p>
                    <p className="text-[11px] text-[#5F6368]">rahul@keepleads.app • user123</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E6F4EA] text-[#137333]">
                    User (No Delete)
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
