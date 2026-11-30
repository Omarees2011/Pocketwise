import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { LiquidGlassIconButton } from './LiquidGlassIconButton';

interface LiquidGlassSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  maxWidthClass?: string;
  zIndexClass?: string;
  children: React.ReactNode;
}

export const LiquidGlassSheet: React.FC<LiquidGlassSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  headerRight,
  maxWidthClass = 'max-w-lg',
  zIndexClass = 'z-40',
  children,
}) => {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm sm:p-4`}
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 24, scale: 0.98 }}
            transition={
              prefersReduced ? { duration: 0 } : { type: 'spring', stiffness: 390, damping: 32 }
            }
            className={`w-full ${maxWidthClass} max-h-[92vh] overflow-y-auto rounded-t-[30px] sm:rounded-3xl liquid-glass-elevated p-6 pb-[calc(env(safe-area-inset-bottom,0px)+24px)]`}
          >
            <div className="sm:hidden w-10 h-1.5 rounded-full bg-black/15 dark:bg-white/20 mx-auto mb-4" />
            {(title || headerRight) && (
              <div className="flex items-start justify-between gap-4 mb-4">
                <div className="min-w-0">
                  {title && <h2 className="text-lg font-semibold truncate">{title}</h2>}
                  {subtitle && (
                    <p className="mt-0.5 text-xs text-[#5A645E] dark:text-[#98A29D]">{subtitle}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {headerRight}
                  <LiquidGlassIconButton
                    variant="ghost"
                    onClick={onClose}
                    aria-label="Close sheet"
                  >
                    <X size={20} />
                  </LiquidGlassIconButton>
                </div>
              </div>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
