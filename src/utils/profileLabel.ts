import type {ProfileSettings} from '../types';

export function getUploadedPdfCount(profile: ProfileSettings): number {
  return profile.webfiles.filter((w) => Boolean(w.fileName || w.fileId)).length;
}

export function getMainPdfApplicantName(profile: ProfileSettings): string {
  const mainSlot = profile.webfiles.find((w) => w.slotIndex === 0);
  const hasMainPdf = Boolean(mainSlot?.fileName || mainSlot?.fileId);
  return (
    (hasMainPdf ? mainSlot?.extractedApplicant?.fullName?.trim() : '') ||
    (hasMainPdf ? profile.extractedApplicant?.fullName?.trim() : '') ||
    profile.applicantName?.trim() ||
    ''
  );
}

/**
 * Builds the Profile Label displaying the Main PDF person's full name
 * along with the total number of uploaded PDFs (e.g. "MD MONIRUZZAMAN RASEL (2 PDF)").
 */
export function buildAutoProfileLabel(profile: ProfileSettings): string {
  const pdfCount = getUploadedPdfCount(profile);
  const mainName = getMainPdfApplicantName(profile);
  const baseFallback = (profile.label || '')
    .replace(/\s*\(\d+\s*PDFs?\)\s*$/i, '')
    .trim();

  if (mainName) {
    return `${mainName} (${pdfCount} PDF)`;
  }
  if (pdfCount > 0) {
    return baseFallback ? `${baseFallback} (${pdfCount} PDF)` : `Profile (${pdfCount} PDF)`;
  }
  return baseFallback || profile.label;
}

export function syncProfileLabel(profile: ProfileSettings): ProfileSettings {
  if (profile.isDemo) return profile;
  const pdfCount = getUploadedPdfCount(profile);
  const mainName = getMainPdfApplicantName(profile);
  if (!mainName && pdfCount === 0) {
    const cleaned = (profile.label || '').replace(/\s*\(\d+\s*PDFs?\)\s*$/i, '').trim();
    return cleaned && cleaned !== profile.label ? {...profile, label: cleaned} : profile;
  }
  const nextLabel = buildAutoProfileLabel(profile);
  if (nextLabel === profile.label) return profile;
  return {...profile, label: nextLabel};
}
