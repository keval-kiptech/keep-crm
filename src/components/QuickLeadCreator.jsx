import React, { useState, useRef } from 'react';
import {
  Pin,
  Palette,
  BellPlus,
  Tag,
  Plus,
  X,
  Check,
} from 'lucide-react';
import { NOTE_COLORS, getNoteColor } from '../utils';
import { api } from '../api';

export default function QuickLeadCreator({ tags, currentUser, onCreated, onTagCreated, onToast }) {
  const [expanded, setExpanded] = useState(false);
  const [rawNote, setRawNote] = useState('');
  const [color, setColor] = useState('default');
  const [pinned, setPinned] = useState(false);
  const [selectedTags, setSelectedTags] = useState([]);
  const [newTagInput, setNewTagInput] = useState('');
  const [reminderDue, setReminderDue] = useState('');
  const [reminderNote, setReminderNote] = useState('');

  const [showColors, setShowColors] = useState(false);
  const [showTagMenu, setShowTagMenu] = useState(false);
  const [showReminder, setShowReminder] = useState(false);
  const [saving, setSaving] = useState(false);
  const [duplicateInfo, setDuplicateInfo] = useState(null);

  const textareaRef = useRef(null);

  function resetForm() {
    setRawNote('');
    setColor('default');
    setPinned(false);
    setSelectedTags([]);
    setNewTagInput('');
    setReminderDue('');
    setReminderNote('');
    setShowColors(false);
    setShowTagMenu(false);
    setShowReminder(false);
    setDuplicateInfo(null);
    setExpanded(false);
  }

  function handleExpand() {
    setExpanded(true);
    setTimeout(() => textareaRef.current?.focus(), 30);
  }

  function toggleTag(tagId) {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  }

  async function handleAddNewTag() {
    const trimmed = newTagInput.trim();
    if (!trimmed) return;
    const existing = tags.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      if (!selectedTags.includes(existing.id)) setSelectedTags((prev) => [...prev, existing.id]);
      setNewTagInput('');
      return;
    }
    try {
      const res = await api.createTag({ name: trimmed, color: '#5F6368' });
      onTagCreated(res.tag);
      setSelectedTags((prev) => [...prev, res.tag.id]);
      setNewTagInput('');
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  async function submitNote(forceDuplicate = false) {
    if (saving) return;
    setSaving(true);
    setDuplicateInfo(null);
    try {
      const res = await api.createLead({
        raw_note: rawNote,
        status: 'Open',
        source: 'Manual',
        color,
        pinned,
        assigned_to: currentUser.id,
        tags: selectedTags,
        reminder_due_at: reminderDue ? new Date(reminderDue).toISOString() : '',
        reminder_note: reminderNote.trim(),
        force_duplicate: forceDuplicate,
      });
      onCreated(res.lead);
      onToast({
        type: 'success',
        title: `Note ${res.lead.lead_code} saved`,
        message: res.lead.phone
          ? `Auto-detected ${res.lead.phone}. Click (i) to view categorized info.`
          : 'Click (i) on the note to view categorized info.',
      });
      resetForm();
    } catch (err) {
      if (err.status === 409 && err.data?.duplicate) {
        setDuplicateInfo(err.data.duplicate);
      } else {
        onToast({ type: 'error', message: err.message });
      }
    } finally {
      setSaving(false);
    }
  }

  const noteColor = getNoteColor(color);

  return (
    <div className="max-w-2xl mx-auto mb-6">
      {!expanded ? (
        <button
          type="button"
          onClick={handleExpand}
          className="w-full bg-white hover:shadow-md transition-all rounded-2xl border border-[#DADCE0] px-4 py-3 flex items-center justify-between gap-3 text-left shadow-xs cursor-text"
        >
          <span className="text-[14.5px] font-medium text-[#5F6368]">
            Take a note...
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEEFC3] text-[#202124] text-xs font-semibold shrink-0">
            <Plus className="w-3.5 h-3.5" />
            New Note
          </span>
        </button>
      ) : (
        <div
          className="rounded-2xl border shadow-md transition-colors overflow-visible animate-modal-in"
          style={{ backgroundColor: noteColor.bg, borderColor: noteColor.border }}
        >
          <div className="relative px-4 pt-3.5 pb-2">
            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              className={`absolute top-2.5 right-2.5 p-1.5 rounded-full transition cursor-pointer ${
                pinned ? 'bg-[#202124] text-white' : 'text-[#5F6368] hover:bg-black/5'
              }`}
              title={pinned ? 'Unpin note' : 'Pin note'}
              aria-label="Pin note"
            >
              <Pin className="w-4 h-4" />
            </button>

            {/* Pure blank free-form notepad — no required fields */}
            <textarea
              ref={textareaRef}
              rows={5}
              value={rawNote}
              onChange={(e) => {
                setRawNote(e.target.value);
                if (duplicateInfo) setDuplicateInfo(null);
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  submitNote(false);
                }
              }}
              placeholder="Take a note...&#10;&#10;Type freely (name, number, company, city, details) — it stays exactly as you type it and auto-categorizes under (i)."
              className="w-full pr-9 bg-transparent text-[14.5px] leading-relaxed text-[#202124] placeholder:text-[#80868B] focus:outline-none resize-y min-h-[110px]"
            />

            {/* Selected tag pills */}
            {selectedTags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedTags.map((id) => {
                  const t = tags.find((x) => x.id === id);
                  if (!t) return null;
                  return (
                    <span
                      key={t.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/7 text-[11px] font-medium text-[#202124]"
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: t.color }} />
                      {t.name}
                      <button
                        type="button"
                        onClick={() => toggleTag(t.id)}
                        className="hover:text-[#D93025] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Inline Reminder Drawer */}
            {showReminder && (
              <div className="mt-2.5 p-3 rounded-xl bg-white/90 border border-[#F0DFA5] grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">
                    Follow-up Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    value={reminderDue}
                    onChange={(e) => setReminderDue(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#DADCE0] text-xs bg-white focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">
                    Reminder Note
                  </label>
                  <input
                    type="text"
                    value={reminderNote}
                    onChange={(e) => setReminderNote(e.target.value)}
                    placeholder="e.g. Call back"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#DADCE0] text-xs bg-white focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
              </div>
            )}

            {/* Duplicate warning */}
            {duplicateInfo && (
              <div className="mt-2.5 p-3 rounded-xl bg-[#FCE8E6] border border-[#F4C7C3] flex flex-wrap items-center justify-between gap-2 text-xs text-[#C5221F]">
                <span>
                  Duplicate phone detected: <strong>{duplicateInfo.lead_code}</strong> ({duplicateInfo.name}) already has this number.
                </span>
                <button
                  type="button"
                  onClick={() => submitNote(true)}
                  className="px-2.5 py-1 rounded-lg bg-[#C5221F] text-white font-semibold hover:bg-[#A50E0E] cursor-pointer"
                >
                  Save anyway
                </button>
              </div>
            )}
          </div>

          {/* Minimal Google Keep footer toolbar */}
          <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 border-t border-black/6">
            <div className="flex items-center gap-0.5 relative">
              <button
                type="button"
                onClick={() => {
                  setShowReminder((v) => !v);
                  setShowColors(false);
                  setShowTagMenu(false);
                }}
                className={`p-2 rounded-full transition cursor-pointer ${
                  showReminder || reminderDue ? 'bg-[#FEEFC3] text-[#7A5900]' : 'text-[#5F6368] hover:bg-black/5'
                }`}
                title="Add call reminder"
              >
                <BellPlus className="w-4 h-4" />
              </button>

              {/* Tag picker */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowTagMenu((v) => !v);
                    setShowColors(false);
                  }}
                  className={`p-2 rounded-full transition cursor-pointer ${
                    showTagMenu ? 'bg-black/10 text-[#202124]' : 'text-[#5F6368] hover:bg-black/5'
                  }`}
                  title="Add labels / tags"
                >
                  <Tag className="w-4 h-4" />
                </button>
                {showTagMenu && (
                  <div className="absolute left-0 top-10 z-30 w-60 bg-white rounded-xl border border-[#E0E2E6] shadow-xl p-2.5">
                    <div className="flex gap-1.5 mb-2">
                      <input
                        type="text"
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddNewTag())}
                        placeholder="Create tag..."
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-[#DADCE0] text-xs focus:outline-none focus:border-[#1A73E8]"
                      />
                      <button
                        type="button"
                        onClick={handleAddNewTag}
                        className="px-2 py-1 rounded-lg bg-[#202124] text-white text-xs font-semibold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-0.5">
                      {tags.map((t) => {
                        const checked = selectedTags.includes(t.id);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => toggleTag(t.id)}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#F1F3F4] text-left text-xs cursor-pointer"
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${
                                checked ? 'bg-[#1A73E8] border-[#1A73E8] text-white' : 'border-[#BDC1C6]'
                              }`}
                            >
                              {checked && <Check className="w-2.5 h-2.5" />}
                            </span>
                            <span className="truncate flex-1">{t.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Color palette */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowColors((v) => !v);
                    setShowTagMenu(false);
                  }}
                  className={`p-2 rounded-full transition cursor-pointer ${
                    showColors ? 'bg-black/10 text-[#202124]' : 'text-[#5F6368] hover:bg-black/5'
                  }`}
                  title="Note color"
                >
                  <Palette className="w-4 h-4" />
                </button>
                {showColors && (
                  <div className="absolute left-0 top-10 z-30 bg-white rounded-xl border border-[#E0E2E6] shadow-xl p-2 flex items-center gap-1.5">
                    {NOTE_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setColor(c.id);
                          setShowColors(false);
                        }}
                        title={c.label}
                        className={`w-6 h-6 rounded-full border transition cursor-pointer flex items-center justify-center ${
                          color === c.id ? 'ring-2 ring-[#202124] ring-offset-1' : 'hover:scale-110'
                        }`}
                        style={{ backgroundColor: c.swatch, borderColor: c.border }}
                      >
                        {color === c.id && <Check className="w-3 h-3 text-[#202124]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <span className="hidden sm:inline ml-2 text-[11px] text-[#70757A]">
                Auto-adds +91 &amp; categorizes under (i)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#5F6368] hover:bg-black/5 cursor-pointer transition"
              >
                Close
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => submitNote(false)}
                className="px-4 py-1.5 rounded-lg bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Note'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
