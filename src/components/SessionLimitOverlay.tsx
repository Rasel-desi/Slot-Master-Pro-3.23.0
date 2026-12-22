import {
  AlertTriangle,
  Laptop,
  Layers,
  LogOut,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type {Language} from '../types';
import {BUILD_APP_VERSION, formatBrandTitle} from '../utils/appVersion';

export interface SessionBlockState {
  reason: 'BROWSER_LOCKED_OTHER_DEVICE' | 'BROWSER_LIMIT_EXCEEDED' | 'TAB_LIMIT_EXCEEDED';
  boundDeviceLabel?: string;
  activeBrowsers?: number;
  maxBrowsers: number;
  activeTabs?: number;
  maxTabs: number;
}

interface SessionLimitOverlayProps {
  lang: Language;
  appVersion?: string;
  block: SessionBlockState;
  userEmail: string;
  whatsappNumber: string;
  onTakeOverTab: () => void;
  onRetryCheck: () => void;
  onSignOut: () => void;
}

export function SessionLimitOverlay({
  lang,
  appVersion = BUILD_APP_VERSION,
  block,
  userEmail,
  whatsappNumber,
  onTakeOverTab,
  onRetryCheck,
  onSignOut,
}: SessionLimitOverlayProps) {
  const isTabIssue = block.reason === 'TAB_LIMIT_EXCEEDED';
  const waDigits = (whatsappNumber || '01740610375').replace(/[^\d]/g, '');
  const waIntl = waDigits.startsWith('88') ? waDigits : `88${waDigits}`;
  const liveBrand = formatBrandTitle(appVersion);
  const waText = encodeURIComponent(
    lang === 'en'
      ? `Hello Admin, I need ${
          isTabIssue ? 'Multi-Tab' : 'Multi-Browser / Device Reset'
        } permission for ${liveBrand}. My email: ${userEmail}`
      : `আসসালামু আলাইকুম অ্যাডমিন, ${liveBrand} এর জন্য আমার ${
          isTabIssue ? 'একাধিক ট্যাব (Multi-Tab)' : 'একাধিক ব্রাউজার / পিসি রিসেট'
        } পারমিশন প্রয়োজন। আমার ইমেইল: ${userEmail}`
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#060C16] text-slate-900 dark:text-slate-100 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-amber-500/40 bg-white dark:bg-[#0D1624] p-6 sm:p-7 shadow-xl space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
            {isTabIssue ? <Layers className="h-6 w-6" /> : <Laptop className="h-6 w-6" />}
          </div>
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>
                {isTabIssue
                  ? lang === 'en'
                    ? `Tab Limit: ${block.maxTabs} Tab Allowed`
                    : `ট্যাব লিমিট: সর্বোচ্চ ${block.maxTabs}টি ট্যাব`
                  : lang === 'en'
                  ? `Device Lock: ${block.maxBrowsers} PC / Browser Allowed`
                  : `ব্রাউজার লক: সর্বোচ্চ ${block.maxBrowsers} পিসি / ব্রাউজার`}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight">
              {isTabIssue
                ? lang === 'en'
                  ? 'Another Tab Is Already Running'
                  : 'অন্য একটি ট্যাবে এক্সটেনশন চালু আছে'
                : lang === 'en'
                ? 'Locked to Another PC or Browser'
                : 'অন্য পিসি বা ব্রাউজারে লক করা আছে'}
            </h1>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {isTabIssue
            ? lang === 'en'
              ? `Your current subscription (${userEmail}) permits ${block.maxTabs} active tab at a time. To run multiple tabs simultaneously, Admin permission is required.`
              : `আপনার বর্তমান সাবস্ক্রিপশনে (${userEmail}) একসাথে সর্বোচ্চ ${block.maxTabs}টি ট্যাবে কাজ করা যাবে। একাধিক ট্যাবে একসাথে কাজ করতে অ্যাডমিনের পারমিশন লাগবে।`
            : lang === 'en'
            ? `Your subscription (${userEmail}) is restricted to ${block.maxBrowsers} PC / Browser${
                block.boundDeviceLabel ? ` (Authorized: ${block.boundDeviceLabel})` : ''
              }. To use on another browser or PC, please request Multi-Browser permission or a Device Reset from Admin.`
            : `আপনার সাবস্ক্রিপশন (${userEmail}) বর্তমানে ${block.maxBrowsers}টি পিসি ও ১টি ব্রাউজারের জন্য সীমাবদ্ধ${
                block.boundDeviceLabel ? ` (অনুমোদিত ডিভাইস: ${block.boundDeviceLabel})` : ''
              }। একাধিক ব্রাউজার বা অন্য পিসিতে ব্যবহার করতে অ্যাডমিনের পারমিশন অথবা ডিভাইস রিসেট লাগবে।`}
        </p>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#08101C] p-3.5 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
          <span>
            {isTabIssue
              ? lang === 'en'
                ? 'Close the other open tab, or click "Use in This Tab" below to move your single active session here.'
                : 'অন্য খোলা ট্যাবটি বন্ধ করুন, অথবা নিচের বাটনে ক্লিক করে এই ট্যাবেই সেশনটি নিয়ে আসুন।'
              : lang === 'en'
              ? 'Once Admin grants Multi-Browser permission or resets your bound browser, click Re-check Access below.'
              : 'অ্যাডমিন মাল্টি-ব্রাউজার পারমিশন দিলে বা ডিভাইস রিসেট করে দিলে নিচের "পুনরায় যাচাই করুন" বাটনে ক্লিক করুন।'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {isTabIssue && (
            <button
              type="button"
              onClick={onTakeOverTab}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>
                {lang === 'en' ? 'Use in This Tab (Take Over)' : 'এই ট্যাবে চালু করুন'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onRetryCheck}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Re-check Access' : 'পুনরায় যাচাই করুন'}</span>
          </button>

          <a
            href={`https://wa.me/${waIntl}?text=${waText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>
              {lang === 'en' ? 'Ask Admin Permission' : 'অ্যাডমিনের পারমিশন চান'}
            </span>
          </a>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ml-auto"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Sign Out' : 'লগআউট'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
