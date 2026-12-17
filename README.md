# DuitKu (v2)

Aplikasi web pencatat keuangan pribadi berbasis Next.js 15 (App Router), TypeScript strict, Tailwind CSS, shadcn/ui, Auth.js v5, dan Neon PostgreSQL + Drizzle ORM.

## Fitur Utama

- **Autentikasi & Isolasi Data**: Daftar (`/daftar`), masuk (`/masuk`), **masuk/daftar dengan Google (OAuth)**, keluar, proteksi middleware, enkripsi kata sandi dengan `bcryptjs`, dan isolasi seluruh query berdasarkan `user_id` sesi.
- **Dompet & Kategori**: Kelola beberapa dompet (`bank`, `cash`, `ewallet`, `other`), saldo dihitung otomatis dari saldo awal + pemasukan - pengeluaran + transfer masuk - transfer keluar, **grafik donat alokasi saldo per dompet**, serta pengarsipan aman untuk dompet/kategori yang sudah terpakai.
- **Catat Transaksi Cepat**: Tombol `+` (dialog di desktop, bottom sheet di HP) dan pintasan `n` di desktop, input jumlah otomatis berformat ribuan (`1.500.000`), kategori paling sering dipakai di depan, chip tanggal (`Hari ini`, `Kemarin`, `Pilih tanggal`), dan dompet terakhir sebagai default.
- **Daftar Transaksi & Ekspor**: Pencarian catatan/kategori, filter bulan, rentang tanggal, dompet, kategori, tipe, pengelompokan harian, paginasi, edit, hapus dengan **Urungkan (undo)**, serta ekspor CSV hasil filter.
- **Beranda & Laporan**: Total saldo, ringkasan bulan ini vs bulan lalu, grafik pengeluaran harian dan donat kategori (Recharts), laporan rentang waktu kustom (`bulan ini`, `3/6/12 bulan`, `kustom`), rata-rata pengeluaran harian, dan 5 pengeluaran terbesar.
- **Anggaran & Transaksi Berulang**: Batas bulanan per kategori pengeluaran (`<80%` aman, `80-100%` peringatan, `>100%` melebihi), serta jadwal berulang mingguan/bulanan (termasuk penyesuaian akhir bulan untuk tanggal 29–31) yang dieksekusi otomatis secara idempoten saat aplikasi dibuka.
- **Pengaturan & PWA**: Ubah nama, ganti kata sandi, ekspor semua data (`CSV` / `JSON`), hapus semua transaksi (konfirmasi ketik `HAPUS`), hapus akun, tema Terang/Gelap/Sistem, dan manifest PWA + ikon.

## Variabel Lingkungan (`.env.local`)

Salin `.env.example` menjadi `.env.local` dan isi nilainya:

- `DATABASE_URL` — Connection string PostgreSQL Neon (rahasia, server-only)
- `AUTH_SECRET` — Kunci acak rahasia sesi Auth.js v5
- `ALLOW_REGISTRATION` — `"true"` atau `"false"` (default `"true"`)
- `GOOGLE_CLIENT_ID` — Client ID OAuth Google (opsional; tombol Google tampil bila variabel ini dan secret diisi)
- `GOOGLE_CLIENT_SECRET` — Client Secret OAuth Google

Untuk login Google, daftarkan redirect URI `{URL_APLIKASI}/api/auth/callback/google` di Google Cloud Console.

## Cara Setup

1. Instal dependensi:
   ```bash
   npm install
   ```
2. Siapkan `.env.local` dengan `DATABASE_URL` dan `AUTH_SECRET`.
3. Jalankan migrasi skema database ke Neon:
   ```bash
   npm run db:migrate
   ```
4. *(Opsional, non-production)* Isi akun demo (`demo@duitku.test` / `Demo12345!`) beserta data skenario:
   ```bash
   npm run seed:demo
   ```
5. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```

## Daftar Perintah

| Perintah | Deskripsi |
| --- | --- |
| `npm run dev` | Menjalankan server pengembangan Next.js (Turbopack) |
| `npm run build` | Membangun bundle produksi (`next build`) |
| `npm run start` | Menjalankan hasil build produksi |
| `npm run lint` | Memeriksa aturan ESLint |
| `npm test` | Menjalankan seluruh pengujian unit Vitest |
| `npm run test:e2e` | Menjalankan pengujian end-to-end Playwright |
| `npm run db:generate` | Menghasilkan berkas migrasi SQL Drizzle baru |
| `npm run db:migrate` | Menjalankan migrasi SQL ke database Neon |
| `npm run seed:demo` | Mengisi pengguna & data skenario demo (dilarang di `NODE_ENV=production`) |

## Arsitektur Singkat

- **`src/db/`**: Skema Drizzle (`schema.ts`) untuk tabel `users`, `accounts`, `categories`, `transactions`, `budgets`, `recurring_rules`, migrator (`migrate.ts`), dan `seed-demo.ts`.
- **`src/lib/`**: Utilitas uang integer Rupiah (`money.ts`), tanggal zona waktu `Asia/Jakarta` (`date.ts`), validator Zod (`validators.ts`), logika penjadwalan berulang (`recurring.ts`), serta lapisan data terisolasi per `userId` (`src/lib/data/*`).
- **`src/auth.config.ts`, `src/auth.ts`, `src/middleware.ts`**: Konfigurasi Auth.js v5 (Credentials + JWT) dengan pemisahan Edge-compatible config untuk middleware.
- **`src/app/`**: Halaman App Router terkelompok `(auth)` & `(app)`, Route Handlers `/api/*`, `error.tsx`, `not-found.tsx`, dan `manifest.ts`.

## Keterbatasan

- Penyimpanan sesi menggunakan JWT stateless (`strategy: "jwt"`), sehingga jika kata sandi diganti dari perangkat lain, sesi lama di perangkat lain tetap berlaku sampai masa cookie berakhir (`30 hari`) atau pengguna keluar.
- Aplikasi dirancang untuk satu mata uang (`IDR` / Rupiah bulat tanpa desimal) dengan zona waktu acuan `Asia/Jakarta`.
- Pengisian transaksi berulang berjalan saat pengguna membuka aplikasi (server-side on-demand, tanpa cron background), sehingga transaksi jatuh tempo baru tercatat pada saat aplikasi diakses.
- Akun yang dibuat lewat Google tidak memiliki kata sandi DuitKu, sehingga ganti kata sandi dan hapus akun (yang meminta kata sandi) belum tersedia untuk akun tersebut.
- Ikon PWA dibuat secara programatis sederhana; untuk distribusi toko aplikasi atau tampilan ikon yang lebih detail dapat diganti dengan aset desain khusus di `public/icons/`.
