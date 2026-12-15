import DuitKuApp from '@/components/DuitKuApp';
import { getJakartaCurrentMonth, getJakartaToday } from '@/lib/format';
import { isValidMonth } from '@/lib/validation';

export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams: Promise<{ month?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolvedParams = await searchParams;
  const todayDate = getJakartaToday();
  const requestedMonth = resolvedParams.month;

  const initialMonth =
    typeof requestedMonth === 'string' && isValidMonth(requestedMonth)
      ? requestedMonth
      : getJakartaCurrentMonth();

  return <DuitKuApp initialMonth={initialMonth} todayDate={todayDate} />;
}