import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function BerulangPage() {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle>Transaksi Berulang</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Pengelolaan transaksi berulang akan diimplementasikan pada Fase 4.
      </CardContent>
    </Card>
  );
}
