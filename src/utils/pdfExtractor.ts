import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {ApplicantPdfDetails} from '../types';
import {IVAC_MISSIONS, VISA_CATEGORIES} from '../data/ivacCatalog';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PhotoBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

function cropPhotoFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  box: PhotoBox
): string | null {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;

  // Apply slight padding (~3%) so head/shoulders aren't clipped tightly
  const padY = Math.round(((box.ymax - box.ymin) / 1000) * sh * 0.04);
  const padX = Math.round(((box.xmax - box.xmin) / 1000) * sw * 0.04);

  const sx = Math.max(0, Math.round((box.xmin / 1000) * sw) - padX);
  const sy = Math.max(0, Math.round((box.ymin / 1000) * sh) - padY);
  const ex = Math.min(sw, Math.round((box.xmax / 1000) * sw) + padX);
  const ey = Math.min(sh, Math.round((box.ymax / 1000) * sh) + padY);
  const cw = ex - sx;
  const ch = ey - sy;

  if (cw < 24 || ch < 24) return null;

  const maxDim = 300;
  const ratio = Math.min(1, maxDim / Math.max(cw, ch));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(cw * ratio));
  out.height = Math.max(1, Math.round(ch * ratio));

  const ctx = out.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(sourceCanvas, sx, sy, cw, ch, 0, 0, out.width, out.height);
  return out.toDataURL('image/jpeg', 0.85);
}

async function renderPdfPageToCanvas(fileOrBlob: Blob, pageNumber = 1): Promise<HTMLCanvasElement> {
  const buffer = await fileOrBlob.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({data: buffer});
  try {
    const pdf = await loadingTask.promise;
    const targetPage = Math.min(Math.max(1, pageNumber), pdf.numPages);
    const page = await pdf.getPage(targetPage);

    // Target crisp ~1400px wide page image for accurate OCR + sharp photo crop
    const baseViewport = page.getViewport({scale: 1});
    const targetScale = Math.min(2.4, Math.max(1.2, 1400 / baseViewport.width));
    const viewport = page.getViewport({scale: targetScale});

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas rendering context unavailable.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    return canvas;
  } finally {
    await loadingTask.destroy();
  }
}

export async function extractApplicantFromPdf(
  fileOrBlob: Blob,
  fileName: string,
  slotIndex: number
): Promise<ApplicantPdfDetails> {
  const canvas = await renderPdfPageToCanvas(fileOrBlob, 1);
  const pageJpegDataUrl = canvas.toDataURL('image/jpeg', 0.86);

  const response = await fetch('/api/pdf/extract-applicant', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      imageBase64: pageJpegDataUrl,
      mimeType: 'image/jpeg',
      fileName,
    }),
  });

  const payload = (await response.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    applicant?: {
      fullName?: string;
      bgdrNo?: string;
      mobileNo?: string;
      email?: string;
      passportNo?: string;
      dateOfBirth?: string;
      missionName?: string;
      centerName?: string;
      visaCategory?: string;
      photoBox?: PhotoBox | null;
    };
  } | null;

  if (!response.ok || !payload?.ok || !payload.applicant) {
    throw new Error(payload?.error || 'Could not extract applicant details from PDF.');
  }

  const info = payload.applicant;
  const photoDataUrl = info.photoBox ? cropPhotoFromCanvas(canvas, info.photoBox) : null;

  return {
    sourceSlotIndex: slotIndex,
    sourceFileName: fileName,
    fullName: info.fullName || '',
    bgdrNo: info.bgdrNo || '',
    mobileNo: info.mobileNo || '',
    email: info.email || '',
    passportNo: info.passportNo || '',
    dateOfBirth: info.dateOfBirth || '',
    missionName: info.missionName || '',
    centerName: info.centerName || '',
    visaCategory: info.visaCategory || '',
    photoDataUrl,
    extractedAt: new Date().toISOString(),
  };
}

export interface MatchedProfileFields {
  missionId?: string;
  missionLabelEn?: string;
  missionLabelBn?: string;
  centerId?: string;
  centerLabelEn?: string;
  centerLabelBn?: string;
  visaCategory?: string;
  visaLabelEn?: string;
  visaLabelBn?: string;
}

const CENTER_SYNONYMS: {centerId: string; missionId: string; tokens: string[]}[] = [
  {centerId: 'dhaka-jfp', missionId: 'dhaka', tokens: ['jamuna', 'jfp', 'future park']},
  {centerId: 'dhaka-gulshan', missionId: 'dhaka', tokens: ['motijheel', 'gulshan', 'sub-center', 'subcenter']},
  {centerId: 'ctg-zakir', missionId: 'chattogram', tokens: ['chattogram', 'chittagong', 'zakir']},
  {centerId: 'cumilla', missionId: 'chattogram', tokens: ['cumilla', 'comilla']},
  {centerId: 'noakhali', missionId: 'chattogram', tokens: ['noakhali']},
  {centerId: 'brahmanbaria', missionId: 'chattogram', tokens: ['brahmanbaria', 'b-baria', 'bbaria']},
  {centerId: 'raj-main', missionId: 'rajshahi', tokens: ['rajshahi']},
  {centerId: 'bogura', missionId: 'rajshahi', tokens: ['bogura', 'bogra']},
  {centerId: 'rangpur', missionId: 'rajshahi', tokens: ['rangpur']},
  {centerId: 'thakurgaon', missionId: 'rajshahi', tokens: ['thakurgaon']},
  {centerId: 'kushtia', missionId: 'rajshahi', tokens: ['kushtia']},
  {centerId: 'khulna-main', missionId: 'khulna', tokens: ['khulna']},
  {centerId: 'jashore', missionId: 'khulna', tokens: ['jashore', 'jessore']},
  {centerId: 'satkhira', missionId: 'khulna', tokens: ['satkhira']},
  {centerId: 'barishal', missionId: 'khulna', tokens: ['barishal', 'barisal']},
  {centerId: 'sylhet-main', missionId: 'sylhet', tokens: ['sylhet']},
  {centerId: 'mymensingh', missionId: 'sylhet', tokens: ['mymensingh']},
];

const MISSION_SYNONYMS: {missionId: string; tokens: string[]}[] = [
  {missionId: 'dhaka', tokens: ['dhaka']},
  {missionId: 'chattogram', tokens: ['chattogram', 'chittagong', 'ctg']},
  {missionId: 'rajshahi', tokens: ['rajshahi']},
  {missionId: 'khulna', tokens: ['khulna']},
  {missionId: 'sylhet', tokens: ['sylhet']},
];

const BGDR_PREFIX_MISSIONS: Record<string, string> = {
  BGDD: 'dhaka',
  BGDC: 'chattogram',
  BGDR: 'rajshahi',
  BGDK: 'khulna',
  BGDS: 'sylhet',
};

const VISA_SYNONYMS: {id: string; tokens: string[]}[] = [
  {id: 'medical', tokens: ['medical', 'attendant']},
  {id: 'double-entry', tokens: ['double entry', 'double-entry', 'transit']},
  {id: 'tourist', tokens: ['tourist']},
  {id: 'business', tokens: ['business']},
  {id: 'student', tokens: ['student', 'study']},
  {id: 'entry', tokens: ['entry visa', 'entry']},
];

export function matchProfileFieldsFromApplicant(
  details: ApplicantPdfDetails
): MatchedProfileFields {
  const result: MatchedProfileFields = {};
  const centerLower = (details.centerName || '').toLowerCase();
  const missionLower = (details.missionName || '').toLowerCase();
  const combinedLocation = `${centerLower} ${missionLower}`.trim();

  // 1. Match specific IVAC center first (most precise)
  let matchedMissionId: string | undefined;
  let matchedCenterId: string | undefined;
  if (combinedLocation) {
    for (const item of CENTER_SYNONYMS) {
      if (item.tokens.some((tok) => centerLower.includes(tok))) {
        matchedMissionId = item.missionId;
        matchedCenterId = item.centerId;
        break;
      }
    }
    if (!matchedMissionId) {
      for (const item of MISSION_SYNONYMS) {
        if (item.tokens.some((tok) => combinedLocation.includes(tok))) {
          matchedMissionId = item.missionId;
          break;
        }
      }
    }
  }

  // 2. Fallback to BGDR/BGDD/BGDC/BGDK/BGDS webfile prefix
  if (!matchedMissionId && details.bgdrNo) {
    const prefix = details.bgdrNo.trim().toUpperCase().slice(0, 4);
    if (BGDR_PREFIX_MISSIONS[prefix]) {
      matchedMissionId = BGDR_PREFIX_MISSIONS[prefix];
    }
  }

  if (matchedMissionId) {
    const mission = IVAC_MISSIONS.find((m) => m.id === matchedMissionId);
    if (mission) {
      result.missionId = mission.id;
      result.missionLabelEn = mission.nameEn;
      result.missionLabelBn = mission.nameBn;
      const center =
        (matchedCenterId && mission.centers.find((c) => c.id === matchedCenterId)) ||
        mission.centers[0];
      if (center) {
        result.centerId = center.id;
        result.centerLabelEn = center.nameEn;
        result.centerLabelBn = center.nameBn;
      }
    }
  }

  // 3. Match visa category
  const visaLower = (details.visaCategory || '').toLowerCase();
  if (visaLower) {
    for (const item of VISA_SYNONYMS) {
      if (item.tokens.some((tok) => visaLower.includes(tok))) {
        const meta = VISA_CATEGORIES.find((v) => v.id === item.id);
        if (meta) {
          result.visaCategory = meta.id;
          result.visaLabelEn = meta.nameEn;
          result.visaLabelBn = meta.nameBn;
        }
        break;
      }
    }
  }

  return result;
}
