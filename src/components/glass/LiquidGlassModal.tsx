import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { LiquidGlassIconButton } from './LiquidGlassIconButton';

interface LiquidGlassModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  maxWidthClass?: string;
  zIndexClass?: string;
  children: React.ReactNode;
}

export const LiquidGlassModal: React.FC<LiquidGlassModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  headerRight,
  maxWidthClass = 'max-w-md',
  zIndexClass = 'z-50',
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
          className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-black/40 backdrop-blur-sm p-4`}
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={
              prefersReduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }
            }
            className={`w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto rounded-3xl liquid-glass-elevated p-6`}
          >
            {(title || headerRight) && (
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  {title && <h2 className="text-base sm:text-lg font-semibold">{title}</h2>}
                  {subtitle && (
                    <p className="mt-0.5 text-xs text-[#5A645E] dark:text-[#98A29D]">{subtitle}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {headerRight}
                  <LiquidGlassIconButton
                    variant="ghost"
                    size="sm"
                    onClick={onClose}
                    aria-label="Close modal"
                  >
                    <X size={18} />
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
