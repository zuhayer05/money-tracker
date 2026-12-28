// Supabase browser configuration: publishable key is designed for client-side use.
// Access is restricted by the SQL RLS policies supplied separately.
export const SUPABASE_URL = 'https://kyzchndqcmwxhedcmucq.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_iGi_48EaXTIREp62WvjB8Q_SVNwG2XZ';

// Public VAPID key for Web Push. Never expose the VAPID private key in client code.
export const VAPID_PUBLIC_KEY = 'BK1l1KFQup5lPyeRQlfGxbS2m28PvWTbjA2Tcn87ZTpadQ90om0R95rqO8rdulFkinQTywUsJ8JSfCmUEGwZpj8';

export const DEFAULT_PLANNED = [];

export const EXPENSE_CATS = [
  'Scooter',
  'Friday',
  'Weekend',
  'Grocery / Bazar',
  'Washing',
  'VPN',
  'SIM Top-up',
  'Bike Package',
  'Current',
  'Water',
  'Food / Snacks',
  'Transport',
  'Shopping',
  'Study',
  'Kitchen / Household',
  'Other / Review',
  'Other',
];

export const INCOME_CATS = [
  'Family Allowance',
  'Part-time / Work',
  'Gift',
  'Refund',
  'Other Income',
];

export const CURRENCIES = [
  ['RMB', '¥', 'Chinese Yuan'],
  ['BDT', '৳', 'Bangladeshi Taka'],
  ['USD', '$', 'US Dollar'],
  ['EUR', '€', 'Euro'],
  ['GBP', '£', 'British Pound'],
  ['INR', '₹', 'Indian Rupee'],
  ['JPY', '¥', 'Japanese Yen'],
  ['KRW', '₩', 'South Korean Won'],
  ['AED', 'د.إ', 'UAE Dirham'],
  ['SAR', '﷼', 'Saudi Riyal'],
  ['MYR', 'RM', 'Malaysian Ringgit'],
  ['SGD', 'S$', 'Singapore Dollar'],
  ['PKR', '₨', 'Pakistani Rupee'],
  ['NPR', 'रू', 'Nepalese Rupee'],
  ['LKR', 'Rs', 'Sri Lankan Rupee'],
  ['THB', '฿', 'Thai Baht'],
  ['HKD', 'HK$', 'Hong Kong Dollar'],
  ['CAD', 'C$', 'Canadian Dollar'],
  ['AUD', 'A$', 'Australian Dollar'],
  ['TRY', '₺', 'Turkish Lira'],
  ['RUB', '₽', 'Russian Ruble'],
];

export const PAGE_SIZES = [10, 20, 50, 100];

export const DONUT_LIGHT = [
  '#0C4137',
  '#A8F27E',
  '#E4E7E4',
  '#A9AEAB',
  '#06D6A0',
  '#5E8F7F',
  '#D5EBA0',
  '#7C8681',
];

export const DONUT_DARK = [
  '#C9304F',
  '#F4C6D0',
  '#6D001A',
  '#D9D9D9',
  '#8A7A7E',
  '#FF8FA3',
  '#A33A52',
  '#FFFFFF',
];

export const AVATARS = Array.from({ length: 16 }, (_, i) => ({
  light: `./assets/images/avatars/avatar-${i + 1}-light.webp`,
  dark: `./assets/images/avatars/avatar-${i + 1}-dark.webp`,
}));

export const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const MONTH_NAMES_BN = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
];

export const MONTH_NAMES_ZH = [
  '一月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '十一月', '十二月',
];
