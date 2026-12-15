import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function DompetPage() {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle>Dompet</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Pengelolaan dompet lengkap akan diimplementasikan pada Fase 2.
      </CardContent>
    </Card>
  );
}
