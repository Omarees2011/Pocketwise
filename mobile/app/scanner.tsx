import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Check, ImagePlus, Receipt, X } from 'lucide-react-native';
import { CategoryIcon } from '../src/components/CategoryIcon';
import {
  LiquidGlassBackdrop,
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassHeader,
  LiquidGlassIconButton,
  LiquidGlassInput,
} from '../src/components/glass';
import { usePocketwise } from '../src/context/PocketwiseContext';
import { SAMPLE_RECEIPT_TEMPLATES } from '../src/engine/demoData';
import {
  CURRENCY_META,
  formatHalalasInput,
  getTodayDateString,
  isValidDateString,
  parseAmountInput,
} from '../src/engine/money';
import { extractReceiptOcr } from '../src/services/aiService';
import { usePocketwiseTheme } from '../src/theme/colors';

export default function ReceiptScannerScreen() {
  const { state, isHydrating, isLocked, addTransaction } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);
  const router = useRouter();
  const cameraRef = useRef<CameraView | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [cameraOpen, setCameraOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | undefined>();
  const [ocrSource, setOcrSource] = useState<'gemini' | 'local'>('local');
  const [ocrNotice, setOcrNotice] = useState<string | undefined>();
  const [confidence, setConfidence] = useState(0.85);

  const [merchant, setMerchant] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [date, setDate] = useState(getTodayDateString());
  const [categoryId, setCategoryId] = useState('cat-food');
  const [accountId, setAccountId] = useState(
    state.accounts.find((a) => a.type !== 'savings')?.id ?? 'acc-wallet'
  );
  const [note, setNote] = useState('');

  if (isHydrating || !state.settings.onboardingCompleted || isLocked) {
    return null;
  }

  const today = getTodayDateString();
  const activeCategories = state.categories.filter((c) => !c.archived);
  const spendAccounts = state.accounts.filter((a) => a.type !== 'savings');

  const applyExtraction = async (opts: {
    uri?: string;
    base64?: string;
    mimeType?: string;
    hint?: string;
  }) => {
    setProcessing(true);
    setOcrNotice(undefined);
    try {
      const res = await extractReceiptOcr(
        {
          base64: opts.base64,
          mimeType: opts.mimeType,
          hint: opts.hint,
          today,
        },
        state
      );
      setPreviewUri(opts.uri);
      setMerchant(res.merchant);
      setAmountStr(res.totalHalalas > 0 ? formatHalalasInput(res.totalHalalas) : '');
      setDate(res.date);
      setCategoryId(res.suggestedCategoryId);
      setNote(res.note);
      setConfidence(res.confidence);
      setOcrSource(res.source);
      setOcrNotice(res.errorMessage);
      setReviewMode(true);
    } finally {
      setProcessing(false);
    }
  };

  const handleCapturePhoto = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.7,
        base64: true,
      });
      setCameraOpen(false);
      if (photo?.uri) {
        await applyExtraction({
          uri: photo.uri,
          base64: photo.base64 ?? undefined,
          mimeType: 'image/jpeg',
          hint: 'camera receipt',
        });
      }
    } catch {
      Alert.alert('Camera Error', 'Unable to capture photo. Try picking from your library.');
    }
  };

  const handlePickImage = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      base64: true,
    });
    if (!res.canceled && res.assets[0]) {
      const asset = res.assets[0];
      await applyExtraction({
        uri: asset.uri,
        base64: asset.base64 ?? undefined,
        mimeType: asset.mimeType || 'image/jpeg',
        hint: asset.fileName || 'library receipt',
      });
    }
  };

  const handleConfirmSave = async () => {
    const halalas = parseAmountInput(amountStr);
    if (!halalas || !merchant.trim()) {
      Alert.alert('Verify Receipt', 'Confirm merchant name and a valid total amount before saving.');
      return;
    }
    if (!isValidDateString(date)) {
      Alert.alert('Invalid Date', 'Enter date as YYYY-MM-DD.');
      return;
    }
    await addTransaction({
      type: 'expense',
      amountHalalas: halalas,
      description: merchant.trim(),
      merchant: merchant.trim(),
      categoryId,
      accountId,
      date,
      note: note.trim() || undefined,
      receipt: {
        imageUri: previewUri,
        merchant: merchant.trim(),
        date,
        totalHalalas: halalas,
        suggestedCategoryId: categoryId,
        note: note.trim() || undefined,
        confidence,
      },
    });
    router.back();
  };

  if (cameraOpen) {
    return (
      <SafeAreaView style={styles.cameraContainer}>
        <CameraView ref={cameraRef} style={styles.cameraView} facing="back">
          <View style={styles.cameraTop}>
            <Pressable onPress={() => setCameraOpen(false)} style={styles.camCloseBtn}>
              <X size={22} color="#FFFFFF" />
            </Pressable>
          </View>
          <View style={styles.cameraBottom}>
            <Pressable onPress={handleCapturePhoto} style={styles.shutterOuter}>
              <View style={styles.shutterInner} />
            </Pressable>
          </View>
        </CameraView>
      </SafeAreaView>
    );
  }

  return (
    <LiquidGlassBackdrop palette={palette}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.topSection}>
          <LiquidGlassHeader
            palette={palette}
            title="Receipt Scanner"
            subtitle={reviewMode ? 'Confirm extracted details' : 'Camera, Photos, or Sample'}
            rightSlot={
              reviewMode ? (
                <LiquidGlassButton
                  palette={palette}
                  variant="primary"
                  size="sm"
                  label="Save"
                  onPress={() => void handleConfirmSave()}
                />
              ) : (
                <LiquidGlassIconButton
                  palette={palette}
                  size="sm"
                  onPress={() => router.back()}
                  accessibilityLabel="Close scanner"
                >
                  <X size={17} color={palette.text} />
                </LiquidGlassIconButton>
              )
            }
          />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {processing ? (
            <LiquidGlassCard palette={palette} variant="elevated" contentStyle={styles.cardGap}>
              <ActivityIndicator size="large" color={palette.accent} />
              <Text style={[styles.centerTitle, { color: palette.text }]}>
                Reading receipt details…
              </Text>
            </LiquidGlassCard>
          ) : !reviewMode ? (
            <>
              <LiquidGlassCard palette={palette} variant="hero" reflection contentStyle={styles.cardGap}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Capture or Import Receipt
                </Text>
                <Text style={[styles.helperText, { color: palette.textMuted }]}>
                  Every scanned receipt opens an editable verification step before anything is written to SQLite.
                </Text>
                <View style={styles.btnRow}>
                  <LiquidGlassButton
                    palette={palette}
                    variant="primary"
                    size="lg"
                    label="Camera"
                    icon={<Camera size={17} color={palette.accentText} />}
                    onPress={async () => {
                      if (!permission?.granted) {
                        const req = await requestPermission();
                        if (!req.granted) {
                          Alert.alert(
                            'Camera Permission Required',
                            'Enable camera access in iOS Settings or choose a photo from your library.'
                          );
                          return;
                        }
                      }
                      setCameraOpen(true);
                    }}
                    style={styles.flex}
                  />
                  <LiquidGlassButton
                    palette={palette}
                    variant="glass"
                    size="lg"
                    label="Photos"
                    icon={<ImagePlus size={17} color={palette.text} />}
                    onPress={() => void handlePickImage()}
                    style={styles.flex}
                  />
                </View>
              </LiquidGlassCard>

              <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.cardGap}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Sample Saudi Receipts
                </Text>
                <View style={styles.sampleList}>
                  {SAMPLE_RECEIPT_TEMPLATES.map((tpl) => (
                    <Pressable
                      key={tpl.id}
                      onPress={() => {
                        setPreviewUri(undefined);
                        setMerchant(tpl.merchant);
                        setAmountStr(formatHalalasInput(tpl.amountHalalas));
                        setDate(today);
                        setCategoryId(tpl.categoryId);
                        setNote(tpl.note);
                        setOcrSource('local');
                        setOcrNotice('Sample receipt loaded — review & confirm before saving.');
                        setReviewMode(true);
                      }}
                      style={[
                        styles.sampleRow,
                        {
                          backgroundColor: palette.glassSubtle,
                          borderColor: palette.glassBorderOuter,
                        },
                      ]}
                    >
                      <Receipt size={18} color={palette.accent} />
                      <View style={styles.flex}>
                        <Text style={[styles.sampleTitle, { color: palette.text }]}>{tpl.label}</Text>
                        <Text style={[styles.helperText, { color: palette.textMuted }]}>
                          {tpl.note}
                        </Text>
                      </View>
                      <Text style={[styles.samplePrice, { color: palette.text }]}>
                        {formatHalalasInput(tpl.amountHalalas)}{' '}
                        {CURRENCY_META[state.settings.currency].code}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </LiquidGlassCard>
            </>
          ) : (
            <>
              {previewUri ? (
                <Image source={{ uri: previewUri }} style={styles.previewImg} resizeMode="cover" />
              ) : null}

              <LiquidGlassCard
                palette={palette}
                variant="subtle"
                contentStyle={styles.noticeContent}
              >
                <Check size={16} color={palette.accent} />
                <Text style={[styles.noticeText, { color: palette.text }]}>
                  {ocrNotice ??
                    (ocrSource === 'gemini'
                      ? 'Extracted via Gemini OCR — review all fields before saving.'
                      : 'Verify merchant, total, and category before saving.')}
                </Text>
              </LiquidGlassCard>

              <LiquidGlassCard palette={palette} variant="surface" contentStyle={styles.formGap}>
                <LiquidGlassInput
                  palette={palette}
                  label="Merchant"
                  value={merchant}
                  onChangeText={setMerchant}
                />
                <LiquidGlassInput
                  palette={palette}
                  label={`Total (${state.settings.currency})`}
                  value={amountStr}
                  onChangeText={setAmountStr}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                />
                <LiquidGlassInput
                  palette={palette}
                  label="Date (YYYY-MM-DD)"
                  value={date}
                  onChangeText={setDate}
                />
                <LiquidGlassInput
                  palette={palette}
                  label="Note"
                  value={note}
                  onChangeText={setNote}
                />
              </LiquidGlassCard>

              <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Category</Text>
              <View style={styles.catGrid}>
                {activeCategories.map((cat) => (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategoryId(cat.id)}
                    style={[
                      styles.catChip,
                      {
                        backgroundColor:
                          categoryId === cat.id ? palette.accentSoft : palette.glassElevated,
                        borderColor:
                          categoryId === cat.id ? palette.accent : palette.glassBorderOuter,
                      },
                    ]}
                  >
                    <CategoryIcon name={cat.icon} color={cat.color} size={15} />
                    <Text style={[styles.catText, { color: palette.text }]}>{cat.name}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Account</Text>
              <View style={styles.catGrid}>
                {spendAccounts.map((acc) => (
                  <Pressable
                    key={acc.id}
                    onPress={() => setAccountId(acc.id)}
                    style={[
                      styles.catChip,
                      {
                        backgroundColor:
                          accountId === acc.id ? palette.accent : palette.glassElevated,
                        borderColor:
                          accountId === acc.id ? palette.accent : palette.glassBorderOuter,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.catText,
                        { color: accountId === acc.id ? palette.accentText : palette.text },
                      ]}
                    >
                      {acc.name}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.btnRow}>
                <LiquidGlassButton
                  palette={palette}
                  variant="glass"
                  size="lg"
                  label="Scan Another"
                  onPress={() => setReviewMode(false)}
                  style={styles.flex}
                />
                <LiquidGlassButton
                  palette={palette}
                  variant="primary"
                  size="lg"
                  label="Confirm & Save"
                  onPress={() => void handleConfirmSave()}
                  style={styles.flex}
                />
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </LiquidGlassBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topSection: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  scroll: { padding: 16, gap: 14, paddingBottom: 36 },
  cardGap: { gap: 10 },
  formGap: { gap: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  centerTitle: { fontSize: 14, fontWeight: '600', textAlign: 'center', marginTop: 8 },
  helperText: { fontSize: 12, lineHeight: 17 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  sampleList: { gap: 8 },
  sampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  sampleTitle: { fontSize: 14, fontWeight: '600' },
  samplePrice: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  previewImg: { width: '100%', height: 210, borderRadius: 16 },
  noticeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
  },
  noticeText: { flex: 1, fontSize: 12, fontWeight: '600', lineHeight: 17 },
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
  catText: { fontSize: 13, fontWeight: '600' },
  cameraContainer: { flex: 1, backgroundColor: '#000' },
  cameraView: { flex: 1, justifyContent: 'space-between' },
  cameraTop: { padding: 16, alignItems: 'flex-start' },
  camCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBottom: { paddingBottom: 34, alignItems: 'center' },
  shutterOuter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
  },
});
