import { expect, test } from '@playwright/test';

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}@duitku.test`;
}

test.describe('DuitKu v2 E2E', () => {
  test('health endpoint returns ok and db true', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ ok: true, db: true });
  });

  test('full flow: register -> create wallet -> add tx -> visible in list & summary -> edit -> delete + undo', async ({
    page,
  }) => {
    const email = uniqueEmail('e2e-flow');
    const pass = 'Rahasia123!';

    // 1. Register
    await page.goto('/daftar');
    await page.getByLabel('Nama').fill('Siti Uji');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Kata Sandi').fill(pass);
    await page.getByRole('button', { name: 'Daftar' }).click();

    // Should land on onboarding screen
    await expect(page.getByText('Buat dompet pertamamu')).toBeVisible({
      timeout: 15_000,
    });

    // 2. Create first wallet
    await page.getByLabel('Nama Dompet').fill('BCA Utama');
    await page.getByLabel('Saldo Awal (Rp)').fill('1000000');
    await page.getByRole('button', { name: 'Mulai Catat Keuangan' }).click();

    // Should enter dashboard
    await expect(page.getByText('Total Saldo Semua Dompet')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('Rp 1.000.000').first()).toBeVisible();

    // 3. Add transaction via Quick Add
    await page.getByRole('button', { name: 'Catat Transaksi' }).first().click();
    const amountInput = page.getByLabel('Jumlah');
    await expect(amountInput).toBeFocused();
    await amountInput.fill('150000');
    await page.getByLabel('Catatan (opsional)').fill('Belanja uji e2e');
    await page.getByRole('button', { name: 'Simpan', exact: true }).click();

    await expect(page.getByText('Tersimpan')).toBeVisible();

    // Verify updated summary on Beranda (1.000.000 - 150.000 = 850.000)
    await expect(page.getByText('Rp 850.000').first()).toBeVisible({
      timeout: 10_000,
    });

    // 4. Verify in /transaksi list
    await page.getByRole('link', { name: 'Transaksi' }).first().click();
    await expect(page.getByText('Belanja uji e2e')).toBeVisible({
      timeout: 10_000,
    });

    // 5. Edit transaction
    await page.getByRole('button', { name: /Ubah transaksi/i }).first().click();
    const editAmount = page.getByLabel('Jumlah');
    await editAmount.fill('200000');
    await page.getByLabel('Catatan (opsional)').fill('Belanja uji diubah');
    await page.getByRole('button', { name: 'Simpan Perubahan' }).click();

    await expect(page.getByText('Transaksi diperbarui')).toBeVisible();
    await expect(page.getByText('Belanja uji diubah')).toBeVisible({
      timeout: 10_000,
    });

    // 6. Delete + Undo
    await page.getByRole('button', { name: /Hapus transaksi/i }).first().click();
    await expect(page.getByText('Transaksi dihapus')).toBeVisible();
    await expect(page.getByText('Belanja uji diubah')).toHaveCount(0);

    await page.getByRole('button', { name: 'Urungkan' }).click();
    await expect(page.getByText('Transaksi dikembalikan')).toBeVisible();
    await expect(page.getByText('Belanja uji diubah')).toBeVisible({
      timeout: 10_000,
    });

    // 7. Mobile viewport 360px has no horizontal overflow
    await page.setViewportSize({ width: 360, height: 780 });
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalOverflow).toBe(false);
  });

  test('data isolation between two users and 404 on cross-user API access', async ({
    browser,
  }) => {
    const emailA = uniqueEmail('user-a');
    const emailB = uniqueEmail('user-b');
    const pass = 'Rahasia123!';

    // Context A: register, create wallet & secret transaction
    const ctxA = await browser.newContext();
    const pageA = await ctxA.newPage();

    await pageA.goto('/daftar');
    await pageA.getByLabel('Nama').fill('Pengguna A');
    await pageA.getByLabel('Email').fill(emailA);
    await pageA.getByLabel('Kata Sandi').fill(pass);
    await pageA.getByRole('button', { name: 'Daftar' }).click();
    await expect(pageA.getByText('Buat dompet pertamamu')).toBeVisible({
      timeout: 15_000,
    });

    await pageA.getByLabel('Nama Dompet').fill('Dompet Rahasia A');
    await pageA.getByLabel('Saldo Awal (Rp)').fill('500000');
    await pageA.getByRole('button', { name: 'Mulai Catat Keuangan' }).click();
    await expect(pageA.getByText('Dompet Rahasia A')).toBeVisible({
      timeout: 15_000,
    });

    await pageA.getByRole('button', { name: 'Catat Transaksi' }).first().click();
    await pageA.getByLabel('Jumlah').fill('50000');
    await pageA.getByLabel('Catatan (opsional)').fill('Transaksi Rahasia A');
    await pageA.getByRole('button', { name: 'Simpan', exact: true }).click();
    await expect(pageA.getByText('Tersimpan')).toBeVisible();

    const txListResA = await pageA.request.get('/api/transactions');
    expect(txListResA.status()).toBe(200);
    const txListDataA = (await txListResA.json()) as {
      items: Array<{ id: string; accountId: string }>;
    };
    expect(txListDataA.items.length).toBeGreaterThan(0);
    const secretTxId = txListDataA.items[0].id;
    const secretAccountId = txListDataA.items[0].accountId;

    // Context B: register, create own wallet, verify isolation
    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();

    await pageB.goto('/daftar');
    await pageB.getByLabel('Nama').fill('Pengguna B');
    await pageB.getByLabel('Email').fill(emailB);
    await pageB.getByLabel('Kata Sandi').fill(pass);
    await pageB.getByRole('button', { name: 'Daftar' }).click();
    await expect(pageB.getByText('Buat dompet pertamamu')).toBeVisible({
      timeout: 15_000,
    });

    await pageB.getByLabel('Nama Dompet').fill('Dompet B');
    await pageB.getByRole('button', { name: 'Mulai Catat Keuangan' }).click();
    await expect(pageB.getByText('Dompet B')).toBeVisible({ timeout: 15_000 });

    // User B must not see User A's wallet or transaction in UI
    await expect(pageB.getByText('Dompet Rahasia A')).toHaveCount(0);
    await pageB.goto('/transaksi');
    await expect(pageB.getByText('Transaksi Rahasia A')).toHaveCount(0);

    // User B accessing User A's resources via API must get 404
    const getOtherTx = await pageB.request.get(`/api/transactions/${secretTxId}`);
    expect(getOtherTx.status()).toBe(404);

    const delOtherTx = await pageB.request.delete(`/api/transactions/${secretTxId}`);
    expect(delOtherTx.status()).toBe(404);

    const patchOtherAcc = await pageB.request.patch(
      `/api/accounts/${secretAccountId}`,
      { data: { name: 'Dibajak' } }
    );
    expect(patchOtherAcc.status()).toBe(404);

    await ctxA.close();
    await ctxB.close();
  });

  test('offline mode: record transaction offline, survive navigation/reload, and auto-sync when back online', async ({
    page,
  }) => {
    const email = uniqueEmail('e2e-offline');
    const pass = 'Rahasia123!';

    // 1. Register & create initial wallet online
    await page.goto('/daftar');
    await page.getByLabel('Nama').fill('Rina Offline');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Kata Sandi').fill(pass);
    await page.getByRole('button', { name: 'Daftar' }).click();

    await expect(page.getByText('Buat dompet pertamamu')).toBeVisible({
      timeout: 15_000,
    });

    await page.getByLabel('Nama Dompet').fill('Dompet Harian');
    await page.getByLabel('Saldo Awal (Rp)').fill('1000000');

    const syncPromise = page.waitForResponse(
      (res) => res.url().includes('/api/sync') && res.status() === 200
    );
    await page.getByRole('button', { name: 'Mulai Catat Keuangan' }).click();

    await expect(page.getByText('Total Saldo Semua Dompet')).toBeVisible({
      timeout: 15_000,
    });
    await syncPromise;

    // Wait for service worker to become ready & precache all app routes
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    await expect
      .poll(
        async () =>
          page.evaluate(async () => {
            const pages = await caches.open('duitku-pages-v2');
            const rsc = await caches.open('duitku-rsc-v2');
            const routes = [
              '/',
              '/transaksi',
              '/laporan',
              '/anggaran',
              '/berulang',
              '/dompet',
              '/kategori',
              '/pengaturan',
              '/lainnya',
            ];
            for (const r of routes) {
              const p = await pages.match(r);
              const s = await rsc.match(`${window.location.origin}${r}?__sw_rsc=1`);
              if (!p || !s) return false;
            }
            return true;
          }),
        { timeout: 25_000 }
      )
      .toBe(true);

    // 2. Go offline & verify mobile banner is responsive without truncation overflow
    await page.setViewportSize({ width: 360, height: 780 });
    await page.context().setOffline(true);
    await expect(page.getByText(/Mode offline aktif\./i)).toBeVisible({
      timeout: 10_000,
    });
    const hasOfflineOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOfflineOverflow).toBe(false);

    // Reset to desktop viewport for sidebar navigation across all menus
    await page.setViewportSize({ width: 1280, height: 800 });

    // 3. Create transaction while offline
    await page.getByRole('button', { name: 'Catat Transaksi' }).first().click();
    await page.getByLabel('Jumlah').fill('125000');
    await page.getByLabel('Catatan (opsional)').fill('Beli kopi offline');
    await page.getByRole('button', { name: 'Simpan', exact: true }).click();

    await expect(page.getByText(/Tersimpan offline/i)).toBeVisible();
    await expect(page.getByText('Rp 875.000').first()).toBeVisible({
      timeout: 10_000,
    });

    // 4. Navigate across ALL menus while still offline and ensure none are blank
    await page.getByRole('link', { name: 'Transaksi' }).first().click();
    await expect(page.getByRole('heading', { name: 'Transaksi' })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText('Beli kopi offline')).toBeVisible({
      timeout: 10_000,
    });

    await page.getByRole('link', { name: 'Laporan' }).first().click();
    await expect(
      page.getByRole('heading', { name: 'Laporan Keuangan' })
    ).toBeVisible({ timeout: 10_000 });

    await page.getByRole('link', { name: 'Anggaran' }).first().click();
    await expect(
      page.getByRole('heading', { name: 'Anggaran Bulanan' })
    ).toBeVisible({ timeout: 10_000 });

    await page.getByRole('link', { name: 'Berulang' }).first().click();
    await expect(
      page.getByRole('heading', { name: 'Transaksi Berulang' })
    ).toBeVisible({ timeout: 10_000 });

    await page.getByRole('link', { name: 'Dompet' }).first().click();
    await expect(
      page.getByRole('heading', { name: 'Dompet & Rekening' })
    ).toBeVisible({ timeout: 10_000 });

    await page.getByRole('link', { name: 'Kategori' }).first().click();
    await expect(page.getByRole('heading', { name: 'Kategori' })).toBeVisible({
      timeout: 10_000,
    });

    await page.getByRole('link', { name: 'Pengaturan' }).first().click();
    await expect(
      page.getByRole('heading', { name: 'Pengaturan' })
    ).toBeVisible({ timeout: 10_000 });

    await page.goto('/lainnya');
    await expect(page.getByRole('heading', { name: 'Lainnya' })).toBeVisible({
      timeout: 10_000,
    });

    // Test mobile bottom nav -> Lainnya -> Dompet & Rekening while offline
    await page.setViewportSize({ width: 360, height: 780 });
    await page.getByRole('link', { name: /Dompet & Rekening/i }).click();
    await expect(
      page.getByRole('heading', { name: 'Dompet & Rekening' })
    ).toBeVisible({ timeout: 10_000 });
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.getByRole('link', { name: 'Beranda' }).first().click();
    await expect(
      page.getByRole('main').getByText('Total Saldo Semua Dompet')
    ).toBeVisible({
      timeout: 10_000,
    });

    // 5. Come back online and verify automatic sync
    const postSyncPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/sync') &&
        res.request().method() === 'POST' &&
        res.status() === 200
    );
    await page.context().setOffline(false);
    await postSyncPromise;

    await expect(
      page.getByText(/perubahan offline berhasil disinkronkan/i)
    ).toBeVisible({ timeout: 15_000 });

    // 6. Reload from server and verify persisted data
    await page.reload();
    await expect(page.getByRole('main').getByText('Beli kopi offline').first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText('Rp 875.000').first()).toBeVisible({
      timeout: 10_000,
    });
  });
});
