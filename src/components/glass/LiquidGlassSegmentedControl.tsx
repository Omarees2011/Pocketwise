import React, { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

interface LiquidGlassSegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  fullWidth?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export function LiquidGlassSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  fullWidth = false,
  size = 'md',
  className = '',
}: LiquidGlassSegmentedControlProps<T>) {
  const layoutGroupId = useId();
  const prefersReduced = useReducedMotion();

  return (
    <div
      role="tablist"
      className={`p-1 rounded-2xl liquid-glass-input ${
        fullWidth ? 'grid' : 'inline-flex flex-wrap sm:flex-nowrap'
      } gap-1 ${className}`}
      style={
        fullWidth ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined
      }
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`relative ${
              size === 'sm' ? 'min-h-[36px] px-3' : 'min-h-[40px] px-4'
            } rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              active
                ? 'text-[#111413] dark:text-[#F4F6F5]'
                : 'text-[#5A645E] dark:text-[#98A29D] hover:text-[#111413] dark:hover:text-[#F4F6F5]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`segment-pill-${layoutGroupId}`}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 460, damping: 34 }
                }
                className="absolute inset-0 rounded-xl liquid-glass-elevated"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
