import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Pin,
  Copy,
  Check,
  Phone,
  Trash2,
  BellPlus,
  CheckCircle2,
  CalendarClock,
  History,
  Tag,
  Send,
  AlertCircle,
  Clock,
  FileText,
  UserCircle2,
  Plus,
  Pencil,
  ListTodo,
  Info,
} from 'lucide-react';
import WhatsAppIcon from './WhatsAppIcon';
import { api } from '../api';
import {
  NOTE_COLORS,
  getNoteColor,
  getSourceStyle,
  buildWhatsAppUrl,
  formatDateTime,
  formatReminderTime,
  toLocalDateTimeInput,
  isOverdue,
} from '../utils';

export default function LeadModal({
  leadId,
  tags,
  users,
  currentUser,
  onClose,
  onOpenInfo,
  onLeadUpdated,
  onLeadDeleted,
  onTagCreated,
  onRemindersChanged,
  onToast,
}) {
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('details'); // details | reminders | history
  const [lead, setLead] = useState(null);
  const [form, setForm] = useState(null);
  const [reminders, setReminders] = useState([]);
  const [history, setHistory] = useState([]);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [newTagName, setNewTagName] = useState('');

  // WhatsApp quick template composer
  const [waMessage, setWaMessage] = useState('');

  // Reminder creation form
  const [remDue, setRemDue] = useState('');
  const [remNote, setRemNote] = useState('');
  const [remAssignee, setRemAssignee] = useState(currentUser.id);
  const [addingRem, setAddingRem] = useState(false);

  // Reschedule & Complete states
  const [rescheduleId, setRescheduleId] = useState(null);
  const [rescheduleDue, setRescheduleDue] = useState('');
  const [completingId, setCompletingId] = useState(null);
  const [outcomeNote, setOutcomeNote] = useState('');

  // Follow-up note
  const [followupNote, setFollowupNote] = useState('');

  // Sub-notes
  const [subNotes, setSubNotes] = useState([]);
  const [newSubNote, setNewSubNote] = useState('');
  const [editingSubId, setEditingSubId] = useState(null);
  const [editingSubText, setEditingSubText] = useState('');
  const [savingSub, setSavingSub] = useState(false);

  const isAdmin = currentUser.role === 'admin';

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getLead(leadId);
      setLead(res.lead);
      setSubNotes(res.lead.sub_notes || []);
      setForm({
        raw_note:
          res.lead.raw_note !== undefined && res.lead.raw_note !== null && res.lead.raw_note !== ''
            ? res.lead.raw_note
            : [res.lead.name, res.lead.phone, res.lead.company, res.lead.city, res.lead.enquiry]
                .filter(Boolean)
                .join('\n'),
        status: res.lead.status,
        source: res.lead.source,
        color: res.lead.color || 'default',
        pinned: Boolean(res.lead.pinned),
        assigned_to: res.lead.assigned_to || currentUser.id,
        tags: (res.lead.tags || []).map((t) => t.id),
      });
      setReminders(res.reminders || []);
      setHistory(res.history || []);
      setWaMessage(
        `Hello ${res.lead.name}, following up on your enquiry (${res.lead.lead_code}). How can we help you today?`
      );
      setRemAssignee(res.lead.assigned_to || currentUser.id);
    } catch (err) {
      onToast({ type: 'error', message: err.message });
      onClose();
    } finally {
      setLoading(false);
    }
  }, [leadId, currentUser.id, onClose, onToast]);

  useEffect(() => {
    if (leadId) loadDetail();
  }, [leadId, loadDetail]);

  if (!leadId) return null;

  const noteColor = getNoteColor(form?.color || 'default');

  function toggleTag(id) {
    setForm((prev) => ({
      ...prev,
      tags: prev.tags.includes(id) ? prev.tags.filter((x) => x !== id) : [...prev.tags, id],
    }));
  }

  async function handleCreateTag() {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    const existing = tags.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      if (!form.tags.includes(existing.id)) toggleTag(existing.id);
      setNewTagName('');
      return;
    }
    try {
      const res = await api.createTag({ name: trimmed, color: '#5F6368' });
      onTagCreated(res.tag);
      setForm((prev) => ({ ...prev, tags: [...prev.tags, res.tag.id] }));
      setNewTagName('');
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  async function handleSaveLead() {
    setSaving(true);
    try {
      const noteChanged = form.raw_note !== (lead.raw_note || '');
      const res = await api.updateLead(leadId, {
        ...form,
        reparse: noteChanged,
      });
      setLead(res.lead);
      onLeadUpdated(res.lead);
      onToast({
        type: 'success',
        message: noteChanged
          ? `Note ${res.lead.lead_code} saved & auto-categorized.`
          : `Note ${res.lead.lead_code} updated.`,
      });
      const fresh = await api.getLead(leadId);
      setHistory(fresh.history || []);
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    } finally {
      setSaving(false);
    }
  }

  async function handleAddReminder(e) {
    e.preventDefault();
    if (!remDue) {
      onToast({ type: 'error', message: 'Select a follow-up date and time.' });
      return;
    }
    setAddingRem(true);
    try {
      await api.createReminder({
        lead_id: leadId,
        due_at: new Date(remDue).toISOString(),
        note: remNote.trim() || 'Follow-up call',
        assigned_to: isAdmin ? remAssignee : currentUser.id,
      });
      setRemDue('');
      setRemNote('');
      onToast({ type: 'success', message: 'Call reminder scheduled.' });
      const fresh = await api.getLead(leadId);
      setReminders(fresh.reminders || []);
      setHistory(fresh.history || []);
      onLeadUpdated(fresh.lead);
      onRemindersChanged();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    } finally {
      setAddingRem(false);
    }
  }

  async function handleCompleteReminder(remId) {
    try {
      await api.updateReminder(remId, { status: 'Completed', outcome_note: outcomeNote.trim() });
      setCompletingId(null);
      setOutcomeNote('');
      onToast({ type: 'success', message: 'Reminder marked completed.' });
      const fresh = await api.getLead(leadId);
      setReminders(fresh.reminders || []);
      setHistory(fresh.history || []);
      onLeadUpdated(fresh.lead);
      onRemindersChanged();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  async function handleReschedule(remId, targetDateIso) {
    try {
      await api.updateReminder(remId, { due_at: targetDateIso, status: 'Pending' });
      setRescheduleId(null);
      setRescheduleDue('');
      onToast({ type: 'success', message: 'Reminder rescheduled.' });
      const fresh = await api.getLead(leadId);
      setReminders(fresh.reminders || []);
      setHistory(fresh.history || []);
      onLeadUpdated(fresh.lead);
      onRemindersChanged();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  function quickRescheduleDate(mode) {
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

  async function handleAddFollowupNote(e) {
    e.preventDefault();
    if (!followupNote.trim()) return;
    try {
      const res = await api.addLeadHistory(leadId, {
        action: 'Follow-up Note',
        details: followupNote.trim(),
      });
      setHistory(res.history || []);
      setFollowupNote('');
      onToast({ type: 'success', message: 'Follow-up note added to history.' });
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  async function handleLogWhatsApp() {
    try {
      const res = await api.addLeadHistory(leadId, {
        action: 'WhatsApp Sent',
        details: `Opened WhatsApp chat: "${waMessage.slice(0, 140)}"`,
      });
      setHistory(res.history || []);
    } catch {
      // non-blocking
    }
  }

  async function handleAddSubNote(e) {
    e?.preventDefault();
    const trimmed = newSubNote.trim();
    if (!trimmed || savingSub) return;
    setSavingSub(true);
    try {
      const res = await api.addSubNote(leadId, trimmed);
      setSubNotes((prev) => [...prev, res.sub_note]);
      setNewSubNote('');
      onLeadUpdated?.();
      const fresh = await api.getLead(leadId);
      setHistory(fresh.history || []);
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    } finally {
      setSavingSub(false);
    }
  }

  async function handleToggleSubNote(sn) {
    try {
      const res = await api.updateSubNote(leadId, sn.id, { completed: !sn.completed });
      setSubNotes((prev) => prev.map((x) => (x.id === sn.id ? res.sub_note : x)));
      onLeadUpdated?.();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  async function handleSaveEditSubNote(snId) {
    const trimmed = editingSubText.trim();
    if (!trimmed) return;
    try {
      const res = await api.updateSubNote(leadId, snId, { content: trimmed });
      setSubNotes((prev) => prev.map((x) => (x.id === snId ? res.sub_note : x)));
      setEditingSubId(null);
      setEditingSubText('');
      onLeadUpdated?.();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  async function handleDeleteSubNote(snId) {
    try {
      await api.deleteSubNote(leadId, snId);
      setSubNotes((prev) => prev.filter((x) => x.id !== snId));
      onLeadUpdated?.();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[1px] p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in w-full max-w-3xl max-h-[92vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden"
        style={{ backgroundColor: noteColor.bg, borderColor: noteColor.border }}
      >
        {loading || !form || !lead ? (
          <div className="p-12 text-center text-sm text-[#5F6368]">Loading lead details...</div>
        ) : (
          <>
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-black/8 flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(lead.lead_code);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1400);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/7 hover:bg-black/12 text-xs font-mono font-bold text-[#202124] cursor-pointer"
                  title="Permanent Unique Lead ID — Click to copy"
                >
                  {lead.lead_code}
                  {copied ? <Check className="w-3 h-3 text-[#188038]" /> : <Copy className="w-3 h-3 opacity-60" />}
                </button>
                <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getSourceStyle(lead.source)}`}>
                  {lead.source}
                </span>
                {lead.external_id && (
                  <span className="text-[11px] font-mono text-[#5F6368]">Ref: {lead.external_id}</span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onOpenInfo?.(lead);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold text-[#1967D2] bg-[#E8F0FE] hover:bg-[#D2E3FC] transition cursor-pointer"
                  title="View auto-categorized note info (i)"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Note Info</span>
                </button>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, pinned: !p.pinned }))}
                  className={`p-2 rounded-full transition cursor-pointer ${
                    form.pinned ? 'bg-[#202124] text-white' : 'text-[#5F6368] hover:bg-black/7'
                  }`}
                  title="Pin note"
                >
                  <Pin className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-full text-[#5F6368] hover:bg-black/7 cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Sub-tabs */}
            <div className="px-5 pt-2.5 flex items-center gap-2 border-b border-black/8 bg-white/35">
              {[
                { id: 'details', label: 'Note', icon: FileText },
                {
                  id: 'reminders',
                  label: `Call Reminders (${reminders.filter((r) => r.status === 'Pending').length})`,
                  icon: BellPlus,
                },
                { id: 'history', label: `Follow-up History (${history.length})`, icon: History },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition cursor-pointer ${
                      active
                        ? 'border-[#202124] text-[#202124]'
                        : 'border-transparent text-[#5F6368] hover:text-[#202124]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {tab === 'details' && (
                <>
                  {/* Verbatim Note Text (appears identically to everyone) */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-[#5F6368]">
                        Note (appears exactly as typed to everyone)
                      </label>
                      <button
                        type="button"
                        onClick={() => onOpenInfo?.(lead)}
                        className="text-[11px] font-semibold text-[#1967D2] hover:underline cursor-pointer"
                      >
                        View auto-categorized info →
                      </button>
                    </div>
                    <textarea
                      rows={6}
                      value={form.raw_note}
                      onChange={(e) => setForm((p) => ({ ...p, raw_note: e.target.value }))}
                      className="w-full px-3.5 py-3 rounded-2xl bg-white/85 border border-black/10 text-[14.5px] leading-relaxed text-[#202124] focus:outline-none focus:bg-white focus:border-[#1A73E8] resize-y"
                      placeholder="Type freely — name, phone number, company, city, and note..."
                    />
                    <p className="mt-1 text-[11px] text-[#70757A]">
                      Saving updates auto-categorizes Name, +91 Phone, Company, City &amp; Note inside the <strong>(i)</strong> info modal.
                    </p>
                  </div>

                  {/* Status / Source / Assignee */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Lead Status</label>
                      <select
                        value={form.status}
                        onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl bg-white/85 border border-black/10 text-xs font-semibold text-[#202124] focus:outline-none cursor-pointer"
                      >
                        <option value="Open">Open</option>
                        <option value="Closed">Closed</option>
                        <option value="Not Interested">Not Interested</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Lead Source</label>
                      <select
                        value={form.source}
                        onChange={(e) => setForm((p) => ({ ...p, source: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl bg-white/85 border border-black/10 text-xs font-semibold text-[#202124] focus:outline-none cursor-pointer"
                      >
                        <option value="Manual">Manual</option>
                        <option value="Justdial">Justdial</option>
                        <option value="IndiaMART">IndiaMART</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Assigned To</label>
                      {isAdmin ? (
                        <select
                          value={form.assigned_to || ''}
                          onChange={(e) => setForm((p) => ({ ...p, assigned_to: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-xl bg-white/85 border border-black/10 text-xs font-semibold text-[#202124] focus:outline-none cursor-pointer"
                        >
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name} ({u.role})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="px-3 py-2 rounded-xl bg-black/5 border border-black/8 text-xs font-medium text-[#3C4043] flex items-center gap-1.5">
                          <UserCircle2 className="w-3.5 h-3.5" />
                          {lead.assigned_name || 'Unassigned'}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Sub-notes under the note */}
                  <div className="p-3.5 rounded-2xl bg-white/70 border border-black/8 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#202124]">
                        <ListTodo className="w-3.5 h-3.5 text-[#5F6368]" />
                        Sub-notes ({subNotes.length})
                      </span>
                      {subNotes.length > 0 && (
                        <span className="text-[11px] text-[#5F6368]">
                          {subNotes.filter((s) => s.completed).length}/{subNotes.length} done
                        </span>
                      )}
                    </div>

                    {subNotes.length > 0 && (
                      <div className="space-y-1.5 pl-2.5 border-l-2 border-black/12">
                        {subNotes.map((sn) => {
                          const canDelete = isAdmin || sn.user_id === currentUser.id;
                          const isEditing = editingSubId === sn.id;
                          return (
                            <div
                              key={sn.id}
                              className="group/sub flex items-start gap-2 rounded-xl bg-white/75 border border-black/6 px-2.5 py-2"
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleSubNote(sn)}
                                className={`mt-0.5 w-4 h-4 rounded border shrink-0 flex items-center justify-center transition cursor-pointer ${
                                  sn.completed
                                    ? 'bg-[#202124] border-[#202124] text-white'
                                    : 'bg-white border-black/25 hover:border-[#202124]'
                                }`}
                                title={sn.completed ? 'Mark as pending' : 'Mark as done'}
                              >
                                {sn.completed && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                              </button>

                              <div className="flex-1 min-w-0">
                                {isEditing ? (
                                  <div className="flex gap-1.5">
                                    <input
                                      autoFocus
                                      type="text"
                                      value={editingSubText}
                                      onChange={(e) => setEditingSubText(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleSaveEditSubNote(sn.id);
                                        } else if (e.key === 'Escape') {
                                          setEditingSubId(null);
                                        }
                                      }}
                                      className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-[#1A73E8] bg-white text-xs focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleSaveEditSubNote(sn.id)}
                                      className="px-2.5 py-1 rounded-lg bg-[#202124] text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      Save
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <p
                                      className={`text-xs leading-snug break-words ${
                                        sn.completed ? 'line-through text-[#70757A]' : 'text-[#202124]'
                                      }`}
                                    >
                                      {sn.content}
                                    </p>
                                    <p className="mt-0.5 text-[10px] text-[#70757A]">
                                      {sn.user_name} • {formatDateTime(sn.created_at)}
                                    </p>
                                  </>
                                )}
                              </div>

                              {!isEditing && (
                                <div className="flex items-center gap-0.5 opacity-60 group-hover/sub:opacity-100 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingSubId(sn.id);
                                      setEditingSubText(sn.content);
                                    }}
                                    className="p-1 rounded-md text-[#5F6368] hover:bg-black/8 cursor-pointer"
                                    title="Edit sub-note"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  {canDelete && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteSubNote(sn.id)}
                                      className="p-1 rounded-md text-[#5F6368] hover:bg-[#FCE8E6] hover:text-[#C5221F] cursor-pointer"
                                      title="Delete sub-note"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <form onSubmit={handleAddSubNote} className="flex gap-2">
                      <input
                        type="text"
                        value={newSubNote}
                        onChange={(e) => setNewSubNote(e.target.value)}
                        placeholder="Add a sub-note or checklist item under this lead..."
                        className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white border border-black/10 text-xs text-[#202124] placeholder:text-[#70757A] focus:outline-none focus:border-[#1A73E8]"
                      />
                      <button
                        type="submit"
                        disabled={savingSub || !newSubNote.trim()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-semibold cursor-pointer disabled:opacity-45 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </form>
                  </div>

                  {/* Multiple Labels / Tags */}
                  <div className="p-3.5 rounded-2xl bg-white/65 border border-black/8">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#202124]">
                        <Tag className="w-3.5 h-3.5 text-[#5F6368]" />
                        Labels / Tags
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newTagName}
                          onChange={(e) => setNewTagName(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleCreateTag())}
                          placeholder="New label..."
                          className="w-32 sm:w-40 px-2.5 py-1 rounded-lg border border-[#DADCE0] bg-white text-xs focus:outline-none focus:border-[#1A73E8]"
                        />
                        <button
                          type="button"
                          onClick={handleCreateTag}
                          className="px-2.5 py-1 rounded-lg bg-[#202124] text-white text-xs font-semibold cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {tags.map((tag) => {
                        const selected = form.tags.includes(tag.id);
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            onClick={() => toggleTag(tag.id)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                              selected
                                ? 'bg-[#202124] text-white border-[#202124]'
                                : 'bg-white text-[#3C4043] border-[#DADCE0] hover:bg-[#F1F3F4]'
                            }`}
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: selected ? '#FBBC04' : tag.color }}
                            />
                            {tag.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Direct WhatsApp Message Composer */}
                  <div className="p-3.5 rounded-2xl bg-[#E6F7EC]/80 border border-[#A5E2B8]">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#127A3B]">
                        <WhatsAppIcon className="w-4 h-4" />
                        Direct WhatsApp Chat
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: 'Intro', text: `Hello ${lead.name}, thank you for your enquiry (${lead.lead_code}). How can we help you today?` },
                          { label: 'Follow-up', text: `Hi ${lead.name}, checking in regarding your enquiry (${lead.lead_code}). Would love to share pricing or answer questions.` },
                          { label: 'Quote Sent', text: `Hi ${lead.name}, we have shared the quotation for ${lead.lead_code}. Please let us know if you need any revisions.` },
                        ].map((tpl) => (
                          <button
                            key={tpl.label}
                            type="button"
                            onClick={() => setWaMessage(tpl.text)}
                            className="px-2 py-0.5 rounded-md bg-white/80 hover:bg-white border border-[#A5E2B8] text-[10.5px] font-semibold text-[#127A3B] cursor-pointer"
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={waMessage}
                        onChange={(e) => setWaMessage(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#A5E2B8] text-xs text-[#202124] focus:outline-none focus:ring-2 focus:ring-[#16A34A]/30"
                      />
                      {lead.phone ? (
                        <a
                          href={buildWhatsAppUrl(lead.phone, lead.name, lead.lead_code, waMessage)}
                          target="_blank"
                          rel="noreferrer"
                          onClick={handleLogWhatsApp}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold transition shrink-0"
                        >
                          <WhatsAppIcon className="w-4 h-4" />
                          Open WhatsApp
                        </a>
                      ) : (
                        <span className="inline-flex items-center justify-center px-3 py-2 rounded-xl bg-black/6 text-[11px] font-medium text-[#5F6368] shrink-0">
                          Add phone in note
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Color picker + Metadata */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[#5F6368] mr-1">Card color:</span>
                      {NOTE_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, color: c.id }))}
                          title={c.label}
                          className={`w-6 h-6 rounded-full border cursor-pointer flex items-center justify-center ${
                            form.color === c.id ? 'ring-2 ring-[#202124] ring-offset-1' : 'hover:scale-110'
                          }`}
                          style={{ backgroundColor: c.swatch, borderColor: c.border }}
                        >
                          {form.color === c.id && <Check className="w-3 h-3 text-[#202124]" />}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#5F6368]">
                      Created {formatDateTime(lead.created_at)}
                      {lead.created_by_name ? ` by ${lead.created_by_name}` : ''}
                    </p>
                  </div>
                </>
              )}

              {tab === 'reminders' && (
                <div className="space-y-4">
                  {/* Add Reminder Form */}
                  <form onSubmit={handleAddReminder} className="p-4 rounded-2xl bg-white/85 border border-[#E0E2E6] space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-[#3C4043] flex items-center gap-1.5">
                      <BellPlus className="w-4 h-4 text-[#E37400]" />
                      Schedule Follow-up Call Reminder
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Date &amp; Time *</label>
                        <input
                          type="datetime-local"
                          required
                          value={remDue}
                          onChange={(e) => setRemDue(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] bg-white text-xs focus:outline-none focus:border-[#1A73E8]"
                        />
                      </div>
                      {isAdmin && (
                        <div>
                          <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Assign Reminder To</label>
                          <select
                            value={remAssignee}
                            onChange={(e) => setRemAssignee(Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] bg-white text-xs font-semibold focus:outline-none"
                          >
                            {users.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={remNote}
                        onChange={(e) => setRemNote(e.target.value)}
                        placeholder="What needs to be followed up? (e.g. Confirm quote approval)"
                        className="flex-1 px-3 py-2 rounded-xl border border-[#DADCE0] bg-white text-xs focus:outline-none focus:border-[#1A73E8]"
                      />
                      <button
                        type="submit"
                        disabled={addingRem}
                        className="px-4 py-2 rounded-xl bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {addingRem ? 'Scheduling...' : 'Add Reminder'}
                      </button>
                    </div>
                  </form>

                  {/* Reminders List */}
                  <div className="space-y-2.5">
                    {reminders.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[#5F6368] bg-white/50 rounded-2xl border border-dashed border-[#DADCE0]">
                        No reminders scheduled for this lead yet.
                      </div>
                    ) : (
                      reminders.map((r) => {
                        const overdue = r.status === 'Pending' && isOverdue(r.due_at);
                        return (
                          <div
                            key={r.id}
                            className={`p-3.5 rounded-2xl border bg-white/90 ${
                              r.status === 'Completed'
                                ? 'border-[#E0E2E6] opacity-75'
                                : overdue
                                ? 'border-[#F4C7C3] bg-[#FFF8F7]'
                                : 'border-[#E0E2E6]'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  {r.status === 'Completed' ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#E6F4EA] text-[#137333]">
                                      <CheckCircle2 className="w-3 h-3" /> Completed
                                    </span>
                                  ) : overdue ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#FCE8E6] text-[#C5221F]">
                                      <AlertCircle className="w-3 h-3" /> Overdue • {formatReminderTime(r.due_at)}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#FEF7E0] text-[#8C5800]">
                                      <Clock className="w-3 h-3" /> {formatReminderTime(r.due_at)}
                                    </span>
                                  )}
                                  <span className="text-[11px] text-[#5F6368]">Assigned: {r.assigned_name}</span>
                                </div>
                                <p className={`mt-1.5 text-sm font-medium text-[#202124] ${r.status === 'Completed' ? 'line-through' : ''}`}>
                                  {r.note}
                                </p>
                                {r.outcome_note && (
                                  <p className="mt-1 text-xs text-[#137333] bg-[#E6F4EA]/70 px-2.5 py-1 rounded-lg inline-block">
                                    Outcome: {r.outcome_note}
                                  </p>
                                )}
                              </div>

                              {r.status === 'Pending' && (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCompletingId(completingId === r.id ? null : r.id);
                                      setRescheduleId(null);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E6F4EA] hover:bg-[#D1F2DC] text-[#137333] text-[11px] font-semibold cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRescheduleId(rescheduleId === r.id ? null : r.id);
                                      setRescheduleDue(toLocalDateTimeInput(r.due_at));
                                      setCompletingId(null);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1F3F4] hover:bg-[#E8EAED] text-[#3C4043] text-[11px] font-semibold cursor-pointer"
                                  >
                                    <CalendarClock className="w-3.5 h-3.5" /> Reschedule
                                  </button>
                                </div>
                              )}
                            </div>

                            {completingId === r.id && (
                              <div className="mt-3 pt-3 border-t border-[#ECEEF0] flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  value={outcomeNote}
                                  onChange={(e) => setOutcomeNote(e.target.value)}
                                  placeholder="Optional call outcome note (saved to history)..."
                                  className="flex-1 px-3 py-1.5 rounded-lg border border-[#DADCE0] text-xs focus:outline-none focus:border-[#188038]"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleCompleteReminder(r.id)}
                                  className="px-3 py-1.5 rounded-lg bg-[#188038] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Mark Done
                                </button>
                              </div>
                            )}

                            {rescheduleId === r.id && (
                              <div className="mt-3 pt-3 border-t border-[#ECEEF0] space-y-2">
                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleReschedule(r.id, quickRescheduleDate('1h'))}
                                    className="px-2.5 py-1 rounded-lg bg-[#FEF7E0] text-[#7A5900] text-[11px] font-semibold cursor-pointer"
                                  >
                                    +1 Hour
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReschedule(r.id, quickRescheduleDate('tomorrow'))}
                                    className="px-2.5 py-1 rounded-lg bg-[#FEF7E0] text-[#7A5900] text-[11px] font-semibold cursor-pointer"
                                  >
                                    Tomorrow 10 AM
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReschedule(r.id, quickRescheduleDate('week'))}
                                    className="px-2.5 py-1 rounded-lg bg-[#FEF7E0] text-[#7A5900] text-[11px] font-semibold cursor-pointer"
                                  >
                                    Next Week
                                  </button>
                                </div>
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    type="datetime-local"
                                    value={rescheduleDue}
                                    onChange={(e) => setRescheduleDue(e.target.value)}
                                    className="flex-1 px-3 py-1.5 rounded-lg border border-[#DADCE0] text-xs focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      rescheduleDue && handleReschedule(r.id, new Date(rescheduleDue).toISOString())
                                    }
                                    className="px-3 py-1.5 rounded-lg bg-[#202124] text-white text-xs font-semibold cursor-pointer"
                                  >
                                    Save Time
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {tab === 'history' && (
                <div className="space-y-4">
                  <form onSubmit={handleAddFollowupNote} className="flex gap-2">
                    <input
                      type="text"
                      value={followupNote}
                      onChange={(e) => setFollowupNote(e.target.value)}
                      placeholder="Log a call summary or follow-up update..."
                      className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-[#DADCE0] text-xs focus:outline-none focus:border-[#1A73E8]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#202124] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" /> Log
                    </button>
                  </form>

                  <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-[2px] before:bg-black/10">
                    {history.length === 0 ? (
                      <p className="text-xs text-[#5F6368]">No history recorded yet.</p>
                    ) : (
                      history.map((h) => (
                        <div key={h.id} className="relative">
                          <span className="absolute -left-[20px] top-2 w-2.5 h-2.5 rounded-full bg-[#FBBC04] ring-4 ring-white/70" />
                          <div className="p-3 rounded-xl bg-white/85 border border-black/8">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-[#202124]">{h.action}</span>
                              <span className="text-[10.5px] text-[#5F6368]">{formatDateTime(h.created_at)}</span>
                            </div>
                            <p className="mt-1 text-xs text-[#3C4043] leading-relaxed">{h.details}</p>
                            <p className="mt-1 text-[10.5px] font-medium text-[#5F6368]">by {h.user_name}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-black/8 bg-white/50 flex items-center justify-between gap-3">
              <div>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => onLeadDeleted(lead)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#C5221F] hover:bg-[#FCE8E6] transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Lead
                  </button>
                ) : (
                  <span className="text-[11px] text-[#5F6368]">
                    Only Admin can delete leads
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#3C4043] hover:bg-black/6 cursor-pointer transition"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveLead}
                  className="px-5 py-2 rounded-xl bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
