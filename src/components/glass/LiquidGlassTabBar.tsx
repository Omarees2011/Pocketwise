import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { TabId } from '../../types/finance';

export interface GlassNavTabItem {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}

interface LiquidGlassTabBarProps {
  tabs: readonly GlassNavTabItem[];
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

export const LiquidGlassTabBar: React.FC<LiquidGlassTabBarProps> = ({
  tabs,
  activeTab,
  onSelectTab,
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <nav
      aria-label="Bottom navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 px-3 pb-[calc(env(safe-area-inset-bottom,0px)+10px)] pointer-events-none"
    >
      <div className="pointer-events-auto mx-auto max-w-md rounded-[28px] liquid-glass-floating p-1.5 grid grid-cols-5 items-center">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[48px] rounded-[22px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active
                  ? 'text-[#168049] dark:text-[#34D399]'
                  : 'text-[#5A645E] dark:text-[#98A29D] hover:text-[#111413] dark:hover:text-[#F4F6F5]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-liquid-tab-pill"
                  transition={
                    prefersReduced
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 440, damping: 32 }
                  }
                  className="absolute inset-0 rounded-[22px] bg-[#168049]/12 dark:bg-[#34D399]/16 border border-[#168049]/20 dark:border-[#34D399]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]"
                />
              )}
              <span className="relative z-10 flex items-center justify-center">
                <Icon size={19} strokeWidth={active ? 2.25 : 1.85} />
              </span>
              <span
                className={`relative z-10 text-[10px] tracking-tight whitespace-nowrap ${
                  active ? 'font-semibold' : 'font-medium'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
