import {Download, Check, FileCode2, Shield, User, Mail, MessageCircle, Copy} from 'lucide-react';
import {useState} from 'react';
import {COPY} from '../data/i18n';
import type {Language} from '../types';

const BANNER_PATH = '/src/assets/images/ivac_promo_banner_1797159605260.jpg';
const ICON_PATH = '/src/assets/images/ivac_extension_icon_1797159605518.jpg';

interface ExtensionShowcaseProps {
  lang: Language;
  profileCount: number;
  onExportExtension: () => void;
  onExportAndroid: () => void;
}

export function ExtensionShowcase({
  lang,
  profileCount,
  onExportExtension,
  onExportAndroid,
}: ExtensionShowcaseProps) {
  const t = COPY[lang];
  const [copiedKey, setCopiedKey] = useState<'email' | 'wa' | null>(null);

  const copyContact = async (key: 'email' | 'wa', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const features =
    lang === 'en'
      ? [
          'Manifest V3 Chrome Extension package with 16px, 48px, and 128px PNG icons',
          'Unlimited profiles with per-profile mission, center, visa category, and dates',
          '4 PDF webfile upload slots per profile with automatic retry queue',
          'Android OTP Bridge companion with 1-beep OTP alert & 3-beep slot alert',
          'AES-GCM encrypted local vault for bKash, Nagad, Rocket, Upay, or Card PINs',
          'Multi-browser session cookie copy/paste validator (JSON, Header, Netscape)',
          'Full English & Bengali bilingual interface with Light & Dark themes',
          'Live filterable activity logs with TXT export and Start / Pause / Stop triad',
        ]
      : [
          '১৬px, ৪৮px ও ১২৮px আইকনসহ সম্পূর্ণ Manifest V3 ক্রোম এক্সটেনশন প্যাকেজ',
          'আনলিমিটেড প্রোফাইল ও প্রত্যেক প্রোফাইলের আলাদা মিশন, সেন্টার, ভিসা ক্যাটাগরি',
          'প্রতিটি প্রোফাইলে ৪টি PDF ওয়েবফাইল আপলোড ও ফেইল হলে অটোমেটিক রিট্রাই',
          'এন্ড্রোয়েড OTP ব্রিজ অ্যাপ, OTP ১-বিপ এবং স্লট পেলে ৩-বিপ সাউন্ড ও নোটিফিকেশন',
          'বিকাশ, নগদ, রকেট, উপায় বা কার্ডের পিন AES-GCM এনক্রিপ্টেড লোকাল ভল্টে সেভ',
          'একাধিক ব্রাউজারে সেশন চালানোর জন্য কুকি কপি-পেস্ট ও ফরম্যাট ভ্যালিডেটর',
          'বাংলা ও ইংরেজি দুই ভাষার ইন্টারফেস এবং ডার্ক ও লাইট মোড',
          'ফিল্টারযোগ্য লাইভ অ্যাক্টিভিটি লগ এবং স্টার্ট / পজ / স্টপ বাটন',
        ];

  const packageFiles = [
    {name: 'manifest.json', desc: lang === 'en' ? 'Manifest V3 permissions, icons & popup config' : 'Manifest V3 কনফিগারেশন ও আইকন'},
    {name: 'popup.html / popup.css / popup.js', desc: lang === 'en' ? 'EN/BN dark/light control panel popup' : 'বাংলা/ইংরেজি পপআপ কন্ট্রোল প্যানেল'},
    {name: 'background.js', desc: lang === 'en' ? 'Service worker notifications & state manager' : 'নোটিফিকেশন ও ব্যাকগ্রাউন্ড ওয়ার্কার'},
    {name: 'content.js', desc: lang === 'en' ? 'Mission selector, OTP & PDF retry hooks' : 'মিশন, OTP ও PDF রিট্রাই হুক'},
    {name: 'icons/icon-{16,48,128}.png', desc: lang === 'en' ? 'Production extension icons' : 'এক্সটেনশন আইকন সেট'},
    {name: 'promo/promotional-banner-1280x720.jpg', desc: lang === 'en' ? 'Chrome Web Store promotional banner' : 'প্রমোশনাল ব্যানার ইমেজ'},
    {name: 'presets/profiles.json', desc: lang === 'en' ? `${profileCount} exported profile presets (PINs excluded)` : `${profileCount}টি প্রোফাইল প্রিসেট (পিন বাদে)`},
  ];

  return (
    <div className="space-y-6">
      {/* Promotional Banner Hero (explicitly requested by user) */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#081018] min-h-[300px] md:min-h-[340px] flex items-center">
        <img
          src={BANNER_PATH}
          alt="Slot Master Pro 3.26.0 promotional banner"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#060D14]/95 via-[#060D14]/75 to-[#060D14]/20" />
        <div className="relative z-10 p-6 md:p-10 max-w-2xl space-y-5">
          <div className="flex items-center gap-3.5">
            <img
              src={ICON_PATH}
              alt="Slot Master Pro 3.26.0 icon"
              referrerPolicy="no-referrer"
              className="h-14 w-14 rounded-2xl border border-emerald-400/30 shadow-lg"
            />
            <div>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                {t.brand}
              </h2>
              <p className="text-xs font-mono text-emerald-300 mt-0.5">
                Chrome Extension MV3 · Android Companion
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-lg md:text-xl font-semibold text-slate-100">
              {t.bannerHeadline}
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
              {t.bannerSub}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onExportExtension}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{t.downloadExtZip}</span>
            </button>
            <button
              type="button"
              onClick={onExportAndroid}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-500/60 bg-slate-900/60 hover:bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{t.downloadAndroidZip}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Description & Package Manifest Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {lang === 'en' ? 'Extension Store Description & Capabilities' : 'এক্সটেনশন ডেসক্রিপশন ও ফিচারসমূহ'}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {lang === 'en'
              ? 'Slot Master Pro 3.26.0 streamlines Indian Visa appointment preparation with unlimited applicant profiles, dedicated mission and center selection, 4-slot PDF webfile tracking with auto-retry, Android SMS OTP forwarding, configurable sound alerts, encrypted local payment credential storage, and cross-browser cookie import/export — all in English and Bengali with Dark and Light modes.'
              : 'Slot Master Pro 3.26.0 ইন্ডিয়ান ভিসা অ্যাপয়েন্টমেন্ট প্রস্তুতিকে সহজ ও দ্রুত করতে আনলিমিটেড প্রোফাইল, স্বয়ংক্রিয় মিশন ও সেন্টার নির্বাচন, ৪টি PDF ওয়েবফাইল অটো-রিট্রাই আপলোড, এন্ড্রোয়েড SMS OTP সিঙ্ক, সাউন্ড অ্যালার্ট ও ভলিউম কন্ট্রোল, এনক্রিপ্টেড পেমেন্ট পিন ভল্ট এবং কুকি কপি-পেস্ট সুবিধা একসাথে প্রদান করে।'}
          </p>

          <ul className="space-y-2.5 pt-2">
            {features.map((feat, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <Check className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-5 w-5 text-cyan-500" />
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'en' ? 'Included Inside ZIP Bundle' : 'ZIP প্যাকেজে যা যা থাকছে'}
            </h3>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {packageFiles.map((f) => (
              <div key={f.name} className="py-2.5">
                <div className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {f.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {f.desc}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Shield className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              {lang === 'en'
                ? 'Load unpacked via chrome://extensions with Developer Mode enabled.'
                : 'chrome://extensions এ গিয়ে Developer Mode চালু করে Load unpacked ক্লিক করে ইনস্টল করুন।'}
            </span>
          </div>
        </section>
      </div>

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
              {lang === 'en' ? 'মোঃ মনিরুজ্জামান রাসেল (Md. Moniruzzaman Rasel)' : 'মোঃ মনিরুজ্জামান রাসেল'}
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
              onClick={() => copyContact('email', '017rasel@gmail.com')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title={lang === 'en' ? 'Copy email' : 'ইমেইল কপি করুন'}
            >
              {copiedKey === 'email' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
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
              onClick={() => copyContact('wa', '01740610375')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title={lang === 'en' ? 'Copy WhatsApp number' : 'নম্বর কপি করুন'}
            >
              {copiedKey === 'wa' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
