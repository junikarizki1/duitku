const rupiahFormatter = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  });
  
  const dateFormatter = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  
  const monthFormatter = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  
  export function formatRupiah(amount: number): string {
    return rupiahFormatter.format(amount);
  }
  
  export function formatTanggalIndonesia(dateStr: string): string {
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) {
      return dateStr;
    }
    const [year, month, day] = parts;
    return dateFormatter.format(new Date(Date.UTC(year, month - 1, day)));
  }
  
  export function formatMonthLabel(monthStr: string): string {
    const parts = monthStr.split('-').map(Number);
    if (parts.length !== 2 || parts.some(Number.isNaN)) {
      return monthStr;
    }
    const [year, month] = parts;
    return monthFormatter.format(new Date(Date.UTC(year, month - 1, 1)));
  }
  
  export function shiftMonth(monthStr: string, delta: number): string {
    const [year, month] = monthStr.split('-').map(Number);
    const d = new Date(Date.UTC(year, month - 1 + delta, 1));
    const nextYear = d.getUTCFullYear();
    const nextMonth = String(d.getUTCMonth() + 1).padStart(2, '0');
    return `${nextYear}-${nextMonth}`;
  }
  
  export function getJakartaToday(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }
  
  export function getJakartaCurrentMonth(): string {
    return getJakartaToday().slice(0, 7);
  }