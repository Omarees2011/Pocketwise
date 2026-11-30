import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Send, ShieldCheck, Sparkles, Trash2 } from 'lucide-react-native';
import {
  LiquidGlassBackdrop,
  LiquidGlassCard,
  LiquidGlassHeader,
  LiquidGlassIconButton,
  useReduceTransparency,
} from '../../src/components/glass';
import { usePocketwise } from '../../src/context/PocketwiseContext';
import { SUGGESTED_PROMPTS, buildHomeInsights } from '../../src/engine/localInsights';
import { queryAssistant } from '../../src/services/aiService';
import { usePocketwiseTheme } from '../../src/theme/colors';
import { AssistantMessage } from '../../src/types/finance';

export default function AssistantScreen() {
  const {
    state,
    updateSettings,
    appendAssistantMessages,
    clearAssistantHistory,
    showToast,
  } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);
  const insets = useSafeAreaInsets();
  const reduceTransparency = useReduceTransparency();
  const reducedMotion = useReducedMotion();
  const scrollRef = useRef<ScrollView | null>(null);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const insights = useMemo(() => buildHomeInsights(state), [state]);

  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const subHide = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      subShow.remove();
      subHide.remove();
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, []);

  const askQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || loading) return;
    setInput('');

    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: q,
      timestamp: new Date().toISOString(),
    };

    setLoading(true);
    try {
      const res = await queryAssistant(q, state);
      const assistantMsg: AssistantMessage = {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: res.text,
        timestamp: new Date().toISOString(),
        source: res.source,
        cards: res.cards,
      };
      appendAssistantMessages([userMsg, assistantMsg]);
      if (res.notice) {
        showToast(res.notice, 'info');
      }
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = setTimeout(
        () => scrollRef.current?.scrollToEnd({ animated: !reducedMotion }),
        120
      );
    } finally {
      setLoading(false);
    }
  };

  const useBlur = !reduceTransparency && Platform.OS === 'ios';
  const composerBottomMargin = keyboardOpen ? 8 : Math.max(insets.bottom, 10) + 74;

  return (
    <LiquidGlassBackdrop palette={palette}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
          keyboardVerticalOffset={4}
        >
          <View style={styles.topSection}>
            <LiquidGlassHeader
              palette={palette}
              title="AI Assistant"
              subtitle={
                state.settings.aiDataSharingEnabled
                  ? 'Cloud AI + On-Device SQLite Ledger'
                  : 'Offline On-Device Ledger Engine'
              }
              rightSlot={
                state.assistantHistory.length > 0 ? (
                  <LiquidGlassIconButton
                    palette={palette}
                    size="sm"
                    onPress={clearAssistantHistory}
                    accessibilityLabel="Clear chat history"
                  >
                    <Trash2 size={16} color={palette.textMuted} />
                  </LiquidGlassIconButton>
                ) : null
              }
            />
          </View>

          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Explicit Privacy Consent Card */}
            <LiquidGlassCard palette={palette} variant="elevated" contentStyle={styles.consentContent}>
              <View style={styles.consentRow}>
                <View style={[styles.shieldBox, { backgroundColor: palette.accentSoft }]}>
                  <ShieldCheck size={18} color={palette.accent} />
                </View>
                <View style={styles.consentTextCol}>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>Cloud AI Insights</Text>
                  <Text style={[styles.helperText, { color: palette.textMuted }]}>
                    When enabled, an anonymized ledger (no notes or names) is sent to your backend, which validates formats and recomputes totals from your submitted records for Gemini. Disable anytime for 100% offline local answers.
                  </Text>
                </View>
                <Switch
                  value={state.settings.aiDataSharingEnabled}
                  onValueChange={(val) =>
                    updateSettings({ aiDataSharingEnabled: val, aiConsentAsked: true })
                  }
                  trackColor={{ true: palette.accent }}
                />
              </View>
            </LiquidGlassCard>

            {/* Verified Local Insights */}
            <View style={styles.insightStrip}>
              {insights.map((ins, i) => (
                <LiquidGlassCard
                  key={`${ins.title}-${i}`}
                  palette={palette}
                  variant="surface"
                  contentStyle={styles.insightContent}
                >
                  <Text style={[styles.insightTitle, { color: palette.accent }]}>{ins.title}</Text>
                  <Text style={[styles.insightBody, { color: palette.text }]}>{ins.body}</Text>
                </LiquidGlassCard>
              ))}
            </View>

            {/* Suggested Prompts */}
            <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>Suggested Questions</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {SUGGESTED_PROMPTS.map((prompt) => (
                <Pressable
                  key={prompt}
                  onPress={() => void askQuestion(prompt)}
                  style={[
                    styles.promptChip,
                    {
                      backgroundColor: palette.glassElevated,
                      borderColor: palette.glassBorderOuter,
                    },
                  ]}
                >
                  <Sparkles size={13} color={palette.accent} />
                  <Text style={[styles.promptText, { color: palette.text }]}>{prompt}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Messages */}
            {state.assistantHistory.length === 0 ? (
              <LiquidGlassCard palette={palette} variant="surface" reflection contentStyle={styles.emptyCard}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>
                  Ask about your budget, savings pace, or habits
                </Text>
                <Text style={[styles.helperText, { color: palette.textMuted, textAlign: 'center' }]}>
                  Every number cited is computed directly from your local SQLite transactions.
                </Text>
              </LiquidGlassCard>
            ) : (
              <View style={styles.chatList}>
                {state.assistantHistory.map((msg) => {
                  const isUser = msg.role === 'user';
                  if (isUser) {
                    return (
                      <View
                        key={msg.id}
                        style={[
                          styles.bubble,
                          styles.userBubble,
                          { backgroundColor: palette.accent },
                        ]}
                      >
                        <Text style={[styles.bubbleText, { color: palette.accentText }]}>
                          {msg.text}
                        </Text>
                      </View>
                    );
                  }
                  return (
                    <LiquidGlassCard
                      key={msg.id}
                      palette={palette}
                      variant="elevated"
                      style={styles.aiBubbleOuter}
                      contentStyle={styles.aiBubbleContent}
                    >
                      <Text style={[styles.sourceTag, { color: palette.accent }]}>
                        {msg.source === 'gemini' ? 'Gemini (Submitted Ledger)' : 'On-Device Ledger'}
                      </Text>
                      <Text style={[styles.bubbleText, { color: palette.text }]}>{msg.text}</Text>
                      {msg.cards && msg.cards.length > 0 ? (
                        <View style={styles.cardsGrid}>
                          {msg.cards.map((c, idx) => (
                            <View
                              key={idx}
                              style={[
                                styles.miniCard,
                                {
                                  backgroundColor: palette.glassSubtle,
                                  borderColor: palette.glassBorderOuter,
                                },
                              ]}
                            >
                              <Text style={[styles.miniLabel, { color: palette.textMuted }]}>
                                {c.label}
                              </Text>
                              <Text style={[styles.miniVal, { color: palette.text }]}>{c.value}</Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </LiquidGlassCard>
                  );
                })}
              </View>
            )}

            {loading ? (
              <LiquidGlassCard palette={palette} variant="subtle" contentStyle={styles.loadingCard}>
                <ActivityIndicator size="small" color={palette.accent} />
                <Text style={[styles.helperText, { color: palette.textMuted }]}>
                  Analyzing ledger figures…
                </Text>
              </LiquidGlassCard>
            ) : null}
          </ScrollView>

          {/* Floating Liquid Glass Composer */}
          <View
            style={[
              styles.composerOuter,
              {
                marginBottom: composerBottomMargin,
                borderColor: palette.glassBorderOuter,
                shadowColor: palette.shadowColor,
                shadowOpacity: palette.isDark ? 0.28 : 0.1,
              },
            ]}
          >
            <View style={styles.composerClip}>
              {useBlur ? (
                <BlurView
                  intensity={54}
                  tint={palette.blurTint}
                  style={StyleSheet.absoluteFill}
                />
              ) : null}
              <View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundColor: reduceTransparency
                      ? palette.fallbackElevated
                      : palette.glassElevated,
                  },
                ]}
              />
              <View
                pointerEvents="none"
                style={[
                  styles.specularRim,
                  {
                    borderColor: palette.glassBorder,
                    borderTopColor: palette.glassSpecularTop,
                  },
                ]}
              />
              <View style={styles.composerInner}>
                <TextInput
                  value={input}
                  onChangeText={setInput}
                  placeholder="Ask Pocketwise about your money…"
                  placeholderTextColor={palette.textMuted}
                  selectionColor={palette.accent}
                  style={[styles.composerInput, { color: palette.text }]}
                  onSubmitEditing={() => void askQuestion(input)}
                />
                <Pressable
                  onPress={() => void askQuestion(input)}
                  disabled={loading || !input.trim()}
                  style={[
                    styles.sendBtn,
                    {
                      backgroundColor: palette.accent,
                      opacity: loading || !input.trim() ? 0.45 : 1,
                    },
                  ]}
                  accessibilityLabel="Send question"
                >
                  <Send size={16} color={palette.accentText} />
                </Pressable>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LiquidGlassBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
  },
  scroll: { padding: 16, gap: 12, paddingBottom: 20 },
  consentContent: { padding: 14 },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shieldBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  consentTextCol: { flex: 1, gap: 3 },
  cardTitle: { fontSize: 14, fontWeight: '700' },
  helperText: { fontSize: 12, lineHeight: 17 },
  insightStrip: { gap: 8 },
  insightContent: { padding: 13, gap: 4 },
  insightTitle: { fontSize: 12, fontWeight: '700' },
  insightBody: { fontSize: 13, lineHeight: 18 },
  sectionLabel: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  chipRow: { flexDirection: 'row', gap: 8 },
  promptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 13,
    borderWidth: 1,
  },
  promptText: { fontSize: 12.5, fontWeight: '600' },
  emptyCard: {
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  chatList: { gap: 10 },
  bubble: { borderRadius: 18, padding: 14, maxWidth: '88%' },
  userBubble: { alignSelf: 'flex-end' },
  aiBubbleOuter: { width: '100%' },
  aiBubbleContent: { padding: 14 },
  sourceTag: { fontSize: 11, fontWeight: '700', marginBottom: 4 },
  bubbleText: { fontSize: 14, lineHeight: 20 },
  cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  miniCard: {
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: '46%',
  },
  miniLabel: { fontSize: 11, fontWeight: '600' },
  miniVal: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'], marginTop: 2 },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  composerOuter: {
    marginHorizontal: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  composerClip: {
    borderRadius: 22,
    overflow: 'hidden',
  },
  specularRim: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 22,
    borderWidth: 1,
  },
  composerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  composerInput: {
    flex: 1,
    paddingHorizontal: 6,
    paddingVertical: 8,
    fontSize: 14.5,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
