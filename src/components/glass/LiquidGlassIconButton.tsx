import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface LiquidGlassIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'glass' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  badgeCount?: number;
}

export const LiquidGlassIconButton: React.FC<LiquidGlassIconButtonProps> = ({
  variant = 'glass',
  size = 'md',
  badgeCount,
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const prefersReduced = useReducedMotion();
  const dims = size === 'sm' ? 'min-h-[38px] min-w-[38px] rounded-xl' : 'min-h-[44px] min-w-[44px] rounded-2xl';
  const tone =
    variant === 'danger'
      ? 'text-red-600 dark:text-red-400 hover:bg-red-500/10'
      : variant === 'ghost'
        ? 'text-[#5A645E] dark:text-[#98A29D] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] hover:text-[#111413] dark:hover:text-[#F4F6F5]'
        : 'liquid-glass-subtle text-[#111413] dark:text-[#F4F6F5] hover:bg-white/85 dark:hover:bg-[#232A26]/85';

  return (
    <motion.button
      type={type}
      whileTap={prefersReduced ? undefined : { scale: 0.93 }}
      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
      className={`relative inline-flex items-center justify-center transition-colors cursor-pointer ${dims} ${tone} ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {children}
      {typeof badgeCount === 'number' && badgeCount > 0 && (
        <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#168049] dark:bg-[#22C55E] text-white dark:text-[#0B120E] text-[10px] font-bold leading-4 text-center tabular-nums">
          {badgeCount > 9 ? '9+' : badgeCount}
        </span>
      )}
    </motion.button>
  );
};
