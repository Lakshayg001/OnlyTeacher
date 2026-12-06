import { useState, useEffect } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import {
  SITE_CURRENCIES,
  GLOBAL_CURRENCIES,
  getCurrencyForCountry,
  getCurrencyMeta,
} from '@/data/currencies';

interface CreatePlanFormProps {
  plansCount: number;
  studentNationality?: string;
  onSuccess: (planId?: string) => Promise<void> | void;
  onCancel: () => void;
}

const PRESET_PLANS = [
  {
    code: 'TOT-ANNUAL-INR',
    name: 'Standard 1-on-1 Tuition (Annual)',
    description: 'Comprehensive 1-on-1 personalized academic tuition with dedicated mentor.',
    durationMonths: '12',
    currency: 'INR',
    price: '120000',
    discountAmount: '20000',
  },
  {
    code: 'TOT-TERM-INR',
    name: 'TriOrbit Term Package (4 Months)',
    description: '4-month intensive syllabus coverage & exam preparation.',
    durationMonths: '4',
    currency: 'INR',
    price: '45000',
    discountAmount: '5000',
  },
  {
    code: 'TOT-GLOBAL-USD',
    name: 'Global International Tuition (Annual)',
    description: 'IB / Cambridge international curriculum 1-on-1 online tutoring.',
    durationMonths: '12',
    currency: 'USD',
    price: '1800',
    discountAmount: '200',
  },
];

export default function CreatePlanForm({
  plansCount,
  studentNationality,
  onSuccess,
  onCancel,
}: CreatePlanFormProps) {
  const suggestedCurrency = getCurrencyForCountry(studentNationality);
  const [form, setForm] = useState({
    code: '',
    name: '',
    description: '',
    durationMonths: '12',
    currency: suggestedCurrency || 'INR',
    price: suggestedCurrency === 'INR' ? '100000' : '1500',
    discountAmount: '0',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supportedGatewayCurrencies, setSupportedGatewayCurrencies] = useState<string[] | null>(null);

  useEffect(() => {
    const endpoint = import.meta.env.PROD
      ? 'https://api.theonlyteacher.com/api/payments/gateways'
      : '/api/payments/gateways';
    fetch(endpoint)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.success && Array.isArray(json.data)) {
          const currencies = json.data
            .flatMap((g: any) =>
              Array.isArray(g.currencies) && g.currencies.length > 0
                ? g.currencies
                : g.currency
                ? [g.currency]
                : []
            )
            .map((c: string) => c.toUpperCase())
            .filter(Boolean);
          setSupportedGatewayCurrencies(Array.from(new Set(currencies)));
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async () => {
    const token = localStorage.getItem('tot_admin_token');
    if (!token) return;

    if (!form.code.trim()) {
      setError('Please enter a unique plan code (e.g. APEX-FC100).');
      return;
    }
    if (!form.name.trim()) {
      setError('Please enter a plan name.');
      return;
    }
    if (!form.price || Number(form.price) <= 0) {
      setError('Please enter a valid price.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const endpoint = import.meta.env.PROD
        ? 'https://api.theonlyteacher.com/api/admin/plans'
        : '/api/admin/plans';

      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        durationMonths: parseInt(form.durationMonths, 10) || 12,
        price: Math.round(Number(form.price) * 100),
        discountAmount: Math.round(Number(form.discountAmount || 0) * 100),
        currency: form.currency.toUpperCase(),
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.success) {
        throw new Error(json?.message || `Failed to create plan (${res.status})`);
      }

      await onSuccess(json.data?.planId);
    } catch (err: any) {
      console.error('Error creating plan:', err);
      setError(err?.message || 'Error communicating with server.');
    } finally {
      setLoading(false);
    }
  };

  const selectedMeta = getCurrencyMeta(form.currency);
  const showGatewayNotice =
    supportedGatewayCurrencies !== null &&
    !supportedGatewayCurrencies.includes(form.currency.toUpperCase());

  return (
    <div className="rounded-2xl border border-amber-300 bg-white p-4 space-y-4 shadow-sm">
      <div className="flex items-center justify-between border-b border-navy-100 pb-2">
        <div>
          <h4 className="font-display font-extrabold text-navy-800 text-sm">
            {plansCount === 0 ? 'Create Your First Academic Plan' : 'Create a New Academic Plan'}
          </h4>
          <p className="text-[11px] font-semibold text-navy-400">
            Adds an assignable package to the server database.
          </p>
        </div>
        {plansCount > 0 && (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-bold text-navy-400 hover:text-navy-700"
          >
            Back to Plans List
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-bold text-rose-800 flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Quick Presets */}
      <div>
        <span className="block text-[11px] font-extrabold uppercase text-navy-400 mb-1.5">
          Quick Fill from Template:
        </span>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_PLANS.map((preset) => (
            <button
              key={preset.code}
              type="button"
              onClick={() => {
                setForm({
                  code: preset.code,
                  name: preset.name,
                  description: preset.description,
                  durationMonths: preset.durationMonths,
                  currency: preset.currency,
                  price: preset.price,
                  discountAmount: preset.discountAmount,
                });
              }}
              className="rounded-lg border border-navy-200 bg-navy-50/60 px-2.5 py-1 text-[11px] font-bold text-navy-700 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-800 transition-colors"
            >
              {preset.currency === 'INR' ? '🇮🇳' : '🌍'} {preset.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="block font-bold text-navy-700 mb-1">
            Plan Code (Unique ID) *
          </label>
          <input
            type="text"
            value={form.code}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
              }))
            }
            placeholder="e.g. APEX-GBP-12M"
            className="w-full rounded-xl border border-navy-200 bg-white p-2.5 font-mono font-bold text-navy-800 outline-none focus:border-amber-400"
          />
        </div>

        <div>
          <label className="block font-bold text-navy-700 mb-1">
            Plan Name *
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="e.g. Year 9 IGCSE Mathematics"
            className="w-full rounded-xl border border-navy-200 bg-white p-2.5 font-semibold text-navy-800 outline-none focus:border-amber-400"
          />
        </div>

        <div className="col-span-2">
          <label className="block font-bold text-navy-700 mb-1">
            Plan Description
          </label>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="e.g. Comprehensive 1-on-1 tutoring with personal mentor"
            className="w-full rounded-xl border border-navy-200 bg-white p-2.5 font-semibold text-navy-800 outline-none focus:border-amber-400"
          />
        </div>

        <div>
          <label className="block font-bold text-navy-700 mb-1">
            Duration (Months) *
          </label>
          <input
            type="number"
            min="1"
            max="120"
            value={form.durationMonths}
            onChange={(e) => setForm((prev) => ({ ...prev, durationMonths: e.target.value }))}
            className="w-full rounded-xl border border-navy-200 bg-white p-2.5 font-semibold text-navy-800 outline-none focus:border-amber-400"
          />
        </div>

        <div>
          <label className="block font-bold text-navy-700 mb-1">
            Currency *
          </label>
          <select
            value={form.currency}
            onChange={(e) => setForm((prev) => ({ ...prev, currency: e.target.value }))}
            className="w-full rounded-xl border border-navy-200 bg-white p-2.5 font-semibold text-navy-800 outline-none focus:border-amber-400"
          >
            <optgroup label="TOT Regions & Countries">
              {SITE_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.code} ({c.symbol}) — {c.country} ({c.name})
                </option>
              ))}
            </optgroup>
            <optgroup label="Other International Currencies">
              {GLOBAL_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.code} ({c.symbol}) — {c.name}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {showGatewayNotice && (
          <div className="col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] font-semibold text-amber-900">
            Note: Active backend gateways (Cashfree/PayPal) do not yet support online checkout for{' '}
            <strong>{selectedMeta?.code || form.currency}</strong>. Creating a plan works, but generating a payment link requires{' '}
            <strong>INR</strong>, <strong>USD</strong>, <strong>GBP</strong>, <strong>AUD</strong>, <strong>CAD</strong>, <strong>SGD</strong>, <strong>NZD</strong>, <strong>EUR</strong>, <strong>CHF</strong>, <strong>JPY</strong>, or another PayPal-supported currency (for UAE/Gulf/MYR/BRL, consider USD/GBP).
          </div>
        )}

        <div>
          <label className="block font-bold text-navy-700 mb-1">
            Standard List Price ({form.currency}) *
          </label>
          <input
            type="number"
            min="1"
            value={form.price}
            onChange={(e) => setForm((prev) => ({ ...prev, price: e.target.value }))}
            placeholder="e.g. 1000"
            className="w-full rounded-xl border border-navy-200 bg-white p-2.5 font-semibold text-navy-800 outline-none focus:border-amber-400"
          />
        </div>

        <div>
          <label className="block font-bold text-navy-700 mb-1">
            Discount Amount ({form.currency})
          </label>
          <input
            type="number"
            min="0"
            value={form.discountAmount}
            onChange={(e) => setForm((prev) => ({ ...prev, discountAmount: e.target.value }))}
            placeholder="0"
            className="w-full rounded-xl border border-navy-200 bg-white p-2.5 font-semibold text-navy-800 outline-none focus:border-amber-400"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2 border-t border-navy-100">
        {plansCount > 0 && (
          <Button
            size="sm"
            variant="outline"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </Button>
        )}
        <Button
          size="sm"
          onClick={handleSubmit}
          disabled={loading}
          className="bg-amber-500 hover:bg-amber-600 text-white font-extrabold"
          icon={loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : undefined}
        >
          {loading ? 'Saving Plan…' : 'Save & Select Plan'}
        </Button>
      </div>
    </div>
  );
}

