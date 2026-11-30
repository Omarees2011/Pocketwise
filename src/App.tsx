import React, { useState } from 'react';
import { MotionConfig, motion, useReducedMotion } from 'motion/react';
import {
  Bell,
  Camera,
  Eye,
  EyeOff,
  Home,
  ListOrdered,
  PieChart,
  Plus,
  Settings,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import { BiometricLockScreen } from './components/BiometricLockScreen';
import { NotificationsModal } from './components/NotificationsModal';
import { ReceiptScannerModal } from './components/ReceiptScannerModal';
import { SettingsModal } from './components/SettingsModal';
import { ToastHost } from './components/ToastHost';
import { TransactionModal } from './components/TransactionModal';
import {
  GlassNavTabItem,
  LiquidGlassButton,
  LiquidGlassHeader,
  LiquidGlassIconButton,
  LiquidGlassTabBar,
} from './components/glass';
import { PocketwiseProvider, usePocketwise } from './context/PocketwiseContext';
import { ActivityScreen } from './screens/ActivityScreen';
import { AssistantScreen } from './screens/AssistantScreen';
import { BudgetScreen } from './screens/BudgetScreen';
import { GoalsScreen } from './screens/GoalsScreen';
import { HomeScreen } from './screens/HomeScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { TabId, Transaction, TransactionType } from './types/finance';

const NAV_TABS: GlassNavTabItem[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'activity', label: 'Activity', icon: ListOrdered },
  { id: 'budget', label: 'Budget', icon: PieChart },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'assistant', label: 'AI', icon: Sparkles },
];

const PocketwiseShell: React.FC = () => {
  const { state, isLocked, toggleHideBalances, toasts, dismissToast } = usePocketwise();
  const prefersReduced = useReducedMotion();
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [budgetInitialSubTab, setBudgetInitialSubTab] = useState<'budgets' | 'categories' | 'reports'>('budgets');

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txInitialType, setTxInitialType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const unreadNotifications = state.notifications.filter((n) => !n.read).length;

  const openTransactionModal = (type: TransactionType, editing: Transaction | null = null) => {
    setTxInitialType(type);
    setEditingTx(editing);
    setTxModalOpen(true);
  };

  const handleOpenReports = () => {
    setBudgetInitialSubTab('reports');
    setActiveTab('budget');
  };

  const handleNavigateTab = (tab: TabId) => {
    if (tab === 'budget') {
      setBudgetInitialSubTab('budgets');
    }
    setActiveTab(tab);
  };

  if (!state.settings.onboardingCompleted) {
    return (
      <>
        <OnboardingScreen />
        <ToastHost toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (isLocked) {
    return (
      <>
        <BiometricLockScreen />
        <ToastHost toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen liquid-ambient-bg text-[#111413] dark:text-[#F4F6F5] flex flex-col lg:flex-row">
      {/* Desktop Floating Glass Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:m-4 lg:mr-0 lg:h-[calc(100vh-2rem)] lg:sticky lg:top-4 rounded-3xl liquid-glass-elevated p-5">
        <div>
          <div className="flex items-center gap-2.5 px-2 pb-6">
            <div className="h-9 w-9 rounded-2xl bg-[#168049] dark:bg-[#22C55E] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] flex items-center justify-center text-white dark:text-[#0B120E]">
              <Wallet size={18} />
            </div>
            <span className="text-base font-semibold tracking-tight">Pocketwise</span>
          </div>

          <nav className="space-y-1" aria-label="Primary navigation">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleNavigateTab(tab.id)}
                  className={`relative w-full min-h-[44px] px-3.5 rounded-2xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'text-[#168049] dark:text-[#34D399] font-semibold'
                      : 'text-[#5A645E] dark:text-[#98A29D] hover:text-[#111413] dark:hover:text-[#F4F6F5]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-rail-pill"
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 440, damping: 34 }
                      }
                      className="absolute inset-0 rounded-2xl bg-[#168049]/12 dark:bg-[#34D399]/16 border border-[#168049]/18 dark:border-[#34D399]/22"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-3">
                    <Icon size={18} />
                    <span>{tab.id === 'assistant' ? 'AI Assistant' : tab.label}</span>
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="mt-6 pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2">
            <LiquidGlassButton
              variant="primary"
              size="md"
              fullWidth
              icon={<Plus size={15} />}
              onClick={() => openTransactionModal('expense')}
            >
              New Transaction
            </LiquidGlassButton>
            <LiquidGlassButton
              variant="glass"
              size="sm"
              fullWidth
              icon={<Camera size={15} />}
              onClick={() => setScannerOpen(true)}
            >
              Scan Receipt
            </LiquidGlassButton>
          </div>
        </div>

        <div className="space-y-1 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
          <button
            type="button"
            onClick={toggleHideBalances}
            className="w-full min-h-[42px] px-3.5 rounded-2xl text-xs font-medium text-[#5A645E] dark:text-[#98A29D] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center gap-3 cursor-pointer"
          >
            {state.settings.hideBalances ? <Eye size={16} /> : <EyeOff size={16} />}
            <span>{state.settings.hideBalances ? 'Show Balances' : 'Hide Balances'}</span>
          </button>
          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            className="w-full min-h-[42px] px-3.5 rounded-2xl text-xs font-medium text-[#5A645E] dark:text-[#98A29D] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Bell size={16} />
              <span>Notifications</span>
            </span>
            {unreadNotifications > 0 && (
              <span className="text-xs font-mono font-semibold text-[#168049] dark:text-[#34D399]">
                {unreadNotifications}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-full min-h-[42px] px-3.5 rounded-2xl text-xs font-medium text-[#5A645E] dark:text-[#98A29D] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center gap-3 cursor-pointer"
          >
            <Settings size={16} />
            <span>Settings & Privacy</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <LiquidGlassHeader
          left={
            <>
              <div className="h-8 w-8 rounded-xl bg-[#168049] dark:bg-[#22C55E] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] flex items-center justify-center text-white dark:text-[#0B120E]">
                <Wallet size={16} />
              </div>
              <span className="text-sm font-semibold tracking-tight whitespace-nowrap">
                Pocketwise
              </span>
            </>
          }
          right={
            <>
              <LiquidGlassIconButton
                variant="ghost"
                onClick={toggleHideBalances}
                aria-label={state.settings.hideBalances ? 'Show balances' : 'Hide balances'}
              >
                {state.settings.hideBalances ? <Eye size={18} /> : <EyeOff size={18} />}
              </LiquidGlassIconButton>
              <LiquidGlassIconButton
                variant="ghost"
                onClick={() => setNotificationsOpen(true)}
                badgeCount={unreadNotifications}
                aria-label="Open notifications"
              >
                <Bell size={18} />
              </LiquidGlassIconButton>
              <LiquidGlassIconButton
                variant="ghost"
                onClick={() => setSettingsOpen(true)}
                aria-label="Open settings"
              >
                <Settings size={18} />
              </LiquidGlassIconButton>
            </>
          }
        />

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-28 lg:pb-10">
          {activeTab === 'home' && (
            <HomeScreen
              onOpenTransactionModal={openTransactionModal}
              onOpenScanner={() => setScannerOpen(true)}
              onOpenReports={handleOpenReports}
              onNavigateTab={handleNavigateTab}
            />
          )}
          {activeTab === 'activity' && (
            <ActivityScreen
              onOpenTransactionModal={openTransactionModal}
              onOpenScanner={() => setScannerOpen(true)}
            />
          )}
          {activeTab === 'budget' && <BudgetScreen initialSubTab={budgetInitialSubTab} />}
          {activeTab === 'goals' && <GoalsScreen />}
          {activeTab === 'assistant' && <AssistantScreen />}
        </main>
      </div>

      {/* Floating 5-Tab Liquid Glass Bottom Navigation */}
      <LiquidGlassTabBar
        tabs={NAV_TABS}
        activeTab={activeTab}
        onSelectTab={handleNavigateTab}
      />

      {/* Modals & Sheets */}
      <TransactionModal
        open={txModalOpen}
        initialType={txInitialType}
        editingTransaction={editingTx}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
      />
      <ReceiptScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <NotificationsModal open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
      <ToastHost toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <PocketwiseProvider>
        <PocketwiseShell />
      </PocketwiseProvider>
    </MotionConfig>
  );
}
