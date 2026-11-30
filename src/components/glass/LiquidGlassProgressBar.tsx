import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface LiquidGlassProgressBarProps {
  percent: number;
  tone?: 'accent' | 'warning' | 'danger' | 'custom';
  customColor?: string;
  height?: 'sm' | 'md' | 'lg';
  className?: string;
}

const HEIGHT_CLASSES = {
  sm: 'h-2',
  md: 'h-2.5',
  lg: 'h-3',
};

export const LiquidGlassProgressBar: React.FC<LiquidGlassProgressBarProps> = ({
  percent,
  tone = 'accent',
  customColor,
  height = 'md',
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, percent));

  const fillClass =
    tone === 'danger'
      ? 'bg-red-600 dark:bg-red-500'
      : tone === 'warning'
        ? 'bg-amber-500 dark:bg-amber-400'
        : tone === 'accent'
          ? 'bg-[#168049] dark:bg-[#34D399]'
          : '';

  return (
    <div
      className={`relative w-full rounded-full liquid-glass-input overflow-hidden ${HEIGHT_CLASSES[height]} ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
    >
      <motion.div
        initial={prefersReduced ? false : { width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={
          prefersReduced
            ? { duration: 0 }
            : { type: 'spring', stiffness: 180, damping: 26, mass: 0.9 }
        }
        style={tone === 'custom' && customColor ? { backgroundColor: customColor } : undefined}
        className={`relative h-full rounded-full ${fillClass}`}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-full bg-white/30 dark:bg-white/20"
        />
      </motion.div>
    </div>
  );
};
