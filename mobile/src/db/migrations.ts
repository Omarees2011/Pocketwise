export interface MigrationStep {
  version: number;
  name: string;
  statements: string[];
}

export const SQLITE_MIGRATIONS: MigrationStep[] = [
  {
    version: 1,
    name: 'v1_initial_schema',
    statements: [
      `PRAGMA foreign_keys = ON;`,
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS app_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        currency TEXT NOT NULL DEFAULT 'SAR',
        theme TEXT NOT NULL DEFAULT 'system',
        hide_balances INTEGER NOT NULL DEFAULT 0,
        biometric_lock_enabled INTEGER NOT NULL DEFAULT 0,
        has_pin_configured INTEGER NOT NULL DEFAULT 0,
        ai_data_sharing_enabled INTEGER NOT NULL DEFAULT 0,
        ai_consent_asked INTEGER NOT NULL DEFAULT 0,
        onboarding_completed INTEGER NOT NULL DEFAULT 0,
        is_demo_mode INTEGER NOT NULL DEFAULT 0,
        active_month TEXT NOT NULL,
        last_rollover_month TEXT NOT NULL,
        notif_budget_thresholds INTEGER NOT NULL DEFAULT 1,
        notif_recurring_reminders INTEGER NOT NULL DEFAULT 1,
        notif_weekly_reports INTEGER NOT NULL DEFAULT 1,
        notif_savings_milestones INTEGER NOT NULL DEFAULT 1,
        notif_monthly_summaries INTEGER NOT NULL DEFAULT 1
      );`,
      `CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('checking', 'cash', 'savings')),
        initial_balance_halalas INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS income_sources (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        default_amount_halalas INTEGER NOT NULL DEFAULT 0,
        frequency TEXT NOT NULL,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        is_active INTEGER NOT NULL DEFAULT 1
      );`,
      `CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        archived INTEGER NOT NULL DEFAULT 0,
        is_default INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0
      );`,
      `CREATE TABLE IF NOT EXISTS goals (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        target_amount_halalas INTEGER NOT NULL CHECK (target_amount_halalas > 0),
        saved_amount_halalas INTEGER NOT NULL DEFAULT 0 CHECK (saved_amount_halalas >= 0),
        deadline TEXT,
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        completed_at TEXT
      );`,
      `CREATE TABLE IF NOT EXISTS receipts (
        id TEXT PRIMARY KEY NOT NULL,
        image_uri TEXT,
        merchant TEXT NOT NULL,
        date TEXT NOT NULL,
        total_halalas INTEGER NOT NULL CHECK (total_halalas >= 0),
        suggested_category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        note TEXT,
        confidence REAL NOT NULL DEFAULT 0.85,
        created_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS recurring_rules (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'savings_contribution')),
        amount_halalas INTEGER NOT NULL CHECK (amount_halalas > 0),
        category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL,
        merchant TEXT NOT NULL,
        interval TEXT NOT NULL CHECK (interval IN ('daily', 'weekly', 'monthly', 'yearly', 'custom')),
        custom_interval_days INTEGER,
        next_due_date TEXT NOT NULL,
        paused INTEGER NOT NULL DEFAULT 0,
        last_processed_key TEXT,
        created_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'refund', 'savings_contribution', 'savings_withdrawal')),
        amount_halalas INTEGER NOT NULL CHECK (amount_halalas > 0),
        description TEXT NOT NULL,
        category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        date TEXT NOT NULL,
        merchant TEXT NOT NULL,
        note TEXT,
        receipt_id TEXT REFERENCES receipts(id) ON DELETE SET NULL,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL,
        recurring_rule_id TEXT REFERENCES recurring_rules(id) ON DELETE SET NULL,
        recurring_occurrence_key TEXT UNIQUE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS goal_contributions (
        id TEXT PRIMARY KEY NOT NULL,
        goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
        type TEXT NOT NULL CHECK (type IN ('contribution', 'withdrawal')),
        amount_halalas INTEGER NOT NULL CHECK (amount_halalas > 0),
        date TEXT NOT NULL,
        note TEXT,
        transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS budget_config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        monthly_overall_limit_halalas INTEGER NOT NULL DEFAULT 0,
        rollover_enabled INTEGER NOT NULL DEFAULT 0,
        thresholds_json TEXT NOT NULL DEFAULT '[50,75,90,100]'
      );`,
      `CREATE TABLE IF NOT EXISTS category_budgets (
        category_id TEXT PRIMARY KEY NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
        limit_halalas INTEGER NOT NULL CHECK (limit_halalas >= 0)
      );`,
      `CREATE TABLE IF NOT EXISTS monthly_rollovers (
        month TEXT PRIMARY KEY NOT NULL,
        carry_halalas INTEGER NOT NULL DEFAULT 0
      );`,
      `CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY NOT NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        date TEXT NOT NULL,
        read INTEGER NOT NULL DEFAULT 0,
        dedupe_key TEXT NOT NULL UNIQUE
      );`,
      `CREATE TABLE IF NOT EXISTS monthly_snapshots (
        month TEXT PRIMARY KEY NOT NULL,
        income_halalas INTEGER NOT NULL,
        expense_halalas INTEGER NOT NULL,
        refund_halalas INTEGER NOT NULL,
        net_savings_transfer_halalas INTEGER NOT NULL,
        ending_available_balance_halalas INTEGER NOT NULL,
        ending_savings_balance_halalas INTEGER NOT NULL,
        budget_limit_halalas INTEGER NOT NULL,
        budget_rollover_carried_halalas INTEGER NOT NULL,
        generated_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS assistant_messages (
        id TEXT PRIMARY KEY NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        text TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        source TEXT,
        cards_json TEXT
      );`,
    ],
  },
  {
    version: 2,
    name: 'v2_indexes',
    statements: [
      `CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date DESC);`,
      `CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions(category_id);`,
      `CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(type);`,
      `CREATE INDEX IF NOT EXISTS idx_tx_goal ON transactions(goal_id);`,
      `CREATE INDEX IF NOT EXISTS idx_gc_goal ON goal_contributions(goal_id);`,
      `CREATE INDEX IF NOT EXISTS idx_rec_next_due ON recurring_rules(next_due_date);`,
    ],
  },
];

export interface SqliteExecutor {
  execAsync(sql: string): Promise<void>;
  getAllAsync<T>(sql: string, params?: unknown[]): Promise<T[]>;
  runAsync(sql: string, params?: unknown[]): Promise<unknown>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

export async function runSqliteMigrations(db: SqliteExecutor): Promise<number[]> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync('PRAGMA journal_mode = WAL;');

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = await db.getAllAsync<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC;'
  );
  const applied = new Set(appliedRows.map((r) => r.version));
  const newlyApplied: number[] = [];

  for (const step of SQLITE_MIGRATIONS) {
    if (applied.has(step.version)) continue;

    await db.withTransactionAsync(async () => {
      for (const stmt of step.statements) {
        await db.execAsync(stmt);
      }
      await db.runAsync(
        'INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
        [step.version, step.name, new Date().toISOString()]
      );
    });

    newlyApplied.push(step.version);
  }

  return newlyApplied;
}
