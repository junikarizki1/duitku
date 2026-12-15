import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function LaporanPage() {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle>Laporan</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Grafik dan rincian laporan akan diimplementasikan pada Fase 3.
      </CardContent>
    </Card>
  );
}
