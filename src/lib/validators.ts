import { z } from 'zod';
import { isValidDateString, isValidMonthString } from './date';
import { MAX_AMOUNT } from './money';

const uuidSchema = z.string().uuid('ID tidak valid.');

const positiveIntAmount = z
  .number({ message: 'Jumlah harus berupa angka.' })
  .int('Jumlah harus berupa bilangan bulat Rupiah.')
  .positive('Jumlah harus lebih dari 0.')
  .max(MAX_AMOUNT, 'Jumlah melebihi batas maksimal.');

const nonNegativeIntAmount = z
  .number({ message: 'Saldo awal harus berupa angka.' })
  .int('Saldo awal harus berupa bilangan bulat Rupiah.')
  .min(0, 'Saldo awal tidak boleh negatif.')
  .max(MAX_AMOUNT, 'Saldo awal melebihi batas maksimal.');

const optionalNoteSchema = z
  .string()
  .trim()
  .max(200, 'Catatan maksimal 200 karakter.')
  .optional()
  .nullable()
  .transform((val) => {
    if (!val) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

const dateStringSchema = z
  .string()
  .refine(isValidDateString, 'Tanggal harus valid dengan format YYYY-MM-DD.');

export const monthStringSchema = z
  .string()
  .refine(isValidMonthString, 'Format bulan harus YYYY-MM.');

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama minimal 2 karakter.')
    .max(80, 'Nama maksimal 80 karakter.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Format email tidak valid.')
    .max(160, 'Email terlalu panjang.'),
  password: z
    .string()
    .min(8, 'Kata sandi minimal 8 karakter.')
    .max(100, 'Kata sandi maksimal 100 karakter.'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Format email tidak valid.'),
  password: z.string().min(1, 'Kata sandi wajib diisi.'),
});

export const accountTypeSchema = z.enum(['cash', 'bank', 'ewallet', 'other'], {
  message: 'Jenis dompet tidak valid.',
});

export const createAccountSchema = z.object({
  id: uuidSchema.optional(),
  name: z
    .string()
    .trim()
    .min(1, 'Nama dompet wajib diisi.')
    .max(60, 'Nama dompet maksimal 60 karakter.'),
  type: accountTypeSchema,
  initialBalance: nonNegativeIntAmount.default(0),
});

export const updateAccountSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Nama dompet wajib diisi.')
      .max(60, 'Nama dompet maksimal 60 karakter.')
      .optional(),
    type: accountTypeSchema.optional(),
    initialBalance: nonNegativeIntAmount.optional(),
    archived: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu perubahan harus dikirim.',
  });

export const categoryTypeSchema = z.enum(['income', 'expense'], {
  message: 'Tipe kategori harus pemasukan atau pengeluaran.',
});

export const createCategorySchema = z.object({
  id: uuidSchema.optional(),
  name: z
    .string()
    .trim()
    .min(1, 'Nama kategori wajib diisi.')
    .max(50, 'Nama kategori maksimal 50 karakter.'),
  type: categoryTypeSchema,
  icon: z
    .string()
    .trim()
    .min(1, 'Ikon kategori wajib dipilih.')
    .max(40, 'Nama ikon terlalu panjang.'),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Warna harus berupa kode hex (mis. #16A34A).'),
});

export const updateCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Nama kategori wajib diisi.')
      .max(50, 'Nama kategori maksimal 50 karakter.')
      .optional(),
    icon: z
      .string()
      .trim()
      .min(1, 'Ikon kategori wajib dipilih.')
      .max(40, 'Nama ikon terlalu panjang.')
      .optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Warna harus berupa kode hex (mis. #16A34A).')
      .optional(),
    archived: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu perubahan harus dikirim.',
  });

export const transactionTypeSchema = z.enum(['income', 'expense', 'transfer'], {
  message: 'Tipe transaksi tidak valid.',
});

const baseTransactionFields = {
  id: uuidSchema.optional(),
  accountId: uuidSchema,
  type: transactionTypeSchema,
  amount: positiveIntAmount,
  categoryId: uuidSchema.nullable().optional(),
  transferAccountId: uuidSchema.nullable().optional(),
  note: optionalNoteSchema,
  occurredOn: dateStringSchema,
};

export const transactionSchema = z
  .object(baseTransactionFields)
  .superRefine((data, ctx) => {
    if (data.type === 'transfer') {
      if (!data.transferAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['transferAccountId'],
          message: 'Dompet tujuan wajib dipilih untuk transfer.',
        });
      } else if (data.transferAccountId === data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['transferAccountId'],
          message: 'Dompet tujuan harus berbeda dari dompet asal.',
        });
      }
      if (data.categoryId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categoryId'],
          message: 'Transfer tidak boleh memiliki kategori.',
        });
      }
    } else {
      if (!data.categoryId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categoryId'],
          message: 'Kategori wajib dipilih.',
        });
      }
      if (data.transferAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['transferAccountId'],
          message: 'Dompet tujuan hanya berlaku untuk transfer.',
        });
      }
    }
  });

export const upsertBudgetSchema = z.object({
  id: uuidSchema.optional(),
  categoryId: uuidSchema,
  amount: positiveIntAmount,
});

export const recurringRuleSchema = z
  .object({
    id: uuidSchema.optional(),
    accountId: uuidSchema,
    categoryId: uuidSchema,
    type: categoryTypeSchema,
    amount: positiveIntAmount,
    note: optionalNoteSchema,
    frequency: z.enum(['weekly', 'monthly'], {
      message: 'Frekuensi harus mingguan atau bulanan.',
    }),
    dayOfMonth: z
      .number()
      .int()
      .min(1, 'Tanggal minimal 1.')
      .max(31, 'Tanggal maksimal 31.')
      .nullable()
      .optional(),
    weekday: z
      .number()
      .int()
      .min(0, 'Hari tidak valid.')
      .max(6, 'Hari tidak valid.')
      .nullable()
      .optional(),
    startOn: dateStringSchema,
    active: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.frequency === 'monthly') {
      if (data.dayOfMonth === null || data.dayOfMonth === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['dayOfMonth'],
          message: 'Tanggal bulanan (1-31) wajib dipilih.',
        });
      }
    } else {
      if (data.weekday === null || data.weekday === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['weekday'],
          message: 'Hari mingguan wajib dipilih.',
        });
      }
    }
  });

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama minimal 2 karakter.')
    .max(80, 'Nama maksimal 80 karakter.'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Kata sandi saat ini wajib diisi.'),
    newPassword: z
      .string()
      .min(8, 'Kata sandi baru minimal 8 karakter.')
      .max(100, 'Kata sandi baru maksimal 100 karakter.'),
    confirmPassword: z.string().min(1, 'Konfirmasi kata sandi wajib diisi.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Konfirmasi kata sandi baru tidak cocok.',
  });

export const deleteAllTransactionsSchema = z.object({
  confirmation: z.literal('HAPUS', {
    message: 'Ketik HAPUS untuk mengonfirmasi penghapusan semua transaksi.',
  }),
});

export const deleteUserAccountSchema = z.object({
  password: z.string().min(1, 'Kata sandi wajib diisi untuk menghapus akun.'),
});

export const syncOperationSchema = z.object({
  opId: uuidSchema,
  entity: z.enum(['transaction', 'account', 'category', 'budget', 'recurring']),
  action: z.enum(['create', 'update', 'delete', 'upsert']),
  targetId: uuidSchema,
  payload: z.record(z.string(), z.unknown()).default({}),
  createdAt: z.string().optional(),
});

export const syncBatchSchema = z.object({
  operations: z.array(syncOperationSchema).max(500),
});
