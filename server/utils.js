import crypto from 'node:crypto';

export function normalizePhone(raw) {
  if (!raw) return { display: '', digits: '', canonical: '', whatsapp: '' };
  const display = String(raw).trim();
  let digits = display.replace(/\D/g, '');
  if (!digits) return { display, digits: '', canonical: '', whatsapp: '' };

  // Strip leading trunk 0 for 11-digit Indian numbers (e.g., 09876543210)
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  let canonical = digits;
  let whatsapp = digits;

  if (digits.length === 10) {
    canonical = digits;
    whatsapp = `91${digits}`;
  } else if (digits.length === 12 && digits.startsWith('91')) {
    canonical = digits.slice(2);
    whatsapp = digits;
  } else if (digits.length > 10) {
    canonical = digits.slice(-10);
    whatsapp = digits;
  }

  return { display, digits, canonical, whatsapp };
}

export function formatPhoneWithPlus91(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed.toLowerCase() === 'not provided') return '';
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';

  // Already has an international + prefix
  if (trimmed.startsWith('+')) {
    if (digits.length === 12 && digits.startsWith('91')) {
      return `+91 ${digits.slice(2)}`;
    }
    return trimmed.replace(/\s+/g, ' ');
  }

  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    return `+91 ${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2)}`;
  }
  return `+91 ${digits}`;
}

export function composeRawNote({ name, phone, company, city, enquiry }) {
  const lines = [];
  if (name && !['New Note', 'Untitled Note'].includes(name)) lines.push(name);
  if (phone && phone !== 'Not provided') lines.push(formatPhoneWithPlus91(phone));
  if (company) lines.push(company);
  if (city) lines.push(city);
  if (enquiry) lines.push(enquiry);
  return lines.join('\n').trim();
}

const KNOWN_CITIES = [
  'mumbai', 'navi mumbai', 'thane', 'pune', 'nashik', 'nagpur', 'aurangabad', 'kolhapur', 'solapur',
  'delhi', 'new delhi', 'noida', 'greater noida', 'gurugram', 'gurgaon', 'faridabad', 'ghaziabad',
  'bengaluru', 'bangalore', 'mysuru', 'mysore', 'mangaluru', 'mangalore', 'hubli', 'belagavi',
  'chennai', 'coimbatore', 'madurai', 'salem', 'trichy', 'tiruchirappalli', 'erode',
  'hyderabad', 'secunderabad', 'warangal', 'visakhapatnam', 'vizag', 'vijayawada', 'guntur',
  'kolkata', 'howrah', 'durgapur', 'siliguri',
  'ahmedabad', 'surat', 'vadodara', 'baroda', 'rajkot', 'bhavnagar', 'jamnagar', 'gandhinagar', 'vapi', 'ankleshwar',
  'jaipur', 'jodhpur', 'udaipur', 'kota', 'ajmer', 'alwar', 'bhiwadi',
  'kochi', 'cochin', 'ernakulam', 'thiruvananthapuram', 'trivandrum', 'kozhikode', 'calicut', 'thrissur',
  'indore', 'bhopal', 'gwalior', 'jabalpur', 'ujjain',
  'lucknow', 'kanpur', 'agra', 'varanasi', 'prayagraj', 'allahabad', 'meerut', 'bareilly', 'moradabad',
  'chandigarh', 'ludhiana', 'amritsar', 'jalandhar', 'patiala', 'mohali',
  'patna', 'ranchi', 'jamshedpur', 'bhubaneswar', 'cuttack', 'raipur', 'guwahati', 'dehradun', 'shimla', 'goa', 'panaji',
  'maharashtra', 'gujarat', 'karnataka', 'tamil nadu', 'kerala', 'telangana', 'andhra pradesh',
  'rajasthan', 'uttar pradesh', 'madhya pradesh', 'west bengal', 'haryana', 'punjab', 'bihar', 'odisha', 'assam', 'uttarakhand',
];

const COMPANY_KEYWORDS_RE = /\b(pvt\.?|private|ltd\.?|limited|llp|inc\.?|corp\.?|corporation|enterprises?|traders?|trading|industries|industry|motors?|builders?|infra|infrastructure|studio|designs?|solutions?|services?|works|tech|technologies|systems?|hardware|logistics|organics?|spices?|exports?|imports?|co\.?|company|group|associates?|agenc(y|ies)|hospital|clinic|hotel|resorts?|mart|store|shop|firm|suppliers?|distributors?|manufacturing|engineers?|engineering|consultancy|consultants?|global|international|ventures?|packaging|chemicals?|textiles?|foods?|pharma|plastics?|steels?|metals?|electronics?|electricals?|furnitures?|interiors?)\b/i;

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_IN_TEXT_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}/g;

function extractPhoneFromString(text) {
  const matches = String(text || '').match(PHONE_IN_TEXT_RE) || [];
  for (const m of matches) {
    const digits = m.replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 13) {
      return { raw: m.trim(), formatted: formatPhoneWithPlus91(m.trim()) };
    }
  }
  return null;
}

function isCityLike(text) {
  const clean = String(text || '').toLowerCase().replace(/[^a-z\s,]/g, '').trim();
  if (!clean || clean.length > 48) return false;
  const parts = clean.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length > 2) return false;
  return parts.some((p) => KNOWN_CITIES.includes(p));
}

function isCompanyLike(text) {
  const clean = String(text || '').trim();
  if (!clean || clean.length > 70) return false;
  return COMPANY_KEYWORDS_RE.test(clean);
}

function isShortField(text) {
  const clean = String(text || '').trim();
  if (!clean || clean.length > 55) return false;
  if (/[.!?]/.test(clean) && !/\b(pvt|ltd|co|inc|corp|mr|mrs|ms|dr)\./i.test(clean)) return false;
  return clean.split(/\s+/).length <= 7;
}

export function parseFreeformNote(rawText) {
  const text = String(rawText || '').trim();
  if (!text) {
    return { name: '', phone: '', company: '', city: '', email: '', enquiry: '' };
  }

  let name = '';
  let phone = '';
  let company = '';
  let city = '';
  let email = '';
  const noteLines = [];

  // Extract inline email anywhere
  const emailMatch = text.match(EMAIL_RE);
  if (emailMatch) email = emailMatch[0].trim();

  // Split into lines; if single line with commas (3+ segments), treat segments as separate pieces
  let rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 1 && rawLines[0].includes(',')) {
    const commaParts = rawLines[0].split(',').map((p) => p.trim()).filter(Boolean);
    if (commaParts.length >= 2) {
      rawLines = commaParts;
    }
  }

  // Pass 1: Extract explicit labeled lines & phones
  const unlabeled = [];
  for (const line of rawLines) {
    const labelMatch = line.match(/^(name|contact|customer|client|phone|mobile|mob|number|no|tel|call|whatsapp|wa|company|firm|business|org|city|location|area|state|email|mail|note|notes|enquiry|inquiry|details|requirement|req)\s*[:\-]\s*(.+)$/i);
    if (labelMatch) {
      const key = labelMatch[1].toLowerCase();
      const val = labelMatch[2].trim();
      if (['name', 'contact', 'customer', 'client'].includes(key) && !name) name = val;
      else if (['phone', 'mobile', 'mob', 'number', 'no', 'tel', 'call', 'whatsapp', 'wa'].includes(key) && !phone) {
        phone = formatPhoneWithPlus91(val);
      } else if (['company', 'firm', 'business', 'org'].includes(key) && !company) company = val;
      else if (['city', 'location', 'area', 'state'].includes(key) && !city) city = val;
      else if (['email', 'mail'].includes(key) && !email) email = val;
      else noteLines.push(val);
      continue;
    }

    // Check for phone inside line
    let remaining = line;
    const foundPhone = extractPhoneFromString(remaining);
    if (foundPhone && !phone) {
      phone = foundPhone.formatted;
      remaining = remaining.replace(foundPhone.raw, '').replace(/^[\s,|/\-•:]+|[\s,|/\-•:]+$/g, '').trim();
    }

    // Remove inline email if it's the only thing on this line
    if (email && remaining.includes(email)) {
      remaining = remaining.replace(email, '').replace(/^[\s,|/\-•:]+|[\s,|/\-•:]+$/g, '').trim();
    }

    if (remaining) {
      unlabeled.push(remaining);
    }
  }

  // Pass 2: Classify unlabeled lines into city, company, name, and note body
  const stillUnlabeled = [];
  for (const seg of unlabeled) {
    if (!city && isCityLike(seg)) {
      city = seg;
    } else if (!company && isCompanyLike(seg) && isShortField(seg)) {
      company = seg;
    } else {
      stillUnlabeled.push(seg);
    }
  }

  // Pass 3: Positional classification for remaining short lines
  for (let i = 0; i < stillUnlabeled.length; i++) {
    const seg = stillUnlabeled[i];
    if (!name && isShortField(seg)) {
      name = seg;
    } else if (!company && stillUnlabeled.length >= 3 && i === 1 && isShortField(seg)) {
      company = seg;
    } else if (!city && !company && stillUnlabeled.length >= 3 && i === 2 && isShortField(seg)) {
      city = seg;
    } else if (!city && stillUnlabeled.length >= 4 && i === 2 && isShortField(seg)) {
      city = seg;
    } else {
      noteLines.push(seg);
    }
  }

  // If the user typed only a single sentence with no short name, use first few words cleanly
  if (!name && noteLines.length > 0 && noteLines[0].length <= 40) {
    name = noteLines[0];
  }

  return {
    name: name.trim(),
    phone: phone ? formatPhoneWithPlus91(phone) : '',
    company: company.trim(),
    city: city.trim(),
    email: email.trim(),
    enquiry: noteLines.join('\n').trim(),
  };
}

export function generateSecretToken(bytes = 18) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function formatIndiaMartDate(date) {
  // IndiaMART Pull API v2 expects DD-MMM-YYYY or DD-Mon-YYYYHH:MM:SS (IST)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  const mmm = months[ist.getUTCMonth()];
  const yyyy = ist.getUTCFullYear();
  const hh = String(ist.getUTCHours()).padStart(2, '0');
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  const ss = String(ist.getUTCSeconds()).padStart(2, '0');
  return `${dd}-${mmm}-${yyyy}${hh}:${mm}:${ss}`;
}

export function parseIndiaMartRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pick = (...keys) => {
    for (const k of keys) {
      const val = raw[k] ?? raw[k.toLowerCase()] ?? raw[k.toUpperCase()];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
    return '';
  };

  const name = pick('SENDER_NAME', 'SENDERNAME', 'name', 'customer_name') || 'IndiaMART Prospect';
  const phone = pick('SENDER_MOBILE', 'MOB', 'SENDER_MOBILE_ALT', 'mobile', 'phone', 'mobileno');
  const email = pick('SENDER_EMAIL', 'SENDEREMAIL', 'email');
  const company = pick('SENDER_COMPANY', 'GLUSR_USR_COMPANYNAME', 'company', 'company_name');
  const city = pick('SENDER_CITY', 'ENQ_CITY', 'city');
  const state = pick('SENDER_STATE', 'ENQ_STATE', 'state');
  const product = pick('QUERY_PRODUCT_NAME', 'PRODUCT_NAME', 'SUBJECT', 'product', 'subject');
  const message = pick('QUERY_MESSAGE', 'ENQ_MESSAGE', 'message', 'enquiry', 'details');
  const externalId = pick('UNIQUE_QUERY_ID', 'QUERY_ID', 'query_id', 'external_id', 'id');

  const detailsParts = [];
  if (product) detailsParts.push(`Product: ${product}`);
  if (message) detailsParts.push(message);
  const location = [city, state].filter(Boolean).join(', ');
  if (location) detailsParts.push(`Location: ${location}`);

  return {
    source: 'IndiaMART',
    external_id: externalId ? `IM-${externalId}` : '',
    name,
    phone,
    email,
    company,
    city: location,
    enquiry: detailsParts.join('\n') || 'IndiaMART enquiry received.',
    raw_summary: product || message || name,
  };
}

export function parseJustdialRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pick = (...keys) => {
    for (const k of keys) {
      const foundKey = Object.keys(raw).find((rk) => rk.toLowerCase() === k.toLowerCase());
      if (foundKey !== undefined && raw[foundKey] !== undefined && raw[foundKey] !== null && String(raw[foundKey]).trim() !== '') {
        return String(raw[foundKey]).trim();
      }
    }
    return '';
  };

  const name = pick('name', 'sendername', 'customer_name', 'customername', 'caller_name') || 'Justdial Prospect';
  const phone = pick('mobileno', 'phone', 'mobile', 'contact', 'number', 'caller_number');
  const email = pick('email', 'emailid', 'email_id');
  const company = pick('company', 'company_name', 'business');
  const area = pick('area', 'locality');
  const city = pick('city', 'location');
  const category = pick('category', 'searchtext', 'product', 'service', 'brancharea');
  const remarks = pick('message', 'enquiry', 'remarks', 'details', 'query', 'description', 'requirement');
  const leadId = pick('leadid', 'parentid', 'uniqueid', 'id', 'dncmobile_id');

  const detailsParts = [];
  if (category) detailsParts.push(`Category: ${category}`);
  if (remarks) detailsParts.push(remarks);
  const location = [area, city].filter(Boolean).join(', ');
  if (location) detailsParts.push(`Location: ${location}`);

  return {
    source: 'Justdial',
    external_id: leadId ? `JD-${leadId}` : '',
    name,
    phone,
    email,
    company,
    city: location,
    enquiry: detailsParts.join('\n') || 'Justdial enquiry received.',
    raw_summary: category || remarks || name,
  };
}

export function parseCsvText(csvText) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  const text = String(csvText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c !== '')) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

export const NOTE_COLORS = [
  { id: 'default', label: 'White', hex: '#FFFFFF', border: '#E0E2E6' },
  { id: 'sand', label: 'Warm Sand', hex: '#FFF8E1', border: '#F5E1A4' },
  { id: 'peach', label: 'Peach', hex: '#FCE8E6', border: '#F4C7C3' },
  { id: 'mint', label: 'Mint', hex: '#E6F4EA', border: '#B7DFC2' },
  { id: 'sky', label: 'Sky', hex: '#E8F0FE', border: '#C2D7FA' },
  { id: 'lavender', label: 'Lavender', hex: '#F3E8FD', border: '#D7B9F8' },
  { id: 'sage', label: 'Soft Gray', hex: '#F1F3F4', border: '#DADCE0' },
];

export const VALID_STATUSES = ['Open', 'Closed', 'Not Interested'];
export const VALID_SOURCES = ['Manual', 'Justdial', 'IndiaMART'];
