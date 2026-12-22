import React, { useState, useEffect, useCallback } from 'react';
import { UserPlus, ShieldCheck, User as UserIcon, Trash2, Pencil, X, Check } from 'lucide-react';
import { api } from '../api';
import { USER_AVATAR_COLORS, getInitials } from '../utils';
import ConfirmDialog from './ConfirmDialog';

export default function UsersView({ currentUser, onUsersChanged, onToast }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'user',
    avatar_color: USER_AVATAR_COLORS[0],
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getUsers();
      setUsers(res.users || []);
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    load();
  }, [load]);

  function openAdd() {
    setEditingUser(null);
    setForm({
      name: '',
      email: '',
      password: '',
      role: 'user',
      avatar_color: USER_AVATAR_COLORS[Math.floor(Math.random() * USER_AVATAR_COLORS.length)],
    });
    setShowAdd(true);
  }

  function openEdit(u) {
    setShowAdd(false);
    setEditingUser(u);
    setForm({
      name: u.name,
      email: u.email,
      password: '',
      role: u.role,
      active: u.active,
      avatar_color: u.avatar_color,
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    try {
      if (editingUser) {
        const payload = {
          name: form.name.trim(),
          email: form.email.trim(),
          role: form.role,
          active: form.active,
          avatar_color: form.avatar_color,
        };
        if (form.password.trim()) payload.password = form.password;
        await api.updateUser(editingUser.id, payload);
        onToast({ type: 'success', message: `Updated user ${form.name}.` });
        setEditingUser(null);
      } else {
        await api.createUser(form);
        onToast({ type: 'success', message: `Created user ${form.name}.` });
        setShowAdd(false);
      }
      await load();
      onUsersChanged();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  async function handleDeleteConfirmed() {
    if (!deleteTarget) return;
    try {
      await api.deleteUser(deleteTarget.id);
      onToast({ type: 'success', message: `Removed user ${deleteTarget.name}.` });
      setDeleteTarget(null);
      await load();
      onUsersChanged();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
      setDeleteTarget(null);
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#202124]">Users &amp; Permissions</h1>
          <p className="text-sm text-[#5F6368] mt-0.5">
            Admins have full access including lead deletion &amp; user management. Standard users can create, view &amp; edit leads only.
          </p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-semibold cursor-pointer transition"
        >
          <UserPlus className="w-4 h-4" />
          Add User
        </button>
      </div>

      {/* Add / Edit Inline Panel */}
      {(showAdd || editingUser) && (
        <form
          onSubmit={handleSave}
          className="bg-white rounded-3xl border border-[#DADCE0] shadow-sm p-5 space-y-4 animate-modal-in"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-[#202124]">
              {editingUser ? `Edit User: ${editingUser.name}` : 'Create Team Member'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowAdd(false);
                setEditingUser(null);
              }}
              className="p-1.5 rounded-full hover:bg-[#F1F3F4] cursor-pointer"
            >
              <X className="w-4 h-4 text-[#5F6368]" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] text-sm focus:outline-none focus:border-[#1A73E8]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] text-sm focus:outline-none focus:border-[#1A73E8]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">
                {editingUser ? 'New Password (optional)' : 'Password (min 6 chars) *'}
              </label>
              <input
                type="password"
                required={!editingUser}
                minLength={6}
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] text-sm focus:outline-none focus:border-[#1A73E8]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#5F6368] mb-1">Role &amp; Permissions</label>
              <select
                value={form.role}
                onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#DADCE0] text-sm font-semibold bg-white focus:outline-none"
              >
                <option value="user">User (Create / View / Edit — No Delete)</option>
                <option value="admin">Admin (Full Access + Delete + Users)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-[#5F6368]">Avatar color:</span>
              {USER_AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, avatar_color: c }))}
                  className={`w-6 h-6 rounded-full cursor-pointer flex items-center justify-center ${
                    form.avatar_color === c ? 'ring-2 ring-offset-1 ring-[#202124]' : ''
                  }`}
                  style={{ backgroundColor: c }}
                >
                  {form.avatar_color === c && <Check className="w-3 h-3 text-white" />}
                </button>
              ))}
              {editingUser && (
                <label className="ml-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#202124] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.active)}
                    onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                    className="rounded"
                  />
                  Active account
                </label>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAdd(false);
                  setEditingUser(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5F6368] hover:bg-[#F1F3F4] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#202124] text-white text-xs font-semibold cursor-pointer"
              >
                {editingUser ? 'Save Changes' : 'Create User'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Users Grid */}
      {loading ? (
        <div className="py-12 text-center text-sm text-[#5F6368]">Loading team members...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {users.map((u) => (
            <div
              key={u.id}
              className={`bg-white rounded-2xl border p-5 flex flex-col gap-4 ${
                u.active ? 'border-[#E0E2E6]' : 'border-[#F4C7C3] bg-[#FFF9F9] opacity-80'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-11 h-11 rounded-full text-white text-sm font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: u.avatar_color }}
                  >
                    {getInitials(u.name)}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-[15px] text-[#202124] truncate">{u.name}</h3>
                    <p className="text-xs text-[#5F6368] truncate">{u.email}</p>
                  </div>
                </div>
                {u.role === 'admin' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#E8F0FE] text-[#1967D2] shrink-0">
                    <ShieldCheck className="w-3 h-3" /> Admin
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#E6F4EA] text-[#137333] shrink-0">
                    <UserIcon className="w-3 h-3" /> User
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center bg-[#F8F9FA] rounded-xl p-2.5 text-xs">
                <div>
                  <p className="font-bold text-[#202124]">{u.assigned_leads_count}</p>
                  <p className="text-[10.5px] text-[#5F6368]">Assigned</p>
                </div>
                <div>
                  <p className="font-bold text-[#202124]">{u.created_leads_count}</p>
                  <p className="text-[10.5px] text-[#5F6368]">Created</p>
                </div>
                <div>
                  <p className="font-bold text-[#E37400]">{u.pending_reminders_count}</p>
                  <p className="text-[10.5px] text-[#5F6368]">Reminders</p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-[#F1F3F4]">
                <span className={`text-[11px] font-semibold ${u.active ? 'text-[#137333]' : 'text-[#C5221F]'}`}>
                  {u.active ? 'Active' : 'Inactive'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEdit(u)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-[#F1F3F4] text-xs font-semibold text-[#3C4043] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                  {u.id !== currentUser.id && (
                    <button
                      onClick={() => setDeleteTarget(u)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-[#FCE8E6] text-xs font-semibold text-[#C5221F] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete user "${deleteTarget?.name}"?`}
        message="This removes the account permanently. Leads previously created or assigned to this user will be preserved."
        confirmLabel="Delete User"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirmed}
      />
    </div>
  );
}
