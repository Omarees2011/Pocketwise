import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShieldCheck, Sparkles, Wallet } from 'lucide-react-native';
import { CategoryIcon } from '../src/components/CategoryIcon';
import {
  LiquidGlassBackdrop,
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassInput,
  LiquidGlassProgressBar,
  LiquidGlassSegmentedControl,
} from '../src/components/glass';
import { usePocketwise } from '../src/context/PocketwiseContext';
import { DEFAULT_CATEGORIES } from '../src/engine/demoData';
import { parseNonNegativeAmountInput } from '../src/engine/money';
import { usePocketwiseTheme } from '../src/theme/colors';
import { CurrencyCode, ThemePreference } from '../src/types/finance';

const THEME_OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export default function OnboardingScreen() {
  const { state, completeOnboarding } = usePocketwise();
  const [step, setStep] = useState(0);
  const [currency, setCurrency] = useState<CurrencyCode>('SAR');
  const [startingBalanceStr, setStartingBalanceStr] = useState('');
  const [incomeName, setIncomeName] = useState('');
  const [incomeAmountStr, setIncomeAmountStr] = useState('');
  const [selectedCats, setSelectedCats] = useState<string[]>(
    DEFAULT_CATEGORIES.map((c) => c.id)
  );
  const [theme, setTheme] = useState<ThemePreference>(state.settings.theme);
  const [budgetNotifs, setBudgetNotifs] = useState(true);
  const [recurringNotifs, setRecurringNotifs] = useState(true);
  const [weeklyNotifs, setWeeklyNotifs] = useState(true);
  const [enableLock, setEnableLock] = useState(false);
  const [passcode, setPasscode] = useState('');

  const palette = usePocketwiseTheme(theme);

  const toggleCategory = (id: string) => {
    setSelectedCats((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleFinishCustom = async () => {
    const startBal = parseNonNegativeAmountInput(startingBalanceStr);
    const incAmt = parseNonNegativeAmountInput(incomeAmountStr);
    if (startBal === null || incAmt === null) {
      Alert.alert('Invalid Amount', 'Check your starting balance or monthly income value.');
      return;
    }
    if (enableLock && !/^\d{4,6}$/.test(passcode)) {
      Alert.alert('Passcode Required', 'Enter a 4 to 6 digit passcode or disable Face ID lock.');
      return;
    }

    await completeOnboarding({
      mode: 'custom',
      currency,
      startingBalanceHalalas: startBal,
      incomeSourceName: incomeName.trim() || undefined,
      initialMonthlyIncomeHalalas: incAmt > 0 ? incAmt : undefined,
      selectedCategoryIds: selectedCats,
      theme,
      notifications: {
        budgetThresholds: budgetNotifs,
        recurringReminders: recurringNotifs,
        weeklyReports: weeklyNotifs,
        savingsMilestones: true,
        monthlySummaries: true,
      },
      biometricLockEnabled: enableLock,
      passcode: enableLock ? passcode : undefined,
    });
  };

  const handleLoadDemo = async () => {
    await completeOnboarding({
      mode: 'demo',
      currency,
      startingBalanceHalalas: 0,
      selectedCategoryIds: DEFAULT_CATEGORIES.map((c) => c.id),
      theme,
      notifications: {
        budgetThresholds: true,
        recurringReminders: true,
        weeklyReports: true,
        savingsMilestones: true,
        monthlySummaries: true,
      },
      biometricLockEnabled: false,
    });
  };

  return (
    <LiquidGlassBackdrop palette={palette}>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.progressWrap}>
            <LiquidGlassProgressBar palette={palette} percent={((step + 1) / 4) * 100} height={6} />
          </View>

          {step === 0 ? (
            <LiquidGlassCard palette={palette} variant="hero" reflection contentStyle={styles.stepBlock}>
              <View style={[styles.heroIcon, { backgroundColor: palette.accentSoft }]}>
                <Wallet size={30} color={palette.accent} />
              </View>
              <Text style={[styles.title, { color: palette.text }]}>Welcome to Pocketwise</Text>
              <Text style={[styles.subtitle, { color: palette.textMuted }]}>
                Track pocket money, allowances, gifts, budgets, and savings goals privately on your iPhone with native SQLite storage.
              </Text>

              <LiquidGlassButton
                palette={palette}
                variant="primary"
                size="lg"
                label="Set Up My Ledger"
                onPress={() => setStep(1)}
              />

              <LiquidGlassButton
                palette={palette}
                variant="glass"
                size="lg"
                label="Try 300 SAR Editable Example Demo"
                icon={<Sparkles size={16} color={palette.accent} />}
                onPress={() => void handleLoadDemo()}
              />
            </LiquidGlassCard>
          ) : step === 1 ? (
            <View style={styles.stepBlock}>
              <Text style={[styles.title, { color: palette.text }]}>Currency & Balance</Text>
              <Text style={[styles.subtitle, { color: palette.textMuted }]}>
                Saudi Riyal (SAR) is the default. Everything below is optional and fully editable later.
              </Text>

              <View style={styles.chipRow}>
                {(['SAR', 'AED', 'USD', 'EUR', 'GBP'] as CurrencyCode[]).map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setCurrency(c)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: currency === c ? palette.accent : palette.glassElevated,
                        borderColor: currency === c ? palette.accent : palette.glassBorderOuter,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: currency === c ? palette.accentText : palette.text },
                      ]}
                    >
                      {c}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.formGap}>
                <LiquidGlassInput
                  palette={palette}
                  label={`Starting Wallet Balance (${currency}, optional)`}
                  value={startingBalanceStr}
                  onChangeText={setStartingBalanceStr}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                />
                <LiquidGlassInput
                  palette={palette}
                  label="Income Source Name (optional)"
                  value={incomeName}
                  onChangeText={setIncomeName}
                  placeholder="e.g. Monthly Allowance or Freelance"
                />
                <LiquidGlassInput
                  palette={palette}
                  label="Initial Income Amount (optional, e.g. 300.00)"
                  value={incomeAmountStr}
                  onChangeText={setIncomeAmountStr}
                  keyboardType="decimal-pad"
                  placeholder="Leave blank to skip"
                />
              </LiquidGlassCard>

              <View style={styles.navRow}>
                <LiquidGlassButton
                  palette={palette}
                  variant="glass"
                  size="lg"
                  label="Back"
                  onPress={() => setStep(0)}
                />
                <LiquidGlassButton
                  palette={palette}
                  variant="primary"
                  size="lg"
                  label="Continue"
                  onPress={() => setStep(2)}
                  style={styles.flex}
                />
              </View>
            </View>
          ) : step === 2 ? (
            <View style={styles.stepBlock}>
              <Text style={[styles.title, { color: palette.text }]}>Categories & Theme</Text>
              <Text style={[styles.subtitle, { color: palette.textMuted }]}>
                Pick the spending categories you want visible right away.
              </Text>

              <View style={styles.catGrid}>
                {DEFAULT_CATEGORIES.map((cat) => {
                  const selected = selectedCats.includes(cat.id);
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => toggleCategory(cat.id)}
                      style={[
                        styles.catChip,
                        {
                          backgroundColor: selected ? palette.accentSoft : palette.glassElevated,
                          borderColor: selected ? palette.accent : palette.glassBorderOuter,
                        },
                      ]}
                    >
                      <CategoryIcon name={cat.icon} color={cat.color} size={15} />
                      <Text style={[styles.chipText, { color: palette.text }]}>{cat.name}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.formGap}>
                <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Appearance</Text>
                <LiquidGlassSegmentedControl
                  palette={palette}
                  options={THEME_OPTIONS}
                  value={theme}
                  onChange={setTheme}
                />
              </LiquidGlassCard>

              <View style={styles.navRow}>
                <LiquidGlassButton
                  palette={palette}
                  variant="glass"
                  size="lg"
                  label="Back"
                  onPress={() => setStep(1)}
                />
                <LiquidGlassButton
                  palette={palette}
                  variant="primary"
                  size="lg"
                  label="Continue"
                  onPress={() => setStep(3)}
                  style={styles.flex}
                />
              </View>
            </View>
          ) : (
            <View style={styles.stepBlock}>
              <Text style={[styles.title, { color: palette.text }]}>Alerts & Security</Text>
              <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.formGap}>
                <View style={styles.switchRow}>
                  <Text style={[styles.chipText, { color: palette.text }]}>Budget Threshold Alerts</Text>
                  <Switch
                    value={budgetNotifs}
                    onValueChange={setBudgetNotifs}
                    trackColor={{ true: palette.accent }}
                  />
                </View>
                <View style={styles.switchRow}>
                  <Text style={[styles.chipText, { color: palette.text }]}>Recurring Reminders</Text>
                  <Switch
                    value={recurringNotifs}
                    onValueChange={setRecurringNotifs}
                    trackColor={{ true: palette.accent }}
                  />
                </View>
                <View style={styles.switchRow}>
                  <Text style={[styles.chipText, { color: palette.text }]}>Weekly Spending Summary</Text>
                  <Switch
                    value={weeklyNotifs}
                    onValueChange={setWeeklyNotifs}
                    trackColor={{ true: palette.accent }}
                  />
                </View>
              </LiquidGlassCard>

              <LiquidGlassCard palette={palette} variant="elevated" contentStyle={styles.formGap}>
                <View style={styles.switchRow}>
                  <View style={styles.lockCol}>
                    <View style={styles.lockTitleRow}>
                      <ShieldCheck size={16} color={palette.accent} />
                      <Text style={[styles.chipText, { color: palette.text }]}>
                        Protect with Face ID / Passcode
                      </Text>
                    </View>
                    <Text style={[styles.helperText, { color: palette.textMuted }]}>
                      Optional iOS biometric & Keychain app access lock.
                    </Text>
                  </View>
                  <Switch
                    value={enableLock}
                    onValueChange={setEnableLock}
                    trackColor={{ true: palette.accent }}
                  />
                </View>
                {enableLock ? (
                  <LiquidGlassInput
                    palette={palette}
                    value={passcode}
                    onChangeText={(v) => setPasscode(v.replace(/\D/g, '').slice(0, 6))}
                    keyboardType="number-pad"
                    secureTextEntry
                    maxLength={6}
                    placeholder="Set 4 to 6 digit fallback PIN"
                  />
                ) : null}
              </LiquidGlassCard>

              <View style={styles.navRow}>
                <LiquidGlassButton
                  palette={palette}
                  variant="glass"
                  size="lg"
                  label="Back"
                  onPress={() => setStep(2)}
                />
                <LiquidGlassButton
                  palette={palette}
                  variant="primary"
                  size="lg"
                  label="Start Pocketwise"
                  onPress={() => void handleFinishCustom()}
                  style={styles.flex}
                />
              </View>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </LiquidGlassBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 20, gap: 20, flexGrow: 1, justifyContent: 'center' },
  progressWrap: { width: '60%', alignSelf: 'center' },
  stepBlock: { gap: 16 },
  formGap: { gap: 12 },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.6, textAlign: 'center' },
  subtitle: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 13,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  fieldLabel: { fontSize: 12, fontWeight: '600' },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  lockCol: { flex: 1, gap: 2 },
  lockTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  helperText: { fontSize: 12, lineHeight: 16 },
  navRow: { flexDirection: 'row', gap: 10 },
});
