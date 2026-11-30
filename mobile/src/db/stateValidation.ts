import { isValidDateString } from '../engine/money';
import { PocketwiseState } from '../types/finance';
import { SqliteExecutor } from './migrations';

export const MAX_SAFE_HALALAS = 1_000_000_000;
const VALID_TX_TYPES = new Set([
  'income',
  'expense',
  'refund',
  'savings_contribution',
  'savings_withdrawal',
]);

export function isValidMonthKey(month: string): boolean {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return false;
  const mon = Number(m[2]);
  return mon >= 1 && mon <= 12;
}

export function validatePocketwiseState(state: PocketwiseState): void {
  if (
    !state.settings ||
    !isValidMonthKey(state.settings.activeMonth) ||
    !isValidMonthKey(state.settings.lastRolloverMonth)
  ) {
    throw new Error('Invalid settings configuration.');
  }

  const accountIds = new Set(state.accounts.map((a) => a.id));
  const categoryIds = new Set(state.categories.map((c) => c.id));
  const goalIds = new Set(state.goals.map((g) => g.id));
  const receiptIds = new Set(state.receipts.map((r) => r.id));

  for (const acc of state.accounts) {
    if (
      !Number.isInteger(acc.initialBalanceHalalas) ||
      Math.abs(acc.initialBalanceHalalas) > MAX_SAFE_HALALAS
    ) {
      throw new Error(`Invalid initial balance for account "${acc.name}".`);
    }
  }

  for (const r of state.receipts) {
    if (!Number.isInteger(r.totalHalalas) || r.totalHalalas < 0 || r.totalHalalas > MAX_SAFE_HALALAS) {
      throw new Error(`Invalid receipt total for "${r.merchant}".`);
    }
    if (!isValidDateString(r.date)) {
      throw new Error(`Invalid receipt date "${r.date}".`);
    }
    if (!categoryIds.has(r.suggestedCategoryId)) {
      throw new Error(`Receipt "${r.id}" references a missing category.`);
    }
  }

  for (const rule of state.recurringRules) {
    if (
      !Number.isInteger(rule.amountHalalas) ||
      rule.amountHalalas <= 0 ||
      rule.amountHalalas > MAX_SAFE_HALALAS
    ) {
      throw new Error(`Invalid recurring amount for "${rule.title}".`);
    }
    if (!isValidDateString(rule.nextDueDate)) {
      throw new Error(`Invalid recurring date "${rule.nextDueDate}".`);
    }
    if (!categoryIds.has(rule.categoryId) || !accountIds.has(rule.accountId)) {
      throw new Error(`Recurring rule "${rule.title}" has missing category or account.`);
    }
    if (rule.goalId && !goalIds.has(rule.goalId)) {
      throw new Error(`Recurring rule "${rule.title}" references a deleted goal.`);
    }
  }

  for (const tx of state.transactions) {
    if (!VALID_TX_TYPES.has(tx.type)) {
      throw new Error(`Invalid transaction type "${tx.type}".`);
    }
    if (
      !Number.isInteger(tx.amountHalalas) ||
      tx.amountHalalas <= 0 ||
      tx.amountHalalas > MAX_SAFE_HALALAS
    ) {
      throw new Error(`Invalid transaction amount for "${tx.description}".`);
    }
    if (!isValidDateString(tx.date)) {
      throw new Error(`Invalid transaction date "${tx.date}".`);
    }
    if (!categoryIds.has(tx.categoryId) || !accountIds.has(tx.accountId)) {
      throw new Error(`Transaction "${tx.description}" references a missing category or account.`);
    }
    if (tx.goalId && !goalIds.has(tx.goalId)) {
      throw new Error(`Transaction "${tx.description}" references a deleted goal.`);
    }
    if (tx.receiptId && !receiptIds.has(tx.receiptId)) {
      throw new Error(`Transaction "${tx.description}" references a missing receipt.`);
    }
  }

  for (const g of state.goals) {
    if (
      !Number.isInteger(g.targetAmountHalalas) ||
      g.targetAmountHalalas <= 0 ||
      g.targetAmountHalalas > MAX_SAFE_HALALAS
    ) {
      throw new Error(`Invalid target amount for goal "${g.name}".`);
    }
    if (
      !Number.isInteger(g.savedAmountHalalas) ||
      g.savedAmountHalalas < 0 ||
      g.savedAmountHalalas > MAX_SAFE_HALALAS
    ) {
      throw new Error(`Invalid saved amount for goal "${g.name}".`);
    }
  }

  for (const [catId, limit] of Object.entries(state.budget.categoryBudgets)) {
    if (!categoryIds.has(catId)) {
      throw new Error(`Category budget references missing category "${catId}".`);
    }
    if (!Number.isInteger(limit) || limit < 0 || limit > MAX_SAFE_HALALAS) {
      throw new Error(`Invalid category budget limit for "${catId}".`);
    }
  }
}

export async function reassignAndDeleteCategoryWithDb(
  sourceCategoryId: string,
  targetCategoryId: string,
  db: SqliteExecutor
): Promise<void> {
  if (sourceCategoryId === targetCategoryId) {
    throw new Error('Target category must be different from the deleted category.');
  }
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.withTransactionAsync(async () => {
    const targetRows = await db.getAllAsync<{ id: string }>(
      'SELECT id FROM categories WHERE id = ?;',
      [targetCategoryId]
    );
    if (targetRows.length === 0) {
      throw new Error('Replacement category does not exist.');
    }
    await db.runAsync('UPDATE transactions SET category_id = ? WHERE category_id = ?;', [
      targetCategoryId,
      sourceCategoryId,
    ]);
    await db.runAsync('UPDATE recurring_rules SET category_id = ? WHERE category_id = ?;', [
      targetCategoryId,
      sourceCategoryId,
    ]);
    await db.runAsync('UPDATE receipts SET suggested_category_id = ? WHERE suggested_category_id = ?;', [
      targetCategoryId,
      sourceCategoryId,
    ]);
    await db.runAsync('DELETE FROM category_budgets WHERE category_id = ?;', [sourceCategoryId]);
    await db.runAsync('DELETE FROM categories WHERE id = ?;', [sourceCategoryId]);
  });
}
