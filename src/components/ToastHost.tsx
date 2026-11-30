import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export const ToastHost: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  const prefersReduced = useReducedMotion();

  return (
    <div
      className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={prefersReduced ? false : { opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -8, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl liquid-glass-floating px-4 py-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {toast.tone === 'success' && (
                <CheckCircle2 size={18} className="shrink-0 text-[#16A34A] dark:text-[#34D399]" />
              )}
              {toast.tone === 'error' && (
                <AlertCircle size={18} className="shrink-0 text-red-600 dark:text-red-400" />
              )}
              {toast.tone === 'info' && (
                <Info size={18} className="shrink-0 text-[#5A645E] dark:text-[#98A29D]" />
              )}
              <p className="text-sm font-medium text-[#111413] dark:text-[#F4F6F5] truncate">
                {toast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-xl text-[#5A645E] dark:text-[#98A29D] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
