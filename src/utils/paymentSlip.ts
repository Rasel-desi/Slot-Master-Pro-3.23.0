import type {Language, PaymentSlipRecord, ProfileSettings} from '../types';

export function buildPaymentSlipText(
  profile: ProfileSettings,
  slip: PaymentSlipRecord,
  lang: Language
): string {
  const confirmedLabel = new Date(slip.confirmedAt).toLocaleString(
    lang === 'bn' ? 'bn-BD' : 'en-US'
  );
  const lines = [
    'Slot Master Pro 3.26.0 — Payment Confirmation Slip',
    `Status: CONFIRMED / PAID`,
    `Reference: ${slip.refId}`,
    `Profile: ${profile.label}`,
    slip.applicantName ? `Applicant: ${slip.applicantName}` : '',
    slip.bgdrNo ? `BGDR NO: ${slip.bgdrNo}` : '',
    slip.passportNo ? `Passport No: ${slip.passportNo}` : '',
    slip.mobileNo ? `Mobile: ${slip.mobileNo}` : '',
    slip.email ? `Email: ${slip.email}` : '',
    `Mission: ${slip.missionName}`,
    `Center: ${slip.centerName}`,
    `Category: ${slip.visaCategory}`,
    `Appointment Date: ${slip.date}`,
    `Time Slot: ${slip.timeSlot}`,
    `Payment Method: ${slip.paymentProvider.toUpperCase()}`,
    `Confirmed At: ${confirmedLabel}`,
  ];
  return lines.filter(Boolean).join('\n');
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderPaymentSlipBlob(
  profile: ProfileSettings,
  slip: PaymentSlipRecord
): Promise<Blob> {
  const width = 900;
  const height = 640;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Background
  ctx.fillStyle = '#070E17';
  ctx.fillRect(0, 0, width, height);

  // Outer receipt card
  drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 20);
  ctx.fillStyle = '#0D1624';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1E293B';
  ctx.stroke();

  // Top emerald accent stripe
  drawRoundedRect(ctx, 28, 28, width - 56, 98, 20);
  ctx.fillStyle = '#064E3B';
  ctx.fill();
  ctx.fillRect(28, 86, width - 56, 40);

  // Header text
  ctx.fillStyle = '#ECFDF5';
  ctx.font = 'bold 28px Inter, system-ui, sans-serif';
  ctx.fillText('Slot Master Pro 3.26.0', 60, 74);

  ctx.fillStyle = '#A7F3D0';
  ctx.font = '600 15px Inter, system-ui, sans-serif';
  ctx.fillText('APPOINTMENT & PAYMENT CONFIRMATION SLIP', 60, 102);

  // Confirmed badge
  drawRoundedRect(ctx, width - 230, 56, 170, 44, 22);
  ctx.fillStyle = '#10B981';
  ctx.fill();
  ctx.fillStyle = '#022C22';
  ctx.font = 'bold 16px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CONFIRMED · PAID', width - 145, 84);
  ctx.textAlign = 'left';

  // Reference bar
  drawRoundedRect(ctx, 60, 150, width - 120, 52, 12);
  ctx.fillStyle = '#111C2D';
  ctx.fill();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 13px monospace';
  ctx.fillText('SLIP REF:', 80, 181);
  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(slip.refId, 165, 181);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '13px monospace';
  ctx.fillText(new Date(slip.confirmedAt).toLocaleString('en-US'), width - 80, 181);
  ctx.textAlign = 'left';

  // Photo box (if available from extracted PDF)
  const photoUrl = profile.extractedApplicant?.photoDataUrl;
  let infoStartX = 60;
  if (photoUrl) {
    const img = await loadImage(photoUrl);
    if (img) {
      const px = 60;
      const py = 226;
      const pw = 128;
      const ph = 156;
      ctx.save();
      drawRoundedRect(ctx, px, py, pw, ph, 12);
      ctx.clip();
      ctx.drawImage(img, px, py, pw, ph);
      ctx.restore();
      drawRoundedRect(ctx, px, py, pw, ph, 12);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2;
      ctx.stroke();
      infoStartX = 216;
    }
  }

  // Applicant & Appointment Grid
  const colW = infoStartX === 60 ? 380 : 300;
  const rows: [string, string][] = [
    ['Profile', profile.label],
    ['Applicant Name', slip.applicantName || '—'],
    ['BGDR NO', slip.bgdrNo || '—'],
    ['Passport No', slip.passportNo || '—'],
    ['Mobile No', slip.mobileNo || '—'],
    ['Email', slip.email || '—'],
    ['Mission', slip.missionName],
    ['Center', slip.centerName],
    ['Visa Category', slip.visaCategory],
    ['Payment Method', slip.paymentProvider.toUpperCase()],
  ];

  rows.forEach(([label, value], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = infoStartX + col * (colW + 20);
    const y = 240 + row * 56;
    ctx.fillStyle = '#64748B';
    ctx.font = '600 12px Inter, system-ui, sans-serif';
    ctx.fillText(label.toUpperCase(), x, y);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 16px monospace';
    const truncated = value.length > 26 ? `${value.slice(0, 25)}…` : value;
    ctx.fillText(truncated, x, y + 22);
  });

  // Appointment Highlight Band
  drawRoundedRect(ctx, 60, 514, width - 120, 56, 12);
  ctx.fillStyle = '#0B253A';
  ctx.fill();
  ctx.strokeStyle = '#0EA5E9';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#7DD3FC';
  ctx.font = '600 13px Inter, system-ui, sans-serif';
  ctx.fillText('APPOINTMENT DATE & TIME SLOT', 82, 540);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#F0F9FF';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`${slip.date}  ·  ${slip.timeSlot}`, width - 82, 548);
  ctx.textAlign = 'left';

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '12px Inter, system-ui, sans-serif';
  ctx.fillText('Generated locally by Slot Master Pro 3.26.0 · Developer: মোঃ মনিরুজ্জামান রাসেল · 01740610375', 60, 594);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode slip PNG'));
      },
      'image/png',
      0.95
    );
  });
}

export async function downloadPaymentSlipPng(
  profile: ProfileSettings,
  slip: PaymentSlipRecord
): Promise<void> {
  const blob = await renderPaymentSlipBlob(profile, slip);
  const url = URL.createObjectURL(blob);
  const safeRef = slip.refId.replace(/[^A-Za-z0-9_-]/g, '');
  const link = document.createElement('a');
  link.href = url;
  link.download = `payment-slip-${safeRef || profile.id}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function sharePaymentSlip(
  profile: ProfileSettings,
  slip: PaymentSlipRecord,
  lang: Language
): Promise<'shared' | 'copied' | 'failed'> {
  const text = buildPaymentSlipText(profile, slip, lang);
  const title = `Payment Slip — ${profile.label} (${slip.refId})`;
  const safeRef = slip.refId.replace(/[^A-Za-z0-9_-]/g, '');

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const blob = await renderPaymentSlipBlob(profile, slip);
      const file = new File([blob], `payment-slip-${safeRef || 'booking'}.png`, {
        type: 'image/png',
      });
      if (navigator.canShare && navigator.canShare({files: [file]})) {
        await navigator.share({title, text, files: [file]});
        return 'shared';
      }
      await navigator.share({title, text});
      return 'shared';
    } catch (err) {
      // User cancelled share sheet
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
