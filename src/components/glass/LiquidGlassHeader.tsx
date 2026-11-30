import React from 'react';

interface LiquidGlassHeaderProps {
  left: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
}

export const LiquidGlassHeader: React.FC<LiquidGlassHeaderProps> = ({
  left,
  right,
  className = '',
}) => {
  return (
    <header
      className={`lg:hidden sticky top-0 z-30 px-4 pt-2 pb-1 ${className}`}
    >
      <div className="h-13 px-3.5 rounded-2xl liquid-glass-floating flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-2.5">{left}</div>
        {right && <div className="flex items-center gap-1 shrink-0">{right}</div>}
      </div>
    </header>
  );
};
