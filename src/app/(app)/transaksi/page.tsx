import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function TransaksiPage() {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle>Transaksi</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Daftar dan filter transaksi akan diimplementasikan pada Fase 2.
      </CardContent>
    </Card>
  );
}
