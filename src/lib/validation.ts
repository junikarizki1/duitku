import type {
    CreateTransactionPayload,
    Transaction,
    TransactionType,
    UpdateTransactionPayload,
  } from '@/types/transaction';
  
  const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const MONTH_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;
  const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
  
  export const MAX_AMOUNT = 1_000_000_000_000;
  export const MAX_CATEGORY_LENGTH = 50;
  export const MAX_NOTE_LENGTH = 200;
  
  export function isValidUuid(value: string): boolean {
    return UUID_REGEX.test(value);
  }
  
  export function isValidMonth(month: string): boolean {
    return MONTH_REGEX.test(month);
  }
  
  export function getMonthDateRange(
    month: string
  ): { startDate: string; endDate: string } | null {
    const match = MONTH_REGEX.exec(month);
    if (!match) return null;
  
    const year = Number(match[1]);
    const monthNum = Number(match[2]);
  
    const startDate = `${year}-${String(monthNum).padStart(2, '0')}-01`;
    const nextYear = monthNum === 12 ? year + 1 : year;
    const nextMonth = monthNum === 12 ? 1 : monthNum + 1;
    const endDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
  
    return { startDate, endDate };
  }
  
  export function isValidOccurredOn(value: string): boolean {
    const match = DATE_REGEX.exec(value);
    if (!match) return false;
  
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
  
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }
  
  function isValidType(value: unknown): value is TransactionType {
    return value === 'income' || value === 'expense';
  }
  
  function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
  
  export type ValidationResult<T> =
    | { ok: true; data: T }
    | { ok: false; error: string };
  
  export function validateCreatePayload(
    body: unknown
  ): ValidationResult<CreateTransactionPayload> {
    if (!isPlainObject(body)) {
      return { ok: false, error: 'Body JSON tidak valid.' };
    }
  
    const { type, amount, category, note, occurred_on } = body;
  
    if (!isValidType(type)) {
      return {
        ok: false,
        error: "Field 'type' harus bernilai 'income' atau 'expense'.",
      };
    }
  
    if (
      typeof amount !== 'number' ||
      !Number.isInteger(amount) ||
      amount <= 0 ||
      amount > MAX_AMOUNT
    ) {
      return {
        ok: false,
        error:
          "Field 'amount' harus bilangan bulat lebih dari 0 dan maksimal 1.000.000.000.000.",
      };
    }
  
    if (typeof category !== 'string') {
      return { ok: false, error: "Field 'category' harus berupa teks." };
    }
    const trimmedCategory = category.trim();
    if (trimmedCategory.length === 0 || trimmedCategory.length > MAX_CATEGORY_LENGTH) {
      return {
        ok: false,
        error: `Field 'category' tidak boleh kosong dan maksimal ${MAX_CATEGORY_LENGTH} karakter.`,
      };
    }
  
    let normalizedNote: string | null = null;
    if (note !== undefined && note !== null) {
      if (typeof note !== 'string') {
        return { ok: false, error: "Field 'note' harus berupa teks." };
      }
      const trimmedNote = note.trim();
      if (trimmedNote.length > MAX_NOTE_LENGTH) {
        return {
          ok: false,
          error: `Field 'note' maksimal ${MAX_NOTE_LENGTH} karakter.`,
        };
      }
      normalizedNote = trimmedNote.length > 0 ? trimmedNote : null;
    }
  
    if (typeof occurred_on !== 'string' || !isValidOccurredOn(occurred_on)) {
      return {
        ok: false,
        error: "Field 'occurred_on' harus tanggal valid dengan format YYYY-MM-DD.",
      };
    }
  
    return {
      ok: true,
      data: {
        type,
        amount,
        category: trimmedCategory,
        note: normalizedNote,
        occurred_on,
      },
    };
  }
  
  export function validatePatchPayload(
    body: unknown
  ): ValidationResult<UpdateTransactionPayload> {
    if (!isPlainObject(body)) {
      return { ok: false, error: 'Body JSON tidak valid.' };
    }
  
    const patch: UpdateTransactionPayload = {};
    let hasField = false;
  
    if ('type' in body && body.type !== undefined) {
      if (!isValidType(body.type)) {
        return {
          ok: false,
          error: "Field 'type' harus bernilai 'income' atau 'expense'.",
        };
      }
      patch.type = body.type;
      hasField = true;
    }
  
    if ('amount' in body && body.amount !== undefined) {
      if (
        typeof body.amount !== 'number' ||
        !Number.isInteger(body.amount) ||
        body.amount <= 0 ||
        body.amount > MAX_AMOUNT
      ) {
        return {
          ok: false,
          error:
            "Field 'amount' harus bilangan bulat lebih dari 0 dan maksimal 1.000.000.000.000.",
        };
      }
      patch.amount = body.amount;
      hasField = true;
    }
  
    if ('category' in body && body.category !== undefined) {
      if (typeof body.category !== 'string') {
        return { ok: false, error: "Field 'category' harus berupa teks." };
      }
      const trimmedCategory = body.category.trim();
      if (
        trimmedCategory.length === 0 ||
        trimmedCategory.length > MAX_CATEGORY_LENGTH
      ) {
        return {
          ok: false,
          error: `Field 'category' tidak boleh kosong dan maksimal ${MAX_CATEGORY_LENGTH} karakter.`,
        };
      }
      patch.category = trimmedCategory;
      hasField = true;
    }
  
    if ('note' in body && body.note !== undefined) {
      if (body.note === null) {
        patch.note = null;
      } else if (typeof body.note === 'string') {
        const trimmedNote = body.note.trim();
        if (trimmedNote.length > MAX_NOTE_LENGTH) {
          return {
            ok: false,
            error: `Field 'note' maksimal ${MAX_NOTE_LENGTH} karakter.`,
          };
        }
        patch.note = trimmedNote.length > 0 ? trimmedNote : null;
      } else {
        return { ok: false, error: "Field 'note' harus berupa teks atau null." };
      }
      hasField = true;
    }
  
    if ('occurred_on' in body && body.occurred_on !== undefined) {
      if (
        typeof body.occurred_on !== 'string' ||
        !isValidOccurredOn(body.occurred_on)
      ) {
        return {
          ok: false,
          error:
            "Field 'occurred_on' harus tanggal valid dengan format YYYY-MM-DD.",
        };
      }
      patch.occurred_on = body.occurred_on;
      hasField = true;
    }
  
    if (!hasField) {
      return {
        ok: false,
        error: 'Minimal satu field harus dikirim untuk memperbarui transaksi.',
      };
    }
  
    return { ok: true, data: patch };
  }
  
  export function mapTransactionRow(row: Record<string, unknown>): Transaction {
    const rawType = String(row.type);
    const type: TransactionType = rawType === 'income' ? 'income' : 'expense';
  
    const rawCreatedAt = row.created_at;
    const createdAt =
      rawCreatedAt instanceof Date
        ? rawCreatedAt.toISOString()
        : String(rawCreatedAt);
  
    return {
      id: String(row.id),
      type,
      amount: Number(row.amount),
      category: String(row.category),
      note: row.note === null || row.note === undefined ? null : String(row.note),
      occurred_on: String(row.occurred_on),
      created_at: createdAt,
    };
  }