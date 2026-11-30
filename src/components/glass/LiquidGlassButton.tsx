import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

export type LiquidGlassButtonVariant = 'primary' | 'glass' | 'ghost' | 'danger';
export type LiquidGlassButtonSize = 'sm' | 'md' | 'lg';

interface LiquidGlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: LiquidGlassButtonVariant;
  size?: LiquidGlassButtonSize;
  icon?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_STYLES: Record<LiquidGlassButtonVariant, string> = {
  primary:
    'bg-[#168049] hover:bg-[#136B3D] text-white dark:bg-[#22C55E] dark:hover:bg-[#16A34A] dark:text-[#0B120E] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_18px_-8px_rgba(22,128,73,0.45)] border border-[#147241] dark:border-[#34D399]/40',
  glass:
    'liquid-glass-subtle text-[#111413] dark:text-[#F4F6F5] hover:bg-white/85 dark:hover:bg-[#222925]/85',
  ghost:
    'bg-transparent hover:bg-black/[0.045] dark:hover:bg-white/[0.06] text-[#5A645E] dark:text-[#98A29D] hover:text-[#111413] dark:hover:text-[#F4F6F5]',
  danger:
    'bg-red-600 hover:bg-red-700 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_8px_18px_-8px_rgba(220,38,38,0.4)] border border-red-700/40',
};

const SIZE_STYLES: Record<LiquidGlassButtonSize, string> = {
  sm: 'min-h-[40px] px-3.5 text-xs rounded-xl gap-1.5',
  md: 'min-h-[44px] px-4 text-xs sm:text-sm rounded-2xl gap-2',
  lg: 'min-h-[48px] px-5 text-sm rounded-2xl gap-2',
};

export const LiquidGlassButton: React.FC<LiquidGlassButtonProps> = ({
  variant = 'glass',
  size = 'md',
  icon,
  fullWidth = false,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <motion.button
      type={type}
      disabled={disabled}
      whileTap={prefersReduced || disabled ? undefined : { scale: 0.975 }}
      transition={{ type: 'spring', stiffness: 460, damping: 30 }}
      className={`inline-flex items-center justify-center font-semibold transition-colors whitespace-nowrap disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${VARIANT_STYLES[variant]} ${SIZE_STYLES[size]} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {icon && <span className="shrink-0 flex items-center">{icon}</span>}
      <span>{children}</span>
    </motion.button>
  );
};
