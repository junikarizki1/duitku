'use client';

import { AlertTriangle, RotateCcw, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ProtectedAppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    setOffline(typeof navigator !== 'undefined' && navigator.onLine === false);
  }, []);

  const handleRetry = () => {
    if (offline) {
      window.location.reload();
      return;
    }
    reset();
  };

  return (
    <Card className="mx-auto max-w-md rounded-2xl shadow-sm my-10">
      <CardHeader className="text-center space-y-2">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          {offline ? (
            <WifiOff className="h-6 w-6" />
          ) : (
            <AlertTriangle className="h-6 w-6" />
          )}
        </div>
        <CardTitle className="text-lg">
          {offline ? 'Halaman Belum Tersimpan Offline' : 'Gagal Memuat Data'}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-center">
        <p className="text-sm text-muted-foreground">
          {offline
            ? 'Kamu sedang offline dan halaman ini belum selesai disimpan di cache perangkat. Coba muat ulang atau kembali ke halaman sebelumnya.'
            : 'Terjadi gangguan sementara saat memuat halaman ini.'}
        </p>
        <Button onClick={handleRetry} className="w-full h-11 rounded-xl gap-2">
          <RotateCcw className="h-4 w-4" />
          <span>Coba Lagi</span>
        </Button>
      </CardContent>
    </Card>
  );
}
