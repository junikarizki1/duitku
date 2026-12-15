import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function KategoriPage() {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle>Kategori</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Pengelolaan kategori akan diimplementasikan pada Fase 2.
      </CardContent>
    </Card>
  );
}
