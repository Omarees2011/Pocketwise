import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  CalendarClock,
  Database,
  Download,
  FileSpreadsheet,
  Lock,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react-native';
import {
  LiquidGlassBackdrop,
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassHeader,
  LiquidGlassInput,
  LiquidGlassModal,
  LiquidGlassSegmentedControl,
  LiquidGlassSheet,
} from '../src/components/glass';
import { usePocketwise } from '../src/context/PocketwiseContext';
import {
  exportJsonBackupAndShare,
  exportTransactionsCsvAndShare,
} from '../src/services/exportService';
import { usePocketwiseTheme } from '../src/theme/colors';
import { CurrencyCode, ThemePreference } from '../src/types/finance';

const CURRENCIES: CurrencyCode[] = ['SAR', 'AED', 'USD', 'EUR', 'GBP'];
const THEMES: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];
const IMPORT_MODES: { id: 'merge' | 'replace'; label: string }[] = [
  { id: 'merge', label: 'Merge Safely' },
  { id: 'replace', label: 'Replace Existing' },
];

export default function SettingsScreen() {
  const {
    state,
    isHydrating,
    isLocked,
    updateSettings,
    configureSecurityLock,
    lockApp,
    simulateNextMonthRollover,
    importLegacyWebBackup,
    resetDemoData,
    eraseAllData,
    showToast,
  } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);
  const router = useRouter();

  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [legacyJson, setLegacyJson] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');

  if (isHydrating || !state.settings.onboardingCompleted || isLocked) {
    return null;
  }

  const handleSavePinLock = async () => {
    if (!/^\d{4,6}$/.test(newPin)) {
      Alert.alert('Invalid Passcode', 'Enter a 4 to 6 digit numeric passcode.');
      return;
    }
    await configureSecurityLock(true, newPin);
    setNewPin('');
    setPinModalVisible(false);
  };

  const handleImportLegacy = () => {
    if (!legacyJson.trim()) {
      Alert.alert('JSON Required', 'Paste your Pocketwise web localStorage JSON export.');
      return;
    }
    try {
      const summary = importLegacyWebBackup(legacyJson, importMode);
      setLegacyJson('');
      setImportModalVisible(false);
      Alert.alert('Import Complete', summary);
    } catch (err) {
      Alert.alert(
        'Import Failed',
        err instanceof Error ? err.message : 'Invalid Pocketwise JSON backup.'
      );
    }
  };

  return (
    <LiquidGlassBackdrop palette={palette}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.topSection}>
          <LiquidGlassHeader
            palette={palette}
            title="Settings"
            subtitle="Preferences, Security & SQLite Data"
            rightSlot={
              <LiquidGlassButton
                palette={palette}
                variant="primary"
                size="sm"
                label="Done"
                onPress={() => router.back()}
              />
            }
          />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Appearance & Currency */}
          <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.cardGap}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>Appearance & Currency</Text>
            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Theme</Text>
            <LiquidGlassSegmentedControl
              palette={palette}
              options={THEMES}
              value={state.settings.theme}
              onChange={(t) => updateSettings({ theme: t })}
            />

            <Text style={[styles.fieldLabel, { color: palette.textMuted, marginTop: 4 }]}>
              Primary Currency
            </Text>
            <View style={styles.chipRow}>
              {CURRENCIES.map((c) => {
                const active = state.settings.currency === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => updateSettings({ currency: c })}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.accent : palette.glassElevated,
                        borderColor: active ? palette.accent : palette.glassBorderOuter,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? palette.accentText : palette.text },
                      ]}
                    >
                      {c}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.switchRow, { borderTopColor: palette.glassBorderOuter }]}>
              <View style={styles.switchCol}>
                <Text style={[styles.rowTitle, { color: palette.text }]}>Hide Balances</Text>
                <Text style={[styles.helperText, { color: palette.textMuted }]}>
                  Mask monetary amounts across tabs
                </Text>
              </View>
              <Switch
                value={state.settings.hideBalances}
                onValueChange={(val) => updateSettings({ hideBalances: val })}
                trackColor={{ true: palette.accent }}
              />
            </View>
          </LiquidGlassCard>

          {/* Security & Biometrics */}
          <LiquidGlassCard palette={palette} variant="elevated" contentStyle={styles.cardGap}>
            <View style={styles.titleIconRow}>
              <ShieldCheck size={17} color={palette.accent} />
              <Text style={[styles.cardTitle, { color: palette.text }]}>Security & Privacy</Text>
            </View>
            <View style={styles.switchRowPlain}>
              <View style={styles.switchCol}>
                <Text style={[styles.rowTitle, { color: palette.text }]}>
                  Face ID / Keychain Passcode Lock
                </Text>
                <Text style={[styles.helperText, { color: palette.textMuted }]}>
                  Protects app access with iOS LocalAuthentication & PBKDF2-HMAC-SHA256 Keychain verifier (does not encrypt SQLite file).
                </Text>
              </View>
              <Switch
                value={state.settings.biometricLockEnabled}
                onValueChange={(val) => {
                  if (val) {
                    setPinModalVisible(true);
                  } else {
                    void configureSecurityLock(false);
                  }
                }}
                trackColor={{ true: palette.accent }}
              />
            </View>
            {state.settings.biometricLockEnabled ? (
              <View style={styles.dialogActions}>
                <LiquidGlassButton
                  palette={palette}
                  variant="glass"
                  label="Change Passcode"
                  onPress={() => {
                    setNewPin('');
                    setPinModalVisible(true);
                  }}
                  style={styles.flex}
                />
                <LiquidGlassButton
                  palette={palette}
                  variant="glass"
                  label="Lock Now"
                  icon={<Lock size={15} color={palette.text} />}
                  onPress={() => {
                    router.back();
                    lockApp();
                  }}
                  style={styles.flex}
                />
              </View>
            ) : null}

            <View style={[styles.switchRow, { borderTopColor: palette.glassBorderOuter }]}>
              <View style={styles.switchCol}>
                <Text style={[styles.rowTitle, { color: palette.text }]}>
                  Cloud AI & Receipt OCR
                </Text>
                <Text style={[styles.helperText, { color: palette.textMuted }]}>
                  Send anonymized ledger totals (never notes) to your backend Gemini endpoint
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

          {/* Notifications */}
          <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.cardGap}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>Notifications</Text>
            {(
              [
                { key: 'budgetThresholds', label: 'Budget Threshold Alerts' },
                { key: 'recurringReminders', label: 'Recurring Due Reminders' },
                { key: 'weeklyReports', label: 'Weekly Summary Reminder' },
                { key: 'savingsMilestones', label: 'Savings Goal Milestones' },
                { key: 'monthlySummaries', label: 'Monthly Rollover Summaries' },
              ] as const
            ).map((item, idx) => (
              <View
                key={item.key}
                style={[
                  styles.switchRowPlain,
                  idx > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: palette.glassBorderOuter,
                    paddingTop: 10,
                  },
                ]}
              >
                <Text style={[styles.rowTitle, { color: palette.text }]}>{item.label}</Text>
                <Switch
                  value={state.settings.notifications[item.key]}
                  onValueChange={(val) =>
                    updateSettings({
                      notifications: { ...state.settings.notifications, [item.key]: val },
                    })
                  }
                  trackColor={{ true: palette.accent }}
                />
              </View>
            ))}
          </LiquidGlassCard>

          {/* SQLite Data, Export, Rollover & Web Migration */}
          <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.cardGap}>
            <View style={styles.titleIconRow}>
              <Database size={17} color={palette.accent} />
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Data, Backup & Migration
              </Text>
            </View>

            <LiquidGlassButton
              palette={palette}
              variant="glass"
              label="Export All Transactions (CSV)"
              icon={<FileSpreadsheet size={16} color={palette.accent} />}
              onPress={() =>
                void exportTransactionsCsvAndShare(state, state.transactions, 'all')
                  .then(() => showToast('CSV exported'))
                  .catch(() => showToast('CSV export failed', 'error'))
              }
            />

            <LiquidGlassButton
              palette={palette}
              variant="glass"
              label="Export Full Backup (JSON)"
              icon={<Download size={16} color={palette.accent} />}
              onPress={() =>
                void exportJsonBackupAndShare(state)
                  .then(() => showToast('JSON backup exported'))
                  .catch(() => showToast('JSON export failed', 'error'))
              }
            />

            <LiquidGlassButton
              palette={palette}
              variant="glass"
              label="Import Web Backup JSON (pocketwise_db_v1)"
              icon={<Upload size={16} color={palette.accent} />}
              onPress={() => setImportModalVisible(true)}
            />

            <LiquidGlassButton
              palette={palette}
              variant="glass"
              label="Simulate Next Month Rollover"
              icon={<CalendarClock size={16} color={palette.accent} />}
              onPress={simulateNextMonthRollover}
            />

            <LiquidGlassButton
              palette={palette}
              variant="glass"
              label="Load / Reset 300 SAR Example Demo"
              icon={<RotateCcw size={16} color={palette.text} />}
              onPress={() =>
                Alert.alert(
                  'Reset to 300 SAR Demo',
                  'Replace current SQLite records with the 300 SAR example dataset?',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Reset Demo',
                      onPress: () => {
                        resetDemoData();
                        router.back();
                      },
                    },
                  ]
                )
              }
            />

            <LiquidGlassButton
              palette={palette}
              variant="danger"
              label="Erase All Local SQLite Data"
              icon={<Trash2 size={16} color={palette.danger} />}
              onPress={() =>
                Alert.alert(
                  'Erase All Local Data',
                  'Permanently delete all SQLite transactions, goals, budgets, receipts, and Keychain passcode?',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Erase Everything',
                      style: 'destructive',
                      onPress: () => void eraseAllData(),
                    },
                  ]
                )
              }
            />
          </LiquidGlassCard>
        </ScrollView>

        <LiquidGlassModal
          palette={palette}
          visible={pinModalVisible}
          title="Set Keychain Passcode"
          subtitle="Required as a fallback alongside Face ID / Touch ID. Stored as a salted verifier in iOS Keychain."
          onClose={() => setPinModalVisible(false)}
        >
          <LiquidGlassInput
            palette={palette}
            value={newPin}
            onChangeText={(v) => setNewPin(v.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            placeholder="4 to 6 digit PIN"
            inputStyle={styles.pinInputText}
          />
          <View style={styles.dialogActions}>
            <LiquidGlassButton
              palette={palette}
              variant="glass"
              label="Cancel"
              onPress={() => setPinModalVisible(false)}
              style={styles.flex}
            />
            <LiquidGlassButton
              palette={palette}
              variant="primary"
              label="Enable Lock"
              onPress={() => void handleSavePinLock()}
              style={styles.flex}
            />
          </View>
        </LiquidGlassModal>

        <LiquidGlassSheet
          palette={palette}
          visible={importModalVisible}
          title="Import Web JSON"
          leftLabel="Cancel"
          rightLabel="Import"
          onRightPress={handleImportLegacy}
          onClose={() => setImportModalVisible(false)}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <Text style={[styles.helperText, { color: palette.textMuted }]}>
              Paste JSON exported from the Pocketwise web prototype (`pocketwise_db_v1`) to migrate transactions, categories, budgets, goals, and recurring rules into SQLite.
            </Text>
            <LiquidGlassSegmentedControl
              palette={palette}
              options={IMPORT_MODES}
              value={importMode}
              onChange={setImportMode}
            />
            <TextInput
              value={legacyJson}
              onChangeText={setLegacyJson}
              multiline
              placeholder='{"version":1,"transactions":[...]}'
              placeholderTextColor={palette.textMuted}
              style={[
                styles.jsonArea,
                {
                  backgroundColor: palette.glassInput,
                  borderColor: palette.glassBorderOuter,
                  color: palette.text,
                },
              ]}
            />
          </ScrollView>
        </LiquidGlassSheet>
      </SafeAreaView>
    </LiquidGlassBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topSection: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  scroll: { padding: 16, gap: 14, paddingBottom: 36 },
  cardGap: { gap: 12 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  titleIconRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fieldLabel: { fontSize: 12, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  switchRowPlain: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchCol: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  helperText: { fontSize: 12, lineHeight: 17 },
  pinInputText: { letterSpacing: 2, fontVariant: ['tabular-nums'] },
  dialogActions: { flexDirection: 'row', gap: 10 },
  jsonArea: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    minHeight: 220,
    textAlignVertical: 'top',
    fontSize: 12,
  },
});
