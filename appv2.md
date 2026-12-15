Bangun aplikasi web "DuitKu" (v2): pencatat keuangan pribadi yang lengkap, nyaman, dan rapi, di folder kerja saat ini.

PROSES KERJA

- Mulai dengan rencana singkat (struktur folder, skema DB, daftar halaman). Lalu kerjakan per FASE di bawah.
- Setelah tiap fase: jalankan `npm run build`, `npm run lint`, dan `npm test`. Perbaiki sampai bersih sebelum lanjut.
- Buat git commit per fase dengan pesan yang jelas.
- Jika ada yang tidak bisa diselesaikan, catat jujur di README bagian "Keterbatasan". Jangan klaim selesai bila belum diuji.

STACK
Next.js 15 (App Router) + TypeScript strict, Tailwind CSS, shadcn/ui, lucide-react, Recharts,
react-hook-form + zod, Auth.js v5 (Credentials, JWT, bcryptjs), Neon (@neondatabase/serverless) + Drizzle ORM + drizzle-kit,
Vitest, Playwright. Periksa dokumentasi terbaru tiap library (terutama Auth.js v5 dan Next.js 15) sebelum menulis kode.

ENV (.env.local; buat juga .env.example hanya berisi nama variabel)
DATABASE*URL connection string Neon (rahasia, server-only)
AUTH_SECRET rahasia sesi
ALLOW_REGISTRATION "true" | "false" (default true)
Jangan awali dengan NEXT_PUBLIC* dan jangan hardcode rahasia apa pun.

ATURAN TEKNIS WAJIB

1. Uang disimpan sebagai bigint Rupiah bulat (tanpa desimal, tanpa float). Driver mengembalikan bigint/SUM sebagai string: konversi ke number di lapisan data. Semua perhitungan uang memakai integer.
2. Tanggal transaksi bertipe `date`, dibaca sebagai teks 'YYYY-MM-DD'. "Hari ini" dan batas bulan dihitung dengan zona waktu Asia/Jakarta, bukan UTC.
3. Semua tabel data milik pengguna punya kolom user_id. SETIAP query wajib memfilter user_id dari sesi. Akses ke data milik pengguna lain harus menghasilkan 404.
4. Semua endpoint/server action selain halaman login, daftar, dan /api/health menolak permintaan tanpa sesi (401 untuk API, redirect ke /login untuk halaman).
5. Query berparameter lewat Drizzle/sql template. Dilarang menyusun SQL dengan string concatenation.
6. Validasi input di server dengan zod (jangan hanya di klien). Pesan error berbahasa Indonesia dan jelas.
7. Next.js 15: `params` dan `searchParams` bertipe Promise, gunakan await.
8. Respons error tidak boleh membocorkan stack trace atau string koneksi.

SKEMA DATABASE (Drizzle; semua id uuid default gen_random_uuid(), created_at timestamptz default now())

- users: id, email (unik, disimpan huruf kecil), name, password_hash
- accounts (dompet/rekening): id, user_id, name, type ('cash'|'bank'|'ewallet'|'other'), initial_balance bigint default 0, archived boolean default false, sort_order int
- categories: id, user_id, name, type ('income'|'expense'), icon (nama ikon lucide), color (hex), archived boolean default false; unik (user_id, type, lower(name))
- transactions: id, user_id, account_id, type ('income'|'expense'|'transfer'), amount bigint check > 0, category_id (null untuk transfer),
  transfer_account_id (hanya untuk transfer, harus beda dari account_id), note (maks 200), occurred_on date, recurring_rule_id (nullable), updated_at.
  Constraint: transfer wajib punya transfer_account_id dan tanpa category_id; income/expense wajib punya category_id.
  Index: (user_id, occurred_on desc), (user_id, category_id).
- budgets: id, user_id, category_id (kategori expense), amount bigint > 0 (batas per bulan, berlaku tiap bulan); unik (user_id, category_id)
- recurring_rules: id, user_id, account_id, category_id, type ('income'|'expense'), amount, note, frequency ('weekly'|'monthly'), day_of_month (1-31, untuk monthly), weekday (0-6, untuk weekly), start_on date, next_run_on date, active boolean.
  Unique index parsial pada transactions (recurring_rule_id, occurred_on) agar pembuatan otomatis tidak pernah dobel.

Saldo akun = initial_balance + total income - total expense + transfer masuk - transfer keluar (semua waktu, bukan per bulan).
Transfer TIDAK dihitung sebagai pemasukan maupun pengeluaran pada ringkasan dan laporan.

FASE 1: FONDASI

- Inisialisasi proyek, shadcn/ui, tema terang/gelap/ikut sistem (tombol ganti tema), font yang rapi, angka memakai tabular-nums.
- Skema Drizzle + migrasi, dijalankan ke Neon dengan `npm run db:migrate`.
- Auth: halaman /daftar dan /masuk, keluar, middleware pelindung rute. Password minimal 8 karakter. Pesan error login umum (tidak membocorkan apakah email terdaftar). Hormati ALLOW_REGISTRATION.
- Pengguna baru otomatis mendapat kategori default Indonesia:
  Pengeluaran: Makan & Minum, Transport, Belanja, Tagihan, Hiburan, Kesehatan, Pendidikan, Rumah, Lainnya.
  Pemasukan: Gaji, Bonus, Usaha, Hadiah, Lainnya.
- Onboarding: jika belum punya akun/dompet, tampilkan layar sambutan singkat untuk membuat dompet pertama (nama, jenis, saldo awal).
- Layout: sidebar di desktop, bottom navigation di HP (Beranda, Transaksi, tombol + di tengah, Laporan, Lainnya).
- Script `npm run seed:demo`: membuat pengguna demo (demo@duitku.test / Demo12345!) dengan data skenario pada bagian "DATA SKENARIO". Script menolak berjalan bila NODE_ENV=production.
- Endpoint publik GET /api/health -> { "ok": true, "db": true }.

FASE 2: AKUN DAN TRANSAKSI

- Halaman Dompet: daftar akun dengan saldo, tambah/ubah/arsipkan. Akun yang punya transaksi tidak boleh dihapus permanen, hanya diarsipkan.
- Halaman Kategori: tambah/ubah/arsipkan, pilih ikon dan warna. Kategori yang dipakai tidak bisa dihapus, hanya diarsipkan.
- Tambah transaksi CEPAT (maksimal 2 ketukan untuk membuka dan fokus ke jumlah):
  tombol + (bottom sheet di HP, dialog di desktop), pintasan keyboard "n" di desktop.
  Pilihan tipe (Pengeluaran/Pemasukan/Transfer) berupa segmented control. Input jumlah besar dengan pemisah ribuan otomatis (1.500.000), keyboard numerik di HP.
  Kategori ditampilkan sebagai chip/grid ikon, yang paling sering dipakai di depan. Chip tanggal: Hari ini, Kemarin, Pilih tanggal. Dompet terakhir dipakai jadi default.
  Setelah simpan: form menutup, muncul toast "Tersimpan", daftar dan ringkasan langsung diperbarui (optimistic update).
- Halaman Transaksi: pencarian (catatan/kategori), filter (rentang tanggal/bulan, dompet, kategori, tipe), dikelompokkan per tanggal dengan total harian, paginasi atau infinite scroll, edit dan hapus. Hapus memberi toast dengan tombol "Urungkan" (undo) yang benar-benar mengembalikan data.
- Tombol "Ekspor CSV" untuk hasil filter yang sedang aktif.

FASE 3: BERANDA DAN LAPORAN

- Beranda: sapaan, total saldo semua dompet, kartu bulan ini (pemasukan, pengeluaran, selisih) dengan perbandingan persen terhadap bulan lalu, pemilih bulan,
  grafik pengeluaran harian (bar/area), donut pengeluaran per kategori, 5 transaksi terakhir, kartu progres anggaran teratas.
- Halaman Laporan: pemilih rentang (bulan ini, 3/6/12 bulan, kustom), grafik pemasukan vs pengeluaran per bulan, rincian per kategori (nominal + persen + bar), 5 pengeluaran terbesar, rata-rata pengeluaran harian.
- Semua grafik punya empty state, label/tooltip berformat Rupiah, serta teks alternatif (aria-label) ringkas. Warna tidak boleh menjadi satu-satunya pembeda (sertakan tanda +/- dan ikon).

FASE 4: ANGGARAN, BERULANG, PENGATURAN

- Anggaran: atur batas bulanan per kategori pengeluaran. Tampilkan progres (terpakai/batas, persen). Warna: normal < 80%, peringatan 80-100%, melebihi > 100% (merah, tampilkan selisih lebihnya).
  Peringatan juga muncul di Beranda.
- Transaksi berulang (mingguan/bulanan): buat, ubah, jeda, hapus. Transaksi jatuh tempo dibuat otomatis oleh server saat pengguna membuka aplikasi (tanpa cron), mencakup SEMUA periode yang terlewat sejak next_run_on sampai hari ini. Harus idempoten: membuka/refresh berkali-kali tidak membuat data ganda.
  Untuk bulanan dengan tanggal 29-31, gunakan hari terakhir bulan itu bila bulannya lebih pendek.
- Pengaturan: ubah nama, ganti password (minta password lama), ekspor semua data (CSV atau JSON), hapus semua data transaksi (konfirmasi dengan mengetik "HAPUS"), hapus akun.

FASE 5: POLES DAN PENGUJIAN

- Skeleton loading, empty state yang ramah dengan ajakan bertindak, toast sukses/gagal, penanganan error jaringan dengan tombol "Coba lagi". Tidak boleh ada layar putih saat error (error.tsx dan not-found.tsx).
- Responsif dari lebar 360px sampai desktop lebar. Target sentuh minimal 44px. Tidak ada scroll horizontal di HP.
- Aksesibilitas: label form, urutan fokus, fokus terlihat, kontras cukup di mode terang dan gelap, dialog bisa ditutup dengan Esc.
- Manifest PWA (bisa di-install ke layar utama) dan ikon sederhana.
- Vitest: uji fungsi uang (format Rupiah, parsing input "1.500.000"), saldo akun, batas bulan Asia/Jakarta, pembuatan transaksi berulang (termasuk tanggal 31, periode terlewat, idempotensi), kalkulasi progres anggaran.
- Playwright: alur daftar -> buat dompet -> tambah transaksi -> terlihat di daftar dan ringkasan -> ubah -> hapus + undo; dan uji isolasi data dua pengguna.
- README.md: cara setup, daftar env, perintah (dev, build, lint, test, db:migrate, seed:demo), arsitektur singkat, keterbatasan.

DESAIN (user friendly dan tidak ribet)

- Gaya bersih dan tenang, banyak ruang kosong, satu warna aksen, sudut membulat, bayangan halus. Hijau untuk pemasukan, merah untuk pengeluaran, netral untuk transfer.
- Hierarki jelas: angka penting besar dan tebal, keterangan kecil dan redup. Nominal besar di kartu boleh disingkat (Rp 8,5 jt) dengan nilai penuh pada tooltip.
- Satu aksi utama per layar. Hindari menu bersarang lebih dari 2 tingkat.
- Mikro-interaksi halus (transisi 150-200ms), hormati prefers-reduced-motion.

DATA SKENARIO (untuk seed:demo; dipakai juga sebagai bahan uji)
Dompet: "BCA" (bank, saldo awal 1.000.000) dan "Dompet" (cash, saldo awal 200.000).
Transaksi:

- 2026-11-20 pengeluaran Makan & Minum 400.000 dari BCA
- 2026-12-01 pemasukan Gaji 8.000.000 ke BCA
- 2026-12-02 pengeluaran Makan & Minum 45.000 dari Dompet
- 2026-12-03 pengeluaran Transport 20.000 dari Dompet
- 2026-12-05 pengeluaran Belanja 600.000 dari BCA
- 2026-12-10 transfer BCA -> Dompet 500.000
  Anggaran: Makan & Minum 300.000 per bulan.

LAPORAN AKHIR
Setelah semua fase, jalankan seluruh pengujian dan laporkan jujur: apa yang selesai, apa yang gagal atau belum, dan hasil perintah build/lint/test.
