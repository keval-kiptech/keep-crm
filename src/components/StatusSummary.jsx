import React from 'react';
import { FolderOpen, CheckCircle2, XCircle, Layers, BellRing } from 'lucide-react';

export default function StatusSummary({ stats, activeStatus, onSelectStatus, onOpenReminders }) {
  const cards = [
    {
      key: 'Open',
      label: 'Open Leads',
      count: stats?.open ?? 0,
      icon: FolderOpen,
      ring: 'ring-[#1A73E8] border-[#1A73E8] bg-[#E8F0FE]/60',
      idle: 'bg-white border-[#E0E2E6] hover:border-[#C2D7FA]',
      iconBg: 'bg-[#E8F0FE] text-[#1967D2]',
      valueColor: 'text-[#1967D2]',
    },
    {
      key: 'Closed',
      label: 'Closed Leads',
      count: stats?.closed ?? 0,
      icon: CheckCircle2,
      ring: 'ring-[#188038] border-[#188038] bg-[#E6F4EA]/60',
      idle: 'bg-white border-[#E0E2E6] hover:border-[#B9DFC4]',
      iconBg: 'bg-[#E6F4EA] text-[#137333]',
      valueColor: 'text-[#137333]',
    },
    {
      key: 'Not Interested',
      label: 'Not Interested',
      count: stats?.not_interested ?? 0,
      icon: XCircle,
      ring: 'ring-[#D93025] border-[#D93025] bg-[#FCE8E6]/60',
      idle: 'bg-white border-[#E0E2E6] hover:border-[#F4C7C3]',
      iconBg: 'bg-[#FCE8E6] text-[#C5221F]',
      valueColor: 'text-[#C5221F]',
    },
  ];

  const todayCount = (stats?.reminders_overdue || 0) + (stats?.reminders_today || 0);

  return (
    <section className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3 mb-5">
      {cards.map((c) => {
        const Icon = c.icon;
        const selected = activeStatus === c.key;
        return (
          <button
            key={c.key}
            onClick={() => onSelectStatus(selected ? '' : c.key)}
            className={`text-left rounded-2xl border px-3 py-3 sm:px-4 sm:py-3.5 transition-all cursor-pointer flex items-center justify-between gap-2 ${
              selected ? `${c.ring} ring-1 shadow-xs` : c.idle
            }`}
          >
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide text-[#5F6368] truncate">
                {c.label}
              </p>
              <p className={`mt-1 font-display text-2xl font-extrabold leading-none ${c.valueColor}`}>
                {c.count}
              </p>
            </div>
            <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${c.iconBg}`}>
              <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </button>
        );
      })}

      {/* Total Leads card */}
      <button
        onClick={() => onSelectStatus('')}
        className={`text-left rounded-2xl border px-3 py-3 sm:px-4 sm:py-3.5 transition-all cursor-pointer flex items-center justify-between gap-2 ${
          activeStatus === ''
            ? 'border-[#F2C744] bg-[#FFF8E1] ring-1 ring-[#FBBC04]/70'
            : 'bg-white border-[#E0E2E6] hover:border-[#DADCE0]'
        }`}
      >
        <div className="min-w-0">
          <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide text-[#5F6368] truncate">
            Total Leads
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold leading-none text-[#202124]">
            {stats?.total ?? 0}
          </p>
        </div>
        <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#FEEFC3] text-[#8C6500] flex items-center justify-center shrink-0">
          <Layers className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
      </button>

      {/* Today's Pending Calls card */}
      <button
        onClick={onOpenReminders}
        className="col-span-2 lg:col-span-1 text-left rounded-2xl border border-[#E0E2E6] bg-white hover:border-[#F6D565] hover:bg-[#FFFDF5] px-3 py-3 sm:px-4 sm:py-3.5 transition-all cursor-pointer flex items-center justify-between gap-2"
      >
        <div className="min-w-0">
          <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide text-[#5F6368] truncate">
            Due Today / Overdue
          </p>
          <div className="mt-1 flex items-baseline gap-2">
            <p className={`font-display text-2xl font-extrabold leading-none ${todayCount > 0 ? 'text-[#E37400]' : 'text-[#202124]'}`}>
              {todayCount}
            </p>
            {(stats?.reminders_overdue || 0) > 0 && (
              <span className="text-[10px] font-bold text-[#C5221F] bg-[#FCE8E6] px-1.5 py-0.5 rounded-full">
                {stats.reminders_overdue} late
              </span>
            )}
          </div>
        </div>
        <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${todayCount > 0 ? 'bg-[#FEF7E0] text-[#E37400]' : 'bg-[#F1F3F4] text-[#5F6368]'}`}>
          <BellRing className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
      </button>
    </section>
  );
}
