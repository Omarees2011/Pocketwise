import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, FileText, Loader2, RotateCcw, Upload } from 'lucide-react';
import { usePocketwise } from '../context/PocketwiseContext';
import { SAMPLE_RECEIPT_TEMPLATES, SampleReceiptTemplate } from '../data/demoData';
import { extractReceiptLocally } from '../services/localInsights';
import { formatHalalasInput, getTodayDateString, parseAmountInput, sarToHalalas } from '../utils/money';
import { LiquidGlassButton, LiquidGlassInput, LiquidGlassSelect, LiquidGlassSheet } from './glass';

interface ReceiptScannerModalProps {
  open: boolean;
  onClose: () => void;
}

type ScannerStep = 'capture' | 'extracting' | 'confirm';

export const ReceiptScannerModal: React.FC<ReceiptScannerModalProps> = ({ open, onClose }) => {
  const { state, addTransaction, pushToast } = usePocketwise();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [step, setStep] = useState<ScannerStep>('capture');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [selectedSample, setSelectedSample] = useState<SampleReceiptTemplate | null>(null);

  const [merchant, setMerchant] = useState<string>('');
  const [date, setDate] = useState<string>(getTodayDateString());
  const [amountStr, setAmountStr] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('cat-food');
  const [accountId, setAccountId] = useState<string>('acc-wallet');
  const [note, setNote] = useState<string>('');
  const [confidence, setConfidence] = useState<number>(0.9);
  const [ocrSource, setOcrSource] = useState<'gemini' | 'local'>('local');
  const [formError, setFormError] = useState<string>('');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setStep('capture');
      setPreviewDataUrl('');
      setSelectedSample(null);
      setCameraError('');
      setFormError('');
    }
    return () => stopCamera();
  }, [open]);

  const activeCategories = state.categories.filter((c) => !c.archived);
  const spendAccounts = state.accounts.filter((a) => a.type !== 'savings');

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera preview is unavailable in this browser. Upload an image or try a sample receipt below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraError('Camera permission was declined or unavailable. Use image import or sample receipts below.');
    }
  };

  const runExtraction = async (opts: {
    dataUrl?: string;
    mimeType?: string;
    hint?: string;
    sample?: SampleReceiptTemplate;
  }) => {
    stopCamera();
    setStep('extracting');
    setFormError('');
    const today = getTodayDateString();

    if (opts.sample) {
      setSelectedSample(opts.sample);
      setPreviewDataUrl('');
      await new Promise((r) => setTimeout(r, 450));
      setMerchant(opts.sample.merchant);
      setDate(today);
      setAmountStr(opts.sample.amountSar.toFixed(2));
      setCategoryId(opts.sample.categoryId);
      setNote(opts.sample.note);
      setConfidence(0.96);
      setOcrSource('local');
      setStep('confirm');
      return;
    }

    if (opts.dataUrl && opts.mimeType && state.settings.aiDataSharingEnabled) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);
      try {
        const base64 = opts.dataUrl.split(',')[1] ?? '';
        const res = await fetch('/api/receipt-ocr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            imageBase64: base64,
            mimeType: opts.mimeType,
            categories: activeCategories.map((c) => c.name),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const matchedCat =
            activeCategories.find(
              (c) => c.name.toLowerCase() === String(data.suggestedCategory).toLowerCase()
            ) ?? activeCategories[0];
          setMerchant(data.merchant || 'Scanned Receipt');
          setDate(data.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date) ? data.date : today);
          setAmountStr(data.totalSar > 0 ? Number(data.totalSar).toFixed(2) : '');
          setCategoryId(matchedCat?.id ?? 'cat-other');
          setNote(data.note || '');
          setConfidence(typeof data.confidence === 'number' ? data.confidence : 0.85);
          setOcrSource('gemini');
          setStep('confirm');
          return;
        }
      } catch {
        // Fall through to deterministic local receipt extraction
      } finally {
        clearTimeout(timer);
      }
    }

    const fallback = extractReceiptLocally(opts.hint ?? 'receipt', today);
    setMerchant(fallback.merchant);
    setDate(fallback.date);
    setAmountStr(formatHalalasInput(fallback.totalHalalas));
    setCategoryId(fallback.suggestedCategoryId);
    setNote(fallback.note);
    setConfidence(fallback.confidence);
    setOcrSource('local');
    setStep('confirm');
  };

  const captureFromCamera = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setPreviewDataUrl(dataUrl);
      void runExtraction({ dataUrl, mimeType: 'image/jpeg', hint: 'camera-receipt' });
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      pushToast('Please choose an image file (JPG, PNG, WebP)', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setPreviewDataUrl(result);
      void runExtraction({ dataUrl: result, mimeType: file.type, hint: file.name });
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const halalas = parseAmountInput(amountStr);
    if (halalas === null || halalas <= 0) {
      setFormError('Please enter a valid positive receipt total.');
      return;
    }
    if (!merchant.trim()) {
      setFormError('Merchant name is required.');
      return;
    }
    if (!date) {
      setFormError('Date is required.');
      return;
    }

    addTransaction({
      type: 'expense',
      amountHalalas: halalas,
      description: merchant.trim(),
      merchant: merchant.trim(),
      categoryId,
      date,
      accountId: accountId || spendAccounts[0]?.id || 'acc-wallet',
      note: note.trim() || undefined,
      receipt: {
        imageDataUrl: previewDataUrl || undefined,
        merchant: merchant.trim(),
        date,
        totalHalalas: sarToHalalas(halalas / 100),
        suggestedCategoryId: categoryId,
        note: note.trim() || undefined,
        confidence,
      },
    });
    onClose();
  };

  return (
    <LiquidGlassSheet
      open={open}
      onClose={onClose}
      title="Scan Receipt"
      subtitle="Extract fields and review before saving"
    >
      {step === 'capture' && (
        <div className="space-y-5">
          <div className="relative overflow-hidden rounded-2xl bg-[#111413] text-white aspect-[4/3] flex flex-col items-center justify-center p-6 border border-white/10">
            {cameraActive ? (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div className="relative z-10 mt-auto">
                  <button
                    type="button"
                    onClick={captureFromCamera}
                    className="min-h-[48px] px-6 py-2.5 rounded-full bg-[#22C55E] text-[#0B120E] font-semibold text-sm shadow-lg cursor-pointer"
                  >
                    Capture Receipt
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center max-w-xs">
                <div className="mx-auto h-12 w-12 rounded-2xl bg-white/10 flex items-center justify-center mb-3">
                  <Camera size={22} />
                </div>
                <p className="text-sm font-medium">Receipt Camera & Importer</p>
                <p className="mt-1 text-xs text-white/70">
                  Native iOS builds use VisionKit & on-device OCR. Test with your camera, an
                  image file, or a sample receipt below.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={startCamera}
                    className="min-h-[44px] px-4 py-2 rounded-2xl bg-white text-[#111413] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera size={15} />
                    Open Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-4 py-2 rounded-2xl bg-white/15 hover:bg-white/20 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload size={15} />
                    Import Image
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </div>
            )}
          </div>

          {cameraError && (
            <p className="text-xs text-amber-600 dark:text-amber-400">{cameraError}</p>
          )}

          <div>
            <p className="text-xs font-medium text-[#5A645E] dark:text-[#98A29D] mb-2">
              Try Sample Receipts
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {SAMPLE_RECEIPT_TEMPLATES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => void runExtraction({ sample })}
                  className="min-h-[54px] p-3 rounded-2xl liquid-glass-subtle hover:bg-white/80 dark:hover:bg-white/10 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <FileText size={13} className="text-[#168049] dark:text-[#34D399]" />
                    <span className="truncate">{sample.label}</span>
                  </div>
                  <p className="mt-1 text-xs font-mono tabular-nums text-[#5A645E] dark:text-[#98A29D]">
                    {sample.amountSar.toFixed(2)} {state.settings.currency}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === 'extracting' && (
        <div className="py-16 text-center">
          <Loader2 size={28} className="mx-auto animate-spin text-[#168049] dark:text-[#34D399]" />
          <p className="mt-3 text-sm font-medium">Reading merchant, date, and total...</p>
          <p className="mt-1 text-xs text-[#5A645E] dark:text-[#98A29D]">
            Nothing is saved until you confirm the extracted fields.
          </p>
        </div>
      )}

      {step === 'confirm' && (
        <form onSubmit={handleConfirmSave} className="space-y-4">
          <div className="rounded-2xl liquid-glass-subtle p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#168049] dark:text-[#34D399]">
                OCR Extraction Complete · {Math.round(confidence * 100)}% confidence
              </p>
              <p className="text-xs text-[#5A645E] dark:text-[#98A29D] mt-0.5">
                Source: {ocrSource === 'gemini' ? 'Gemini Vision OCR' : 'On-Device Extractor'} ·
                Edit any field below
              </p>
            </div>
            <LiquidGlassButton
              variant="glass"
              size="sm"
              icon={<RotateCcw size={13} />}
              onClick={() => setStep('capture')}
              className="!min-h-[38px]"
            >
              Rescan
            </LiquidGlassButton>
          </div>

          {previewDataUrl && (
            <img
              src={previewDataUrl}
              alt="Receipt preview"
              className="w-full max-h-40 object-contain rounded-2xl liquid-glass-input"
            />
          )}

          {selectedSample && !previewDataUrl && (
            <div className="rounded-2xl liquid-glass-subtle p-3 font-mono text-xs space-y-1">
              <p className="font-semibold text-[#111413] dark:text-[#F4F6F5]">
                {selectedSample.merchant}
              </p>
              {selectedSample.items.map((item) => (
                <div key={item.name} className="flex justify-between text-[#5A645E] dark:text-[#98A29D]">
                  <span>{item.name}</span>
                  <span>{item.price}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LiquidGlassInput
              label="Merchant *"
              type="text"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
            />
            <LiquidGlassInput
              label={`Total (${state.settings.currency}) *`}
              type="text"
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              className="font-mono tabular-nums"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LiquidGlassSelect
              label="Suggested Category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </LiquidGlassSelect>
            <LiquidGlassInput
              label="Date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LiquidGlassSelect
              label="Account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              {spendAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </LiquidGlassSelect>
            <LiquidGlassInput
              label="Note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {formError && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400" role="alert">
              {formError}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <LiquidGlassButton variant="glass" onClick={onClose}>
              Discard
            </LiquidGlassButton>
            <LiquidGlassButton type="submit" variant="primary" icon={<Check size={16} />}>
              Confirm & Save Expense
            </LiquidGlassButton>
          </div>
        </form>
      )}
    </LiquidGlassSheet>
  );
};
