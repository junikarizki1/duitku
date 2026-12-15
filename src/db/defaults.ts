export interface DefaultCategorySeed {
  name: string;
  type: 'income' | 'expense';
  icon: string;
  color: string;
}

export const DEFAULT_CATEGORIES: DefaultCategorySeed[] = [
  // Pengeluaran
  { name: 'Makan & Minum', type: 'expense', icon: 'Utensils', color: '#EA580C' },
  { name: 'Transport', type: 'expense', icon: 'Car', color: '#2563EB' },
  { name: 'Belanja', type: 'expense', icon: 'ShoppingBag', color: '#DB2777' },
  { name: 'Tagihan', type: 'expense', icon: 'Receipt', color: '#DC2626' },
  { name: 'Hiburan', type: 'expense', icon: 'Gamepad2', color: '#9333EA' },
  { name: 'Kesehatan', type: 'expense', icon: 'HeartPulse', color: '#059669' },
  { name: 'Pendidikan', type: 'expense', icon: 'GraduationCap', color: '#0284C7' },
  { name: 'Rumah', type: 'expense', icon: 'Home', color: '#D97706' },
  { name: 'Lainnya', type: 'expense', icon: 'Tag', color: '#64748B' },
  // Pemasukan
  { name: 'Gaji', type: 'income', icon: 'Briefcase', color: '#16A34A' },
  { name: 'Bonus', type: 'income', icon: 'Sparkles', color: '#0D9488' },
  { name: 'Usaha', type: 'income', icon: 'Store', color: '#2563EB' },
  { name: 'Hadiah', type: 'income', icon: 'Gift', color: '#E11D48' },
  { name: 'Lainnya', type: 'income', icon: 'CircleDollarSign', color: '#64748B' },
];
