import React from 'react';
import {
  Lightbulb,
  Bell,
  Tag,
  Pencil,
  PlugZap,
  Users,
  Pin,
} from 'lucide-react';

export default function Sidebar({
  open,
  mobileOpen,
  onCloseMobile,
  activeView,
  onSelectView,
  tags,
  selectedTagIds,
  onSelectSingleTag,
  pinnedOnly,
  onTogglePinnedOnly,
  onOpenLabelsModal,
  stats,
  user,
}) {
  const isAdmin = user.role === 'admin';
  const attention = (stats?.reminders_overdue || 0) + (stats?.reminders_today || 0);

  function navItemClass(active) {
    return `w-full flex items-center gap-3 px-4 py-2.5 rounded-r-full text-[13.5px] font-medium transition-colors cursor-pointer ${
      active
        ? 'bg-[#FEEFC3] text-[#202124] font-semibold'
        : 'text-[#3C4043] hover:bg-[#F1F3F4]'
    }`;
  }

  const content = (
    <nav className="flex flex-col h-full py-3 pr-2 select-none overflow-y-auto">
      <button
        onClick={() => {
          onSelectView('leads');
          onTogglePinnedOnly(false);
          onSelectSingleTag(null);
          onCloseMobile();
        }}
        className={navItemClass(activeView === 'leads' && !pinnedOnly && selectedTagIds.length === 0)}
      >
        <Lightbulb className="w-[18px] h-[18px] shrink-0" />
        <span className="truncate flex-1 text-left">All Leads</span>
        <span className="text-[11px] font-semibold text-[#5F6368]">{stats?.total ?? 0}</span>
      </button>

      <button
        onClick={() => {
          onSelectView('leads');
          onTogglePinnedOnly(true);
          onSelectSingleTag(null);
          onCloseMobile();
        }}
        className={navItemClass(activeView === 'leads' && pinnedOnly)}
      >
        <Pin className="w-[18px] h-[18px] shrink-0" />
        <span className="truncate flex-1 text-left">Pinned</span>
      </button>

      <button
        onClick={() => {
          onSelectView('reminders');
          onCloseMobile();
        }}
        className={navItemClass(activeView === 'reminders')}
      >
        <Bell className="w-[18px] h-[18px] shrink-0" />
        <span className="truncate flex-1 text-left">Reminders</span>
        {attention > 0 && (
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#D93025] text-white leading-none">
            {attention}
          </span>
        )}
      </button>

      {/* Labels section */}
      <div className="mt-4 mb-1 px-4 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#5F6368]">Labels</span>
        <button
          onClick={() => {
            onOpenLabelsModal();
            onCloseMobile();
          }}
          className="p-1 rounded-md text-[#5F6368] hover:bg-[#E8EAED] hover:text-[#202124] cursor-pointer"
          title="Edit labels"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </div>

      {tags.length === 0 ? (
        <p className="px-4 py-2 text-xs text-[#80868B]">No labels yet</p>
      ) : (
        tags.map((tag) => {
          const isSelected = activeView === 'leads' && selectedTagIds.length === 1 && selectedTagIds[0] === tag.id;
          return (
            <button
              key={tag.id}
              onClick={() => {
                onSelectView('leads');
                onTogglePinnedOnly(false);
                onSelectSingleTag(isSelected ? null : tag.id);
                onCloseMobile();
              }}
              className={navItemClass(isSelected)}
            >
              <Tag className="w-[16px] h-[16px] shrink-0" style={{ color: tag.color }} />
              <span className="truncate flex-1 text-left">{tag.name}</span>
              <span className="text-[11px] text-[#5F6368]">{tag.lead_count}</span>
            </button>
          );
        })
      )}

      <button
        onClick={() => {
          onOpenLabelsModal();
          onCloseMobile();
        }}
        className={navItemClass(false)}
      >
        <Pencil className="w-[16px] h-[16px] shrink-0 text-[#5F6368]" />
        <span className="truncate text-left">Edit labels</span>
      </button>

      {/* Integrations & Admin */}
      <div className="mt-4 pt-3 border-t border-[#ECEEF0]">
        <div className="mb-1 px-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#5F6368]">CRM Tools</span>
        </div>
        <button
          onClick={() => {
            onSelectView('integrations');
            onCloseMobile();
          }}
          className={navItemClass(activeView === 'integrations')}
        >
          <PlugZap className="w-[18px] h-[18px] shrink-0" />
          <span className="truncate text-left">Integrations</span>
        </button>

        {isAdmin && (
          <button
            onClick={() => {
              onSelectView('users');
              onCloseMobile();
            }}
            className={navItemClass(activeView === 'users')}
          >
            <Users className="w-[18px] h-[18px] shrink-0" />
            <span className="truncate text-left">Users</span>
          </button>
        )}
      </div>

      {/* Permission indicator footer */}
      <div className="mt-auto pt-6 px-4 pb-2">
        <div className="rounded-xl bg-[#F1F3F4] p-3 text-[11px] text-[#5F6368]">
          <p className="font-semibold text-[#202124]">
            {isAdmin ? 'Admin Permissions' : 'Standard User'}
          </p>
          <p className="mt-0.5 leading-snug">
            {isAdmin
              ? 'Full access: create, edit, delete leads, view all reminders & manage users.'
              : 'Create, view & edit leads. Deleting leads is restricted to Admin.'}
          </p>
        </div>
      </div>
    </nav>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:block shrink-0 bg-[#F8F9FA] transition-all duration-200 overflow-hidden sticky top-16 h-[calc(100vh-4rem)] ${
          open ? 'w-60' : 'w-0'
        }`}
      >
        <div className="w-60 h-full">{content}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/30" onClick={onCloseMobile} />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full bg-white shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
