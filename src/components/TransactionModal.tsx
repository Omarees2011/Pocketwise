import React, { useEffect, useState } from 'react';
import { Receipt, Trash2 } from 'lucide-react';
import { usePocketwise } from '../context/PocketwiseContext';
import { Transaction, TransactionType } from '../types/finance';
import { formatHalalasInput, getTodayDateString, parseAmountInput } from '../utils/money';
import { ConfirmDialog } from './ConfirmDialog';
import {
  LiquidGlassButton,
  LiquidGlassIconButton,
  LiquidGlassInput,
  LiquidGlassSegmentedControl,
  LiquidGlassSelect,
  LiquidGlassSheet,
} from './glass';

interface TransactionModalProps {
  open: boolean;
  initialType?: TransactionType;
  editingTransaction?: Transaction | null;
  onClose: () => void;
}

const TX_TYPES: { id: TransactionType; label: string }[] = [
  { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Income' },
  { id: 'refund', label: 'Refund' },
  { id: 'savings_contribution', label: 'Save' },
  { id: 'savings_withdrawal', label: 'Withdraw' },
];

export const TransactionModal: React.FC<TransactionModalProps> = ({
  open,
  initialType = 'expense',
  editingTransaction,
  onClose,
}) => {
  const { state, addTransaction, updateTransaction, deleteTransaction } = usePocketwise();

  const activeCategories = state.categories.filter((c) => !c.archived);
  const spendAccounts = state.accounts.filter((a) => a.type !== 'savings');

  const [type, setType] = useState<TransactionType>(initialType);
  const [amountStr, setAmountStr] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [merchant, setMerchant] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>(activeCategories[0]?.id ?? 'cat-food');
  const [date, setDate] = useState<string>(getTodayDateString());
  const [accountId, setAccountId] = useState<string>(spendAccounts[0]?.id ?? 'acc-wallet');
  const [goalId, setGoalId] = useState<string>(state.goals[0]?.id ?? '');
  const [note, setNote] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDeleteOpen(false);
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountStr(formatHalalasInput(editingTransaction.amountHalalas));
      setDescription(editingTransaction.description);
      setMerchant(editingTransaction.merchant);
      setCategoryId(editingTransaction.categoryId);
      setDate(editingTransaction.date);
      setAccountId(editingTransaction.accountId);
      setGoalId(editingTransaction.goalId ?? state.goals[0]?.id ?? '');
      setNote(editingTransaction.note ?? '');
    } else {
      setType(initialType);
      setAmountStr('');
      setDescription('');
      setMerchant('');
      setCategoryId(activeCategories[0]?.id ?? 'cat-food');
      setDate(getTodayDateString());
      setAccountId(spendAccounts[0]?.id ?? 'acc-wallet');
      setGoalId(state.goals[0]?.id ?? '');
      setNote('');
    }
  }, [open, editingTransaction, initialType]);

  const isSavingsTransfer = type === 'savings_contribution' || type === 'savings_withdrawal';
  const linkedReceipt = editingTransaction?.receiptId
    ? state.receipts.find((r) => r.id === editingTransaction.receiptId)
    : undefined;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const halalas = parseAmountInput(amountStr);
    if (halalas === null || halalas <= 0) {
      setError('Enter a valid positive amount (e.g., 24.50).');
      return;
    }

    if (!description.trim()) {
      setError('Description is required.');
      return;
    }

    if (!date) {
      setError('Please select a valid date.');
      return;
    }

    if (!accountId) {
      setError('Please select an account.');
      return;
    }

    const payload = {
      type,
      amountHalalas: halalas,
      description: description.trim(),
      merchant: merchant.trim() || description.trim(),
      categoryId: isSavingsTransfer ? 'cat-other' : categoryId,
      date,
      accountId,
      goalId: isSavingsTransfer && goalId ? goalId : undefined,
      note: note.trim() || undefined,
    };

    if (editingTransaction) {
      updateTransaction(editingTransaction.id, payload);
    } else {
      addTransaction(payload);
    }
    onClose();
  };

  return (
    <>
      <LiquidGlassSheet
        open={open}
        onClose={onClose}
        title={editingTransaction ? 'Edit Transaction' : 'Add Transaction'}
        headerRight={
          editingTransaction ? (
            <LiquidGlassIconButton
              variant="danger"
              onClick={() => setConfirmDeleteOpen(true)}
              aria-label="Delete transaction"
            >
              <Trash2 size={18} />
            </LiquidGlassIconButton>
          ) : undefined
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <LiquidGlassSegmentedControl
            fullWidth
            size="sm"
            value={type}
            onChange={setType}
            options={TX_TYPES}
          />

          <LiquidGlassInput
            label={`Amount (${state.settings.currency})`}
            type="text"
            inputMode="decimal"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            placeholder="0.00"
            autoFocus
            className="min-h-[52px] text-2xl font-semibold font-mono tabular-nums"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LiquidGlassInput
              label="Description *"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={type === 'income' ? 'e.g., Monthly Allowance' : 'e.g., Lunch with friends'}
            />
            <LiquidGlassInput
              label="Merchant / Source"
              type="text"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="e.g., Al Baik, Jarir, Family"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {!isSavingsTransfer ? (
              <LiquidGlassSelect
                label="Category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {activeCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </LiquidGlassSelect>
            ) : (
              <LiquidGlassSelect
                label="Savings Goal"
                value={goalId}
                onChange={(e) => setGoalId(e.target.value)}
              >
                <option value="">General Savings Vault</option>
                {state.goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </LiquidGlassSelect>
            )}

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
              {spendAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </LiquidGlassSelect>

            <LiquidGlassInput
              label="Note (Optional)"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional details"
            />
          </div>

          {linkedReceipt && (
            <div className="rounded-2xl liquid-glass-subtle p-3.5 flex items-center gap-3">
              <Receipt size={18} className="text-[#168049] dark:text-[#34D399] shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium">Attached Receipt · {linkedReceipt.merchant}</p>
                <p className="text-xs text-[#5A645E] dark:text-[#98A29D] truncate">
                  Extracted on {linkedReceipt.date} ({Math.round(linkedReceipt.confidence * 100)}% match)
                </p>
              </div>
              {linkedReceipt.imageDataUrl && (
                <img
                  src={linkedReceipt.imageDataUrl}
                  alt="Attached receipt"
                  className="h-12 w-12 rounded-lg object-cover border border-black/10 dark:border-white/10"
                />
              )}
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <LiquidGlassButton variant="glass" onClick={onClose}>
              Cancel
            </LiquidGlassButton>
            <LiquidGlassButton type="submit" variant="primary">
              {editingTransaction ? 'Save Changes' : 'Save Transaction'}
            </LiquidGlassButton>
          </div>
        </form>
      </LiquidGlassSheet>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Transaction?"
        description="This will remove the transaction and immediately recalculate your available balance, savings, and monthly budget."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          if (editingTransaction) {
            deleteTransaction(editingTransaction.id);
          }
          setConfirmDeleteOpen(false);
          onClose();
        }}
      />
    </>
  );
};
