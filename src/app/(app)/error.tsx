'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ProtectedAppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="mx-auto max-w-md rounded-2xl shadow-sm my-10">
      <CardHeader className="text-center space-y-2">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <CardTitle className="text-lg">Gagal Memuat Data</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-center">
        <p className="text-sm text-muted-foreground">
          Terjadi gangguan sementara saat memuat halaman ini.
        </p>
        <Button onClick={reset} className="w-full h-11 rounded-xl gap-2">
          <RotateCcw className="h-4 w-4" />
          <span>Coba Lagi</span>
        </Button>
      </CardContent>
    </Card>
  );
}
