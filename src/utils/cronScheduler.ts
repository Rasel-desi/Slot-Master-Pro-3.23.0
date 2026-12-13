import type {ScheduleConfig} from '../types';

export const DEFAULT_SCHEDULE_CONFIG: ScheduleConfig = {
  enabled: false,
  mode: 'daily',
  timeOfDay: '09:00:00',
  daysOfWeek: [0, 1, 2, 3, 4], // Sun–Thu (BD working days)
  cronExpression: '0 9 * * 0-4',
  repeat: true,
  target: 'selected',
  lastTriggeredAt: null,
  lastTriggeredKey: null,
};

export function mergeScheduleConfig(raw: unknown): ScheduleConfig {
  if (!raw || typeof raw !== 'object') {
    return {...DEFAULT_SCHEDULE_CONFIG, daysOfWeek: [...DEFAULT_SCHEDULE_CONFIG.daysOfWeek]};
  }
  const obj = raw as Partial<ScheduleConfig>;
  const timeMatch =
    typeof obj.timeOfDay === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(obj.timeOfDay.trim())
      ? obj.timeOfDay.trim().length === 5
        ? `${obj.timeOfDay.trim()}:00`
        : obj.timeOfDay.trim()
      : DEFAULT_SCHEDULE_CONFIG.timeOfDay;
  const days = Array.isArray(obj.daysOfWeek)
    ? Array.from(new Set(obj.daysOfWeek.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort()
    : [...DEFAULT_SCHEDULE_CONFIG.daysOfWeek];

  return {
    enabled: Boolean(obj.enabled),
    mode: obj.mode === 'cron' ? 'cron' : 'daily',
    timeOfDay: timeMatch,
    daysOfWeek: days.length > 0 ? days : [0, 1, 2, 3, 4, 5, 6],
    cronExpression:
      typeof obj.cronExpression === 'string' && obj.cronExpression.trim()
        ? obj.cronExpression.trim()
        : DEFAULT_SCHEDULE_CONFIG.cronExpression,
    repeat: obj.repeat !== false,
    target: obj.target === 'all' ? 'all' : 'selected',
    lastTriggeredAt: typeof obj.lastTriggeredAt === 'string' ? obj.lastTriggeredAt : null,
    lastTriggeredKey: typeof obj.lastTriggeredKey === 'string' ? obj.lastTriggeredKey : null,
  };
}

function parseCronField(field: string, min: number, max: number): Set<number> | null {
  const result = new Set<number>();
  const parts = field.split(',');
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) return null;

    let rangePart = part;
    let step = 1;
    if (part.includes('/')) {
      const [base, stepStr, extra] = part.split('/');
      if (extra !== undefined) return null;
      step = Number(stepStr);
      if (!Number.isInteger(step) || step <= 0 || step > max - min + 1) return null;
      rangePart = base;
    }

    let start = min;
    let end = max;
    if (rangePart === '*') {
      start = min;
      end = max;
    } else if (rangePart.includes('-')) {
      const [sStr, eStr, extra] = rangePart.split('-');
      if (extra !== undefined) return null;
      start = Number(sStr);
      end = Number(eStr);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < min || end > max || start > end) {
        return null;
      }
    } else {
      const num = Number(rangePart);
      if (!Number.isInteger(num) || num < min || num > max) return null;
      start = num;
      end = part.includes('/') ? max : num;
    }

    for (let v = start; v <= end; v += step) {
      result.add(v);
    }
  }
  return result.size > 0 ? result : null;
}

export interface ParsedCron {
  minutes: Set<number>;
  hours: Set<number>;
  daysOfMonth: Set<number>;
  months: Set<number>;
  daysOfWeek: Set<number>;
  domWildcard: boolean;
  dowWildcard: boolean;
}

export function parseCronExpression(expr: string): ParsedCron | null {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [m, h, dom, mon, dow] = parts;

  const minutes = parseCronField(m, 0, 59);
  const hours = parseCronField(h, 0, 23);
  const daysOfMonth = parseCronField(dom, 1, 31);
  const months = parseCronField(mon, 1, 12);
  // Allow 7 as Sunday in cron
  const normalizedDow = dow.replace(/\b7\b/g, '0');
  const daysOfWeek = parseCronField(normalizedDow, 0, 6);

  if (!minutes || !hours || !daysOfMonth || !months || !daysOfWeek) return null;
  return {
    minutes,
    hours,
    daysOfMonth,
    months,
    daysOfWeek,
    domWildcard: dom === '*',
    dowWildcard: dow === '*',
  };
}

function matchesCronDay(date: Date, cron: ParsedCron): boolean {
  const domMatch = cron.daysOfMonth.has(date.getDate());
  const dowMatch = cron.daysOfWeek.has(date.getDay());
  if (!cron.domWildcard && !cron.dowWildcard) {
    return domMatch || dowMatch;
  }
  return domMatch && dowMatch;
}

export function parseTimeOfDay(timeOfDay: string): {h: number; m: number; s: number} {
  const parts = timeOfDay.split(':').map((p) => Number(p));
  const h = Number.isInteger(parts[0]) && parts[0] >= 0 && parts[0] <= 23 ? parts[0] : 9;
  const m = Number.isInteger(parts[1]) && parts[1] >= 0 && parts[1] <= 59 ? parts[1] : 0;
  const s = Number.isInteger(parts[2]) && parts[2] >= 0 && parts[2] <= 59 ? parts[2] : 0;
  return {h, m, s};
}

export function getNextScheduledDate(config: ScheduleConfig, from: Date = new Date()): Date | null {
  if (config.mode === 'daily') {
    if (config.daysOfWeek.length === 0) return null;
    const {h, m, s} = parseTimeOfDay(config.timeOfDay);
    for (let offset = 0; offset <= 7; offset += 1) {
      const candidate = new Date(
        from.getFullYear(),
        from.getMonth(),
        from.getDate() + offset,
        h,
        m,
        s,
        0
      );
      if (candidate.getTime() > from.getTime() && config.daysOfWeek.includes(candidate.getDay())) {
        return candidate;
      }
    }
    return null;
  }

  const parsed = parseCronExpression(config.cronExpression);
  if (!parsed) return null;

  // Start at the next full minute
  const cursor = new Date(from.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);

  const maxIterations = 60 * 24 * 366; // up to 1 year ahead
  for (let i = 0; i < maxIterations; i += 1) {
    if (!parsed.months.has(cursor.getMonth() + 1)) {
      cursor.setMonth(cursor.getMonth() + 1, 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }
    if (!matchesCronDay(cursor, parsed)) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }
    if (!parsed.hours.has(cursor.getHours())) {
      cursor.setHours(cursor.getHours() + 1, 0, 0, 0);
      continue;
    }
    if (!parsed.minutes.has(cursor.getMinutes())) {
      cursor.setMinutes(cursor.getMinutes() + 1, 0, 0);
      continue;
    }
    return new Date(cursor.getTime());
  }
  return null;
}

export function getTriggerKey(config: ScheduleConfig, now: Date): string | null {
  const pad = (n: number) => String(n).padStart(2, '0');
  if (config.mode === 'daily') {
    if (!config.daysOfWeek.includes(now.getDay())) return null;
    const {h, m, s} = parseTimeOfDay(config.timeOfDay);
    if (now.getHours() === h && now.getMinutes() === m && now.getSeconds() === s) {
      return `daily-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(h)}:${pad(m)}:${pad(s)}`;
    }
    return null;
  }

  const parsed = parseCronExpression(config.cronExpression);
  if (!parsed) return null;
  if (
    parsed.months.has(now.getMonth() + 1) &&
    matchesCronDay(now, parsed) &&
    parsed.hours.has(now.getHours()) &&
    parsed.minutes.has(now.getMinutes()) &&
    now.getSeconds() <= 2
  ) {
    return `cron-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }
  return null;
}

export function formatCountdown(target: Date | null, now: Date = new Date()): string {
  if (!target) return '--:--:--';
  const diffSec = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days}d ${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}
