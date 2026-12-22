import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Info,
  Copy,
  Check,
  Phone,
  User,
  Building2,
  MapPin,
  Mail,
  FileText,
  Pencil,
  ExternalLink,
  Tag,
  Calendar,
  UserCircle2,
  Sparkles,
} from 'lucide-react';
import WhatsAppIcon from './WhatsAppIcon';
import { api } from '../api';
import {
  buildWhatsAppUrl,
  buildTelUrl,
  formatDateTime,
  getSourceStyle,
  getStatusStyle,
} from '../utils';

export default function NoteInfoModal({
  leadId,
  onClose,
  onOpenFullNote,
  onLeadUpdated,
  onToast,
}) {
  const [loading, setLoading] = useState(true);
  const [lead, setLead] = useState(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fields, setFields] = useState({
    name: '',
    phone: '',
    company: '',
    city: '',
    email: '',
    enquiry: '',
    status: 'Open',
    source: 'Manual',
  });

  const loadInfo = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getLead(leadId);
      setLead(res.lead);
      setFields({
        name: res.lead.name || '',
        phone: res.lead.phone || '',
        company: res.lead.company || '',
        city: res.lead.city || '',
        email: res.lead.email || '',
        enquiry: res.lead.enquiry || '',
        status: res.lead.status || 'Open',
        source: res.lead.source || 'Manual',
      });
    } catch (err) {
      onToast({ type: 'error', message: err.message });
      onClose();
    } finally {
      setLoading(false);
    }
  }, [leadId, onClose, onToast]);

  useEffect(() => {
    if (leadId) loadInfo();
  }, [leadId, loadInfo]);

  if (!leadId) return null;

  async function handleSaveCategorized(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateLead(leadId, fields);
      setLead(res.lead);
      setFields({
        name: res.lead.name || '',
        phone: res.lead.phone || '',
        company: res.lead.company || '',
        city: res.lead.city || '',
        email: res.lead.email || '',
        enquiry: res.lead.enquiry || '',
        status: res.lead.status || 'Open',
        source: res.lead.source || 'Manual',
      });
      setEditing(false);
      onLeadUpdated?.(res.lead);
      onToast({ type: 'success', message: 'Note info updated (original note kept intact).' });
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    } finally {
      setSaving(false);
    }
  }

  const statusStyle = lead ? getStatusStyle(lead.status) : getStatusStyle('Open');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[1px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in w-full max-w-lg bg-white rounded-3xl border border-[#E0E2E6] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#ECEEF0] bg-[#FAFAFA] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E8F0FE] text-[#1967D2] flex items-center justify-center shrink-0">
              <Info className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-[#202124] leading-tight">
                Note Info
              </h2>
              <p className="text-[11px] text-[#5F6368] flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#E37400]" />
                Auto-categorized from the typed note
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[#E8EAED] text-[#5F6368] cursor-pointer"
            aria-label="Close note info"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading || !lead ? (
          <div className="p-12 text-center text-sm text-[#5F6368]">Loading categorized note info...</div>
        ) : editing ? (
          <form onSubmit={handleSaveCategorized} className="flex-1 overflow-y-auto p-5 space-y-3">
            <p className="text-[11px] text-[#5F6368] bg-[#F8F9FA] rounded-xl px-3 py-2 border border-[#ECEEF0]">
              Editing here updates the categorized info only — the original note text typed by the creator stays unchanged. Phone numbers automatically get <strong>+91</strong>.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Name</label>
                <input
                  type="text"
                  value={fields.name}
                  onChange={(e) => setFields((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] text-sm focus:outline-none focus:border-[#1A73E8]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Phone (+91 auto)</label>
                <input
                  type="tel"
                  value={fields.phone}
                  onChange={(e) => setFields((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="9820144510"
                  className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] text-sm focus:outline-none focus:border-[#1A73E8]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Company Name</label>
                <input
                  type="text"
                  value={fields.company}
                  onChange={(e) => setFields((p) => ({ ...p, company: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] text-sm focus:outline-none focus:border-[#1A73E8]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">City</label>
                <input
                  type="text"
                  value={fields.city}
                  onChange={(e) => setFields((p) => ({ ...p, city: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] text-sm focus:outline-none focus:border-[#1A73E8]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Email</label>
                <input
                  type="email"
                  value={fields.email}
                  onChange={(e) => setFields((p) => ({ ...p, email: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] text-sm focus:outline-none focus:border-[#1A73E8]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Status</label>
                <select
                  value={fields.status}
                  onChange={(e) => setFields((p) => ({ ...p, status: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] text-sm bg-white focus:outline-none"
                >
                  <option value="Open">Open</option>
                  <option value="Closed">Closed</option>
                  <option value="Not Interested">Not Interested</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Categorized Note / Details</label>
              <textarea
                rows={4}
                value={fields.enquiry}
                onChange={(e) => setFields((p) => ({ ...p, enquiry: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] text-sm focus:outline-none focus:border-[#1A73E8] resize-y"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5F6368] hover:bg-[#F1F3F4] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Info'}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Lead ID + Status + Source strip */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(lead.lead_code);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1400);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F1F3F4] hover:bg-[#E8EAED] text-xs font-mono font-bold text-[#202124] cursor-pointer"
              >
                {lead.lead_code}
                {copied ? <Check className="w-3 h-3 text-[#188038]" /> : <Copy className="w-3 h-3 opacity-60" />}
              </button>
              <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}>
                {lead.status}
              </span>
              <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getSourceStyle(lead.source)}`}>
                {lead.source}
              </span>
            </div>

            {/* Auto-categorized fields grid */}
            <div className="rounded-2xl border border-[#E0E2E6] divide-y divide-[#F1F3F4] overflow-hidden">
              <InfoRow icon={User} label="Name" value={lead.name || 'Not detected'} />
              <div className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
                <div className="flex items-start gap-3 min-w-0">
                  <Phone className="w-4 h-4 text-[#1A73E8] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#5F6368]">Phone Number</p>
                    {lead.phone ? (
                      <a
                        href={buildTelUrl(lead.phone)}
                        className="text-sm font-semibold text-[#1967D2] hover:underline"
                      >
                        {lead.phone}
                      </a>
                    ) : (
                      <p className="text-sm text-[#80868B] italic">Not detected</p>
                    )}
                  </div>
                </div>
                {lead.phone && (
                  <a
                    href={buildWhatsAppUrl(lead.phone, lead.name, lead.lead_code)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E6F7EC] hover:bg-[#D1F2DC] border border-[#A5E2B8] text-xs font-semibold text-[#127A3B] shrink-0"
                  >
                    <WhatsAppIcon className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                )}
              </div>
              <InfoRow icon={Building2} label="Company Name" value={lead.company} placeholder="Not detected" />
              <InfoRow icon={MapPin} label="City / Location" value={lead.city} placeholder="Not detected" />
              {lead.email && <InfoRow icon={Mail} label="Email" value={lead.email} />}
              <div className="px-4 py-3 flex items-start gap-3 bg-white">
                <FileText className="w-4 h-4 text-[#5F6368] mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#5F6368]">
                    Note / Enquiry Details
                  </p>
                  {lead.enquiry ? (
                    <p className="mt-0.5 text-sm text-[#202124] whitespace-pre-wrap leading-relaxed">
                      {lead.enquiry}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-sm text-[#80868B] italic">No separate note body</p>
                  )}
                </div>
              </div>
            </div>

            {/* Labels */}
            {lead.tags && lead.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#5F6368] mr-1" />
                {lead.tags.map((t) => (
                  <span
                    key={t.id}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F1F3F4] text-xs font-medium text-[#3C4043]"
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: t.color }} />
                    {t.name}
                  </span>
                ))}
              </div>
            )}

            {/* Metadata */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5F6368] pt-1">
              <span className="inline-flex items-center gap-1">
                <UserCircle2 className="w-3.5 h-3.5" />
                Created by {lead.created_by_name || 'System'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {formatDateTime(lead.created_at)}
              </span>
            </div>
          </div>
        )}

        {/* Footer */}
        {!loading && lead && !editing && (
          <div className="px-5 py-3 border-t border-[#ECEEF0] bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#3C4043] hover:bg-[#E8EAED] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Info
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullNote?.(lead.id);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F1F3F4] hover:bg-[#E8EAED] text-xs font-semibold text-[#202124] cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Full Note
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#202124] text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value, placeholder = '—' }) {
  return (
    <div className="px-4 py-3 flex items-start gap-3 bg-white">
      <Icon className="w-4 h-4 text-[#5F6368] mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#5F6368]">{label}</p>
        {value ? (
          <p className="text-sm font-medium text-[#202124] break-words">{value}</p>
        ) : (
          <p className="text-sm text-[#80868B] italic">{placeholder}</p>
        )}
      </div>
    </div>
  );
}
