import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { LiquidGlassButton, LiquidGlassModal } from './glass';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}) => {
  return (
    <LiquidGlassModal open={open} onClose={onCancel} zIndexClass="z-50">
      <div className="flex items-center gap-3 mb-3">
        {destructive && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-500/12 text-red-600 dark:text-red-400">
            <AlertTriangle size={20} />
          </div>
        )}
        <h3 className="text-base font-semibold text-[#111413] dark:text-[#F4F6F5]">{title}</h3>
      </div>

      <p className="text-sm leading-relaxed text-[#5A645E] dark:text-[#98A29D]">{description}</p>

      <div className="mt-6 flex items-center justify-end gap-3">
        <LiquidGlassButton variant="glass" onClick={onCancel}>
          {cancelLabel}
        </LiquidGlassButton>
        <LiquidGlassButton variant={destructive ? 'danger' : 'primary'} onClick={onConfirm}>
          {confirmLabel}
        </LiquidGlassButton>
      </div>
    </LiquidGlassModal>
  );
};
