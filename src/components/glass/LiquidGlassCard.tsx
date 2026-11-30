import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

export type LiquidGlassCardVariant = 'surface' | 'elevated' | 'hero' | 'subtle';

interface LiquidGlassCardProps {
  children: React.ReactNode;
  variant?: LiquidGlassCardVariant;
  className?: string;
  reflection?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

const VARIANT_CLASSES: Record<LiquidGlassCardVariant, string> = {
  surface: 'liquid-glass-surface',
  elevated: 'liquid-glass-elevated',
  hero: 'liquid-glass-hero',
  subtle: 'liquid-glass-subtle',
};

export const LiquidGlassCard: React.FC<LiquidGlassCardProps> = ({
  children,
  variant = 'surface',
  className = '',
  reflection = false,
  onClick,
  ariaLabel,
}) => {
  const prefersReduced = useReducedMotion();
  const baseClass = `relative overflow-hidden rounded-3xl ${VARIANT_CLASSES[variant]} ${className}`;

  const sheenOverlay = reflection ? (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-[inherit] bg-gradient-to-br from-white/45 via-white/5 to-transparent dark:from-white/[0.08] dark:via-white/[0.015] dark:to-transparent"
    />
  ) : null;

  if (onClick) {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        whileTap={prefersReduced ? undefined : { scale: 0.985 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className={`${baseClass} text-left transition-colors`}
      >
        {sheenOverlay}
        <div className="relative z-10">{children}</div>
      </motion.button>
    );
  }

  return (
    <div className={baseClass} aria-label={ariaLabel}>
      {sheenOverlay}
      <div className="relative z-10">{children}</div>
    </div>
  );
};
