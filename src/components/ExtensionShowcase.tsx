import {
  Download,
  Check,
  User,
  Mail,
  MessageCircle,
  Copy,
  Chrome,
  FolderOpen,
  ToggleRight,
  Pin,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Globe,
} from 'lucide-react';
import {useState} from 'react';
import {COPY} from '../data/i18n';
import type {Language} from '../types';

import promoBannerUrl from '../assets/images/ivac_promo_banner_1797159605260.jpg';
import extensionIconUrl from '../assets/images/ivac_extension_icon_1797159605518.jpg';

const BANNER_PATH = promoBannerUrl;
const ICON_PATH = extensionIconUrl;

interface ExtensionShowcaseProps {
  lang: Language;
  profileCount: number;
  onExportExtension: () => void;
  onExportAndroid: () => void;
}

type BrowserId = 'chrome' | 'edge' | 'brave' | 'opera';

const BROWSER_URLS: {id: BrowserId; name: string; url: string}[] = [
  {id: 'chrome', name: 'Google Chrome', url: 'chrome://extensions'},
  {id: 'edge', name: 'Microsoft Edge', url: 'edge://extensions'},
  {id: 'brave', name: 'Brave Browser', url: 'brave://extensions'},
  {id: 'opera', name: 'Opera', url: 'opera://extensions'},
];

export function ExtensionShowcase({
  lang,
  profileCount,
  onExportExtension,
  onExportAndroid,
}: ExtensionShowcaseProps) {
  const t = COPY[lang];
  const [selectedBrowser, setSelectedBrowser] = useState<BrowserId>('chrome');
  const [copiedKey, setCopiedKey] = useState<'email' | 'wa' | 'url' | null>(null);

  const activeBrowser =
    BROWSER_URLS.find((b) => b.id === selectedBrowser) || BROWSER_URLS[0];

  const copyValue = async (key: 'email' | 'wa' | 'url', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const setupSteps =
    lang === 'en'
      ? [
          {
            step: 1,
            icon: Download,
            title: 'Download the Extension ZIP File',
            desc: `Click "Download Chrome Extension ZIP" above (or from Settings) to save the package bundled with your ${profileCount} saved profile(s).`,
          },
          {
            step: 2,
            icon: FolderOpen,
            title: 'Unzip / Extract to a Permanent Folder',
            desc: 'Right-click the downloaded ZIP file and click "Extract All..." (Windows) or double-click (Mac). Keep the extracted folder in a safe location like Documents so it is not deleted.',
          },
          {
            step: 3,
            icon: Globe,
            title: `Open ${activeBrowser.name} Extensions Page`,
            desc: `Open a new tab in ${activeBrowser.name}, paste ${activeBrowser.url} into the address bar, and press Enter.`,
          },
          {
            step: 4,
            icon: ToggleRight,
            title: 'Turn ON Developer Mode',
            desc: 'Look at the top-right corner (or left sidebar in Edge) of the Extensions page and switch "Developer mode" ON.',
          },
          {
            step: 5,
            icon: Chrome,
            title: 'Click "Load unpacked" and Select the Folder',
            desc: 'Click the "Load unpacked" button at the top-left, browse to the extracted folder (the folder that contains manifest.json), and click "Select Folder".',
          },
          {
            step: 6,
            icon: Pin,
            title: 'Pin to Toolbar & Connect OTP Code',
            desc: 'Click the Puzzle icon on your browser toolbar, click the Pin icon beside Slot Master Pro 3.26.0, then open payment.ivacbd.com and verify your Android Pairing Code inside the popup.',
          },
        ]
      : [
          {
            step: 1,
            icon: Download,
            title: 'এক্সটেনশন ZIP ফাইল ডাউনলোড করুন',
            desc: `উপরের "ক্রোম এক্সটেনশন ZIP ডাউনলোড" বাটনে (অথবা সেটিংস মেনু থেকে) ক্লিক করে আপনার ${profileCount}টি প্রোফাইলসহ ZIP ফাইলটি কম্পিউটারে সেভ করুন।`,
          },
          {
            step: 2,
            icon: FolderOpen,
            title: 'ZIP ফাইলটি আনজিপ (Extract) করুন',
            desc: 'ডাউনলোড করা ZIP ফাইলের ওপর রাইট-ক্লিক করে "Extract All..." এ ক্লিক করুন। আনজিপ করা ফোল্ডারটি নিরাপদ কোনো জায়গায় (যেমন: Documents বা D: ড্রাইভে) রাখুন এবং পরবর্তীতে ডিলিট করবেন না।',
          },
          {
            step: 3,
            icon: Globe,
            title: `${activeBrowser.name} এর Extensions পেজ খুলুন`,
            desc: `${activeBrowser.name} ব্রাউজারে একটি নতুন ট্যাব খুলে অ্যাড্রেস বারে ${activeBrowser.url} লিখে (অথবা নিচ থেকে কপি করে পেস্ট করে) Enter চাপুন।`,
          },
          {
            step: 4,
            icon: ToggleRight,
            title: 'Developer Mode চালু করুন',
            desc: 'Extensions পেজের উপরের ডান কোনায় (Edge ব্রাউজারে বাম পাশে) থাকা "Developer mode" সুইচটি ক্লিক করে ON (চালু) করে দিন।',
          },
          {
            step: 5,
            icon: Chrome,
            title: '"Load unpacked" এ ক্লিক করে ফোল্ডার সিলেক্ট করুন',
            desc: 'উপরের বাম পাশে "Load unpacked" বাটনে ক্লিক করুন এবং আনজিপ করা ফোল্ডারটি (যার ভেতরে manifest.json ফাইলটি আছে) সিলেক্ট করে "Select Folder" চাপুন।',
          },
          {
            step: 6,
            icon: Pin,
            title: 'টুলবারে পিন করুন ও ব্যবহার শুরু করুন',
            desc: 'ব্রাউজারের উপরের ডান পাশে পাজল (🧩) আইকনে ক্লিক করে Slot Master Pro 3.26.0 এর পাশের Pin আইকনে ক্লিক করুন। এরপর payment.ivacbd.com ওয়েবসাইট খুলে পপআপ থেকে পেয়ারিং কোড মিলিয়ে ব্যবহার শুরু করুন।',
          },
        ];

  return (
    <div className="space-y-6">
      {/* Compact Hero Header with Download Actions */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#081018] min-h-[240px] flex items-center">
        <img
          src={BANNER_PATH}
          alt="Slot Master Pro 3.26.0 banner"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#060D14]/95 via-[#060D14]/80 to-[#060D14]/35" />
        <div className="relative z-10 p-6 md:p-8 max-w-2xl space-y-4">
          <div className="flex items-center gap-3.5">
            <img
              src={ICON_PATH}
              alt="Slot Master Pro 3.26.0 icon"
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-xl border border-emerald-400/30 shadow-lg"
            />
            <div>
              <h2 className="text-xl md:text-2xl font-bold tracking-tight text-white">
                {lang === 'en'
                  ? 'Browser Extension Setup Guide'
                  : 'ব্রাউজারে এক্সটেনশন সেটাপ নির্দেশনা'}
              </h2>
              <p className="text-xs font-mono text-emerald-300 mt-0.5">
                {t.brand} · Chrome · Edge · Brave · Opera
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onExportExtension}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-950 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{t.downloadExtZip}</span>
            </button>
            <button
              type="button"
              onClick={onExportAndroid}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-500/60 bg-slate-900/60 hover:bg-slate-800/80 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{t.downloadAndroidZip}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Browser Quick Selector & Copyable Extensions URL */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-base md:text-lg font-bold text-slate-900 dark:text-slate-100">
              {lang === 'en'
                ? 'Step-by-Step Installation in Your Browser'
                : 'ব্রাউজারে ধাপে ধাপে সেটাপ করার নিয়ম'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'en'
                ? 'Select your browser below and follow the 6 quick steps to load the extension.'
                : 'নিচ থেকে আপনার ব্রাউজারটি সিলেক্ট করে ৬টি সহজ ধাপ অনুসরণ করে এক্সটেনশনটি সেটাপ করুন।'}
            </p>
          </div>

          {/* Browser Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {BROWSER_URLS.map((browser) => {
              const active = selectedBrowser === browser.id;
              return (
                <button
                  key={browser.id}
                  type="button"
                  onClick={() => setSelectedBrowser(browser.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-xs'
                      : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] text-slate-700 dark:text-slate-300 hover:border-emerald-500/50'
                  }`}
                >
                  {browser.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Copyable Extensions Address Bar Box */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/[0.06] dark:bg-[#081322] px-4 py-3">
          <div className="space-y-0.5 min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
              {lang === 'en'
                ? `${activeBrowser.name} Extensions Page Address`
                : `${activeBrowser.name} এক্সটেনশন পেজের ঠিকানা`}
            </div>
            <div className="font-mono text-sm font-bold text-slate-900 dark:text-white select-all">
              {activeBrowser.url}
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyValue('url', activeBrowser.url)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-white dark:bg-[#0F1B2B] hover:bg-cyan-50 dark:hover:bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 transition-colors cursor-pointer shrink-0"
          >
            {copiedKey === 'url' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>{lang === 'en' ? 'Copied!' : 'কপি হয়েছে!'}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Copy Address' : 'ঠিকানা কপি করুন'}</span>
              </>
            )}
          </button>
        </div>

        {/* 6 Visual Setup Steps */}
        <ol className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {setupSteps.map((item) => {
            const StepIcon = item.icon;
            return (
              <li
                key={item.step}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#09121F] p-4 flex items-start gap-3.5"
              >
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 dark:bg-emerald-500 text-xs font-bold text-white dark:text-slate-950 font-mono tabular-nums">
                    {item.step}
                  </span>
                  <StepIcon className="h-4 w-4 text-emerald-600/80 dark:text-emerald-400/80 mt-0.5" />
                </div>
                <div className="space-y-1 min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>

        {/* Important Post-Setup Tips */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.05] px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              {lang === 'en'
                ? 'After installing, refresh any open payment.ivacbd.com tab once so the extension activates immediately.'
                : 'ইনস্টল করার পর ব্রাউজারে payment.ivacbd.com ট্যাব খোলা থাকলে একবার রিলোড (Refresh) দিন, তাহলেই এক্সটেনশন সাথে সাথে কাজ শুরু করবে।'}
            </span>
          </div>
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/[0.05] px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300">
            <AlertCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              {lang === 'en'
                ? 'Updating later? Extract the new ZIP into the same folder and click the Reload (↻) button on the Extensions page.'
                : 'পরবর্তীতে নতুন প্রোফাইল আপডেট করতে চাইলে নতুন ZIP আনজিপ করে Extensions পেজে Reload (↻) আইকনে ক্লিক করলেই আপডেট হয়ে যাবে।'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <RefreshCw className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
          <span>
            {lang === 'en'
              ? 'Tip: Do not delete the extracted folder from your computer — browsers load the unpacked extension directly from that folder.'
              : 'টিপস: আনজিপ করা ফোল্ডারটি কম্পিউটার থেকে ডিলিট করবেন না — ব্রাউজার সরাসরি ওই ফোল্ডার থেকেই এক্সটেনশনটি চালায়।'}
          </span>
        </div>
      </section>

      {/* Developer Details Card */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
              <User className="h-4 w-4 text-emerald-500" />
              <h3 className="text-base font-bold">
                {lang === 'en' ? 'Developer Details' : 'ডেভেলপার ডিটেইলস'}
              </h3>
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'en'
                ? 'মোঃ মনিরুজ্জামান রাসেল (Md. Moniruzzaman Rasel)'
                : 'মোঃ মনিরুজ্জামান রাসেল'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="mailto:017rasel@gmail.com"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3.5 py-2 text-xs font-mono font-medium text-slate-800 dark:text-slate-200 hover:border-emerald-500 transition-colors"
            >
              <Mail className="h-3.5 w-3.5 text-emerald-500" />
              <span>017rasel@gmail.com</span>
            </a>
            <button
              type="button"
              onClick={() => copyValue('email', '017rasel@gmail.com')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title={lang === 'en' ? 'Copy email' : 'ইমেইল কপি করুন'}
            >
              {copiedKey === 'email' ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>

            <a
              href="https://wa.me/8801740610375"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors tabular-nums"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'WhatsApp: 01740610375' : 'হোয়াটসঅ্যাপ: ০১৭৪০৬১০৩৭৫'}</span>
            </a>
            <button
              type="button"
              onClick={() => copyValue('wa', '01740610375')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title={lang === 'en' ? 'Copy WhatsApp number' : 'নম্বর কপি করুন'}
            >
              {copiedKey === 'wa' ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
