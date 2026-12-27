import React, {useMemo, useState} from 'react';
import type {User} from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import type {Language} from '../types';
import {
  formatShortDate,
  isBankPaymentMethod,
  submitSubscriptionRequest,
  type SubscriptionAppConfig,
  type SubscriptionRequestRecord,
  type UserSubscriptionRecord,
} from '../utils/subscriptionService';

interface SelfRenewalModalProps {
  open: boolean;
  lang: Language;
  user: User | null;
  config: SubscriptionAppConfig;
  subscription: UserSubscriptionRecord | null;
  myRequests: SubscriptionRequestRecord[];
  onClose: () => void;
  onSubmitted?: (req: SubscriptionRequestRecord) => void;
}

export const SelfRenewalModal: React.FC<SelfRenewalModalProps> = ({
  open,
  lang,
  user,
  config,
  subscription,
  myRequests,
  onClose,
  onSubmitted,
}) => {
  const isBn = lang === 'bn';

  const enabledPackages = useMemo(
    () => (config.packages || []).filter((p) => p.enabled !== false && p.priceBdt > 0),
    [config.packages]
  );

  const enabledMethods = useMemo(
    () => (config.paymentMethods || []).filter((m) => m.enabled !== false),
    [config.paymentMethods]
  );

  const defaultPkgId = useMemo(() => {
    const matchingCurrent = enabledPackages.find((p) => p.id === subscription?.planId);
    return matchingCurrent?.id || enabledPackages[0]?.id || '';
  }, [enabledPackages, subscription?.planId]);

  const [selectedPkgId, setSelectedPkgId] = useState<string>(defaultPkgId);
  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    enabledMethods[0]?.id || 'bkash'
  );
  const [phone, setPhone] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedReq, setSubmittedReq] = useState<SubscriptionRequestRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const pendingPaymentReq = useMemo(
    () =>
      myRequests.find(
        (r) =>
          r.status === 'pending' &&
          (!r.requestType || r.requestType === 'payment')
      ) || null,
    [myRequests]
  );

  const selectedPkg = useMemo(
    () =>
      enabledPackages.find((p) => p.id === selectedPkgId) ||
      enabledPackages[0] ||
      null,
    [enabledPackages, selectedPkgId]
  );

  const selectedMethod = useMemo(
    () =>
      enabledMethods.find((m) => m.id === selectedMethodId) ||
      enabledMethods[0] ||
      null,
    [enabledMethods, selectedMethodId]
  );

  if (!open || !user) return null;

  const handleCopyAccount = async (val: string, id: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPkg || !selectedMethod) return;

    const cleanPhone = phone.trim();
    const cleanTrx = transactionId.trim().toUpperCase();

    if (cleanPhone.length < 8) {
      setErrorMsg(
        isBn
          ? 'যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি সঠিকভাবে লিখুন।'
          : 'Please enter the sender mobile/account number.'
      );
      return;
    }
    if (cleanTrx.length < 4) {
      setErrorMsg(
        isBn
          ? 'সঠিক bKash / Nagad Transaction ID (TrxID) লিখুন।'
          : 'Please enter a valid bKash / Nagad Transaction ID (TrxID).'
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const renewalTag = subscription
        ? `[RENEWAL · current expiry ${formatShortDate(subscription.expiresAtMs, 'en')}]`
        : '[RENEWAL]';
      const combinedNote = note.trim() ? `${renewalTag} ${note.trim()}` : renewalTag;
      const created = await submitSubscriptionRequest(user, {
        phone: cleanPhone,
        pkg: selectedPkg,
        paymentMethod: selectedMethod.id,
        transactionId: cleanTrx,
        note: combinedNote,
      });
      setSubmittedReq(created);
      setTransactionId('');
      setNote('');
      onSubmitted?.(created);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isBn
          ? 'রিনিউয়াল রিকোয়েস্ট পাঠানো যায়নি। আবার চেষ্টা করুন।'
          : 'Failed to submit renewal request. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activePending = submittedReq || pendingPaymentReq;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'সাবস্ক্রিপশন রিনিউয়াল' : 'Self-Service Subscription Renewal'}
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {isBn
                  ? 'সেলফ-সার্ভিস সাবস্ক্রিপশন রিনিউয়াল'
                  : 'Self-Service Subscription Renewal'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {subscription
                  ? isBn
                    ? `বর্তমান মেয়াদ: ${formatShortDate(subscription.expiresAtMs, 'bn')} · অনুমোদন হলে বাকি দিনের সাথে নতুন মেয়াদ যোগ হবে`
                    : `Current expiry: ${formatShortDate(subscription.expiresAtMs, 'en')} · Approval extends from your remaining days`
                  : isBn
                  ? 'bKash বা Nagad TrxID দিয়ে দ্রুত রিনিউয়াল রিকোয়েস্ট পাঠান'
                  : 'Submit your bKash or Nagad TrxID for fast approval'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {activePending ? (
            <div className="rounded-lg border border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isBn
                    ? 'আপনার রিনিউয়াল রিকোয়েস্ট অ্যাডমিনের কাছে পাঠানো হয়েছে'
                    : 'Your Renewal Request is Pending Admin Approval'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono bg-white/80 dark:bg-[#070E17] border border-emerald-500/20 rounded-lg p-3">
                <div>
                  <span className="text-slate-500 block text-[10px]">
                    {isBn ? 'প্যাকেজ' : 'Package'}
                  </span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    {activePending.planName || activePending.planId}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">
                    {isBn ? 'পরিমাণ' : 'Amount'}
                  </span>
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    ৳{Number(activePending.amountBdt || 0).toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">TrxID</span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    {activePending.transactionId || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">
                    {isBn ? 'স্ট্যাটাস' : 'Status'}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                    <Clock className="w-3 h-3" />
                    {isBn ? 'অপেক্ষমাণ (Pending)' : 'Pending'}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {isBn
                  ? 'অ্যাডমিন পেমেন্ট যাচাই করে অনুমোদন করলেই আপনার বর্তমান মেয়াদের সাথে নতুন প্যাকেজের দিন স্বয়ংক্রিয়ভাবে যোগ হয়ে যাবে।'
                  : 'Once the Admin verifies your TrxID and approves, the new duration will automatically stack onto your current expiry without losing any remaining days.'}
              </p>
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 cursor-pointer"
                >
                  {isBn ? 'ঠিক আছে' : 'Done'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Step 1: Select Package */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  {isBn ? '১. রিনিউয়াল প্যাকেজ বেছে নিন' : '1. Choose Renewal Package'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {enabledPackages.map((pkg) => {
                    const active = (selectedPkg?.id || '') === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setSelectedPkgId(pkg.id)}
                        className={`text-left rounded-lg border p-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {isBn ? pkg.nameBn || pkg.nameEn : pkg.nameEn}
                          </span>
                          <span className="text-xs font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                            ৳{pkg.priceBdt.toLocaleString()}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {pkg.durationDays}d · {pkg.maxBrowsers || 1}B / {pkg.maxTabs || 1}T
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Payment Method & Copy Account */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  {isBn
                    ? '২. পেমেন্ট মাধ্যম নির্বাচন ও টাকা পাঠান'
                    : '2. Select Payment Method & Send Payment'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {enabledMethods.map((m) => {
                    const active = (selectedMethod?.id || '') === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMethodId(m.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>{isBn ? m.nameBn || m.nameEn : m.nameEn}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedMethod && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {isBn ? selectedMethod.nameBn : selectedMethod.nameEn} ·{' '}
                        {selectedMethod.accountType}
                        {isBankPaymentMethod(selectedMethod) && selectedMethod.bankName
                          ? ` (${selectedMethod.bankName})`
                          : ''}
                      </div>
                      <div className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                        {selectedMethod.accountNumber}
                      </div>
                      {selectedMethod.note && (
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {selectedMethod.note}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyAccount(
                          selectedMethod.accountNumber,
                          selectedMethod.id
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                    >
                      {copiedId === selectedMethod.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedId === selectedMethod.id
                          ? isBn
                            ? 'কপি হয়েছে'
                            : 'Copied'
                          : isBn
                          ? 'কপি'
                          : 'Copy'}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Step 3: Sender Phone + TrxID */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1">
                    {isBn ? 'সেন্ডার মোবাইল নম্বর' : 'Sender Mobile / Account'}
                  </label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E17] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1">
                    {isBn ? 'ট্রানজেকশন আইডি (TrxID)' : 'Transaction ID (TrxID)'}
                  </label>
                  <input
                    type="text"
                    required
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="e.g. BHG7X92K4P"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E17] text-xs font-mono uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1">
                  {isBn ? 'অতিরিক্ত নোট (ঐচ্ছিক)' : 'Optional Note'}
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    isBn
                      ? 'যেমন: একই প্যাক রিনিউ করছি'
                      : 'e.g. Renewing my current plan'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E17] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {isBn ? 'মোট পরিশোধ:' : 'Payable:'}{' '}
                  <strong className="text-sm text-emerald-700 dark:text-emerald-400">
                    ৳{Number(selectedPkg?.priceBdt || 0).toLocaleString()}
                  </strong>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    {isBn ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !selectedPkg || !selectedMethod}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {submitting
                        ? isBn
                          ? 'পাঠানো হচ্ছে...'
                          : 'Submitting...'
                        : isBn
                        ? 'রিনিউয়াল সাবমিট করুন'
                        : 'Submit Renewal'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
