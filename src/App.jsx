import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Filter, X, ArrowUpDown, Pin, StickyNote } from 'lucide-react';
import { api, getToken, setToken } from './api';
import LoginPage from './components/LoginPage';
import TopBar from './components/TopBar';
import Sidebar from './components/Sidebar';
import StatusSummary from './components/StatusSummary';
import QuickLeadCreator from './components/QuickLeadCreator';
import LeadCard from './components/LeadCard';
import LeadModal from './components/LeadModal';
import NoteInfoModal from './components/NoteInfoModal';
import LabelsModal from './components/LabelsModal';
import RemindersView from './components/RemindersView';
import IntegrationsView from './components/IntegrationsView';
import UsersView from './components/UsersView';
import ConfirmDialog from './components/ConfirmDialog';
import ToastContainer from './components/ToastContainer';

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);

  // Navigation & layout
  const [activeView, setActiveView] = useState('leads'); // leads | reminders | integrations | users
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [viewMode, setViewMode] = useState('grid'); // grid | list

  // Data
  const [leads, setLeads] = useState([]);
  const [tags, setTags] = useState([]);
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState({
    open: 0,
    closed: 0,
    not_interested: 0,
    total: 0,
    by_source: { Manual: 0, Justdial: 0, IndiaMART: 0 },
    reminders_overdue: 0,
    reminders_today: 0,
    reminders_upcoming: 0,
  });
  const [alerts, setAlerts] = useState({ due_now: [], due_today: [], total_attention: 0 });
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [selectedTagIds, setSelectedTagIds] = useState([]);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');

  // Modals & notifications
  const [openLeadId, setOpenLeadId] = useState(null);
  const [infoLeadId, setInfoLeadId] = useState(null);
  const [labelsModalOpen, setLabelsModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const notifiedIdsRef = useRef(new Set());

  const addToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, toast.type === 'reminder' ? 7500 : 4200);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 220);
    return () => clearTimeout(timer);
  }, [search]);

  // Verify existing session token on mount
  useEffect(() => {
    async function checkAuth() {
      if (!getToken()) {
        setAuthChecking(false);
        return;
      }
      try {
        const res = await api.me();
        setUser(res.user);
      } catch {
        setToken('');
        setUser(null);
      } finally {
        setAuthChecking(false);
      }
    }
    checkAuth();
  }, []);

  const loadMetadata = useCallback(async () => {
    if (!user) return;
    try {
      const [statsRes, tagsRes, usersRes, alertsRes] = await Promise.all([
        api.getStats(),
        api.getTags(),
        api.getUserDirectory(),
        api.getReminderAlerts(),
      ]);
      setStats(statsRes);
      setTags(tagsRes.tags || []);
      setUsers(usersRes.users || []);
      setAlerts(alertsRes);
      return alertsRes;
    } catch (err) {
      if (err.status === 401) {
        setToken('');
        setUser(null);
      }
    }
    return null;
  }, [user]);

  const loadLeads = useCallback(async () => {
    if (!user) return;
    setLoadingLeads(true);
    try {
      const res = await api.getLeads({
        search: debouncedSearch,
        status: statusFilter,
        source: sourceFilter,
        tags: selectedTagIds.join(','),
        pinned: pinnedOnly ? '1' : '',
        assigned_to: assigneeFilter,
        sort: sortBy,
      });
      setLeads(res.leads || []);
    } catch (err) {
      addToast({ type: 'error', message: err.message });
    } finally {
      setLoadingLeads(false);
    }
  }, [user, debouncedSearch, statusFilter, sourceFilter, selectedTagIds, pinnedOnly, assigneeFilter, sortBy, addToast]);

  useEffect(() => {
    if (user) {
      loadMetadata();
    }
  }, [user, loadMetadata]);

  useEffect(() => {
    if (user) {
      loadLeads();
    }
  }, [user, loadLeads]);

  // Automatic reminder alerts polling (every 30s)
  useEffect(() => {
    if (!user) return;

    async function checkDueReminders() {
      try {
        const res = await api.getReminderAlerts();
        setAlerts(res);
        const dueNow = res.due_now || [];
        for (const r of dueNow) {
          if (notifiedIdsRef.current.has(r.id)) continue;
          notifiedIdsRef.current.add(r.id);

          addToast({
            type: 'reminder',
            title: r.is_overdue ? `Overdue Call: ${r.lead_name}` : `Call Reminder Due: ${r.lead_name}`,
            message: `${r.lead_code} — ${r.note}`,
            action: {
              label: 'Open lead',
              onClick: () => setOpenLeadId(r.lead_id),
            },
          });

          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              const notif = new Notification(
                `${r.is_overdue ? 'Overdue' : 'Follow-up Due'}: ${r.lead_name}`,
                { body: `${r.lead_code} • ${r.note}` }
              );
              notif.onclick = () => {
                window.focus();
                setOpenLeadId(r.lead_id);
              };
            } catch {
              // ignore browser notification errors
            }
          }
        }
      } catch {
        // silent poll failure
      }
    }

    const initialTimer = setTimeout(checkDueReminders, 1800);
    const interval = setInterval(checkDueReminders, 30000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [user, addToast]);

  async function handleRefreshAll() {
    setRefreshing(true);
    await Promise.all([loadMetadata(), loadLeads()]);
    setRefreshing(false);
  }

  async function handleRequestNotifPermission() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      addToast({ type: 'info', message: 'Browser notifications are not supported here.' });
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      addToast({ type: 'success', message: 'Desktop follow-up notifications enabled!' });
    } else {
      addToast({ type: 'info', message: 'Notifications blocked in browser settings; in-app alerts remain active.' });
    }
  }

  function handleLogout() {
    setToken('');
    setUser(null);
    setLeads([]);
    setActiveView('leads');
    notifiedIdsRef.current.clear();
  }

  async function handleTogglePin(lead) {
    try {
      const res = await api.quickUpdateLead(lead.id, { pinned: !lead.pinned });
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? res.lead : l)));
      await loadLeads();
    } catch (err) {
      addToast({ type: 'error', message: err.message });
    }
  }

  async function handleChangeColor(lead, color) {
    try {
      const res = await api.quickUpdateLead(lead.id, { color });
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? res.lead : l)));
    } catch (err) {
      addToast({ type: 'error', message: err.message });
    }
  }

  async function handleChangeStatus(lead, status) {
    try {
      const res = await api.quickUpdateLead(lead.id, { status });
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? res.lead : l)));
      loadMetadata();
      addToast({ type: 'success', message: `${lead.lead_code} marked as ${status}.` });
    } catch (err) {
      addToast({ type: 'error', message: err.message });
    }
  }

  async function handleWhatsAppClick(lead) {
    try {
      await api.addLeadHistory(lead.id, {
        action: 'WhatsApp Sent',
        details: `Opened WhatsApp chat with ${lead.phone}`,
      });
    } catch {
      // non-blocking
    }
  }

  async function handleAddSubNote(lead, content) {
    try {
      const res = await api.addSubNote(lead.id, content);
      setLeads((prev) =>
        prev.map((l) =>
          l.id === lead.id
            ? {
                ...l,
                sub_notes: [...(l.sub_notes || []), res.sub_note],
                sub_notes_count: (l.sub_notes_count || 0) + 1,
              }
            : l
        )
      );
      addToast({ type: 'success', message: `Sub-note added to ${lead.lead_code}.` });
    } catch (err) {
      addToast({ type: 'error', message: err.message });
    }
  }

  async function handleToggleSubNote(lead, subNote) {
    try {
      const res = await api.updateSubNote(lead.id, subNote.id, { completed: !subNote.completed });
      setLeads((prev) =>
        prev.map((l) =>
          l.id === lead.id
            ? {
                ...l,
                sub_notes: (l.sub_notes || []).map((sn) =>
                  sn.id === subNote.id ? res.sub_note : sn
                ),
              }
            : l
        )
      );
    } catch (err) {
      addToast({ type: 'error', message: err.message });
    }
  }

  async function handleCompleteReminderQuick(reminderId) {
    try {
      await api.updateReminder(reminderId, { status: 'Completed' });
      addToast({ type: 'success', message: 'Reminder marked completed.' });
      await Promise.all([loadMetadata(), loadLeads()]);
    } catch (err) {
      addToast({ type: 'error', message: err.message });
    }
  }

  async function handleDeleteConfirmed() {
    if (!deleteTarget) return;
    try {
      await api.deleteLead(deleteTarget.id);
      addToast({ type: 'success', message: `Deleted lead ${deleteTarget.lead_code}.` });
      if (openLeadId === deleteTarget.id) setOpenLeadId(null);
      setDeleteTarget(null);
      await Promise.all([loadMetadata(), loadLeads()]);
    } catch (err) {
      addToast({ type: 'error', message: err.message });
      setDeleteTarget(null);
    }
  }

  function toggleFilterTag(tagId) {
    setActiveView('leads');
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  }

  function clearFilters() {
    setStatusFilter('');
    setSourceFilter('');
    setSelectedTagIds([]);
    setPinnedOnly(false);
    setAssigneeFilter('');
    setSearch('');
  }

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FBBC04] flex items-center justify-center shadow-sm animate-pulse">
            <StickyNote className="w-6 h-6 text-[#202124]" />
          </div>
          <p className="text-sm font-medium text-[#5F6368]">Loading KeepLeads...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginPage onLogin={(loggedInUser) => setUser(loggedInUser)} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const isAdmin = user.role === 'admin';
  const pinnedLeads = leads.filter((l) => l.pinned);
  const otherLeads = leads.filter((l) => !l.pinned);
  const hasFilters = Boolean(
    statusFilter || sourceFilter || selectedTagIds.length > 0 || pinnedOnly || assigneeFilter || search
  );

  function handleSearchChange(val) {
    setSearch(val);
    if (activeView !== 'leads' && val.trim()) {
      setActiveView('leads');
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col">
      <TopBar
        user={user}
        onToggleSidebar={() => {
          if (window.innerWidth < 768) setMobileMenuOpen((v) => !v);
          else setSidebarOpen((v) => !v);
        }}
        search={search}
        onSearchChange={handleSearchChange}
        viewMode={viewMode}
        onToggleViewMode={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
        onRefresh={handleRefreshAll}
        refreshing={refreshing}
        alerts={alerts}
        onOpenLeadById={(id) => setOpenLeadId(id)}
        onCompleteReminder={handleCompleteReminderQuick}
        onOpenRemindersView={() => setActiveView('reminders')}
        notifPermission={notifPermission}
        onRequestNotifPermission={handleRequestNotifPermission}
        onLogout={handleLogout}
      />

      <div className="flex flex-1 min-h-0">
        <Sidebar
          open={sidebarOpen}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          activeView={activeView}
          onSelectView={(v) => setActiveView(v)}
          tags={tags}
          selectedTagIds={selectedTagIds}
          onSelectSingleTag={(id) => setSelectedTagIds(id ? [id] : [])}
          pinnedOnly={pinnedOnly}
          onTogglePinnedOnly={(val) => setPinnedOnly(val)}
          onOpenLabelsModal={() => setLabelsModalOpen(true)}
          stats={stats}
          user={user}
        />

        <main className="flex-1 min-w-0 px-3.5 sm:px-6 py-5 sm:py-6">
          {activeView === 'leads' && (
            <div className="max-w-7xl mx-auto">
              {/* Requirement #8: Homepage Open / Closed / Not Interested total counts */}
              <StatusSummary
                stats={stats}
                activeStatus={statusFilter}
                onSelectStatus={(s) => setStatusFilter(s)}
                onOpenReminders={() => setActiveView('reminders')}
              />

              {/* Google Keep-style Quick Lead Creator */}
              <QuickLeadCreator
                tags={tags}
                users={users}
                currentUser={user}
                onCreated={() => {
                  loadLeads();
                  loadMetadata();
                }}
                onTagCreated={(tag) => setTags((prev) => [...prev, { ...tag, lead_count: 0 }])}
                onToast={addToast}
              />

              {/* Filter & Sort Toolbar */}
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#5F6368] mr-1">
                    <Filter className="w-3.5 h-3.5" /> Filter
                  </span>

                  {/* Source pills */}
                  {['', 'Manual', 'IndiaMART', 'Justdial'].map((src) => {
                    const active = sourceFilter === src;
                    const label = src || 'All Sources';
                    return (
                      <button
                        key={label}
                        onClick={() => setSourceFilter(active && src ? '' : src)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                          active
                            ? 'bg-[#202124] text-white border-[#202124]'
                            : 'bg-white text-[#3C4043] border-[#DADCE0] hover:bg-[#F1F3F4]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}

                  {/* Selected tag filter chips */}
                  {selectedTagIds.map((tid) => {
                    const tag = tags.find((t) => t.id === tid);
                    if (!tag) return null;
                    return (
                      <button
                        key={tid}
                        onClick={() => toggleFilterTag(tid)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEEFC3] border border-[#F2DC96] text-xs font-semibold text-[#5F4300] cursor-pointer"
                      >
                        {tag.name}
                        <X className="w-3 h-3" />
                      </button>
                    );
                  })}

                  {isAdmin && (
                    <select
                      value={assigneeFilter}
                      onChange={(e) => setAssigneeFilter(e.target.value)}
                      className="px-2.5 py-1 rounded-full bg-white border border-[#DADCE0] text-xs font-semibold text-[#3C4043] focus:outline-none cursor-pointer"
                    >
                      <option value="">All Owners</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {hasFilters && (
                    <button
                      onClick={clearFilters}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold text-[#C5221F] hover:bg-[#FCE8E6] cursor-pointer transition"
                    >
                      <X className="w-3 h-3" /> Clear
                    </button>
                  )}
                </div>

                {/* Sort dropdown */}
                <div className="inline-flex items-center gap-1.5 bg-white border border-[#DADCE0] rounded-full px-3 py-1">
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#5F6368]" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-[#3C4043] focus:outline-none cursor-pointer"
                  >
                    <option value="newest">Newest first</option>
                    <option value="updated">Recently updated</option>
                    <option value="followup">Next follow-up</option>
                    <option value="name">Customer name (A–Z)</option>
                  </select>
                </div>
              </div>

              {/* Leads Masonry / List */}
              {loadingLeads ? (
                <div className="py-16 text-center text-sm text-[#5F6368]">Loading leads...</div>
              ) : leads.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-[#DADCE0] p-12 text-center max-w-lg mx-auto my-8">
                  <div className="w-12 h-12 rounded-2xl bg-[#FEEFC3] flex items-center justify-center mx-auto mb-3">
                    <StickyNote className="w-6 h-6 text-[#8C6500]" />
                  </div>
                  <h3 className="font-display font-bold text-base text-[#202124]">
                    {hasFilters ? 'No matching leads found' : 'No leads saved yet'}
                  </h3>
                  <p className="mt-1 text-xs text-[#5F6368]">
                    {hasFilters
                      ? 'Try clearing your search or status/tag filters.'
                      : 'Click "Take a lead note..." above to create your first lead with a unique Lead ID.'}
                  </p>
                  {hasFilters && (
                    <button
                      onClick={clearFilters}
                      className="mt-4 px-4 py-2 rounded-xl bg-[#202124] text-white text-xs font-semibold cursor-pointer"
                    >
                      Clear all filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  {pinnedLeads.length > 0 && (
                    <section>
                      <h2 className="mb-3 px-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5F6368]">
                        <Pin className="w-3.5 h-3.5" /> Pinned ({pinnedLeads.length})
                      </h2>
                      <div
                        className={
                          viewMode === 'list'
                            ? 'max-w-3xl mx-auto flex flex-col gap-3'
                            : 'columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4'
                        }
                      >
                        {pinnedLeads.map((lead) => (
                          <LeadCard
                            key={lead.id}
                            lead={lead}
                            viewMode={viewMode}
                            isAdmin={isAdmin}
                            onOpen={(l) => setOpenLeadId(l.id)}
                            onOpenInfo={(l) => setInfoLeadId(l.id)}
                            onTogglePin={handleTogglePin}
                            onChangeColor={handleChangeColor}
                            onChangeStatus={handleChangeStatus}
                            onDelete={(l) => setDeleteTarget(l)}
                            onTagClick={toggleFilterTag}
                            onWhatsAppClick={handleWhatsAppClick}
                            onAddSubNote={handleAddSubNote}
                            onToggleSubNote={handleToggleSubNote}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {otherLeads.length > 0 && (
                    <section>
                      {pinnedLeads.length > 0 && (
                        <h2 className="mb-3 px-1 text-[11px] font-bold uppercase tracking-wider text-[#5F6368]">
                          Others ({otherLeads.length})
                        </h2>
                      )}
                      <div
                        className={
                          viewMode === 'list'
                            ? 'max-w-3xl mx-auto flex flex-col gap-3'
                            : 'columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4'
                        }
                      >
                        {otherLeads.map((lead) => (
                          <LeadCard
                            key={lead.id}
                            lead={lead}
                            viewMode={viewMode}
                            isAdmin={isAdmin}
                            onOpen={(l) => setOpenLeadId(l.id)}
                            onOpenInfo={(l) => setInfoLeadId(l.id)}
                            onTogglePin={handleTogglePin}
                            onChangeColor={handleChangeColor}
                            onChangeStatus={handleChangeStatus}
                            onDelete={(l) => setDeleteTarget(l)}
                            onTagClick={toggleFilterTag}
                            onWhatsAppClick={handleWhatsAppClick}
                            onAddSubNote={handleAddSubNote}
                            onToggleSubNote={handleToggleSubNote}
                          />
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </div>
          )}

          {activeView === 'reminders' && (
            <RemindersView
              currentUser={user}
              users={users}
              onOpenLeadById={(id) => setOpenLeadId(id)}
              onDataChanged={handleRefreshAll}
              notifPermission={notifPermission}
              onRequestNotifPermission={handleRequestNotifPermission}
              onToast={addToast}
            />
          )}

          {activeView === 'integrations' && (
            <IntegrationsView
              currentUser={user}
              onDataChanged={handleRefreshAll}
              onToast={addToast}
            />
          )}

          {activeView === 'users' && isAdmin && (
            <UsersView
              currentUser={user}
              onUsersChanged={handleRefreshAll}
              onToast={addToast}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {openLeadId && (
        <LeadModal
          leadId={openLeadId}
          tags={tags}
          users={users}
          currentUser={user}
          onClose={() => setOpenLeadId(null)}
          onOpenInfo={(lead) => setInfoLeadId(lead.id)}
          onLeadUpdated={() => {
            loadLeads();
            loadMetadata();
          }}
          onLeadDeleted={(lead) => setDeleteTarget(lead)}
          onTagCreated={(tag) => setTags((prev) => [...prev, { ...tag, lead_count: 0 }])}
          onRemindersChanged={() => {
            loadMetadata();
            loadLeads();
          }}
          onToast={addToast}
        />
      )}

      {infoLeadId && (
        <NoteInfoModal
          leadId={infoLeadId}
          onClose={() => setInfoLeadId(null)}
          onOpenFullNote={(id) => {
            setInfoLeadId(null);
            setOpenLeadId(id);
          }}
          onLeadUpdated={() => {
            loadLeads();
            loadMetadata();
          }}
          onToast={addToast}
        />
      )}

      <LabelsModal
        open={labelsModalOpen}
        tags={tags}
        isAdmin={isAdmin}
        onClose={() => setLabelsModalOpen(false)}
        onChanged={() => {
          loadMetadata();
          loadLeads();
        }}
        onToast={addToast}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete lead ${deleteTarget?.lead_code}?`}
        message={`This will permanently remove "${deleteTarget?.name}" along with its reminders and follow-up history. This action is restricted to Admin users.`}
        confirmLabel="Delete Lead"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirmed}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
