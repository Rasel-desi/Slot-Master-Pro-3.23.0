import {
  Check,
  Copy,
  User,
  Loader2,
  RefreshCw,
  ArrowDownToLine,
  AlertCircle,
} from 'lucide-react';
import {useState} from 'react';
import type {ApplicantPdfDetails, Language} from '../types';

interface ApplicantDetailsCardProps {
  lang: Language;
  applicant: ApplicantPdfDetails | null | undefined;
  extracting?: boolean;
  error?: string | null;
  variant?: 'full' | 'compact';
  onApplyToProfile?: (applicant: ApplicantPdfDetails) => void;
  onRescan?: () => void;
}

type CopyFieldKey =
  | 'fullName'
  | 'bgdrNo'
  | 'mobileNo'
  | 'email'
  | 'passportNo'
  | 'dateOfBirth'
  | 'all';

export function ApplicantDetailsCard({
  lang,
  applicant,
  extracting = false,
  error = null,
  variant = 'full',
  onApplyToProfile,
  onRescan,
}: ApplicantDetailsCardProps) {
  const [copiedKey, setCopiedKey] = useState<CopyFieldKey | null>(null);
  const [copyWarn, setCopyWarn] = useState<string | null>(null);

  const handleCopy = async (key: CopyFieldKey, value: string) => {
    if (!value.trim()) return;
    setCopyWarn(null);
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      setCopyWarn(
        lang === 'en'
          ? 'Clipboard blocked — copy manually.'
          : 'ক্লিপবোর্ড ব্লক হয়েছে — ম্যানুয়ালি কপি করুন।'
      );
    }
  };

  if (extracting) {
    return (
      <div className="rounded-lg border border-cyan-500/35 border-l-[3px] border-l-cyan-500 bg-cyan-500/[0.06] dark:bg-cyan-500/[0.08] px-3 py-2 flex items-center gap-2.5">
        <Loader2 className="h-4 w-4 text-cyan-500 animate-spin shrink-0" />
        <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
          {lang === 'en'
            ? 'Scanning PDF for photo, BGDR, mobile, email, passport & DOB...'
            : 'PDF থেকে ছবি, BGDR, মোবাইল, ইমেইল, পাসপোর্ট ও জন্ম তারিখ পড়া হচ্ছে...'}
        </span>
      </div>
    );
  }

  if (error && !applicant) {
    return (
      <div className="rounded-lg border border-rose-500/35 border-l-[3px] border-l-rose-500 bg-rose-500/[0.06] px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300 min-w-0">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{error}</span>
        </div>
        {onRescan && (
          <button
            type="button"
            onClick={onRescan}
            className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3 w-3" />
            <span>{lang === 'en' ? 'Retry' : 'আবার'}</span>
          </button>
        )}
      </div>
    );
  }

  if (!applicant) return null;

  const fields: {
    key: CopyFieldKey;
    labelEn: string;
    labelBn: string;
    value: string;
  }[] = [
    {key: 'bgdrNo', labelEn: 'BGDR NO', labelBn: 'BGDR NO', value: applicant.bgdrNo},
    {key: 'mobileNo', labelEn: 'Mobile', labelBn: 'মোবাইল', value: applicant.mobileNo},
    {key: 'email', labelEn: 'Email', labelBn: 'ইমেইল', value: applicant.email},
    {key: 'passportNo', labelEn: 'Passport', labelBn: 'পাসপোর্ট', value: applicant.passportNo},
    {key: 'dateOfBirth', labelEn: 'DOB', labelBn: 'জন্ম তারিখ', value: applicant.dateOfBirth},
  ];

  const allText = [
    applicant.fullName ? `Name: ${applicant.fullName}` : '',
    applicant.bgdrNo ? `BGDR NO: ${applicant.bgdrNo}` : '',
    applicant.mobileNo ? `Mobile: ${applicant.mobileNo}` : '',
    applicant.email ? `Email: ${applicant.email}` : '',
    applicant.passportNo ? `Passport: ${applicant.passportNo}` : '',
    applicant.dateOfBirth ? `DOB: ${applicant.dateOfBirth}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const isCompact = variant === 'compact';

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-700/80 border-l-[3px] border-l-emerald-500 bg-white dark:bg-[#0B1320] px-2.5 py-2 shadow-sm">
      <div className="flex items-center gap-2.5">
        {/* Compact Portrait Thumbnail */}
        <div
          className={`${
            isCompact ? 'w-11 h-14' : 'w-12 h-[60px]'
          } rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#070E17] overflow-hidden shrink-0 flex items-center justify-center`}
        >
          {applicant.photoDataUrl ? (
            <img
              src={applicant.photoDataUrl}
              alt={applicant.fullName || 'Applicant photo'}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <User className="h-5 w-5 text-slate-400" />
          )}
        </div>

        {/* Right Slim Content Area */}
        <div className="flex-1 min-w-0 flex flex-col justify-center gap-1.5">
          {/* Top Inline Line: Name + PDF index + Compact Actions */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="text-xs font-bold text-slate-900 dark:text-slate-50 truncate"
                title={applicant.fullName || undefined}
              >
                {applicant.fullName ||
                  (lang === 'en' ? 'PDF Applicant' : 'PDF আবেদনকারী')}
              </span>
              {applicant.fullName && (
                <button
                  type="button"
                  onClick={() => handleCopy('fullName', applicant.fullName)}
                  title={lang === 'en' ? 'Copy name' : 'নাম কপি করুন'}
                  aria-label={lang === 'en' ? 'Copy name' : 'নাম কপি করুন'}
                  className="p-0.5 rounded text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  {copiedKey === 'fullName' ? (
                    <Check className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
              )}
              <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 shrink-0 hidden sm:inline">
                PDF #{applicant.sourceSlotIndex + 1}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {allText && (
                <button
                  type="button"
                  onClick={() => handleCopy('all', allText)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer leading-none"
                >
                  {copiedKey === 'all' ? (
                    <Check className="h-2.5 w-2.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-2.5 w-2.5" />
                  )}
                  <span>
                    {copiedKey === 'all'
                      ? lang === 'en'
                        ? 'Copied'
                        : 'কপি'
                      : lang === 'en'
                      ? 'All'
                      : 'সব'}
                  </span>
                </button>
              )}
              {onApplyToProfile && (
                <button
                  type="button"
                  onClick={() => onApplyToProfile(applicant)}
                  className="inline-flex items-center gap-1 rounded bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-2 py-0.5 text-[10px] font-semibold text-white dark:text-slate-950 cursor-pointer leading-none"
                >
                  <ArrowDownToLine className="h-2.5 w-2.5" />
                  <span>{lang === 'en' ? 'Apply' : 'বসান'}</span>
                </button>
              )}
              {onRescan && (
                <button
                  type="button"
                  onClick={onRescan}
                  title={lang === 'en' ? 'Re-scan PDF' : 'আবার স্ক্যান করুন'}
                  aria-label={lang === 'en' ? 'Re-scan PDF' : 'আবার স্ক্যান করুন'}
                  className="p-1 rounded border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
          </div>

          {/* Bottom Tight Strip: 5 Copyable Fields */}
          <div
            className={`grid grid-cols-2 sm:grid-cols-3 ${
              isCompact ? 'xl:grid-cols-5' : 'lg:grid-cols-5'
            } gap-x-2.5 gap-y-1 pt-1 border-t border-slate-200/80 dark:border-slate-800`}
          >
            {fields.map((field) => {
              const isCopied = copiedKey === field.key;
              return (
                <div key={field.key} className="min-w-0 flex items-center justify-between gap-1">
                  <div className="min-w-0 flex-1 leading-tight">
                    <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                      {lang === 'en' ? field.labelEn : field.labelBn}
                    </span>
                    <span
                      className={`block text-[11px] font-mono font-semibold truncate tabular-nums ${
                        field.value
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-400 dark:text-slate-600'
                      }`}
                      title={field.value || undefined}
                    >
                      {field.value || '—'}
                    </span>
                  </div>

                  {field.value && (
                    <button
                      type="button"
                      onClick={() => handleCopy(field.key, field.value)}
                      title={`${lang === 'en' ? 'Copy' : 'কপি করুন'} ${field.labelEn}`}
                      aria-label={`${lang === 'en' ? 'Copy' : 'কপি করুন'} ${field.labelEn}`}
                      className="p-0.5 rounded text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                    >
                      {isCopied ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {(copyWarn || error) && (
        <div className="mt-1 pt-1 border-t border-rose-500/20 flex items-center gap-1.5 text-[10px] text-rose-500">
          <AlertCircle className="h-3 w-3 shrink-0" />
          <span className="truncate">{copyWarn || error}</span>
        </div>
      )}
    </section>
  );
}
