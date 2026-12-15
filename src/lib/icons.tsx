import {
  Baby,
  Briefcase,
  Car,
  CircleDollarSign,
  Coffee,
  CreditCard,
  Dumbbell,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  type LucideIcon,
  Music,
  PawPrint,
  Plane,
  Receipt,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
} from 'lucide-react';

export const CATEGORY_ICONS: { name: string; label: string; icon: LucideIcon }[] = [
  { name: 'Utensils', label: 'Makan', icon: Utensils },
  { name: 'Coffee', label: 'Kopi', icon: Coffee },
  { name: 'Car', label: 'Transport', icon: Car },
  { name: 'ShoppingBag', label: 'Belanja', icon: ShoppingBag },
  { name: 'Receipt', label: 'Tagihan', icon: Receipt },
  { name: 'Home', label: 'Rumah', icon: Home },
  { name: 'Gamepad2', label: 'Hiburan', icon: Gamepad2 },
  { name: 'HeartPulse', label: 'Kesehatan', icon: HeartPulse },
  { name: 'GraduationCap', label: 'Pendidikan', icon: GraduationCap },
  { name: 'Smartphone', label: 'Pulsa/HP', icon: Smartphone },
  { name: 'Wifi', label: 'Internet', icon: Wifi },
  { name: 'Plane', label: 'Perjalanan', icon: Plane },
  { name: 'Music', label: 'Musik', icon: Music },
  { name: 'Dumbbell', label: 'Olahraga', icon: Dumbbell },
  { name: 'Baby', label: 'Keluarga', icon: Baby },
  { name: 'PawPrint', label: 'Peliharaan', icon: PawPrint },
  { name: 'Wrench', label: 'Perawatan', icon: Wrench },
  { name: 'Briefcase', label: 'Gaji/Kerja', icon: Briefcase },
  { name: 'Sparkles', label: 'Bonus', icon: Sparkles },
  { name: 'Store', label: 'Usaha', icon: Store },
  { name: 'Gift', label: 'Hadiah', icon: Gift },
  { name: 'TrendingUp', label: 'Investasi', icon: TrendingUp },
  { name: 'CreditCard', label: 'Kartu', icon: CreditCard },
  { name: 'Wallet', label: 'Dompet', icon: Wallet },
  { name: 'CircleDollarSign', label: 'Uang', icon: CircleDollarSign },
  { name: 'Tag', label: 'Lainnya', icon: Tag },
];

const ICON_MAP = new Map<string, LucideIcon>(
  CATEGORY_ICONS.map((entry) => [entry.name, entry.icon])
);

export function getCategoryIcon(iconName: string): LucideIcon {
  return ICON_MAP.get(iconName) ?? Tag;
}

export const CATEGORY_COLORS = [
  '#EA580C',
  '#DC2626',
  '#E11D48',
  '#DB2777',
  '#9333EA',
  '#4F46E5',
  '#2563EB',
  '#0284C7',
  '#0D9488',
  '#059669',
  '#16A34A',
  '#D97706',
  '#64748B',
];
