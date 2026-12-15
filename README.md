# DuitKu

Aplikasi web pencatat pemasukan dan pengeluaran bulanan menggunakan Next.js 15 (App Router), TypeScript, Tailwind CSS, dan Neon (PostgreSQL) via `@neondatabase/serverless`.

## Prasyarat

- Node.js >= 20
- Database Neon PostgreSQL dengan tabel `transactions`:
  - `id` (`uuid`)
  - `type` (`'income' | 'expense'`)
  - `amount` (`bigint`)
  - `category` (`text`)
  - `note` (`text`, nullable)
  - `occurred_on` (`date`)
  - `created_at` (`timestamptz`)

## Setup

1. Instal dependensi (jika belum):
   ```bash
   npm install
   npm install @neondatabase/serverless