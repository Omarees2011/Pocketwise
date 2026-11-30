import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { buildTransactionsCsv } from '../engine/calculations';
import { PocketwiseState, Transaction } from '../types/finance';

function getDocDir(): string {
  const dir = FileSystem.documentDirectory;
  if (!dir) {
    throw new Error('Document storage directory is unavailable.');
  }
  return dir;
}

export async function exportTransactionsCsvAndShare(
  state: PocketwiseState,
  transactions: Transaction[],
  label: string
): Promise<string> {
  const csv = buildTransactionsCsv(state, transactions);
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileUri = `${getDocDir()}pocketwise-${safeLabel}.csv`;
  await FileSystem.writeAsStringAsync(fileUri, csv, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'text/csv',
      dialogTitle: 'Export Pocketwise CSV',
      UTI: 'public.comma-separated-values-text',
    });
  }
  return fileUri;
}

export async function exportJsonBackupAndShare(state: PocketwiseState): Promise<string> {
  const json = JSON.stringify(state, null, 2);
  const fileUri = `${getDocDir()}pocketwise-backup-${state.settings.activeMonth}.json`;
  await FileSystem.writeAsStringAsync(fileUri, json, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/json',
      dialogTitle: 'Export Pocketwise Backup',
      UTI: 'public.json',
    });
  }
  return fileUri;
}

export async function persistReceiptImageLocally(sourceUri: string): Promise<string> {
  const receiptsDir = `${getDocDir()}receipts/`;
  const info = await FileSystem.getInfoAsync(receiptsDir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(receiptsDir, { intermediates: true });
  }
  const rawExt = sourceUri.split('.').pop()?.split('?')[0] || 'jpg';
  const ext = rawExt.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'jpg';
  const targetUri = `${receiptsDir}receipt-${Date.now()}.${ext}`;
  await FileSystem.copyAsync({ from: sourceUri, to: targetUri });
  return targetUri;
}

export async function deleteAllReceiptFiles(): Promise<void> {
  try {
    const receiptsDir = `${getDocDir()}receipts/`;
    const info = await FileSystem.getInfoAsync(receiptsDir);
    if (info.exists) {
      await FileSystem.deleteAsync(receiptsDir, { idempotent: true });
    }
  } catch {
    // Ignore cleanup errors
  }
}
