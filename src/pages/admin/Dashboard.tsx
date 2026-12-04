import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Flag from '@/components/ui/Flag';
import {
  CreditCard,
  Globe,
  Building2,
  DollarSign,
  TrendingUp,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { BOOKINGS } from '@/data/admin';
import { Button } from '@/components/ui/Primitives';
import { AreaChart, BarList, Donut, Panel } from './AdminKit';
import { formatMoney } from '@/pages/Payment';
import { cn } from '@/lib/utils';

interface PaymentRecord {
  id: string;
  studentId?: string;
  studentName?: string;
  gateway?: string;
  manualMethod?: string;
  amount: number;
  currency: string;
  capturedAmount?: number;
  capturedCurrency?: string;
  status: 'SUCCESS' | 'PENDING' | 'INITIATED' | 'EXPIRED' | 'REFUNDED' | string;
  paidAt?: string;
  createdAt?: string;
}

const COUNTRY_CONFIG: Record<string, { flag: string; color: string }> = {
  India: { flag: 'IN', color: '#FF9B25' },
  UAE: { flag: 'AE', color: '#478A58' },
  'United Kingdom': { flag: 'GB', color: '#1B2E54' },
  Australia: { flag: 'AU', color: '#8B7BE8' },
  USA: { flag: 'US', color: '#E2914F' },
  Canada: { flag: 'CA', color: '#55C4A2' },
};
const DEFAULT_COLORS = ['#FF9B25', '#478A58', '#1B2E54', '#8B7BE8', '#E2914F', '#55C4A2'];

function getGatewayCategory(p: PaymentRecord): 'Cashfree' | 'PayPal' | 'Bank Wire / Manual' | 'Other' {
  const gw = (p.gateway || '').toUpperCase();
  const mm = (p.manualMethod || '').toUpperCase();
  const curr = (p.currency || '').toUpperCase();

  if (gw === 'CASHFREE') return 'Cashfree';
  if (gw === 'PAYPAL') return 'PayPal';
  if (gw === 'MANUAL' || mm || gw.includes('WIRE') || gw.includes('SKYDO') || gw.includes('BANK')) return 'Bank Wire / Manual';
  if (curr === 'USD') return 'PayPal';
  if (curr === 'INR') return 'Cashfree';
  return 'Other';
}

function formatByCurrency(byCurrency: Record<string, number>, fallbackCurrency: string): string {
  const entries = Object.entries(byCurrency).filter(([, amt]) => amt > 0);
  if (entries.length === 0) return formatMoney(0, fallbackCurrency);
  return entries.map(([curr, amt]) => formatMoney(amt, curr)).join(' · ');
}

export default function Dashboard() {
  const [isLoading, setIsLoading] = useState(true);
  const [bookingTrend, setBookingTrend] = useState<any[]>([]);
  const [countrySplit, setCountrySplit] = useState<any[]>([]);
  const [boardSplit, setBoardSplit] = useState<any[]>([]);
  const [totalStudents, setTotalStudents] = useState(0);

  // Payments data & state
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [gatewayStatusFilter, setGatewayStatusFilter] = useState<'SUCCESS' | 'ALL'>('SUCCESS');
  const [gatewayMetric, setGatewayMetric] = useState<'COUNT' | 'REVENUE'>('COUNT');

  useEffect(() => {
    async function fetchData() {
      try {
        const token = localStorage.getItem('tot_admin_token');
        if (!token) {
          setIsLoading(false);
          return;
        }

        // Parallel fetch demo bookings & payments
        const bookingsPromise = fetch(
          import.meta.env.PROD
            ? 'https://api.theonlyteacher.com/api/admin/demo-bookings?size=10000'
            : '/api/admin/demo-bookings?size=10000',
          { headers: { Authorization: `Bearer ${token}` } }
        ).then(async (res) => {
          if (!res.ok) {
            res = await fetch(
              import.meta.env.PROD
                ? 'https://api.theonlyteacher.com/api/admin/contacts?size=10000'
                : '/api/admin/contacts?size=10000',
              { headers: { Authorization: `Bearer ${token}` } }
            );
          }
          return res.ok ? res.json() : null;
        }).catch((err) => {
          console.error('Error fetching bookings:', err);
          return null;
        });

        const paymentsPromise = fetch(
          import.meta.env.PROD
            ? 'https://api.theonlyteacher.com/api/admin/payments?size=10000'
            : '/api/admin/payments?size=10000',
          { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } }
        ).then(async (res) => {
          return res.ok ? res.json() : null;
        }).catch((err) => {
          console.error('Error fetching payments:', err);
          return null;
        });

        const [bookingJson, paymentJson] = await Promise.all([bookingsPromise, paymentsPromise]);

        // 1. Process contacts/bookings
        if (bookingJson?.data?.content) {
          const contacts = bookingJson.data.content;
          setTotalStudents(contacts.length);

          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          const trendMap = new Map<string, number>();

          const now = new Date();
          for (let i = 11; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            trendMap.set(`${months[d.getMonth()]}`, 0);
          }

          contacts.forEach((c: any) => {
            if (c.createdAt) {
              const d = new Date(c.createdAt);
              const m = months[d.getMonth()];
              if (trendMap.has(m)) {
                trendMap.set(m, trendMap.get(m)! + 1);
              }
            }
          });
          setBookingTrend(Array.from(trendMap.entries()).map(([m, v]) => ({ m, v })));

          // Country split
          const cMap = new Map<string, number>();
          contacts.forEach((c: any) => {
            const countryKey = c.nationality || c.country;
            if (countryKey) cMap.set(countryKey, (cMap.get(countryKey) || 0) + 1);
          });

          let colorIdx = 0;
          const countries = Array.from(cMap.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([label, value]) => {
              const conf = COUNTRY_CONFIG[label];
              const color = conf?.color || DEFAULT_COLORS[colorIdx++ % DEFAULT_COLORS.length];
              const flag = conf?.flag || 'UN';
              return { label, value, flag, color };
            });
          setCountrySplit(countries);

          // Board split
          const bMap = new Map<string, number>();
          contacts.forEach((c: any) => {
            if (c.board) bMap.set(c.board, (bMap.get(c.board) || 0) + 1);
          });

          const totalBoards = Array.from(bMap.values()).reduce((a, b) => a + b, 0);
          const boards = Array.from(bMap.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([label, count]) => ({
              label,
              value: totalBoards > 0 ? Math.round((count / totalBoards) * 100) : 0,
            }));
          setBoardSplit(boards);
        }

        // 2. Process payments
        if (paymentJson?.data?.content && Array.isArray(paymentJson.data.content)) {
          setPayments(paymentJson.data.content);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    }

    fetchData();
  }, []);

  // Compute Gateway Analytics
  const gatewayStats = useMemo(() => {
    const res = {
      cashfree: {
        id: 'cashfree',
        title: 'Cashfree',
        channels: 'UPI · Cards · NetBanking',
        badge: 'Domestic (INR)',
        color: '#10B981',
        total: 0,
        success: 0,
        inrCollectedMinor: 0,
        usdCollectedMinor: 0,
        byCurrency: {} as Record<string, number>,
      },
      paypal: {
        id: 'paypal',
        title: 'PayPal',
        channels: 'PayPal Balance & Global Cards',
        badge: 'International',
        color: '#0079C1',
        total: 0,
        success: 0,
        inrCollectedMinor: 0,
        usdCollectedMinor: 0,
        byCurrency: {} as Record<string, number>,
      },
      manual: {
        id: 'manual',
        title: 'Skydo / Wire',
        channels: 'Direct Bank Wire & ICICI',
        badge: 'Offline / Swift',
        color: '#FF9B25',
        total: 0,
        success: 0,
        inrCollectedMinor: 0,
        usdCollectedMinor: 0,
        byCurrency: {} as Record<string, number>,
      },
      other: {
        id: 'other',
        title: 'Other',
        channels: 'Pending gateway selection',
        badge: 'Unassigned',
        color: '#94A3B8',
        total: 0,
        success: 0,
        inrCollectedMinor: 0,
        usdCollectedMinor: 0,
        byCurrency: {} as Record<string, number>,
      },
    };

    payments.forEach((p) => {
      const cat = getGatewayCategory(p);
      const target =
        cat === 'Cashfree' ? res.cashfree :
        cat === 'PayPal' ? res.paypal :
        cat === 'Bank Wire / Manual' ? res.manual :
        res.other;

      target.total += 1;
      const isSuccess = p.status === 'SUCCESS';
      if (isSuccess) {
        target.success += 1;
        const amt = p.amount || 0;
        const curr = (p.currency || 'INR').toUpperCase();
        target.byCurrency[curr] = (target.byCurrency[curr] || 0) + amt;
        if (curr === 'USD') {
          target.usdCollectedMinor += amt;
        } else if (curr === 'INR') {
          target.inrCollectedMinor += amt;
        } else {
          // Approximate non-USD/non-INR currencies into INR-equivalent scale for chart slicing only
          target.inrCollectedMinor += amt;
        }
      }
    });

    return res;
  }, [payments]);

  // Overall financial summary
  const summary = useMemo(() => {
    const totalTransactions = payments.length;
    const successfulPayments = payments.filter((p) => p.status === 'SUCCESS');
    const successCount = successfulPayments.length;
    const pendingCount = payments.filter((p) => p.status === 'PENDING' || p.status === 'INITIATED').length;

    let totalInrMinor = 0;
    let totalUsdMinor = 0;

    successfulPayments.forEach((p) => {
      const amt = p.amount || 0;
      const curr = (p.currency || 'INR').toUpperCase();
      if (curr === 'USD') {
        totalUsdMinor += amt;
      } else {
        totalInrMinor += amt;
      }
    });

    return {
      totalTransactions,
      successCount,
      pendingCount,
      successRate: totalTransactions > 0 ? Math.round((successCount / totalTransactions) * 100) : 0,
      totalInrMinor,
      totalUsdMinor,
    };
  }, [payments]);

  // Donut data for Gateway visualization
  const gatewayDonutData = useMemo(() => {
    const isSuccessOnly = gatewayStatusFilter === 'SUCCESS';
    const list = [
      gatewayStats.cashfree,
      gatewayStats.paypal,
      gatewayStats.manual,
      ...(gatewayStats.other.total > 0 ? [gatewayStats.other] : []),
    ];

    const data = list.map((g) => {
      let value = 0;
      if (gatewayMetric === 'COUNT') {
        value = isSuccessOnly ? g.success : g.total;
      } else {
        // Revenue metric in base units (INR + USD*85 converted for proportional slice)
        const inr = g.inrCollectedMinor / 100;
        const usdInInr = (g.usdCollectedMinor / 100) * 85;
        value = Math.round(inr + usdInInr);
      }
      return {
        label: g.title,
        value,
        color: g.color,
      };
    }).filter((d) => d.value > 0);

    return data;
  }, [gatewayStats, gatewayStatusFilter, gatewayMetric]);

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-[50vh] text-navy-400 font-semibold text-sm">Fetching real-time data...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Financial Overview KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Completed */}
        <div className="group rounded-3xl border border-navy-100 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-navy-400">Total Settled</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-extrabold text-navy-800">
            {summary.successCount}
            <span className="ml-1.5 text-xs font-bold text-navy-400">/ {summary.totalTransactions} txns</span>
          </p>
          <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-navy-500">
            <span>Success Rate</span>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700">{summary.successRate}%</span>
          </div>
        </div>

        {/* Cashfree Collections */}
        <div className="group rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-50/50 to-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">Cashfree (INR)</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Zap className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-extrabold text-emerald-900">
            {formatByCurrency(gatewayStats.cashfree.byCurrency, 'INR')}
          </p>
          <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-emerald-800">
            <span>{gatewayStats.cashfree.success} Successful</span>
            <span>UPI / Cards</span>
          </div>
        </div>

        {/* PayPal Collections */}
        <div className="group rounded-3xl border border-sky-100 bg-gradient-to-br from-sky-50/50 to-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-800">PayPal (Global)</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
              <Globe className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-extrabold text-sky-950">
            {formatByCurrency(gatewayStats.paypal.byCurrency, 'USD')}
          </p>
          <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-sky-800">
            <span>{gatewayStats.paypal.success} Successful</span>
            <span>Global</span>
          </div>
        </div>

        {/* Skydo / Wire Collections */}
        <div className="group rounded-3xl border border-amber-100 bg-gradient-to-br from-amber-50/50 to-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">Skydo / Wire</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Building2 className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-extrabold text-amber-950">
            {formatByCurrency(gatewayStats.manual.byCurrency, 'INR')}
          </p>
          <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-amber-800">
            <span>{gatewayStats.manual.success} Settled</span>
            <span>Bank Transfer</span>
          </div>
        </div>
      </div>

      {/* Main Payment Gateways Breakdown Panel */}
      <Panel
        title="Payments by Gateway"
        sub="Monitor transactions and volume split across Cashfree, PayPal, and Bank Wire settlements"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <div className="inline-flex rounded-xl bg-navy-100/70 p-1">
              <button
                type="button"
                onClick={() => setGatewayStatusFilter('SUCCESS')}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-[11.5px] font-extrabold transition-all',
                  gatewayStatusFilter === 'SUCCESS'
                    ? 'bg-white text-navy-800 shadow-sm'
                    : 'text-navy-500 hover:text-navy-800'
                )}
              >
                Completed ({summary.successCount})
              </button>
              <button
                type="button"
                onClick={() => setGatewayStatusFilter('ALL')}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-[11.5px] font-extrabold transition-all',
                  gatewayStatusFilter === 'ALL'
                    ? 'bg-white text-navy-800 shadow-sm'
                    : 'text-navy-500 hover:text-navy-800'
                )}
              >
                All ({summary.totalTransactions})
              </button>
            </div>

            {/* Metric Toggle */}
            <div className="inline-flex rounded-xl bg-navy-100/70 p-1">
              <button
                type="button"
                onClick={() => setGatewayMetric('COUNT')}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-[11.5px] font-extrabold transition-all',
                  gatewayMetric === 'COUNT'
                    ? 'bg-white text-navy-800 shadow-sm'
                    : 'text-navy-500 hover:text-navy-800'
                )}
              >
                Count
              </button>
              <button
                type="button"
                onClick={() => setGatewayMetric('REVENUE')}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-[11.5px] font-extrabold transition-all',
                  gatewayMetric === 'REVENUE'
                    ? 'bg-white text-navy-800 shadow-sm'
                    : 'text-navy-500 hover:text-navy-800'
                )}
              >
                Volume
              </button>
            </div>

            {/* Link to Full Payments Page */}
            <Link
              to="/admin/payments"
              className="inline-flex items-center gap-1.5 rounded-xl border border-navy-200 bg-white px-3 py-1.5 text-xs font-extrabold text-navy-700 hover:bg-navy-50 hover:text-navy-900 shadow-sm transition"
            >
              All Payments
              <ArrowRight className="h-3.5 w-3.5 text-navy-400" />
            </Link>
          </div>
        }
      >
        <div className="grid gap-6 lg:grid-cols-12 items-center pt-2">
          {/* Donut Chart visual */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center p-4 border border-navy-100/80 rounded-2xl bg-navy-50/30">
            {gatewayDonutData.length > 0 ? (
              <Donut
                data={gatewayDonutData}
                unit={gatewayMetric === 'COUNT' ? 'Payments' : 'Volume Share'}
                size={190}
              />
            ) : (
              <div className="py-12 text-center text-xs font-semibold text-navy-400">
                No payment transactions recorded for selected criteria yet.
              </div>
            )}
          </div>

          {/* Gateway Detailed Breakdown Cards */}
          <div className="lg:col-span-7 grid gap-3 sm:grid-cols-3">
            {/* Cashfree */}
            <div className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-sm hover:border-emerald-400 transition-all">
              <div className="flex items-center justify-between">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 font-extrabold">
                  <CreditCard className="h-4 w-4" />
                </span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 uppercase">
                  Domestic
                </span>
              </div>
              <h3 className="mt-3 text-sm font-extrabold text-navy-800">Cashfree</h3>
              <p className="text-[11px] font-semibold text-navy-400 truncate">UPI, Cards, NetBanking</p>

              <div className="mt-3 border-t border-navy-100 pt-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] font-bold text-navy-500">Collected</span>
                  <span className="text-xs font-extrabold text-emerald-700">
                    {formatByCurrency(gatewayStats.cashfree.byCurrency, 'INR')}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between text-[11px]">
                  <span className="font-bold text-navy-500">Successful</span>
                  <span className="font-extrabold text-navy-800">
                    {gatewayStats.cashfree.success}{' '}
                    <span className="font-normal text-navy-400">/ {gatewayStats.cashfree.total}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* PayPal */}
            <div className="rounded-2xl border border-sky-200/80 bg-white p-4 shadow-sm hover:border-sky-400 transition-all">
              <div className="flex items-center justify-between">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600 font-extrabold">
                  <Globe className="h-4 w-4" />
                </span>
                <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-extrabold text-sky-700 uppercase">
                  Global
                </span>
              </div>
              <h3 className="mt-3 text-sm font-extrabold text-navy-800">PayPal</h3>
              <p className="text-[11px] font-semibold text-navy-400 truncate">Multi-Currency &amp; Intl Cards</p>

              <div className="mt-3 border-t border-navy-100 pt-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] font-bold text-navy-500">Collected</span>
                  <span className="text-xs font-extrabold text-sky-700">
                    {formatByCurrency(gatewayStats.paypal.byCurrency, 'USD')}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between text-[11px]">
                  <span className="font-bold text-navy-500">Successful</span>
                  <span className="font-extrabold text-navy-800">
                    {gatewayStats.paypal.success}{' '}
                    <span className="font-normal text-navy-400">/ {gatewayStats.paypal.total}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Skydo / Bank Wire */}
            <div className="rounded-2xl border border-amber-200/80 bg-white p-4 shadow-sm hover:border-amber-400 transition-all">
              <div className="flex items-center justify-between">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600 font-extrabold">
                  <Building2 className="h-4 w-4" />
                </span>
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 uppercase">
                  Wire / Swift
                </span>
              </div>
              <h3 className="mt-3 text-sm font-extrabold text-navy-800">Skydo / Wire</h3>
              <p className="text-[11px] font-semibold text-navy-400 truncate">Bank Transfers</p>

              <div className="mt-3 border-t border-navy-100 pt-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] font-bold text-navy-500">Collected</span>
                  <span className="text-xs font-extrabold text-amber-700">
                    {formatByCurrency(gatewayStats.manual.byCurrency, 'INR')}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between text-[11px]">
                  <span className="font-bold text-navy-500">Settled</span>
                  <span className="font-extrabold text-navy-800">
                    {gatewayStats.manual.success}{' '}
                    <span className="font-normal text-navy-400">/ {gatewayStats.manual.total}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Panel>

      {/* Demo Bookings & Students Charts */}
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Panel
          title="Demo bookings"
          sub="Last 12 months all countries"
          action={
            <span className="rounded-full bg-forest-100 px-3 py-1.5 text-[11.5px] font-extrabold text-forest-700">
              Real-time
            </span>
          }
        >
          <AreaChart data={bookingTrend} />
        </Panel>

        <Panel title="Students by country" sub="Learning without borders">
          <Donut data={countrySplit} unit="Students" />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <Panel title="Enrolment by board" sub="Share of active students">
            <BarList data={boardSplit} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
