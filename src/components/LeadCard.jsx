import React, { useState } from 'react';
import {
  Pin,
  Phone,
  Copy,
  Check,
  Clock,
  AlertCircle,
  Palette,
  Trash2,
  Pencil,
  Plus,
  Info,
} from 'lucide-react';
import WhatsAppIcon from './WhatsAppIcon';
import {
  NOTE_COLORS,
  getNoteColor,
  getStatusStyle,
  getSourceStyle,
  buildWhatsAppUrl,
  buildTelUrl,
  formatReminderTime,
  isOverdue,
  isTodayIso,
  getInitials,
} from '../utils';

export default function LeadCard({
  lead,
  viewMode,
  isAdmin,
  onOpen,
  onOpenInfo,
  onTogglePin,
  onChangeColor,
  onChangeStatus,
  onDelete,
  onTagClick,
  onWhatsAppClick,
  onAddSubNote,
  onToggleSubNote,
}) {
  const [copied, setCopied] = useState(false);
  const [showColors, setShowColors] = useState(false);
  const [addingSubNote, setAddingSubNote] = useState(false);
  const [subNoteText, setSubNoteText] = useState('');
  const [submittingSub, setSubmittingSub] = useState(false);

  const noteColor = getNoteColor(lead.color);
  const statusStyle = getStatusStyle(lead.status);
  const sourceStyle = getSourceStyle(lead.source);

  const rem = lead.next_reminder;
  const remOverdue = rem ? isOverdue(rem.due_at) : false;
  const remToday = rem ? isTodayIso(rem.due_at) : false;

  // Always show the exact note text as typed by the note maker
  const displayNote =
    lead.raw_note !== undefined && lead.raw_note !== null && lead.raw_note !== ''
      ? lead.raw_note
      : [lead.name, lead.phone, lead.company, lead.city, lead.enquiry].filter(Boolean).join('\n');

  function copyLeadId(e) {
    e.stopPropagation();
    navigator.clipboard?.writeText(lead.lead_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  return (
    <article
      onClick={() => onOpen(lead)}
      className={`keep-card group relative rounded-2xl border p-2.5 sm:p-4 cursor-pointer flex flex-col gap-2 sm:gap-2.5 ${
        viewMode === 'list' ? 'w-full' : 'mb-2.5 sm:mb-4'
      }`}
      style={{ backgroundColor: noteColor.bg, borderColor: noteColor.border }}
    >
      {/* Top Bar: Lead ID + Source + Status + Pin */}
      <div className="flex items-start justify-between gap-1 sm:gap-2">
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 min-w-0">
          <button
            type="button"
            onClick={copyLeadId}
            className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-md bg-black/6 hover:bg-black/10 text-[9.5px] sm:text-[10.5px] font-mono font-semibold text-[#3C4043] transition cursor-pointer"
            title="Copy permanent Lead ID"
          >
            {lead.lead_code}
            {copied ? <Check className="w-2.5 h-2.5 text-[#188038]" /> : <Copy className="w-2.5 h-2.5 opacity-60" />}
          </button>
          <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[9.5px] sm:text-[10px] font-semibold ${sourceStyle}`}>
            {lead.source}
          </span>
          <select
            value={lead.status}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              e.stopPropagation();
              onChangeStatus(lead, e.target.value);
            }}
            className={`px-1.5 py-0.5 rounded-full border text-[9.5px] sm:text-[10px] font-semibold max-w-full focus:outline-none cursor-pointer ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
            title="Change lead status"
          >
            <option value="Open">Open</option>
            <option value="Closed">Closed</option>
            <option value="Not Interested">Not Interested</option>
          </select>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePin(lead);
          }}
          className={`p-1 sm:p-1.5 rounded-full transition cursor-pointer shrink-0 -mt-1 -mr-1 ${
            lead.pinned
              ? 'text-[#202124] bg-black/8'
              : 'text-[#5F6368] opacity-60 group-hover:opacity-100 hover:bg-black/6'
          }`}
          title={lead.pinned ? 'Unpin note' : 'Pin note'}
          aria-label={lead.pinned ? 'Unpin note' : 'Pin note'}
        >
          <Pin className={`w-3.5 h-3.5 ${lead.pinned ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Verbatim Note Text (exactly as typed by the note maker) */}
      <div className="pt-0.5">
        {displayNote && displayNote.trim() ? (
          <p className="text-[13px] sm:text-[14px] text-[#202124] leading-snug sm:leading-relaxed whitespace-pre-wrap break-words font-normal">
            {displayNote}
          </p>
        ) : (
          <p className="text-[12px] sm:text-[13px] text-[#80868B] italic">Empty note — click to type...</p>
        )}
      </div>

      {/* Quick Call & Direct WhatsApp Row (only when a phone number exists) */}
      {lead.phone && (
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 pt-0.5">
          <a
            href={buildTelUrl(lead.phone)}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 sm:gap-1.5 max-w-full px-1.5 sm:px-2 py-1 rounded-lg bg-white/80 hover:bg-white border border-black/10 text-[10.5px] sm:text-[11.5px] font-semibold text-[#202124] transition"
            title="Call customer"
          >
            <Phone className="w-3 h-3 text-[#1A73E8] shrink-0" />
            <span className="truncate">{lead.phone}</span>
          </a>
          <a
            href={buildWhatsAppUrl(lead.phone, lead.name, lead.lead_code)}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => {
              e.stopPropagation();
              onWhatsAppClick?.(lead);
            }}
            className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-lg bg-[#E6F7EC] hover:bg-[#D1F2DC] border border-[#A5E2B8] text-[10.5px] sm:text-[11.5px] font-semibold text-[#127A3B] transition"
            title="Open WhatsApp chat directly"
          >
            <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
            <span>WhatsApp</span>
          </a>
        </div>
      )}

      {/* Sub-notes under the note */}
      <div
        className="space-y-1.5 pt-1"
        onClick={(e) => {
          if (addingSubNote) e.stopPropagation();
        }}
      >
        {lead.sub_notes && lead.sub_notes.length > 0 && (
          <div className="pl-2 sm:pl-2.5 border-l-2 border-black/12 space-y-1">
            {lead.sub_notes.slice(0, 3).map((sn) => (
              <div
                key={sn.id}
                className="flex items-start gap-1.5 sm:gap-2 text-[11.5px] sm:text-[12px] leading-snug"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => onToggleSubNote?.(lead, sn)}
                  className={`mt-0.5 w-3.5 h-3.5 rounded border shrink-0 flex items-center justify-center transition cursor-pointer ${
                    sn.completed
                      ? 'bg-[#202124] border-[#202124] text-white'
                      : 'bg-white/75 border-black/25 hover:border-[#202124]'
                  }`}
                  title={sn.completed ? 'Mark as pending' : 'Mark as done'}
                  aria-label="Toggle sub-note completed"
                >
                  {sn.completed && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                </button>
                <span
                  className={`break-words ${
                    sn.completed ? 'line-through text-[#70757A]' : 'text-[#2F3337]'
                  }`}
                >
                  {sn.content}
                </span>
              </div>
            ))}
            {lead.sub_notes.length > 3 && (
              <p className="text-[11px] font-medium text-[#5F6368] pl-5">
                +{lead.sub_notes.length - 3} more sub-note{lead.sub_notes.length - 3 > 1 ? 's' : ''}
              </p>
            )}
          </div>
        )}

        {addingSubNote ? (
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              const trimmed = subNoteText.trim();
              if (!trimmed || submittingSub) return;
              setSubmittingSub(true);
              try {
                await onAddSubNote?.(lead, trimmed);
                setSubNoteText('');
                setAddingSubNote(false);
              } finally {
                setSubmittingSub(false);
              }
            }}
            className="flex items-center gap-1.5"
          >
            <input
              autoFocus
              type="text"
              value={subNoteText}
              onChange={(e) => setSubNoteText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setAddingSubNote(false);
                  setSubNoteText('');
                }
              }}
              placeholder="Write a sub-note..."
              className="flex-1 min-w-0 px-2 sm:px-2.5 py-1 rounded-lg bg-white/90 border border-black/15 text-[11px] sm:text-xs text-[#202124] placeholder:text-[#70757A] focus:outline-none focus:bg-white focus:border-[#1A73E8]"
            />
            <button
              type="submit"
              disabled={submittingSub || !subNoteText.trim()}
              className="px-2 sm:px-2.5 py-1 rounded-lg bg-[#202124] text-white text-[10.5px] sm:text-[11px] font-semibold cursor-pointer disabled:opacity-45 shrink-0"
            >
              Add
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setAddingSubNote(true);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5F6368] hover:text-[#202124] opacity-75 group-hover:opacity-100 transition cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Add sub-note
          </button>
        )}
      </div>

      {/* Next Reminder Pill */}
      {rem && (
        <div
          className={`inline-flex items-center gap-1 sm:gap-1.5 self-start max-w-full px-2 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-semibold border ${
            remOverdue
              ? 'bg-[#FCE8E6] text-[#C5221F] border-[#F4C7C3]'
              : remToday
              ? 'bg-[#FEF7E0] text-[#8C5800] border-[#F4DC90]'
              : 'bg-black/5 text-[#3C4043] border-black/8'
          }`}
        >
          {remOverdue ? <AlertCircle className="w-3 h-3 shrink-0" /> : <Clock className="w-3 h-3 shrink-0" />}
          <span className="truncate">{formatReminderTime(rem.due_at)}</span>
        </div>
      )}

      {/* Multi-Tags */}
      {lead.tags && lead.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 sm:gap-1.5 pt-0.5">
          {lead.tags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTagClick?.(tag.id);
              }}
              className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full bg-black/6 hover:bg-black/11 text-[10px] sm:text-[11px] font-medium text-[#3C4043] transition cursor-pointer"
              title={`Filter by label: ${tag.name}`}
            >
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
              {tag.name}
            </button>
          ))}
        </div>
      )}

      {/* Card Footer Toolbar */}
      <div className="mt-1 pt-2 border-t border-black/5 flex items-center justify-between gap-1 sm:gap-2 relative">
        <div className="flex items-center gap-1.5 min-w-0">
          {(lead.created_by_name || lead.assigned_name) && (
            <span
              className="inline-flex items-center gap-1.5 text-[11px] text-[#5F6368] truncate"
              title={`Created by ${lead.created_by_name || lead.assigned_name}`}
            >
              <span
                className="w-5 h-5 rounded-full text-white text-[9px] font-bold flex items-center justify-center shrink-0"
                style={{ backgroundColor: lead.assigned_color || '#1A73E8' }}
              >
                {getInitials(lead.created_by_name || lead.assigned_name)}
              </span>
              <span className="hidden sm:inline truncate">{(lead.created_by_name || lead.assigned_name).split(' ')[0]}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {/* (i) Auto-categorized Note Info Icon */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenInfo?.(lead);
            }}
            className="p-1.5 rounded-full text-[#1967D2] bg-[#E8F0FE]/70 hover:bg-[#D2E3FC] transition cursor-pointer"
            title="View note info (i)"
            aria-label="Note info"
          >
            <Info className="w-3.5 h-3.5" strokeWidth={2.3} />
          </button>

          {/* Note Color Picker */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowColors((v) => !v);
            }}
            className="p-1.5 rounded-full text-[#5F6368] hover:bg-black/7 opacity-70 group-hover:opacity-100 transition cursor-pointer"
            title="Change card color"
            aria-label="Change card color"
          >
            <Palette className="w-3.5 h-3.5" />
          </button>
          {showColors && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-0 right-0 sm:left-auto sm:right-0 bottom-full mb-1.5 z-30 sm:w-max bg-white rounded-xl border border-[#E0E2E6] shadow-xl p-1.5 flex flex-wrap sm:flex-nowrap justify-center sm:justify-start items-center gap-1"
            >
              {NOTE_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onChangeColor(lead, c.id);
                    setShowColors(false);
                  }}
                  title={c.label}
                  className={`w-5 h-5 rounded-full border cursor-pointer ${
                    lead.color === c.id ? 'ring-2 ring-[#202124] ring-offset-1' : 'hover:scale-110'
                  }`}
                  style={{ backgroundColor: c.swatch, borderColor: c.border }}
                />
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(lead);
            }}
            className="p-1.5 rounded-full text-[#5F6368] hover:bg-black/7 opacity-70 group-hover:opacity-100 transition cursor-pointer"
            title="Edit note, sub-notes & reminders"
            aria-label="Edit note"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          {/* STRICT RBAC UI: Delete button ONLY shown to Admin */}
          {isAdmin && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(lead);
              }}
              className="p-1.5 rounded-full text-[#5F6368] hover:bg-[#FCE8E6] hover:text-[#C5221F] opacity-70 group-hover:opacity-100 transition cursor-pointer"
              title="Delete note (Admin only)"
              aria-label="Delete note"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
