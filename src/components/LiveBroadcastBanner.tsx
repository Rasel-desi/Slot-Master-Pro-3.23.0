import {useEffect, useState} from 'react';
import {AlertTriangle, Info, Megaphone, X} from 'lucide-react';
import type {Language} from '../types';

export type BroadcastLevel = 'info' | 'warning' | 'urgent';

interface LiveBroadcastBannerProps {
  lang: Language;
  active?: boolean;
  level?: BroadcastLevel;
  titleEn?: string;
  titleBn?: string;
  messageEn?: string;
  messageBn?: string;
  updatedAtMs?: number;
}

const DISMISS_STORAGE_KEY = 'smp_dismissed_broadcast_ts_v1';

export function LiveBroadcastBanner({
  lang,
  active = false,
  level = 'info',
  titleEn = '',
  titleBn = '',
  messageEn = '',
  messageBn = '',
  updatedAtMs = 0,
}: LiveBroadcastBannerProps) {
  const [dismissedTs, setDismissedTs] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
      return raw ? Number(raw) || 0 : 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    if (updatedAtMs > 0 && dismissedTs > updatedAtMs) {
      setDismissedTs(0);
    }
  }, [updatedAtMs, dismissedTs]);

  const title = (lang === 'bn' ? titleBn || titleEn : titleEn || titleBn).trim();
  const message = (lang === 'bn' ? messageBn || messageEn : messageEn || messageBn).trim();

  if (!active || (!title && !message)) return null;
  if (updatedAtMs > 0 && dismissedTs === updatedAtMs) return null;

  const handleDismiss = () => {
    const stamp = updatedAtMs || Date.now();
    setDismissedTs(stamp);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(stamp));
    } catch {
      // ignore storage quota errors
    }
  };

  const styles =
    level === 'urgent'
      ? {
          wrap: 'border-b border-rose-500/40 bg-rose-500/14 text-rose-950 dark:text-rose-100',
          iconWrap: 'bg-rose-600 text-white',
          badge: 'bg-rose-600 text-white',
          badgeLabel: lang === 'en' ? 'URGENT NOTICE' : 'জরুরি নোটিশ',
          Icon: AlertTriangle,
        }
      : level === 'warning'
      ? {
          wrap: 'border-b border-amber-500/40 bg-amber-500/14 text-amber-950 dark:text-amber-100',
          iconWrap: 'bg-amber-500 text-slate-950',
          badge: 'bg-amber-500 text-slate-950',
          badgeLabel: lang === 'en' ? 'IMPORTANT' : 'গুরুত্বপূর্ণ',
          Icon: Megaphone,
        }
      : {
          wrap: 'border-b border-sky-500/35 bg-sky-500/12 text-sky-950 dark:text-sky-100',
          iconWrap: 'bg-sky-600 text-white',
          badge: 'bg-sky-600 text-white',
          badgeLabel: lang === 'en' ? 'LIVE NOTICE' : 'লাইভ নোটিশ',
          Icon: Info,
        };

  const Icon = styles.Icon;

  return (
    <div className={`${styles.wrap} px-4 py-2.5`} role="status" aria-live="polite">
      <div className="mx-auto flex max-w-7xl items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${styles.iconWrap}`}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 text-xs leading-relaxed">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide uppercase ${styles.badge}`}
              >
                {styles.badgeLabel}
              </span>
              {title && <strong className="font-bold">{title}</strong>}
            </div>
            {message && <p className="mt-0.5 opacity-95 break-words">{message}</p>}
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="shrink-0 rounded-md p-1 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
          aria-label={lang === 'en' ? 'Dismiss notice' : 'নোটিশ বন্ধ করুন'}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
