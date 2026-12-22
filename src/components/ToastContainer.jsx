import React from 'react';
import { CheckCircle2, AlertCircle, BellRing, Info, X } from 'lucide-react';

export default function ToastContainer({ toasts, onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((t) => {
        const styles = {
          success: 'bg-[#202124] text-white border-[#3C4043]',
          error: 'bg-[#C5221F] text-white border-[#A50E0E]',
          reminder: 'bg-[#FEF7E0] text-[#5F4300] border-[#F6D565] shadow-lg',
          info: 'bg-[#202124] text-white border-[#3C4043]',
        };
        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'error'
            ? AlertCircle
            : t.type === 'reminder'
            ? BellRing
            : Info;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto animate-slide-up flex items-start gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm ${
              styles[t.type] || styles.info
            }`}
          >
            <Icon className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              {t.title && <p className="font-semibold text-[13px] leading-snug">{t.title}</p>}
              <p className="text-[13px] leading-snug opacity-95 break-words">{t.message}</p>
              {t.action && (
                <button
                  onClick={() => {
                    t.action.onClick();
                    onDismiss(t.id);
                  }}
                  className="mt-1.5 text-xs font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer"
                >
                  {t.action.label}
                </button>
              )}
            </div>
            <button
              onClick={() => onDismiss(t.id)}
              className="p-0.5 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
