export interface CurrencyOption {
  code: string;
  symbol: string;
  name: string;
  country: string;
  flag: string;
  group: 'site' | 'global';
}

export const SUPPORTED_CURRENCIES: CurrencyOption[] = [
  // All 18 TOT Countries & Regions
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', country: 'India', flag: '🇮🇳', group: 'site' },
  { code: 'USD', symbol: '$', name: 'US Dollar', country: 'USA', flag: '🇺🇸', group: 'site' },
  { code: 'GBP', symbol: '£', name: 'British Pound', country: 'United Kingdom', flag: '🇬🇧', group: 'site' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', country: 'UAE', flag: '🇦🇪', group: 'site' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', country: 'Australia', flag: '🇦🇺', group: 'site' },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', country: 'Canada', flag: '🇨🇦', group: 'site' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', country: 'Singapore', flag: '🇸🇬', group: 'site' },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', country: 'New Zealand', flag: '🇳🇿', group: 'site' },
  { code: 'QAR', symbol: 'QAR', name: 'Qatari Riyal', country: 'Qatar', flag: '🇶🇦', group: 'site' },
  { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', country: 'Saudi Arabia', flag: '🇸🇦', group: 'site' },
  { code: 'OMR', symbol: 'OMR', name: 'Omani Rial', country: 'Oman', flag: '🇴🇲', group: 'site' },
  { code: 'KWD', symbol: 'KWD', name: 'Kuwaiti Dinar', country: 'Kuwait', flag: '🇰🇼', group: 'site' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', country: 'Malaysia', flag: '🇲🇾', group: 'site' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', country: 'Brazil', flag: '🇧🇷', group: 'site' },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', country: 'Mexico', flag: '🇲🇽', group: 'site' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', country: 'Japan', flag: '🇯🇵', group: 'site' },
  { code: 'BHD', symbol: 'BHD', name: 'Bahraini Dinar', country: 'Bahrain', flag: '🇧🇭', group: 'site' },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', country: 'Switzerland', flag: '🇨🇭', group: 'site' },

  // Other Major Global Currencies (including all remaining PayPal-supported currencies)
  { code: 'EUR', symbol: '€', name: 'Euro', country: 'Europe', flag: '🇪🇺', group: 'global' },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', country: 'Hong Kong', flag: '🇭🇰', group: 'global' },
  { code: 'SEK', symbol: 'kr', name: 'Swedish Krona', country: 'Sweden', flag: '🇸🇪', group: 'global' },
  { code: 'NOK', symbol: 'kr', name: 'Norwegian Krone', country: 'Norway', flag: '🇳🇴', group: 'global' },
  { code: 'DKK', symbol: 'kr', name: 'Danish Krone', country: 'Denmark', flag: '🇩🇰', group: 'global' },
  { code: 'PLN', symbol: 'zł', name: 'Polish Zloty', country: 'Poland', flag: '🇵🇱', group: 'global' },
  { code: 'CZK', symbol: 'Kč', name: 'Czech Koruna', country: 'Czechia', flag: '🇨🇿', group: 'global' },
  { code: 'HUF', symbol: 'Ft', name: 'Hungarian Forint', country: 'Hungary', flag: '🇭🇺', group: 'global' },
  { code: 'ILS', symbol: '₪', name: 'Israeli New Shekel', country: 'Israel', flag: '🇮🇱', group: 'global' },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso', country: 'Philippines', flag: '🇵🇭', group: 'global' },
  { code: 'TWD', symbol: 'NT$', name: 'New Taiwan Dollar', country: 'Taiwan', flag: '🇹🇼', group: 'global' },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', country: 'South Africa', flag: '🇿🇦', group: 'global' },
  { code: 'THB', symbol: '฿', name: 'Thai Baht', country: 'Thailand', flag: '🇹🇭', group: 'global' },
];

export const SITE_CURRENCIES = SUPPORTED_CURRENCIES.filter((c) => c.group === 'site');
export const GLOBAL_CURRENCIES = SUPPORTED_CURRENCIES.filter((c) => c.group === 'global');

export function getCurrencyMeta(code?: string): CurrencyOption | undefined {
  if (!code) return undefined;
  const upper = code.toUpperCase();
  return SUPPORTED_CURRENCIES.find((c) => c.code === upper);
}

export function getCurrencyForCountry(countryName?: string): string {
  if (!countryName) return 'INR';
  const normalized = countryName.trim().toLowerCase();
  const match = SUPPORTED_CURRENCIES.find(
    (c) =>
      c.country.toLowerCase() === normalized ||
      normalized.includes(c.country.toLowerCase())
  );
  if (match) return match.code;
  if (normalized.includes('uk') || normalized.includes('britain') || normalized.includes('england')) return 'GBP';
  if (normalized.includes('united states') || normalized.includes('america')) return 'USD';
  if (normalized.includes('emirates') || normalized.includes('dubai') || normalized.includes('abu dhabi')) return 'AED';
  return 'USD';
}

