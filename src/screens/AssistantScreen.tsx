import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Send, Shield, Sparkles, Trash2 } from 'lucide-react';
import {
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassIconButton,
} from '../components/glass';
import { usePocketwise } from '../context/PocketwiseContext';
import { buildMinimalLedgerForServer, computeWeeklyComparison } from '../services/calculations';
import { answerLocallyFromVerifiedData } from '../services/localInsights';
import { AssistantMessage } from '../types/finance';
import { formatMoney } from '../utils/money';

const SUGGESTED_QUESTIONS = [
  'Where did most of my money go?',
  'How much did I spend on food?',
  'Compare this week with last week',
  'Summarize my monthly expenses',
  'How much can I allocate toward savings?',
  'How long will it take to reach my savings goal?',
  'What categories are exceeding their budgets?',
];

export const AssistantScreen: React.FC = () => {
  const {
    state,
    balances,
    activeMonthSummary,
    appendAssistantMessages,
    clearAssistantHistory,
  } = usePocketwise();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, []);

  const ccy = state.settings.currency;
  const hidden = state.settings.hideBalances;
  const weekly = useMemo(() => computeWeeklyComparison(state), [state]);

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || loading) return;

    setNotice(null);
    setInput('');

    const userMsg: AssistantMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: question,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const historyPayload = state.assistantHistory.slice(-6).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setLoading(true);
    let replyMsg: AssistantMessage | null = null;

    if (state.settings.aiDataSharingEnabled) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12_000);
      try {
        const ledger = buildMinimalLedgerForServer(state);
        const res = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            question,
            history: historyPayload,
            ledger,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const localCards = answerLocallyFromVerifiedData(question, state).cards;
          replyMsg = {
            id: `msg-a-${Date.now()}`,
            role: 'assistant',
            text: data.answer,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            source: 'gemini',
            cards: localCards,
          };
        } else {
          const errData = await res.json().catch(() => ({}));
          if (errData?.error === 'GEMINI_UNAVAILABLE') {
            setNotice('Cloud AI key not configured — answered locally from your on-device ledger.');
          } else {
            setNotice(
              `${errData?.message ?? 'Cloud AI unavailable'} — answered locally from your on-device ledger.`
            );
          }
        }
      } catch {
        setNotice('Offline or server unreachable — answered locally from your on-device ledger.');
      } finally {
        clearTimeout(timer);
      }
    }

    if (!replyMsg) {
      const local = answerLocallyFromVerifiedData(question, state);
      replyMsg = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: local.text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: 'local',
        cards: local.cards,
      };
    }

    appendAssistantMessages([userMsg, replyMsg]);
    setLoading(false);
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(
      () => scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' }),
      60
    );
  };

  return (
    <div className="space-y-5">
      {/* Glass Assistant Header */}
      <LiquidGlassCard variant="elevated" reflection className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[#168049]/12 dark:bg-[#22C55E]/16 border border-[#168049]/20 dark:border-[#34D399]/25 text-[#168049] dark:text-[#34D399] flex items-center justify-center shrink-0">
              <Sparkles size={19} />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight">AI Assistant</h1>
              <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">
                {state.settings.aiDataSharingEnabled
                  ? 'Grounded in your submitted ledger balances and transactions'
                  : 'Private Local Mode · Zero data leaves your device'}
              </p>
            </div>
          </div>

          {state.assistantHistory.length > 0 && (
            <LiquidGlassButton
              variant="glass"
              size="sm"
              icon={<Trash2 size={14} />}
              onClick={clearAssistantHistory}
            >
              Clear Chat
            </LiquidGlassButton>
          )}
        </div>
      </LiquidGlassCard>

      {/* Live Verified Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <LiquidGlassCard variant="surface" className="!rounded-2xl p-4">
          <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">This Month Spent</p>
          <p className="mt-1 text-base font-semibold font-mono tabular-nums">
            {formatMoney(activeMonthSummary.netExpenseHalalas, ccy, { hidden })}
          </p>
        </LiquidGlassCard>
        <LiquidGlassCard variant="surface" className="!rounded-2xl p-4">
          <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">7-Day vs Prior 7-Day</p>
          <p className="mt-1 text-base font-semibold font-mono tabular-nums">
            {formatMoney(weekly.thisWeekTotalHalalas, ccy, { hidden })} ({weekly.deltaPercent >= 0 ? '+' : ''}
            {weekly.deltaPercent}%)
          </p>
        </LiquidGlassCard>
        <LiquidGlassCard variant="surface" className="!rounded-2xl p-4">
          <p className="text-xs text-[#5A645E] dark:text-[#98A29D]">Savings Balance</p>
          <p className="mt-1 text-base font-semibold font-mono tabular-nums text-[#168049] dark:text-[#34D399]">
            {formatMoney(balances.savingsBalanceHalalas, ccy, { hidden })}
          </p>
        </LiquidGlassCard>
      </div>

      {/* Glass Chat Container */}
      <LiquidGlassCard variant="elevated" className="flex flex-col">
        <div className="flex flex-col min-h-[420px]">
          <div className="p-5 flex-1 space-y-4 overflow-y-auto max-h-[55vh]">
            {state.assistantHistory.length === 0 ? (
              <div className="py-5 space-y-5">
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-2xl bg-[#168049]/12 dark:bg-[#22C55E]/16 text-[#168049] dark:text-[#34D399] flex items-center justify-center shrink-0">
                    <Sparkles size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Ask about your money</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5A645E] dark:text-[#98A29D] max-w-lg">
                      Every answer uses figures calculated from your recorded transactions, budgets,
                      and savings goals — never invented numbers.
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#5A645E] dark:text-[#98A29D] mb-2.5">
                    Suggested Questions
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTED_QUESTIONS.map((q) => (
                      <LiquidGlassButton
                        key={q}
                        variant="glass"
                        size="sm"
                        onClick={() => void sendQuestion(q)}
                        className="font-medium text-left !whitespace-normal"
                      >
                        {q}
                      </LiquidGlassButton>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              state.assistantHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-xl rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#168049] text-white dark:bg-[#22C55E] dark:text-[#0B120E] shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]'
                        : 'liquid-glass-subtle text-[#111413] dark:text-[#F4F6F5]'
                    }`}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>

                    {msg.cards && msg.cards.length > 0 && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {msg.cards.map((card, i) => (
                          <div
                            key={`${msg.id}-c-${i}`}
                            className="rounded-xl liquid-glass-surface p-3"
                          >
                            <p className="text-[11px] text-[#5A645E] dark:text-[#98A29D]">
                              {card.label}
                            </p>
                            <p
                              className={`mt-0.5 text-sm font-semibold font-mono tabular-nums ${
                                card.tone === 'positive'
                                  ? 'text-[#168049] dark:text-[#34D399]'
                                  : card.tone === 'warning'
                                    ? 'text-red-600 dark:text-red-400'
                                    : ''
                              }`}
                            >
                              {hidden ? '•••••' : card.value}
                            </p>
                            <p className="text-[11px] text-[#5A645E] dark:text-[#98A29D]">
                              {card.detail}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <span className="mt-1 text-[11px] text-[#5A645E] dark:text-[#98A29D] px-1">
                    {msg.timestamp}
                    {msg.role === 'assistant' &&
                      (msg.source === 'gemini' ? ' · Gemini (Submitted Ledger)' : ' · Local Ledger')}
                  </span>
                </div>
              ))
            )}

            {loading && (
              <div className="inline-flex items-center gap-2.5 rounded-2xl liquid-glass-subtle px-3.5 py-2.5 text-xs text-[#5A645E] dark:text-[#98A29D]">
                <Loader2 size={14} className="animate-spin text-[#168049] dark:text-[#34D399]" />
                <span>Analyzing ledger figures...</span>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {notice && (
            <div className="px-5 py-2 border-t border-black/[0.06] dark:border-white/[0.08] text-xs text-[#5A645E] dark:text-[#98A29D] flex items-center gap-2">
              <Shield size={13} className="shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {state.assistantHistory.length > 0 && (
            <div className="px-5 pt-2.5 flex items-center gap-2 overflow-x-auto">
              {SUGGESTED_QUESTIONS.slice(0, 4).map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendQuestion(q)}
                  className="min-h-[34px] px-3 rounded-xl liquid-glass-input text-xs text-[#5A645E] dark:text-[#98A29D] hover:text-[#111413] dark:hover:text-[#F4F6F5] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Glass Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="p-4 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about spending, budgets, or savings goals..."
              className="flex-1 min-h-[46px] px-4 rounded-2xl liquid-glass-input text-sm focus:outline-none focus:ring-2 focus:ring-[#168049]/40 dark:focus:ring-[#34D399]/40"
            />
            <LiquidGlassIconButton
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
              className="!bg-[#168049] hover:!bg-[#136B3D] dark:!bg-[#22C55E] dark:hover:!bg-[#16A34A] !text-white dark:!text-[#0B120E] disabled:opacity-40"
            >
              <Send size={17} />
            </LiquidGlassIconButton>
          </form>
        </div>
      </LiquidGlassCard>
    </div>
  );
};
