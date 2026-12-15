import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function PengaturanPage() {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle>Pengaturan</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Pengaturan akun dan ekspor data akan diimplementasikan pada Fase 4.
      </CardContent>
    </Card>
  );
}
