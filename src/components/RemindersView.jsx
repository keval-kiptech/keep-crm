import React, { useState, useEffect, useCallback } from 'react';
import {
  BellRing,
  AlertCircle,
  Clock,
  Calendar,
  CheckCircle2,
  CalendarClock,
  Phone,
  Users,
  ExternalLink,
} from 'lucide-react';
import WhatsAppIcon from './WhatsAppIcon';
import { api } from '../api';
import {
  buildWhatsAppUrl,
  buildTelUrl,
  formatReminderTime,
  toLocalDateTimeInput,
  getInitials,
  getSourceStyle,
} from '../utils';

export default function RemindersView({
  currentUser,
  users,
  onOpenLeadById,
  onDataChanged,
  notifPermission,
  onRequestNotifPermission,
  onToast,
}) {
  const isAdmin = currentUser.role === 'admin';
  const [bucket, setBucket] = useState('all'); // all | overdue | today | upcoming | completed
  const [selectedUserId, setSelectedUserId] = useState('');
  const [reminders, setReminders] = useState([]);
  const [summary, setSummary] = useState({ overdue: 0, today: 0, upcoming: 0, completed: 0 });
  const [loading, setLoading] = useState(true);

  const [completingId, setCompletingId] = useState(null);
  const [outcomeNote, setOutcomeNote] = useState('');
  const [rescheduleId, setRescheduleId] = useState(null);
  const [rescheduleDue, setRescheduleDue] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getReminders({
        bucket,
        user_id: isAdmin ? selectedUserId : '',
      });
      setReminders(res.reminders || []);
      setSummary(res.summary || { overdue: 0, today: 0, upcoming: 0, completed: 0 });
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, [bucket, selectedUserId, isAdmin, onToast]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleComplete(id) {
    try {
      await api.updateReminder(id, { status: 'Completed', outcome_note: outcomeNote.trim() });
      setCompletingId(null);
      setOutcomeNote('');
      onToast({ type: 'success', message: 'Call reminder completed & logged to lead history.' });
      await load();
      onDataChanged();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  async function handleReschedule(id, targetIso) {
    try {
      await api.updateReminder(id, { due_at: targetIso, status: 'Pending' });
      setRescheduleId(null);
      setRescheduleDue('');
      onToast({ type: 'success', message: 'Call reminder rescheduled.' });
      await load();
      onDataChanged();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  function quickDate(mode) {
    const d = new Date();
    if (mode === '1h') d.setHours(d.getHours() + 1);
    else if (mode === 'tomorrow') {
      d.setDate(d.getDate() + 1);
      d.setHours(10, 0, 0, 0);
    } else if (mode === 'week') {
      d.setDate(d.getDate() + 7);
      d.setHours(10, 0, 0, 0);
    }
    return d.toISOString();
  }

  const tabs = [
    { key: 'all', label: 'All', count: summary.overdue + summary.today + summary.upcoming + summary.completed },
    { key: 'overdue', label: 'Overdue', count: summary.overdue, color: 'text-[#C5221F]' },
    { key: 'today', label: "Today's Calls", count: summary.today, color: 'text-[#B06000]' },
    { key: 'upcoming', label: 'Upcoming', count: summary.upcoming, color: 'text-[#1967D2]' },
    { key: 'completed', label: 'Completed', count: summary.completed, color: 'text-[#137333]' },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#202124]">Call Reminders &amp; Follow-ups</h1>
          <p className="text-sm text-[#5F6368] mt-0.5">
            {isAdmin
              ? 'Admin view: monitor pending and completed calls across all team members.'
              : 'Track your pending calls, overdue follow-ups, and upcoming reminders.'}
          </p>
        </div>

        {isAdmin && (
          <div className="inline-flex items-center gap-2 bg-white border border-[#DADCE0] rounded-xl px-3 py-2 shadow-2xs">
            <Users className="w-4 h-4 text-[#5F6368]" />
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="bg-transparent text-xs font-semibold text-[#202124] focus:outline-none cursor-pointer"
            >
              <option value="">All Users</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Browser notification opt-in banner */}
      {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
        <div className="p-4 rounded-2xl bg-[#FFF8E1] border border-[#F2DC96] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FBBC04] text-[#202124] flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#202124]">Enable desktop reminder notifications</p>
              <p className="text-xs text-[#6B5A28]">Get automatic alerts when a lead follow-up call is due.</p>
            </div>
          </div>
          <button
            onClick={onRequestNotifPermission}
            className="px-4 py-2 rounded-xl bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-semibold cursor-pointer"
          >
            Allow Notifications
          </button>
        </div>
      )}

      {/* Bucket Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          onClick={() => setBucket('overdue')}
          className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
            bucket === 'overdue' ? 'bg-[#FCE8E6] border-[#D93025] ring-1 ring-[#D93025]' : 'bg-white border-[#E0E2E6]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5F6368]">Overdue</span>
            <AlertCircle className="w-4 h-4 text-[#D93025]" />
          </div>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#C5221F]">{summary.overdue}</p>
        </button>

        <button
          onClick={() => setBucket('today')}
          className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
            bucket === 'today' ? 'bg-[#FEF7E0] border-[#F29900] ring-1 ring-[#F29900]' : 'bg-white border-[#E0E2E6]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5F6368]">Today&apos;s Pending</span>
            <Clock className="w-4 h-4 text-[#E37400]" />
          </div>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#B06000]">{summary.today}</p>
        </button>

        <button
          onClick={() => setBucket('upcoming')}
          className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
            bucket === 'upcoming' ? 'bg-[#E8F0FE] border-[#1A73E8] ring-1 ring-[#1A73E8]' : 'bg-white border-[#E0E2E6]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5F6368]">Upcoming</span>
            <Calendar className="w-4 h-4 text-[#1A73E8]" />
          </div>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#1967D2]">{summary.upcoming}</p>
        </button>

        <button
          onClick={() => setBucket('completed')}
          className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
            bucket === 'completed' ? 'bg-[#E6F4EA] border-[#188038] ring-1 ring-[#188038]' : 'bg-white border-[#E0E2E6]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5F6368]">Completed</span>
            <CheckCircle2 className="w-4 h-4 text-[#188038]" />
          </div>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#137333]">{summary.completed}</p>
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setBucket(t.key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
              bucket === t.key
                ? 'bg-[#202124] text-white border-[#202124]'
                : 'bg-white text-[#3C4043] border-[#DADCE0] hover:bg-[#F1F3F4]'
            }`}
          >
            {t.label} <span className="opacity-75 ml-1">{t.count}</span>
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="py-12 text-center text-sm text-[#5F6368]">Loading reminders...</div>
      ) : reminders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-[#DADCE0] p-12 text-center">
          <CheckCircle2 className="w-10 h-10 text-[#188038] mx-auto mb-3 opacity-80" />
          <p className="font-semibold text-[#202124]">No reminders in this view</p>
          <p className="text-xs text-[#5F6368] mt-1">Open any lead card to schedule a follow-up call reminder.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {reminders.map((r) => {
            const isDone = r.status === 'Completed';
            const badgeStyle =
              r.bucket === 'overdue'
                ? 'bg-[#FCE8E6] text-[#C5221F] border-[#F4C7C3]'
                : r.bucket === 'today'
                ? 'bg-[#FEF7E0] text-[#8C5800] border-[#F4DC90]'
                : r.bucket === 'upcoming'
                ? 'bg-[#E8F0FE] text-[#1967D2] border-[#C2D7FA]'
                : 'bg-[#E6F4EA] text-[#137333] border-[#B9DFC4]';

            return (
              <div
                key={r.id}
                className={`bg-white rounded-2xl border p-4 transition hover:shadow-sm ${
                  r.bucket === 'overdue' ? 'border-[#F4C7C3]' : 'border-[#E0E2E6]'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badgeStyle}`}>
                        {r.bucket === 'overdue' && <AlertCircle className="w-3 h-3" />}
                        {r.bucket === 'today' && <Clock className="w-3 h-3" />}
                        {r.bucket === 'upcoming' && <Calendar className="w-3 h-3" />}
                        {r.bucket === 'completed' && <CheckCircle2 className="w-3 h-3" />}
                        {isDone ? 'Completed' : formatReminderTime(r.due_at)}
                      </span>
                      <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F1F3F4] text-[#3C4043]">
                        {r.lead_code}
                      </span>
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${getSourceStyle(r.lead_source)}`}>
                        {r.lead_source}
                      </span>
                      {isAdmin && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#5F6368]">
                          <span
                            className="w-4 h-4 rounded-full text-white text-[8px] font-bold flex items-center justify-center"
                            style={{ backgroundColor: r.assigned_color || '#1A73E8' }}
                          >
                            {getInitials(r.assigned_name)}
                          </span>
                          {r.assigned_name}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <button
                        onClick={() => onOpenLeadById(r.lead_id)}
                        className="font-semibold text-[15px] text-[#202124] hover:text-[#1A73E8] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {r.lead_name}
                        <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                      </button>
                      {r.lead_company && <span className="text-xs text-[#5F6368]">{r.lead_company}</span>}
                    </div>

                    <p className={`mt-1 text-sm text-[#3C4043] ${isDone ? 'line-through opacity-75' : ''}`}>
                      {r.note}
                    </p>
                    {r.outcome_note && (
                      <p className="mt-1.5 text-xs text-[#137333] bg-[#E6F4EA] px-2.5 py-1 rounded-lg inline-block">
                        Outcome: {r.outcome_note}
                      </p>
                    )}
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <a
                      href={buildTelUrl(r.lead_phone)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-xs font-semibold text-[#202124]"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#1A73E8]" />
                      {r.lead_phone}
                    </a>
                    <a
                      href={buildWhatsAppUrl(r.lead_phone, r.lead_name, r.lead_code)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#A5E2B8] bg-[#E6F7EC] hover:bg-[#D1F2DC] text-xs font-semibold text-[#127A3B]"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                    {!isDone && (
                      <>
                        <button
                          onClick={() => {
                            setCompletingId(completingId === r.id ? null : r.id);
                            setRescheduleId(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#188038] hover:bg-[#137333] text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Done
                        </button>
                        <button
                          onClick={() => {
                            setRescheduleId(rescheduleId === r.id ? null : r.id);
                            setRescheduleDue(toLocalDateTimeInput(r.due_at));
                            setCompletingId(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F1F3F4] hover:bg-[#E8EAED] text-[#202124] text-xs font-semibold cursor-pointer"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          Reschedule
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {completingId === r.id && (
                  <div className="mt-3 pt-3 border-t border-[#ECEEF0] flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={outcomeNote}
                      onChange={(e) => setOutcomeNote(e.target.value)}
                      placeholder="Optional call outcome note..."
                      className="flex-1 px-3 py-2 rounded-xl border border-[#DADCE0] text-xs focus:outline-none focus:border-[#188038]"
                    />
                    <button
                      onClick={() => handleComplete(r.id)}
                      className="px-4 py-2 rounded-xl bg-[#188038] text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirm Completed
                    </button>
                  </div>
                )}

                {rescheduleId === r.id && (
                  <div className="mt-3 pt-3 border-t border-[#ECEEF0] flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => handleReschedule(r.id, quickDate('1h'))}
                      className="px-3 py-1.5 rounded-xl bg-[#FEF7E0] text-[#7A5900] text-xs font-semibold cursor-pointer"
                    >
                      +1 Hour
                    </button>
                    <button
                      onClick={() => handleReschedule(r.id, quickDate('tomorrow'))}
                      className="px-3 py-1.5 rounded-xl bg-[#FEF7E0] text-[#7A5900] text-xs font-semibold cursor-pointer"
                    >
                      Tomorrow 10 AM
                    </button>
                    <button
                      onClick={() => handleReschedule(r.id, quickDate('week'))}
                      className="px-3 py-1.5 rounded-xl bg-[#FEF7E0] text-[#7A5900] text-xs font-semibold cursor-pointer"
                    >
                      Next Week
                    </button>
                    <input
                      type="datetime-local"
                      value={rescheduleDue}
                      onChange={(e) => setRescheduleDue(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-[#DADCE0] text-xs focus:outline-none"
                    />
                    <button
                      onClick={() => rescheduleDue && handleReschedule(r.id, new Date(rescheduleDue).toISOString())}
                      className="px-3.5 py-1.5 rounded-xl bg-[#202124] text-white text-xs font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
