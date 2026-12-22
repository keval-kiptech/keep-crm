import React, { useState, useRef, useEffect } from 'react';
import {
  Menu,
  StickyNote,
  Search,
  X,
  LayoutGrid,
  List,
  RefreshCw,
  Bell,
  LogOut,
  ShieldCheck,
  User as UserIcon,
  CheckCircle2,
  Clock,
  AlertCircle,
  BellRing,
} from 'lucide-react';
import WhatsAppIcon from './WhatsAppIcon';
import { buildWhatsAppUrl, formatReminderTime, getInitials } from '../utils';

export default function TopBar({
  user,
  onToggleSidebar,
  search,
  onSearchChange,
  viewMode,
  onToggleViewMode,
  onRefresh,
  refreshing,
  alerts,
  onOpenLeadById,
  onCompleteReminder,
  onOpenRemindersView,
  notifPermission,
  onRequestNotifPermission,
  onLogout,
}) {
  const [bellOpen, setBellOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const bellRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    function onDocClick(e) {
      if (bellRef.current && !bellRef.current.contains(e.target)) setBellOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const totalAttention = alerts?.total_attention || 0;
  const dueNow = alerts?.due_now || [];
  const dueToday = alerts?.due_today || [];

  return (
    <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur border-b border-[#E0E2E6] px-3 sm:px-4 flex items-center gap-2 sm:gap-4">
      {/* Left: menu + Keep-style logo */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          onClick={onToggleSidebar}
          className="p-2 rounded-full text-[#5F6368] hover:bg-[#F1F3F4] transition cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2.5 pr-1">
          <div className="w-9 h-9 rounded-xl bg-[#FBBC04] flex items-center justify-center text-[#202124] shadow-xs">
            <StickyNote className="w-5 h-5" strokeWidth={2.2} />
          </div>
          <span className="hidden sm:inline font-display font-bold text-[19px] tracking-tight text-[#202124]">
            KeepLeads
          </span>
        </div>
      </div>

      {/* Center: Keep-style global search */}
      <div className="flex-1 max-w-2xl mx-auto">
        <div className="relative flex items-center bg-[#F1F3F4] focus-within:bg-white focus-within:shadow-md focus-within:ring-1 focus-within:ring-[#DADCE0] rounded-xl transition-all">
          <Search className="w-4 h-4 text-[#5F6368] ml-3.5 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search leads by name, phone, ID, tag, source or note..."
            className="w-full py-2.5 px-3 bg-transparent text-sm text-[#202124] placeholder:text-[#5F6368] focus:outline-none"
          />
          {search && (
            <button
              onClick={() => onSearchChange('')}
              className="p-2 mr-1 rounded-full text-[#5F6368] hover:bg-[#E8EAED] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        <button
          onClick={onRefresh}
          className="p-2 rounded-full text-[#5F6368] hover:bg-[#F1F3F4] transition cursor-pointer"
          title="Refresh leads"
          aria-label="Refresh leads"
        >
          <RefreshCw className={`w-[18px] h-[18px] ${refreshing ? 'animate-spin text-[#1A73E8]' : ''}`} />
        </button>

        <button
          onClick={onToggleViewMode}
          className="hidden sm:inline-flex p-2 rounded-full text-[#5F6368] hover:bg-[#F1F3F4] transition cursor-pointer"
          title={viewMode === 'grid' ? 'Switch to List view' : 'Switch to Grid view'}
          aria-label="Toggle layout view"
        >
          {viewMode === 'grid' ? <List className="w-[18px] h-[18px]" /> : <LayoutGrid className="w-[18px] h-[18px]" />}
        </button>

        {/* Notifications Bell */}
        <div className="relative" ref={bellRef}>
          <button
            onClick={() => setBellOpen((o) => !o)}
            className="relative p-2 rounded-full text-[#5F6368] hover:bg-[#F1F3F4] transition cursor-pointer"
            title="Call reminders & alerts"
            aria-label="Call reminders"
          >
            <Bell className="w-[18px] h-[18px]" />
            {totalAttention > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D93025] text-white text-[10px] font-bold flex items-center justify-center leading-none">
                {totalAttention > 9 ? '9+' : totalAttention}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-[#E0E2E6] shadow-xl overflow-hidden z-50 animate-modal-in">
              <div className="px-4 py-3 border-b border-[#ECEEF0] flex items-center justify-between bg-[#FAFAFA]">
                <div>
                  <h3 className="text-sm font-semibold text-[#202124]">Call Reminders</h3>
                  <p className="text-[11px] text-[#5F6368]">
                    {user.role === 'admin' ? "Showing all team members' due calls" : 'Your due & today calls'}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setBellOpen(false);
                    onOpenRemindersView();
                  }}
                  className="text-xs font-semibold text-[#1A73E8] hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>

              {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                <button
                  onClick={onRequestNotifPermission}
                  className="w-full px-4 py-2.5 bg-[#FEF7E0] border-b border-[#F4DF95] flex items-center gap-2 text-left hover:bg-[#FDF0C2] transition cursor-pointer"
                >
                  <BellRing className="w-4 h-4 text-[#B06000] shrink-0" />
                  <span className="text-xs font-medium text-[#6C4B00]">
                    Enable browser notifications for automatic follow-up alerts
                  </span>
                </button>
              )}

              <div className="max-h-80 overflow-y-auto divide-y divide-[#F1F3F4]">
                {dueNow.length === 0 && dueToday.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <CheckCircle2 className="w-8 h-8 text-[#188038] mx-auto mb-2 opacity-80" />
                    <p className="text-sm font-medium text-[#202124]">All caught up!</p>
                    <p className="text-xs text-[#5F6368] mt-0.5">No overdue or pending calls for today.</p>
                  </div>
                ) : (
                  [...dueNow, ...dueToday].map((r) => (
                    <div key={r.id} className="p-3.5 hover:bg-[#F8F9FA] transition">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          onClick={() => {
                            setBellOpen(false);
                            onOpenLeadById(r.lead_id);
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            {r.is_overdue ? (
                              <AlertCircle className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-[#E37400] shrink-0" />
                            )}
                            <span className="text-xs font-semibold text-[#202124] truncate">{r.lead_name}</span>
                            <span className="text-[10px] font-mono text-[#5F6368] shrink-0">{r.lead_code}</span>
                          </div>
                          <p className="text-xs text-[#5F6368] mt-1 line-clamp-2">{r.note}</p>
                          <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                            <span className={r.is_overdue ? 'text-[#C5221F] font-semibold' : 'text-[#B06000] font-medium'}>
                              {formatReminderTime(r.due_at)}
                            </span>
                            {user.role === 'admin' && (
                              <span className="text-[#5F6368]">• {r.assigned_name}</span>
                            )}
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={buildWhatsAppUrl(r.lead_phone, r.lead_name, r.lead_code)}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg text-[#16A34A] hover:bg-[#E6F4EA] transition"
                            title="Open WhatsApp"
                          >
                            <WhatsAppIcon className="w-4 h-4" />
                          </a>
                          <button
                            onClick={() => onCompleteReminder(r.id)}
                            className="p-1.5 rounded-lg text-[#188038] hover:bg-[#E6F4EA] transition cursor-pointer"
                            title="Mark completed"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Menu */}
        <div className="relative ml-1" ref={profileRef}>
          <button
            onClick={() => setProfileOpen((o) => !o)}
            className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full hover:bg-[#F1F3F4] transition cursor-pointer"
            aria-label="Account menu"
          >
            <div
              className="w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center shadow-xs"
              style={{ backgroundColor: user.avatar_color || '#1A73E8' }}
            >
              {getInitials(user.name)}
            </div>
            <span className="hidden md:inline text-xs font-semibold text-[#202124] max-w-[110px] truncate">
              {user.name.split(' ')[0]}
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl border border-[#E0E2E6] shadow-xl overflow-hidden z-50 animate-modal-in">
              <div className="p-4 border-b border-[#ECEEF0]">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-full text-white text-sm font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: user.avatar_color || '#1A73E8' }}
                  >
                    {getInitials(user.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#202124] truncate">{user.name}</p>
                    <p className="text-xs text-[#5F6368] truncate">{user.email}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-1.5">
                  {user.role === 'admin' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E8F0FE] text-[#1967D2]">
                      <ShieldCheck className="w-3 h-3" />
                      Admin — Full Access (Delete Enabled)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E6F4EA] text-[#137333]">
                      <UserIcon className="w-3 h-3" />
                      User — Create &amp; Edit (No Delete)
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => {
                  setProfileOpen(false);
                  onLogout();
                }}
                className="w-full px-4 py-3 text-left text-sm font-medium text-[#C5221F] hover:bg-[#FCE8E6]/60 flex items-center gap-2.5 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
