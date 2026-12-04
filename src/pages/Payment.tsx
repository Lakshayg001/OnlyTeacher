import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  ExternalLink,
  RefreshCw,
  Printer,
  ChevronRight,
  CreditCard,
  Building2,
  HelpCircle,
  Sparkles,
  Smartphone,
  Globe,
  Mail,
} from 'lucide-react';
import Logo from '@/components/layout/Logo';
import { Button } from '@/components/ui/Primitives';
import { getCurrencyMeta } from '@/data/currencies';
import { cn } from '@/lib/utils';

interface StudentInfo {
  studentId: string;
  parentName?: string;
  studentName?: string;
  year?: string;
  subject?: string;
  email?: string;
}

interface PlanInfo {
  planId: string;
  name: string;
  description?: string;
  durationMonths?: number;
}

interface GatewayInfo {
  name: string;
  currency: string;
}

interface PaymentDetails {
  paymentId: string;
  status: 'PENDING' | 'INITIATED' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'REFUNDED' | 'EXPIRED';
  gateway?: string;
  student?: StudentInfo;
  plan?: PlanInfo;
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
  currency: string;
  linkExpiresAt?: string;
  paidAt?: string;
  availableGateways?: GatewayInfo[];
}

export function formatMoney(amountMinor: number, currency: string = 'INR'): string {
  if (amountMinor === undefined || amountMinor === null || isNaN(amountMinor)) {
    return `${currency} 0`;
  }
  const major = amountMinor / 100;
  try {
    return new Intl.NumberFormat(currency.toUpperCase() === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
      minimumFractionDigits: major % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    return `${currency.toUpperCase()} ${major.toLocaleString()}`;
  }
}

// Dynamically load the Cashfree v3 JavaScript SDK
function loadCashfreeSDK(): Promise<any> {
  return new Promise((resolve, reject) => {
    if ((window as any).Cashfree) {
      resolve((window as any).Cashfree);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.onload = () => {
      if ((window as any).Cashfree) {
        resolve((window as any).Cashfree);
      } else {
        reject(new Error('Cashfree SDK loaded but Cashfree constructor not found.'));
      }
    };
    script.onerror = () => reject(new Error('Failed to load Cashfree checkout SDK.'));
    document.body.appendChild(script);
  });
}

export default function Payment() {
  const [searchParams] = useSearchParams();
  const studentId = searchParams.get('student_id') || searchParams.get('studentId') || '';
  const rawToken = searchParams.get('token') || '';

  // Cache token in sessionStorage so returning from PayPal (where PayPal might pass its own token=EC-...) doesn't lose authorization
  const effectiveToken = useMemo(() => {
    if (rawToken && !rawToken.startsWith('EC-')) {
      try {
        sessionStorage.setItem(`tot_payment_token_${studentId}`, rawToken);
      } catch {}
      return rawToken;
    }
    try {
      const cached = sessionStorage.getItem(`tot_payment_token_${studentId}`);
      if (cached) return cached;
    } catch {}
    return rawToken;
  }, [rawToken, studentId]);

  const [details, setDetails] = useState<PaymentDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Granular payment channel: UPI, CARD, NETBANKING (Cashfree) or PAYPAL
  type PaymentChannel = 'UPI' | 'CARD' | 'NETBANKING' | 'PAYPAL';
  const [selectedChannel, setSelectedChannel] = useState<PaymentChannel>('UPI');
  const [selectedGateway, setSelectedGateway] = useState<string>('CASHFREE');
  const [isProcessing, setIsProcessing] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);

  const handleSelectChannel = (channel: PaymentChannel) => {
    setSelectedChannel(channel);
    if (channel === 'PAYPAL') {
      setSelectedGateway('PAYPAL');
    } else {
      setSelectedGateway('CASHFREE');
    }
  };

  // Fetch payment details
  const fetchPaymentDetails = useCallback(async () => {
    if (!studentId || !effectiveToken) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorStatus(null);
    setErrorMessage(null);

    try {
      const endpoint = import.meta.env.PROD
        ? `https://api.theonlyteacher.com/api/payments/details?student_id=${encodeURIComponent(studentId)}&token=${encodeURIComponent(effectiveToken)}`
        : `/api/payments/details?student_id=${encodeURIComponent(studentId)}&token=${encodeURIComponent(effectiveToken)}`;

      const res = await fetch(endpoint, {
        headers: { Accept: 'application/json' },
      });

      if (!res.ok) {
        setErrorStatus(res.status);
        if (res.status === 410) {
          setErrorMessage('This payment link has expired. Please contact us to receive an updated link.');
        } else if (res.status === 403) {
          setErrorMessage('Invalid or unauthorized payment link. Please verify the URL from your email.');
        } else if (res.status === 429) {
          setErrorMessage('Too many requests. Please wait a moment and refresh.');
        } else {
          setErrorMessage(`Unable to retrieve payment information (Status: ${res.status}).`);
        }
        setIsLoading(false);
        return;
      }

      const json = await res.json();
      if (json.success && json.data) {
        const d: PaymentDetails = json.data;
        setDetails(d);

        const gateways = Array.isArray(d.availableGateways) ? d.availableGateways : null;
        const curr = (d.currency || 'INR').toUpperCase();
        const hasPaypal = gateways
          ? gateways.some((g) => g.name?.toUpperCase() === 'PAYPAL')
          : curr !== 'INR';
        const hasCashfree = gateways
          ? gateways.some((g) => g.name?.toUpperCase() === 'CASHFREE')
          : curr === 'INR';

        // Pre-select gateway & channel
        if (d.gateway === 'PAYPAL' || (curr !== 'INR' && hasPaypal)) {
          setSelectedGateway('PAYPAL');
          setSelectedChannel('PAYPAL');
        } else if (curr !== 'INR' && hasCashfree) {
          setSelectedGateway('CASHFREE');
          setSelectedChannel('CARD');
        } else {
          setSelectedGateway('CASHFREE');
          setSelectedChannel('UPI');
        }
      } else {
        setErrorMessage(json.message || 'Payment details could not be loaded.');
      }
    } catch (err: any) {
      console.error('Failed to load payment details:', err);
      setErrorMessage(err.message || 'Network error while loading payment details.');
    } finally {
      setIsLoading(false);
    }
  }, [studentId, effectiveToken]);

  useEffect(() => {
    fetchPaymentDetails();
  }, [fetchPaymentDetails]);

  // Auto-verify if returning from PayPal (e.g. searchParams has PayerID or order is INITIATED with PayPal)
  useEffect(() => {
    if (!details?.paymentId || details.status !== 'INITIATED') return;

    const payerId = searchParams.get('PayerID');
    if (payerId || details.gateway === 'PAYPAL') {
      const verifyEndpoint = import.meta.env.PROD
        ? 'https://api.theonlyteacher.com/api/payments/verify'
        : '/api/payments/verify';

      fetch(verifyEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId: details.paymentId }),
      })
        .then((res) => res.json())
        .then((resData) => {
          if (resData?.success) {
            fetchPaymentDetails();
          }
        })
        .catch(() => {});
    }
  }, [details?.paymentId, details?.status, details?.gateway, searchParams, fetchPaymentDetails]);

  // Handle gateway cancellation to switch gateway
  const handleCancelInitiatedOrder = async () => {
    if (!details?.paymentId || !effectiveToken) return;
    setIsProcessing(true);
    setProcessError(null);

    try {
      const endpoint = import.meta.env.PROD
        ? `https://api.theonlyteacher.com/api/payments/${details.paymentId}/cancel`
        : `/api/payments/${details.paymentId}/cancel`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'X-Payment-Token': effectiveToken,
        },
      });

      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setDetails(json.data);
      } else {
        setProcessError(json.message || 'Failed to change payment method.');
      }
    } catch (err: any) {
      setProcessError(err.message || 'Error communicating with server.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle Initiate Payment
  const handleInitiatePayment = async () => {
    if (!details?.paymentId || !effectiveToken) return;
    if (!selectedGateway) {
      setProcessError('Please select a payment gateway.');
      return;
    }

    setIsProcessing(true);
    setProcessError(null);

    const targetGateway = selectedChannel === 'PAYPAL' ? 'PAYPAL' : 'CASHFREE';

    try {
      const endpoint = import.meta.env.PROD
        ? `https://api.theonlyteacher.com/api/payments/${details.paymentId}/initiate`
        : `/api/payments/${details.paymentId}/initiate`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Payment-Token': effectiveToken,
        },
        body: JSON.stringify({ gateway: targetGateway }),
      });

      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(json.message || `Payment initiation failed (${res.status}).`);
      }

      const initData = json.data;

      // Handle PayPal: Redirect to PayPal checkout URL
      if (targetGateway === 'PAYPAL' || initData.checkoutUrl) {
        if (initData.checkoutUrl) {
          window.location.href = initData.checkoutUrl;
          return;
        } else {
          throw new Error('PayPal checkout URL was not provided by the server.');
        }
      }

      // Handle Cashfree: Open Cashfree Dropin / Modal Checkout
      if (targetGateway === 'CASHFREE' || initData.paymentSessionId) {
        if (!initData.paymentSessionId) {
          throw new Error('Cashfree payment session ID not received.');
        }

        const Cashfree = await loadCashfreeSDK();
        const cashfree = Cashfree({
          mode: import.meta.env.PROD ? 'production' : 'sandbox',
        });

        // Launch modal checkout
        await cashfree.checkout({
          paymentSessionId: initData.paymentSessionId,
          redirectTarget: '_modal',
        });

        // Verify status server-side after modal closure
        try {
          const verifyEndpoint = import.meta.env.PROD
            ? 'https://api.theonlyteacher.com/api/payments/verify'
            : '/api/payments/verify';

          await fetch(verifyEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paymentId: details.paymentId }),
          });
        } catch {
          // Verify call is best effort; refresh details next
        }

        // Refresh latest payment details
        await fetchPaymentDetails();
      }
    } catch (err: any) {
      console.error('Initiate payment error:', err);
      setProcessError(err.message || 'Payment initiation failed. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  // --------------------------------------------------------------------------
  // Missing or Invalid URL Parameters
  // --------------------------------------------------------------------------
  if (!studentId || !effectiveToken) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4 bg-navy-50/50">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-navy-100 shadow-clay text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-500 mx-auto flex items-center justify-center">
            <Lock className="w-8 h-8" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-navy-800">
              Payment Link Required
            </h1>
            <p className="mt-2 text-sm font-semibold text-navy-500 leading-relaxed">
              To proceed with your enrollment, please click the secure payment link provided in your email or WhatsApp message from The Only Teacher admissions team.
            </p>
          </div>
          <div className="pt-2">
            <Link to="/">
              <Button size="md" variant="dark" className="w-full justify-center">
                Return to Homepage
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // Loading State
  // --------------------------------------------------------------------------
  if (isLoading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center p-4 bg-navy-50/40">
        <div className="flex flex-col items-center space-y-4">
          <div className="h-12 w-12 rounded-full border-4 border-amber-200 border-t-amber-500 animate-spin" />
          <p className="font-display text-lg font-extrabold text-navy-700">
            Loading your enrollment details…
          </p>
          <p className="text-xs font-semibold text-navy-400">
            Authorizing secure link for Student ID: {studentId}
          </p>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // Expired / Error State
  // --------------------------------------------------------------------------
  if (errorMessage || !details) {
    const isExpired = errorStatus === 410;
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4 bg-navy-50/50">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-navy-100 shadow-clay text-center space-y-5">
          <div
            className={cn(
              'w-16 h-16 rounded-full mx-auto flex items-center justify-center',
              isExpired ? 'bg-amber-100 text-amber-600' : 'bg-rose-100 text-rose-600',
            )}
          >
            {isExpired ? <Clock className="w-8 h-8" /> : <AlertCircle className="w-8 h-8" />}
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-navy-800">
              {isExpired ? 'Payment Link Expired' : 'Unable to Load Payment'}
            </h1>
            <p className="mt-2 text-sm font-semibold text-navy-500 leading-relaxed">
              {errorMessage || 'This payment link is invalid or no longer active.'}
            </p>
          </div>

          <div className="space-y-2 pt-2">
            <a
              href="https://wa.me/919977323370?text=Hi%2C%20I%20need%20a%20new%20payment%20link%20for%20my%20student%20enrollment."
              target="_blank"
              rel="noreferrer"
            >
              <Button size="md" className="w-full justify-center bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold">
                Request New Link on WhatsApp
              </Button>
            </a>
            <Button
              size="md"
              variant="outline"
              onClick={fetchPaymentDetails}
              className="w-full justify-center"
              icon={<RefreshCw className="w-4 h-4" />}
            >
              Try Again
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // Success / Paid State
  // --------------------------------------------------------------------------
  if (details.status === 'SUCCESS' || details.paidAt) {
    const formattedPaidDate = details.paidAt
      ? new Date(details.paidAt).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : new Date().toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });

    const formattedPaidTime = details.paidAt
      ? new Date(details.paidAt).toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        });

    return (
      <div className="min-h-[85vh] bg-gradient-to-b from-navy-50/60 via-white to-navy-50/30 py-8 sm:py-12 px-4 sm:px-6">
        {/* ================================================================= */}
        {/* SCREEN-ONLY VIEW (Interactive Web Card - Hidden during Print)     */}
        {/* ================================================================= */}
        <div className="max-w-2xl mx-auto screen-only-receipt no-print">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-4xl border border-emerald-100 bg-white p-6 sm:p-10 shadow-clay space-y-6 sm:space-y-8"
          >
            {/* Header Celebration */}
            <div className="text-center space-y-3">
              <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-full bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center ring-8 ring-emerald-50/60">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-emerald-800">
                <Sparkles className="w-3.5 h-3.5" /> Enrollment Confirmed
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-navy-800">
                Payment Received Successfully!
              </h1>
              <p className="text-sm font-semibold text-navy-500 max-w-md mx-auto">
                Thank you! We have verified your payment. A confirmation receipt and class onboarding pack have been sent to your registered email.
              </p>
            </div>

            {/* Receipt Summary Card */}
            <div className="rounded-3xl bg-navy-50/70 border border-navy-100 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-navy-200/50 pb-3">
                <span className="text-xs font-extrabold uppercase tracking-wider text-navy-400">
                  Payment Reference
                </span>
                <span className="font-mono text-xs font-bold text-navy-800">
                  {details.paymentId}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs sm:text-sm">
                <div>
                  <span className="block font-bold text-navy-400">Student Name</span>
                  <span className="font-extrabold text-navy-800">{details.student?.studentName || '-'}</span>
                </div>
                <div>
                  <span className="block font-bold text-navy-400">Student ID</span>
                  <span className="font-extrabold text-navy-800">{details.student?.studentId || studentId}</span>
                </div>
                <div>
                  <span className="block font-bold text-navy-400">Enrolled Course</span>
                  <span className="font-extrabold text-navy-800">{details.plan?.name || 'Academic Program'}</span>
                </div>
                <div>
                  <span className="block font-bold text-navy-400">Subject / Year</span>
                  <span className="font-extrabold text-navy-800">
                    {details.student?.subject || ''} ({details.student?.year || ''})
                  </span>
                </div>
                <div>
                  <span className="block font-bold text-navy-400">Paid Amount</span>
                  <span className="text-base font-extrabold text-emerald-700">
                    {formatMoney(details.finalAmount, details.currency)}
                  </span>
                </div>
                <div>
                  <span className="block font-bold text-navy-400">Paid Date &amp; Time</span>
                  <span className="font-bold text-navy-700">
                    {formattedPaidDate} {formattedPaidTime}
                  </span>
                </div>
              </div>
            </div>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <Button
                variant="dark"
                size="md"
                className="w-full justify-center bg-navy-800 hover:bg-navy-900 text-white font-extrabold shadow-sm"
                onClick={() => window.print()}
                icon={<Printer className="w-4 h-4" />}
              >
                Print Official Receipt (1-Page PDF)
              </Button>
              <a
                href="https://wa.me/919977323370?text=Hi%2C%20I%20have%20completed%20the%20payment%20for%20my%20enrollment.%20Please%20guide%20me%20for%20the%20onboarding."
                target="_blank"
                rel="noreferrer"
                className="w-full"
              >
                <Button size="md" className="w-full justify-center bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold shadow-sm">
                  Connect with Academic Mentor
                </Button>
              </a>
            </div>
          </motion.div>
        </div>

        {/* ================================================================= */}
        {/* PRINT-ONLY OFFICIAL 1-PAGE FEE RECEIPT (Active ONLY in print)      */}
        {/* ================================================================= */}
        <div id="printable-fee-receipt" className="hidden print:block font-sans text-navy-900 bg-white">
          {/* Header */}
          <div className="flex items-center justify-between border-b-2 border-navy-900 pb-2 mb-2">
            <div className="flex items-center gap-3">
              <img src="/TOT New l.png" alt="The Only Teacher Logo" className="h-10 w-auto object-contain" />
              <div>
                <h1 className="text-sm font-extrabold text-navy-900 tracking-tight leading-tight">
                  THE ONLY TEACHER (TOT)
                </h1>
                <p className="text-[9.5px] font-bold text-navy-500">
                  Personalized 1-on-1 Academic Tutoring &amp; Mentorship
                </p>
              </div>
            </div>
            <div className="text-right text-[9.5px] font-semibold text-navy-600 leading-tight">
              <p className="font-extrabold text-navy-900">The Only Teacher Admissions</p>
              <p>Web: www.theonlyteacher.com</p>
              <p>Email: support@theonlyteacher.com</p>
              <p>Admissions Desk: +91 99773 23370</p>
            </div>
          </div>

          {/* Receipt Title & Verification Banner */}
          <div className="mb-2 flex items-center justify-between rounded-lg bg-navy-50/80 p-2 border border-navy-200">
            <div>
              <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-600">
                Official Student Fee Receipt
              </span>
              <h2 className="text-xs font-extrabold text-navy-900 leading-tight">
                FEE RECEIPT &amp; ENROLLMENT CONFIRMATION
              </h2>
              <div className="flex items-center gap-2 text-[9.5px] font-semibold text-navy-600 mt-0.5">
                <span>Receipt No: <strong>TOT/REC/{details.paymentId}</strong></span>
                <span>•</span>
                <span>Transaction ID: <strong>{details.paymentId}</strong></span>
              </div>
            </div>
            <div className="text-right">
              <div className="inline-flex items-center gap-1 rounded border border-emerald-600 bg-emerald-50 px-2 py-0.5 text-[9.5px] font-extrabold text-emerald-800">
                <span>✓</span> PAID &amp; ENROLLED
              </div>
              <p className="text-[8.5px] font-bold text-navy-500 mt-0.5">
                {formattedPaidDate} at {formattedPaidTime}
              </p>
            </div>
          </div>

          {/* Student & Academic Particulars */}
          <div className="mb-2 rounded-lg border border-slate-200 p-2">
            <h3 className="text-[9.5px] font-extrabold uppercase tracking-wider text-navy-600 mb-1 border-b border-slate-100 pb-0.5">
              1. Student &amp; Enrollment Particulars
            </h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px]">
              <div className="flex justify-between">
                <span className="text-navy-500 font-semibold">Student Name:</span>
                <span className="font-extrabold text-navy-900">{details.student?.studentName || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-navy-500 font-semibold">Student ID:</span>
                <span className="font-mono font-extrabold text-navy-900">{details.student?.studentId || studentId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-navy-500 font-semibold">Parent / Guardian:</span>
                <span className="font-extrabold text-navy-900">{details.student?.parentName || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-navy-500 font-semibold">Notification Email:</span>
                <span className="font-bold text-navy-900 truncate max-w-[170px]">{details.student?.email || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-navy-500 font-semibold">Year / Grade:</span>
                <span className="font-extrabold text-navy-900">{details.student?.year || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-navy-500 font-semibold">Primary Enrolled Subject:</span>
                <span className="font-extrabold text-navy-900">{details.student?.subject || '-'}</span>
              </div>
              <div className="flex justify-between col-span-2 border-t border-slate-100 pt-1 mt-0.5">
                <span className="text-navy-500 font-semibold">Academic Plan &amp; Package:</span>
                <span className="font-extrabold text-amber-700">
                  {details.plan?.name || 'Academic Course'}
                  {details.plan?.durationMonths ? ` (${details.plan.durationMonths} Months Duration)` : ''}
                </span>
              </div>
            </div>
          </div>

          {/* Fee Breakdown Table */}
          <div className="mb-2">
            <h3 className="text-[9.5px] font-extrabold uppercase tracking-wider text-navy-600 mb-1">
              2. Fee Breakdown &amp; Payment Particulars
            </h3>
            <table className="w-full text-left text-[10px] border-collapse border border-slate-200">
              <thead>
                <tr className="bg-navy-900 text-white font-extrabold text-[9.5px]">
                  <th className="p-1 border border-slate-300">Fee Component</th>
                  <th className="p-1 border border-slate-300 text-center">Description</th>
                  <th className="p-1 border border-slate-300 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="p-1 border-x border-slate-200 font-bold text-navy-800">
                    Standard Academic Tuition Fee
                  </td>
                  <td className="p-1 border-x border-slate-200 text-navy-500 text-center">
                    {details.plan?.name || '1-on-1 Personalized Mentorship'}
                  </td>
                  <td className="p-1 border-x border-slate-200 font-extrabold text-navy-900 text-right">
                    {formatMoney(details.originalAmount, details.currency)}
                  </td>
                </tr>
                {details.discountAmount > 0 && (
                  <tr className="border-b border-slate-200 bg-emerald-50/40">
                    <td className="p-1 border-x border-slate-200 font-bold text-emerald-800">
                      Scholarship / Academic Grant
                    </td>
                    <td className="p-1 border-x border-slate-200 text-emerald-700 text-center">
                      Merit Scholarship Grant
                    </td>
                    <td className="p-1 border-x border-slate-200 font-extrabold text-emerald-700 text-right">
                      -{formatMoney(details.discountAmount, details.currency)}
                    </td>
                  </tr>
                )}
                <tr className="border-b border-slate-200">
                  <td className="p-1 border-x border-slate-200 font-bold text-navy-800">
                    Platform, Study LMS &amp; Diagnostic Assessments
                  </td>
                  <td className="p-1 border-x border-slate-200 text-navy-500 text-center">
                    Complimentary Academic Access
                  </td>
                  <td className="p-1 border-x border-slate-200 font-extrabold text-navy-900 text-right">
                    ₹0.00
                  </td>
                </tr>
                <tr className="bg-navy-50 font-extrabold text-navy-900 text-[11px]">
                  <td colSpan={2} className="p-1.5 border border-slate-300 text-right uppercase tracking-wider font-extrabold">
                    Total Net Fee Paid:
                  </td>
                  <td className="p-1.5 border border-slate-300 text-right font-display text-xs font-extrabold text-emerald-700">
                    {formatMoney(details.finalAmount, details.currency)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Audit Bar */}
          <div className="mb-2 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-1.5 text-[9.5px] border border-slate-200">
            <div>
              <span className="block text-navy-400 font-semibold">Payment Mode:</span>
              <span className="font-extrabold text-navy-800">
                {details.gateway === 'PAYPAL' ? 'PayPal / International Card' : 'Online Gateway (UPI/Card/NetBanking)'}
              </span>
            </div>
            <div>
              <span className="block text-navy-400 font-semibold">Payment Status:</span>
              <span className="font-extrabold text-emerald-700">SUCCESS / COMPLETED</span>
            </div>
            <div>
              <span className="block text-navy-400 font-semibold">Audit Timestamp:</span>
              <span className="font-bold text-navy-800">
                {formattedPaidDate} {formattedPaidTime}
              </span>
            </div>
          </div>

          {/* Terms & Official Seal */}
          <div className="flex items-end justify-between border-t border-slate-200 pt-1.5 text-[9px]">
            <div className="space-y-0.5 max-w-sm text-navy-500">
              <p className="font-bold text-navy-700">Important Student Onboarding Instructions:</p>
              <p>1. This digital fee receipt confirms your official admission into The Only Teacher program.</p>
              <p>2. Your dedicated Academic Mentor will reach out via WhatsApp/Email within 24 hours.</p>
              <p className="italic text-navy-400">Note: This is a system-generated electronic receipt and does not require a physical signature.</p>
            </div>

            {/* Seal Stamp */}
            <div className="shrink-0 border-2 border-emerald-600 rounded-lg p-1.5 text-center bg-emerald-50/50 w-32">
              <p className="text-[7.5px] font-extrabold uppercase tracking-widest text-emerald-900 leading-none">
                THE ONLY TEACHER
              </p>
              <p className="text-[10px] font-extrabold text-emerald-700 my-0.5 leading-none">
                ★ VERIFIED ★
              </p>
              <p className="text-[7.5px] font-bold text-emerald-800 uppercase tracking-wider leading-none">
                ADMISSIONS OFFICE
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // Pending / Initiated Checkout Screen
  // --------------------------------------------------------------------------
  const orderCurrency = (details.currency || 'INR').toUpperCase();
  const currencyMeta = getCurrencyMeta(orderCurrency);
  const currencyBadge = currencyMeta ? `${currencyMeta.code} (${currencyMeta.symbol})` : orderCurrency;

  const hasExplicitGateways = Array.isArray(details.availableGateways);
  const availableGateways = hasExplicitGateways
    ? details.availableGateways!
    : orderCurrency === 'INR'
    ? [{ name: 'CASHFREE', currency: 'INR' }]
    : [{ name: 'PAYPAL', currency: orderCurrency }];

  const supportsPaypal = availableGateways.some((g) => g.name?.toUpperCase() === 'PAYPAL');
  const supportsCashfree = availableGateways.some((g) => g.name?.toUpperCase() === 'CASHFREE');
  const isInitiatedWithOther = details.status === 'INITIATED' && details.gateway;
  const isInrOrder = orderCurrency === 'INR' && details.gateway !== 'PAYPAL';

  return (
    <div className="min-h-screen bg-navy-50/40 py-8 sm:py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header Breadcrumb / Trust Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-3xl p-4 sm:px-6 border border-navy-100 shadow-sm">
          <div className="flex items-center gap-3.5">
            <Logo to="/" className="h-10 sm:h-12 w-auto shrink-0" imgClassName="h-10 sm:h-12 w-auto object-contain" />
            <div className="border-l border-navy-200 pl-3.5">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-extrabold text-navy-800 leading-tight">
                  Secure Checkout
                </h2>
                <span className="hidden sm:inline-flex rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/60 px-2 py-0.5 text-[10px] font-extrabold uppercase">
                  Verified
                </span>
              </div>
              <p className="text-[11px] font-bold text-navy-400">
                Official Student Enrollment &amp; Fee Gateway
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-100">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            256-bit Encrypted
          </div>
        </div>

        {/* Process error alert */}
        {processError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{processError}</span>
          </div>
        )}

        {/* Active Order Notice */}
        {isInitiatedWithOther && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                You have an active session with <strong>{details.gateway}</strong>. You can resume checkout or change your payment method.
              </span>
            </div>
            <button
              onClick={handleCancelInitiatedOrder}
              disabled={isProcessing}
              className="text-amber-800 underline hover:text-amber-950 font-extrabold shrink-0"
            >
              Change Gateway
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Main Left: Student Details + Gateway Selection */}
          <div className="space-y-6 lg:col-span-7">
            {/* Student & Course Summary */}
            <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-navy-100 pb-4">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-navy-400">
                    Enrolling Student
                  </span>
                  <h3 className="font-display text-xl font-extrabold text-navy-800">
                    {details.student?.studentName || 'Student'}
                  </h3>
                </div>
                <span className="rounded-full bg-navy-100 px-3 py-1 text-xs font-mono font-bold text-navy-700">
                  {details.student?.studentId || studentId}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="font-bold text-navy-400">Parent / Guardian:</span>
                  <p className="font-extrabold text-navy-800">{details.student?.parentName || '-'}</p>
                </div>
                <div>
                  <span className="font-bold text-navy-400">Notification Email:</span>
                  <p className="font-extrabold text-navy-800 truncate">{details.student?.email || '-'}</p>
                </div>
                <div>
                  <span className="font-bold text-navy-400">Year / Grade:</span>
                  <p className="font-extrabold text-navy-800">{details.student?.year || '-'}</p>
                </div>
                <div>
                  <span className="font-bold text-navy-400">Primary Subject:</span>
                  <p className="font-extrabold text-navy-800">{details.student?.subject || '-'}</p>
                </div>
              </div>

              {/* Course Plan Card */}
              <div className="rounded-2xl bg-navy-50 p-4 border border-navy-100/60">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-600">
                      Selected Plan
                    </span>
                    <h4 className="font-display text-base font-extrabold text-navy-800">
                      {details.plan?.name || 'Academic Package'}
                    </h4>
                    {details.plan?.description && (
                      <p className="mt-1 text-xs font-semibold text-navy-500">
                        {details.plan.description}
                      </p>
                    )}
                  </div>
                  {details.plan?.durationMonths && (
                    <span className="rounded-xl bg-white px-2.5 py-1 text-xs font-extrabold text-navy-700 shadow-sm shrink-0">
                      {details.plan.durationMonths} Months
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-sm space-y-4">
              <div>
                <h3 className="font-display text-lg font-extrabold text-navy-800">
                  Select Payment Method
                </h3>
                <p className="text-xs font-semibold text-navy-400">
                  Choose your preferred payment method below. All options are 100% secure.
                </p>
              </div>

              <div className="space-y-3">
                {availableGateways.length === 0 ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs font-semibold text-amber-900 space-y-1.5">
                    <p className="font-extrabold">
                      Online checkout for {currencyBadge} requires international wire settlement.
                    </p>
                    <p>
                      Please reach out to{' '}
                      <a href="mailto:support@theonlyteacher.com" className="underline font-extrabold">
                        support@theonlyteacher.com
                      </a>{' '}
                      for direct Skydo / SWIFT bank transfer details.
                    </p>
                  </div>
                ) : !isInrOrder ? (
                  <>
                    {supportsPaypal && (
                      <label
                        onClick={() => handleSelectChannel('PAYPAL')}
                        className={cn(
                          'flex items-center gap-4 rounded-2xl border p-4 cursor-pointer transition-all duration-200',
                          selectedChannel === 'PAYPAL'
                            ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-400/20 shadow-sm'
                            : 'border-navy-100 bg-white hover:border-navy-200 hover:bg-navy-50/30',
                        )}
                      >
                        <input
                          type="radio"
                          name="paymentChannel"
                          value="PAYPAL"
                          checked={selectedChannel === 'PAYPAL'}
                          onChange={() => handleSelectChannel('PAYPAL')}
                          className="h-4 w-4 text-amber-500 focus:ring-amber-400 border-navy-300"
                        />

                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-extrabold text-navy-800">
                                PayPal &amp; International Cards
                              </span>
                              <span className="rounded-full bg-indigo-100 text-indigo-800 px-2 py-0.5 text-[10px] font-extrabold uppercase">
                                Global Checkout
                              </span>
                            </div>
                            <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-navy-600">
                              {currencyBadge}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs font-semibold text-navy-500">
                            Pay securely using PayPal Balance or any International Debit / Credit Card.
                          </p>
                        </div>

                        <div className="shrink-0 flex items-center gap-1.5 text-navy-400">
                          <Globe className="w-5 h-5 text-indigo-600" />
                        </div>
                      </label>
                    )}

                    {supportsCashfree && (
                      <label
                        onClick={() => handleSelectChannel('CARD')}
                        className={cn(
                          'flex items-center gap-4 rounded-2xl border p-4 cursor-pointer transition-all duration-200',
                          selectedChannel === 'CARD'
                            ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-400/20 shadow-sm'
                            : 'border-navy-100 bg-white hover:border-navy-200 hover:bg-navy-50/30',
                        )}
                      >
                        <input
                          type="radio"
                          name="paymentChannel"
                          value="CARD"
                          checked={selectedChannel === 'CARD'}
                          onChange={() => handleSelectChannel('CARD')}
                          className="h-4 w-4 text-amber-500 focus:ring-amber-400 border-navy-300"
                        />

                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-extrabold text-navy-800">
                                Credit &amp; Debit Cards (Cashfree Global)
                              </span>
                              <span className="rounded-full bg-navy-100 text-navy-700 px-2 py-0.5 text-[10px] font-extrabold uppercase">
                                International Cards
                              </span>
                            </div>
                            <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-navy-600">
                              {currencyBadge}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs font-semibold text-navy-400">
                            Visa, MasterCard, Amex with 3D Secure authentication.
                          </p>
                        </div>

                        <div className="shrink-0 flex items-center gap-1.5 text-navy-400">
                          <CreditCard className="w-5 h-5 text-navy-700" />
                        </div>
                      </label>
                    )}
                  </>
                ) : (
                  /* Cashfree channels ONLY for INR orders */
                  <>
                    {/* 1. UPI */}
                    <label
                      onClick={() => handleSelectChannel('UPI')}
                      className={cn(
                        'flex items-center gap-4 rounded-2xl border p-4 cursor-pointer transition-all duration-200',
                        selectedChannel === 'UPI'
                          ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-400/20 shadow-sm'
                          : 'border-navy-100 bg-white hover:border-navy-200 hover:bg-navy-50/30',
                      )}
                    >
                      <input
                        type="radio"
                        name="paymentChannel"
                        value="UPI"
                        checked={selectedChannel === 'UPI'}
                        onChange={() => handleSelectChannel('UPI')}
                        className="h-4 w-4 text-amber-500 focus:ring-amber-400 border-navy-300"
                      />

                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-navy-800">
                              UPI (Google Pay, PhonePe, Paytm, QR)
                            </span>
                            <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-extrabold uppercase">
                              Instant Pay
                            </span>
                          </div>
                          <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-navy-600">
                            INR (₹)
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-semibold text-navy-400">
                          Google Pay, PhonePe, Paytm, BHIM or any UPI App via QR code. Zero transaction fee.
                        </p>
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5 text-navy-400">
                        <Smartphone className="w-5 h-5 text-amber-600" />
                      </div>
                    </label>

                    {/* 2. Credit & Debit Cards */}
                    <label
                      onClick={() => handleSelectChannel('CARD')}
                      className={cn(
                        'flex items-center gap-4 rounded-2xl border p-4 cursor-pointer transition-all duration-200',
                        selectedChannel === 'CARD'
                          ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-400/20 shadow-sm'
                          : 'border-navy-100 bg-white hover:border-navy-200 hover:bg-navy-50/30',
                      )}
                    >
                      <input
                        type="radio"
                        name="paymentChannel"
                        value="CARD"
                        checked={selectedChannel === 'CARD'}
                        onChange={() => handleSelectChannel('CARD')}
                        className="h-4 w-4 text-amber-500 focus:ring-amber-400 border-navy-300"
                      />

                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-navy-800">
                              Credit &amp; Debit Cards
                            </span>
                            <span className="rounded-full bg-navy-100 text-navy-700 px-2 py-0.5 text-[10px] font-extrabold uppercase">
                              All Cards
                            </span>
                          </div>
                          <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-navy-600">
                            INR (₹)
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-semibold text-navy-400">
                          Visa, MasterCard, RuPay, Maestro. Protected with 3D Secure OTP authentication.
                        </p>
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5 text-navy-400">
                        <CreditCard className="w-5 h-5 text-navy-700" />
                      </div>
                    </label>

                    {/* 3. Net Banking */}
                    <label
                      onClick={() => handleSelectChannel('NETBANKING')}
                      className={cn(
                        'flex items-center gap-4 rounded-2xl border p-4 cursor-pointer transition-all duration-200',
                        selectedChannel === 'NETBANKING'
                          ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-400/20 shadow-sm'
                          : 'border-navy-100 bg-white hover:border-navy-200 hover:bg-navy-50/30',
                      )}
                    >
                      <input
                        type="radio"
                        name="paymentChannel"
                        value="NETBANKING"
                        checked={selectedChannel === 'NETBANKING'}
                        onChange={() => handleSelectChannel('NETBANKING')}
                        className="h-4 w-4 text-amber-500 focus:ring-amber-400 border-navy-300"
                      />

                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-navy-800">
                              Net Banking
                            </span>
                            <span className="rounded-full bg-blue-100 text-blue-800 px-2 py-0.5 text-[10px] font-extrabold uppercase">
                              50+ Banks
                            </span>
                          </div>
                          <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-navy-600">
                            INR (₹)
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-semibold text-navy-400">
                          SBI, HDFC, ICICI, Axis, Kotak, PNB &amp; 50+ Indian banks direct internet banking.
                        </p>
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5 text-navy-400">
                        <Building2 className="w-5 h-5 text-blue-600" />
                      </div>
                    </label>
                  </>
                )}
              </div>

              {/* Pay Button */}
              <div className="pt-2">
                <Button
                  onClick={handleInitiatePayment}
                  disabled={isProcessing || availableGateways.length === 0}
                  size="lg"
                  className="w-full justify-center bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-base shadow-clay-amber"
                  icon={
                    isProcessing ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : (
                      <ArrowRight className="w-5 h-5" />
                    )
                  }
                >
                  {isProcessing
                    ? 'Connecting to Gateway…'
                    : selectedChannel === 'UPI'
                    ? `Pay ${formatMoney(details.finalAmount, details.currency)} via UPI`
                    : selectedChannel === 'CARD'
                    ? `Pay ${formatMoney(details.finalAmount, details.currency)} via Card`
                    : selectedChannel === 'NETBANKING'
                    ? `Pay ${formatMoney(details.finalAmount, details.currency)} via Net Banking`
                    : `Pay ${formatMoney(details.finalAmount, details.currency)} via PayPal`}
                </Button>
              </div>

              <div className="pt-2 text-center">
                <p className="text-[11px] font-bold text-navy-400 flex items-center justify-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-navy-300" />
                  Your payment data is securely tokenized and never stored on our servers.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Order Summary & Support */}
          <div className="space-y-6 lg:col-span-5">
            {/* Price Breakdown Card */}
            <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-sm space-y-5">
              <h3 className="font-display text-lg font-extrabold text-navy-800 border-b border-navy-100 pb-3">
                Order Summary
              </h3>

              <div className="space-y-3 text-xs sm:text-sm">
                <div className="flex items-center justify-between text-navy-600 font-bold">
                  <span>Standard Tuition Fee</span>
                  <span>{formatMoney(details.originalAmount, details.currency)}</span>
                </div>

                {details.discountAmount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 font-extrabold">
                    <span>Scholarship / Academic Discount</span>
                    <span>-{formatMoney(details.discountAmount, details.currency)}</span>
                  </div>
                )}

                <div className="border-t border-navy-100 pt-3 flex items-center justify-between">
                  <span className="font-display text-base font-extrabold text-navy-800">
                    Total Payable Amount
                  </span>
                  <span className="font-display text-2xl font-extrabold text-amber-600">
                    {formatMoney(details.finalAmount, details.currency)}
                  </span>
                </div>
              </div>

              {/* Expiry Badge if provided */}
              {details.linkExpiresAt && (
                <div className="rounded-2xl bg-amber-50/70 border border-amber-200/50 p-3 text-xs font-bold text-amber-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Link valid until:{' '}
                    {new Date(details.linkExpiresAt).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
              )}
            </div>

            {/* Support / Help Card */}
            <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2.5 text-navy-800">
                <HelpCircle className="w-5 h-5 text-amber-500" />
                <h4 className="font-display text-base font-extrabold">Need Help with Payment?</h4>
              </div>
              <p className="text-xs font-semibold text-navy-500 leading-relaxed">
                If you encounter any gateway issues or would like to make payment via alternate international wire (Skydo / SWIFT), our admissions desk is here to assist.
              </p>
              <div className="pt-1">
                <a
                  href={`mailto:support@theonlyteacher.com?subject=Payment%20Assistance%20for%20Student%20ID%20${encodeURIComponent(studentId)}`}
                  className="block"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-center border-navy-200 text-navy-800 hover:bg-navy-50 font-bold gap-2"
                    icon={<Mail className="w-4 h-4 text-amber-500" />}
                  >
                    support@theonlyteacher.com
                  </Button>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

