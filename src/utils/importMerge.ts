import type {ProfileSettings} from '../types';

export type DuplicateMatchField = 'passport' | 'bgdr' | 'phone' | 'email';

export interface DuplicateImportMatch {
  incoming: ProfileSettings;
  existing: ProfileSettings;
  matchedField: DuplicateMatchField;
  matchedValue: string;
}

function normCode(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function normPhone10(raw?: string | null): string {
  const d = String(raw || '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : '';
}

function normEmail(raw?: string | null): string {
  const e = String(raw || '').trim().toLowerCase();
  return e.includes('@') ? e : '';
}

function getProfilePassport(p: ProfileSettings): string {
  return normCode(p.extractedApplicant?.passportNo || p.webfiles?.[0]?.extractedApplicant?.passportNo);
}

function getProfileBgdr(p: ProfileSettings): string {
  return normCode(p.extractedApplicant?.bgdrNo || p.webfiles?.[0]?.extractedApplicant?.bgdrNo);
}

/**
 * Splits incoming imported profiles into unique vs duplicate matches against existing profiles
 * by passport, BGDR, mobile (last 10 digits), or email.
 */
export function findImportDuplicates(
  existingProfiles: ProfileSettings[],
  incomingProfiles: ProfileSettings[]
): {
  unique: ProfileSettings[];
  duplicates: DuplicateImportMatch[];
} {
  const realExisting = existingProfiles.filter((p) => !p.isDemo);
  const unique: ProfileSettings[] = [];
  const duplicates: DuplicateImportMatch[] = [];

  for (const inc of incomingProfiles) {
    const incPass = getProfilePassport(inc);
    const incBgdr = getProfileBgdr(inc);
    const incPhone = normPhone10(inc.phone);
    const incEmail = normEmail(inc.email);

    let matched: DuplicateImportMatch | null = null;
    for (const ex of realExisting) {
      const exPass = getProfilePassport(ex);
      if (incPass.length >= 5 && exPass && incPass === exPass) {
        matched = {incoming: inc, existing: ex, matchedField: 'passport', matchedValue: incPass};
        break;
      }
      const exBgdr = getProfileBgdr(ex);
      if (incBgdr.length >= 5 && exBgdr && incBgdr === exBgdr) {
        matched = {incoming: inc, existing: ex, matchedField: 'bgdr', matchedValue: incBgdr};
        break;
      }
      const exPhone = normPhone10(ex.phone);
      if (incPhone && exPhone && incPhone === exPhone) {
        matched = {incoming: inc, existing: ex, matchedField: 'phone', matchedValue: inc.phone};
        break;
      }
      const exEmail = normEmail(ex.email);
      if (incEmail && exEmail && incEmail === exEmail) {
        matched = {incoming: inc, existing: ex, matchedField: 'email', matchedValue: inc.email};
        break;
      }
    }

    if (matched) {
      duplicates.push(matched);
    } else {
      unique.push(inc);
    }
  }

  return {unique, duplicates};
}

/**
 * Safely merges non-empty metadata from an imported profile into an existing profile
 * without destroying uploaded PDFs, vault credentials, or session cookies.
 */
export function mergeImportedProfile(
  existing: ProfileSettings,
  incoming: ProfileSettings
): ProfileSettings {
  const mergedDates = Array.from(
    new Set([...(existing.preferredDates || []), ...(incoming.preferredDates || [])])
  ).filter(Boolean);

  return {
    ...existing,
    applicantName: existing.applicantName || incoming.applicantName,
    dateOfBirth: existing.dateOfBirth || incoming.dateOfBirth,
    email: existing.email || incoming.email,
    phone: existing.phone || incoming.phone,
    portalPassword: existing.portalPassword || incoming.portalPassword,
    portalUserNote: existing.portalUserNote || incoming.portalUserNote,
    simPhone: existing.simPhone || incoming.simPhone,
    assignedOperator: existing.assignedOperator || incoming.assignedOperator,
    serviceFeeBdt: existing.serviceFeeBdt ?? incoming.serviceFeeBdt,
    paidAmountBdt: existing.paidAmountBdt ?? incoming.paidAmountBdt,
    billingNote: existing.billingNote || incoming.billingNote,
    preferredDates: mergedDates.length > 0 ? mergedDates : existing.preferredDates,
  };
}
