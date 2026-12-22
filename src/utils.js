export const NOTE_COLORS = [
  { id: 'default', label: 'White', bg: '#FFFFFF', border: '#E0E2E6', swatch: '#FFFFFF' },
  { id: 'sand', label: 'Sand', bg: '#FFF8E1', border: '#F5E0A0', swatch: '#FEEFC3' },
  { id: 'mint', label: 'Mint', bg: '#E6F4EA', border: '#B9DFC4', swatch: '#CCEFD6' },
  { id: 'sky', label: 'Sky', bg: '#E8F0FE', border: '#C2D7FA', swatch: '#CBF0F8' },
  { id: 'lavender', label: 'Lavender', bg: '#F3E8FD', border: '#D9BEF7', swatch: '#E8D5FB' },
  { id: 'peach', label: 'Peach', bg: '#FCE8E6', border: '#F4C7C3', swatch: '#F9D3CE' },
  { id: 'sage', label: 'Gray', bg: '#F1F3F4', border: '#DADCE0', swatch: '#E8EAED' },
];

export const TAG_PALETTE = [
  '#D93025',
  '#F29900',
  '#188038',
  '#1A73E8',
  '#7B1FA2',
  '#00838F',
  '#C2185B',
  '#5F6368',
];

export const USER_AVATAR_COLORS = [
  '#1A73E8',
  '#0F9D58',
  '#E37400',
  '#9334E6',
  '#D93025',
  '#00838F',
  '#3949AB',
];

export function getNoteColor(colorId) {
  return NOTE_COLORS.find((c) => c.id === colorId) || NOTE_COLORS[0];
}

export function getStatusStyle(status) {
  switch (status) {
    case 'Open':
      return {
        bg: 'bg-[#E8F0FE]',
        text: 'text-[#1967D2]',
        dot: 'bg-[#1A73E8]',
        border: 'border-[#C2D7FA]',
      };
    case 'Closed':
      return {
        bg: 'bg-[#E6F4EA]',
        text: 'text-[#137333]',
        dot: 'bg-[#188038]',
        border: 'border-[#B9DFC4]',
      };
    case 'Not Interested':
      return {
        bg: 'bg-[#FCE8E6]',
        text: 'text-[#C5221F]',
        dot: 'bg-[#D93025]',
        border: 'border-[#F4C7C3]',
      };
    default:
      return {
        bg: 'bg-[#F1F3F4]',
        text: 'text-[#3C4043]',
        dot: 'bg-[#5F6368]',
        border: 'border-[#DADCE0]',
      };
  }
}

export function getSourceStyle(source) {
  switch (source) {
    case 'IndiaMART':
      return 'bg-[#FEF3E2] text-[#B05B00] border-[#F6D6A8]';
    case 'Justdial':
      return 'bg-[#E8F4FA] text-[#0B5F8A] border-[#B6DCEB]';
    default:
      return 'bg-[#F1F3F4] text-[#4B5056] border-[#DADCE0]';
  }
}

export function buildWhatsAppUrl(phone, name = '', leadCode = '', customMessage = '') {
  let digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '#';
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;

  const defaultText = name
    ? `Hello ${name}, following up on your enquiry${leadCode ? ` (${leadCode})` : ''}. How can we assist you further?`
    : 'Hello, following up on your enquiry.';
  const text = encodeURIComponent(customMessage || defaultText);
  return `https://wa.me/${digits}?text=${text}`;
}

export function buildTelUrl(phone) {
  const cleaned = String(phone || '').replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '#';
}

export function getInitials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatReminderTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    d.getDate() === tomorrow.getDate() &&
    d.getMonth() === tomorrow.getMonth() &&
    d.getFullYear() === tomorrow.getFullYear();

  const timeStr = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  if (isToday) return `Today, ${timeStr}`;
  if (isTomorrow) return `Tomorrow, ${timeStr}`;
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function toLocalDateTimeInput(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function isOverdue(iso) {
  if (!iso) return false;
  return new Date(iso).getTime() < Date.now();
}

export function isTodayIso(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear()
  );
}
