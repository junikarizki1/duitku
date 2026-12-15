import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AnggaranPage() {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle>Anggaran</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Pengelolaan anggaran bulanan akan diimplementasikan pada Fase 4.
      </CardContent>
    </Card>
  );
}
