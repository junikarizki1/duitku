import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    passwordHash: text('password_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('users_email_unique').on(sql`lower(${table.email})`)]
);

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type').$type<'cash' | 'bank' | 'ewallet' | 'other'>().notNull(),
    initialBalance: bigint('initial_balance', { mode: 'number' }).default(0).notNull(),
    archived: boolean('archived').default(false).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('accounts_user_sort_idx').on(table.userId, table.sortOrder),
    check(
      'accounts_type_check',
      sql`${table.type} in ('cash', 'bank', 'ewallet', 'other')`
    ),
  ]
);

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type').$type<'income' | 'expense'>().notNull(),
    icon: text('icon').notNull(),
    color: text('color').notNull(),
    archived: boolean('archived').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('categories_user_type_lower_name_unique').on(
      table.userId,
      table.type,
      sql`lower(${table.name})`
    ),
    check('categories_type_check', sql`${table.type} in ('income', 'expense')`),
  ]
);

export const recurringRules = pgTable(
  'recurring_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    type: text('type').$type<'income' | 'expense'>().notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    note: text('note'),
    frequency: text('frequency').$type<'weekly' | 'monthly'>().notNull(),
    dayOfMonth: integer('day_of_month'),
    weekday: integer('weekday'),
    startOn: date('start_on', { mode: 'string' }).notNull(),
    nextRunOn: date('next_run_on', { mode: 'string' }).notNull(),
    active: boolean('active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('recurring_rules_user_active_next_idx').on(
      table.userId,
      table.active,
      table.nextRunOn
    ),
    check('recurring_rules_type_check', sql`${table.type} in ('income', 'expense')`),
    check('recurring_rules_amount_positive', sql`${table.amount} > 0`),
    check(
      'recurring_rules_note_length',
      sql`${table.note} is null or char_length(${table.note}) <= 200`
    ),
    check(
      'recurring_rules_frequency_check',
      sql`${table.frequency} in ('weekly', 'monthly')`
    ),
    check(
      'recurring_rules_schedule_fields_check',
      sql`((${table.frequency} = 'monthly' and ${table.dayOfMonth} between 1 and 31 and ${table.weekday} is null) or (${table.frequency} = 'weekly' and ${table.weekday} between 0 and 6 and ${table.dayOfMonth} is null))`
    ),
  ]
);

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    type: text('type').$type<'income' | 'expense' | 'transfer'>().notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    categoryId: uuid('category_id').references(() => categories.id, {
      onDelete: 'restrict',
    }),
    transferAccountId: uuid('transfer_account_id').references(() => accounts.id, {
      onDelete: 'restrict',
    }),
    note: text('note'),
    occurredOn: date('occurred_on', { mode: 'string' }).notNull(),
    recurringRuleId: uuid('recurring_rule_id').references(() => recurringRules.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('transactions_user_occurred_idx').on(table.userId, table.occurredOn.desc()),
    index('transactions_user_category_idx').on(table.userId, table.categoryId),
    uniqueIndex('transactions_recurring_occurred_unique')
      .on(table.recurringRuleId, table.occurredOn)
      .where(sql`${table.recurringRuleId} is not null`),
    check(
      'transactions_type_check',
      sql`${table.type} in ('income', 'expense', 'transfer')`
    ),
    check('transactions_amount_positive', sql`${table.amount} > 0`),
    check(
      'transactions_note_length',
      sql`${table.note} is null or char_length(${table.note}) <= 200`
    ),
    check(
      'transactions_type_fields_check',
      sql`((${table.type} = 'transfer' and ${table.transferAccountId} is not null and ${table.transferAccountId} <> ${table.accountId} and ${table.categoryId} is null) or (${table.type} in ('income', 'expense') and ${table.categoryId} is not null and ${table.transferAccountId} is null))`
    ),
  ]
);

export const budgets = pgTable(
  'budgets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('budgets_user_category_unique').on(table.userId, table.categoryId),
    check('budgets_amount_positive', sql`${table.amount} > 0`),
  ]
);

export type UserRow = typeof users.$inferSelect;
export type AccountRow = typeof accounts.$inferSelect;
export type CategoryRow = typeof categories.$inferSelect;
export type TransactionRow = typeof transactions.$inferSelect;
export type BudgetRow = typeof budgets.$inferSelect;
export type RecurringRuleRow = typeof recurringRules.$inferSelect;
