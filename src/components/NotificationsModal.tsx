import React from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { usePocketwise } from '../context/PocketwiseContext';
import { LiquidGlassButton, LiquidGlassSheet } from './glass';

interface NotificationsModalProps {
  open: boolean;
  onClose: () => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({ open, onClose }) => {
  const { state, markAllNotificationsRead, markNotificationRead } = usePocketwise();

  return (
    <LiquidGlassSheet
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-md"
      title="Notifications"
      headerRight={
        state.notifications.some((n) => !n.read) ? (
          <LiquidGlassButton
            variant="ghost"
            size="sm"
            icon={<CheckCheck size={14} />}
            onClick={markAllNotificationsRead}
            className="!text-[#168049] dark:!text-[#34D399]"
          >
            Mark read
          </LiquidGlassButton>
        ) : undefined
      }
    >
      {state.notifications.length === 0 ? (
        <div className="py-12 text-center">
          <Bell size={24} className="mx-auto text-[#5A645E] dark:text-[#98A29D]" />
          <p className="mt-3 text-sm font-medium">All caught up</p>
          <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D]">
            Budget threshold alerts and monthly summaries appear here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {state.notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => markNotificationRead(n.id)}
              className={`w-full text-left py-3.5 px-2.5 rounded-2xl transition-colors cursor-pointer ${
                n.read ? 'opacity-70' : 'bg-[#168049]/8 dark:bg-[#22C55E]/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{n.title}</p>
                <span className="text-xs text-[#5A645E] dark:text-[#98A29D] shrink-0">
                  {n.date}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D] leading-relaxed">
                {n.message}
              </p>
            </button>
          ))}
        </div>
      )}
    </LiquidGlassSheet>
  );
};
