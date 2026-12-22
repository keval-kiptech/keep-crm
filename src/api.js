const TOKEN_KEY = 'keepleads_auth_token';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(path, {
    ...options,
    headers,
    body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  // Auth
  login: (email, password) => request('/api/auth/login', { method: 'POST', body: { email, password } }),
  me: () => request('/api/auth/me'),

  // Stats
  getStats: () => request('/api/stats'),

  // Users
  getUserDirectory: () => request('/api/users/directory'),
  getUsers: () => request('/api/users'),
  createUser: (payload) => request('/api/users', { method: 'POST', body: payload }),
  updateUser: (id, payload) => request(`/api/users/${id}`, { method: 'PUT', body: payload }),
  deleteUser: (id) => request(`/api/users/${id}`, { method: 'DELETE' }),

  // Tags
  getTags: () => request('/api/tags'),
  createTag: (payload) => request('/api/tags', { method: 'POST', body: payload }),
  updateTag: (id, payload) => request(`/api/tags/${id}`, { method: 'PUT', body: payload }),
  deleteTag: (id) => request(`/api/tags/${id}`, { method: 'DELETE' }),

  // Leads
  getLeads: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const str = qs.toString();
    return request(`/api/leads${str ? `?${str}` : ''}`);
  },
  getLead: (id) => request(`/api/leads/${id}`),
  createLead: (payload) => request('/api/leads', { method: 'POST', body: payload }),
  updateLead: (id, payload) => request(`/api/leads/${id}`, { method: 'PUT', body: payload }),
  quickUpdateLead: (id, payload) => request(`/api/leads/${id}/quick`, { method: 'PATCH', body: payload }),
  addLeadHistory: (id, payload) => request(`/api/leads/${id}/history`, { method: 'POST', body: payload }),
  addSubNote: (leadId, content) => request(`/api/leads/${leadId}/sub-notes`, { method: 'POST', body: { content } }),
  updateSubNote: (leadId, subNoteId, payload) =>
    request(`/api/leads/${leadId}/sub-notes/${subNoteId}`, { method: 'PUT', body: payload }),
  deleteSubNote: (leadId, subNoteId) =>
    request(`/api/leads/${leadId}/sub-notes/${subNoteId}`, { method: 'DELETE' }),
  deleteLead: (id) => request(`/api/leads/${id}`, { method: 'DELETE' }),

  // Reminders
  getReminders: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const str = qs.toString();
    return request(`/api/reminders${str ? `?${str}` : ''}`);
  },
  getReminderAlerts: () => request('/api/reminders/alerts'),
  createReminder: (payload) => request('/api/reminders', { method: 'POST', body: payload }),
  updateReminder: (id, payload) => request(`/api/reminders/${id}`, { method: 'PUT', body: payload }),
  deleteReminder: (id) => request(`/api/reminders/${id}`, { method: 'DELETE' }),

  // Integrations
  getIntegrations: () => request('/api/integrations'),
  updateIndiaMart: (payload) => request('/api/integrations/indiamart', { method: 'PUT', body: payload }),
  updateJustdial: (payload) => request('/api/integrations/justdial', { method: 'PUT', body: payload }),
  syncIndiaMart: (days = 3) => request('/api/integrations/indiamart/sync', { method: 'POST', body: { days } }),
  simulateIntegration: (source, duplicate = false) =>
    request(`/api/integrations/simulate/${source}`, { method: 'POST', body: { duplicate } }),
  importLeads: (payload) => request('/api/integrations/import', { method: 'POST', body: payload }),
};
