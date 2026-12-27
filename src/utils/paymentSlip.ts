import type {Language, PaymentSlipRecord, ProfileSettings} from '../types';

const PROVIDER_DISPLAY: Record<string, string> = {
  bkash: 'bKash (Online)',
  nagad: 'Nagad (Online)',
  rocket: 'Rocket (DBBL)',
  upay: 'Upay (Online)',
  card: 'Visa / MasterCard',
};

export function buildPaymentSlipText(
  profile: ProfileSettings,
  slip: PaymentSlipRecord,
  lang: Language
): string {
  const confirmedLabel = new Date(slip.confirmedAt).toLocaleString(
    lang === 'bn' ? 'bn-BD' : 'en-GB'
  );
  const providerLabel = PROVIDER_DISPLAY[slip.paymentProvider] || slip.paymentProvider.toUpperCase();
  const lines = [
    'INDIAN VISA APPLICATION CENTER (IVAC), BANGLADESH',
    'ONLINE VISA FEE PAYMENT CONFIRMATION & APPOINTMENT SLIP',
    '--------------------------------------------------',
    `Payment Status: PAID / CONFIRMED`,
    `Transaction / Ref ID: ${slip.refId}`,
    `Webfile No (BGDR): ${slip.bgdrNo || 'N/A'}`,
    `Applicant Name: ${slip.applicantName || profile.applicantName || profile.label}`,
    slip.passportNo ? `Passport No: ${slip.passportNo}` : '',
    slip.mobileNo ? `Mobile No: ${slip.mobileNo}` : '',
    slip.email ? `Email: ${slip.email}` : '',
    `Indian Mission: ${slip.missionName}`,
    `IVAC Center: ${slip.centerName}`,
    `Visa Category: ${slip.visaCategory}`,
    `Appointment Date: ${slip.date}`,
    `Appointment Time Slot: ${slip.timeSlot}`,
    `Payment Gateway: ${providerLabel}`,
    `Visa Processing Fee: BDT 800.00 + Charge BDT 24.00 = Total BDT 824.00`,
    `Payment Date & Time: ${confirmedLabel}`,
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

function drawTextFit(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
) {
  let out = text;
  if (ctx.measureText(out).width <= maxWidth) {
    ctx.fillText(out, x, y);
    return;
  }
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  ctx.fillText(`${out}…`, x, y);
}

function drawBarcode(
  ctx: CanvasRenderingContext2D,
  code: string,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const clean = (code || 'BGDR00000000').toUpperCase();
  const bits: number[] = [1, 0, 1, 1, 0, 1]; // start guard

  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    // Deterministic 9-module pattern per character
    bits.push(1, (ch >> 0) & 1, 0, (ch >> 1) & 1, 1, (ch >> 2) & 1, (ch >> 3) & 1, 0, (ch >> 4) & 1);
  }
  bits.push(1, 0, 1, 1, 0, 1, 1); // stop guard

  const barW = width / bits.length;
  ctx.fillStyle = '#0F172A';
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === 1) {
      ctx.fillRect(x + i * barW, y, Math.max(1.2, barW * 0.92), height);
    }
  }
}

function drawPaidStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dateStr: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.16);

  // Outer dashed/solid seal rectangle
  drawRoundedRect(ctx, -92, -38, 184, 76, 10);
  ctx.fillStyle = 'rgba(22, 163, 74, 0.06)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#15803D';
  ctx.stroke();

  drawRoundedRect(ctx, -85, -31, 170, 62, 7);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#16A34A';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#15803D';
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.fillText('PAID & VERIFIED', 0, -4);

  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#166534';
  ctx.fillText(`IVAC ONLINE · ${dateStr}`, 0, 17);

  ctx.restore();
  ctx.textAlign = 'left';
}

export async function renderPaymentSlipBlob(
  profile: ProfileSettings,
  slip: PaymentSlipRecord
): Promise<Blob> {
  const width = 900;
  const height = 1220;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const pad = 42;
  const innerW = width - pad * 2;
  const confirmedDate = new Date(slip.confirmedAt);
  const formattedDateTime = confirmedDate.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  const shortStampDate = confirmedDate.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const webfileNo =
    slip.bgdrNo ||
    profile.extractedApplicant?.bgdrNo ||
    `BGDR${slip.refId.replace(/[^A-Z0-9]/gi, '').slice(-8).toUpperCase()}`;
  const applicantName =
    slip.applicantName ||
    profile.extractedApplicant?.fullName ||
    profile.applicantName ||
    profile.label;
  const passportNo = slip.passportNo || profile.extractedApplicant?.passportNo || '—';
  const dob = profile.extractedApplicant?.dateOfBirth || profile.dateOfBirth || '—';
  const mobileNo = slip.mobileNo || profile.extractedApplicant?.mobileNo || profile.phone || '—';
  const email = slip.email || profile.extractedApplicant?.email || profile.email || '—';
  const providerLabel = PROVIDER_DISPLAY[slip.paymentProvider] || slip.paymentProvider.toUpperCase();

  // Official White Paper Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Subtle watermark diagonally across receipt
  ctx.save();
  ctx.translate(width / 2, height / 2 + 40);
  ctx.rotate(-0.42);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.03)';
  ctx.font = 'bold 74px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IVAC BANGLADESH · PAID', 0, 0);
  ctx.restore();
  ctx.textAlign = 'left';

  // Formal outer double border
  ctx.strokeStyle = '#0B3D91';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(20, 20, width - 40, height - 40);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(27, 27, width - 54, height - 54);

  // Subtle formal top tricolor accent strip inside frame
  const stripY = 28;
  const stripW = (width - 56) / 3;
  ctx.fillStyle = '#FF9933';
  ctx.fillRect(28, stripY, stripW, 5);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(28 + stripW, stripY, stripW, 5);
  ctx.fillStyle = '#138808';
  ctx.fillRect(28 + stripW * 2, stripY, stripW, 5);

  // =========================================================================
  // HEADER BLOCK (Official IVAC Logo Seal + Center Title + Applicant Photo)
  // =========================================================================
  const headerTop = 52;

  // Left: Formal IVAC circular emblem
  const sealCx = pad + 44;
  const sealCy = headerTop + 50;
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#0B3D91';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, 36, 0, Math.PI * 2);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.fillText('IVAC', sealCx, sealCy + 2);
  ctx.font = 'bold 8.5px Inter, Arial, sans-serif';
  ctx.fillStyle = '#DBEAFE';
  ctx.fillText('BANGLADESH', sealCx, sealCy + 16);

  // Center: Official Heading
  const centerX = width / 2 - 12;
  ctx.fillStyle = '#0B2E59';
  ctx.font = 'bold 21px Inter, Arial, sans-serif';
  ctx.fillText('INDIAN VISA APPLICATION CENTER (IVAC)', centerX, headerTop + 28);

  ctx.fillStyle = '#334155';
  ctx.font = '600 13.5px Inter, Arial, sans-serif';
  ctx.fillText('BANGLADESH · MANAGED BY STATE BANK OF INDIA', centerX, headerTop + 50);

  // Title ribbon box
  const ribbonW = 470;
  const ribbonX = centerX - ribbonW / 2;
  const ribbonY = headerTop + 64;
  drawRoundedRect(ctx, ribbonX, ribbonY, ribbonW, 34, 5);
  ctx.fillStyle = '#EFF6FF';
  ctx.fill();
  ctx.strokeStyle = '#1D4ED8';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#1E3A8A';
  ctx.font = 'bold 13.5px Inter, Arial, sans-serif';
  ctx.fillText('ONLINE VISA FEE PAYMENT & APPOINTMENT SLIP', centerX, ribbonY + 22);
  ctx.textAlign = 'left';

  // Right: Applicant Photo Frame (if extracted from PDF, draw actual applicant photo)
  const photoW = 104;
  const photoH = 124;
  const photoX = width - pad - photoW;
  const photoY = headerTop - 2;
  const photoUrl =
    profile.extractedApplicant?.photoDataUrl ||
    profile.webfiles.find((w) => w.extractedApplicant?.photoDataUrl)?.extractedApplicant
      ?.photoDataUrl ||
    null;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(photoX, photoY, photoW, photoH);
  if (photoUrl) {
    const img = await loadImage(photoUrl);
    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(photoX + 2, photoY + 2, photoW - 4, photoH - 4);
      ctx.clip();
      ctx.drawImage(img, photoX + 2, photoY + 2, photoW - 4, photoH - 4);
      ctx.restore();
    }
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 10px Inter, Arial, sans-serif';
    ctx.fillText('APPLICANT', photoX + photoW / 2, photoY + photoH / 2 - 4);
    ctx.fillText('PHOTO', photoX + photoW / 2, photoY + photoH / 2 + 10);
    ctx.textAlign = 'left';
  }
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(photoX, photoY, photoW, photoH);

  // Horizontal divider under header
  const divY = 190;
  ctx.strokeStyle = '#0B3D91';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, divY);
  ctx.lineTo(width - pad, divY);
  ctx.stroke();

  // =========================================================================
  // STATUS & TRANSACTION BAR (3-column bordered official strip)
  // =========================================================================
  const statusY = 206;
  const statusH = 60;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(pad, statusY, innerW, statusH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad, statusY, innerW, statusH);

  const sCol1 = innerW * 0.28;
  const sCol2 = innerW * 0.36;
  // Vertical separators
  ctx.beginPath();
  ctx.moveTo(pad + sCol1, statusY);
  ctx.lineTo(pad + sCol1, statusY + statusH);
  ctx.moveTo(pad + sCol1 + sCol2, statusY);
  ctx.lineTo(pad + sCol1 + sCol2, statusY + statusH);
  ctx.stroke();

  // Col 1: Payment Status
  ctx.fillStyle = '#475569';
  ctx.font = '600 10.5px Inter, Arial, sans-serif';
  ctx.fillText('PAYMENT STATUS', pad + 14, statusY + 21);
  ctx.fillStyle = '#15803D';
  ctx.font = 'bold 16px Inter, Arial, sans-serif';
  ctx.fillText('PAID / CONFIRMED', pad + 14, statusY + 45);

  // Col 2: Transaction / Receipt ID
  ctx.fillStyle = '#475569';
  ctx.font = '600 10.5px Inter, Arial, sans-serif';
  ctx.fillText('TRANSACTION / RECEIPT ID', pad + sCol1 + 14, statusY + 21);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 15px monospace';
  drawTextFit(ctx, slip.refId, pad + sCol1 + 14, statusY + 45, sCol2 - 24);

  // Col 3: Payment Date & Time
  ctx.fillStyle = '#475569';
  ctx.font = '600 10.5px Inter, Arial, sans-serif';
  ctx.fillText('PAYMENT DATE & TIME', pad + sCol1 + sCol2 + 14, statusY + 21);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 13.5px monospace';
  drawTextFit(
    ctx,
    formattedDateTime,
    pad + sCol1 + sCol2 + 14,
    statusY + 45,
    innerW - sCol1 - sCol2 - 24
  );

  // =========================================================================
  // SECTION 1: APPOINTMENT SCHEDULE (Official Highlighted Box)
  // =========================================================================
  let curY = 286;
  ctx.fillStyle = '#0B3D91';
  ctx.fillRect(pad, curY, innerW, 30);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 12.5px Inter, Arial, sans-serif';
  ctx.fillText('1. APPOINTMENT DETAILS', pad + 14, curY + 20);
  curY += 30;

  const apptH = 108;
  ctx.fillStyle = '#F0F9FF';
  ctx.fillRect(pad, curY, innerW, apptH);
  ctx.strokeStyle = '#0B3D91';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(pad, curY, innerW, apptH);

  // Inner grid dividers for appointment box
  const halfW = innerW / 2;
  ctx.strokeStyle = '#BFDBFE';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad + halfW, curY);
  ctx.lineTo(pad + halfW, curY + apptH);
  ctx.moveTo(pad, curY + 54);
  ctx.lineTo(pad + innerW, curY + 54);
  ctx.stroke();

  // Row 1 Left: IVAC Center
  ctx.fillStyle = '#475569';
  ctx.font = '600 10.5px Inter, Arial, sans-serif';
  ctx.fillText('IVAC APPLICATION CENTER', pad + 14, curY + 19);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 15px Inter, Arial, sans-serif';
  drawTextFit(ctx, slip.centerName, pad + 14, curY + 42, halfW - 24);

  // Row 1 Right: Indian Mission
  ctx.fillStyle = '#475569';
  ctx.font = '600 10.5px Inter, Arial, sans-serif';
  ctx.fillText('INDIAN MISSION', pad + halfW + 14, curY + 19);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 15px Inter, Arial, sans-serif';
  drawTextFit(ctx, slip.missionName, pad + halfW + 14, curY + 42, halfW - 24);

  // Row 2 Left: Appointment Date
  ctx.fillStyle = '#475569';
  ctx.font = '600 10.5px Inter, Arial, sans-serif';
  ctx.fillText('APPOINTMENT DATE', pad + 14, curY + 73);
  ctx.fillStyle = '#0B3D91';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(slip.date, pad + 14, curY + 97);

  // Row 2 Right: Appointment Time Slot
  ctx.fillStyle = '#475569';
  ctx.font = '600 10.5px Inter, Arial, sans-serif';
  ctx.fillText('APPOINTMENT TIME SLOT', pad + halfW + 14, curY + 73);
  ctx.fillStyle = '#0B3D91';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(slip.timeSlot, pad + halfW + 14, curY + 97);

  curY += apptH + 22;

  // =========================================================================
  // SECTION 2: APPLICANT & WEBFILE INFORMATION TABLE
  // =========================================================================
  ctx.fillStyle = '#0B3D91';
  ctx.fillRect(pad, curY, innerW, 30);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 12.5px Inter, Arial, sans-serif';
  ctx.fillText('2. APPLICANT & WEBFILE INFORMATION', pad + 14, curY + 20);
  curY += 30;

  const applicantRows: [string, string, string, string][] = [
    ['WEBFILE NUMBER', webfileNo, 'VISA TYPE / CATEGORY', slip.visaCategory],
    ['APPLICANT FULL NAME', applicantName, 'PASSPORT NUMBER', passportNo],
    ['DATE OF BIRTH', dob, 'MOBILE NUMBER', mobileNo],
    ['EMAIL ADDRESS', email, 'NUMBER OF APPLICANTS', '01 (Primary Applicant)'],
  ];

  const rowH = 52;
  applicantRows.forEach(([l1, v1, l2, v2], idx) => {
    const ry = curY + idx * rowH;
    ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    ctx.fillRect(pad, ry, innerW, rowH);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad, ry, innerW, rowH);

    ctx.beginPath();
    ctx.moveTo(pad + halfW, ry);
    ctx.lineTo(pad + halfW, ry + rowH);
    ctx.stroke();

    // Left cell
    ctx.fillStyle = '#64748B';
    ctx.font = '600 10px Inter, Arial, sans-serif';
    ctx.fillText(l1, pad + 14, ry + 18);
    ctx.fillStyle = idx === 0 ? '#0B3D91' : '#0F172A';
    ctx.font = idx === 0 ? 'bold 16px monospace' : 'bold 14px Inter, Arial, sans-serif';
    drawTextFit(ctx, v1, pad + 14, ry + 39, halfW - 24);

    // Right cell
    ctx.fillStyle = '#64748B';
    ctx.font = '600 10px Inter, Arial, sans-serif';
    ctx.fillText(l2, pad + halfW + 14, ry + 18);
    ctx.fillStyle = '#0F172A';
    ctx.font = l2 === 'PASSPORT NUMBER' || l2 === 'MOBILE NUMBER' ? 'bold 14.5px monospace' : 'bold 14px Inter, Arial, sans-serif';
    drawTextFit(ctx, v2, pad + halfW + 14, ry + 39, halfW - 24);
  });

  // Crisp outer outline for applicant table
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(pad, curY, innerW, applicantRows.length * rowH);
  curY += applicantRows.length * rowH + 22;

  // =========================================================================
  // SECTION 3: PAYMENT & FEE BREAKDOWN TABLE
  // =========================================================================
  ctx.fillStyle = '#0B3D91';
  ctx.fillRect(pad, curY, innerW, 30);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 12.5px Inter, Arial, sans-serif';
  ctx.fillText('3. VISA FEE PAYMENT SUMMARY', pad + 14, curY + 20);
  curY += 30;

  const fCol1 = innerW * 0.5;
  const fCol2 = innerW * 0.28;
  const fCol3 = innerW - fCol1 - fCol2;

  // Table sub-header
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(pad, curY, innerW, 32);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad, curY, innerW, 32);

  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 11px Inter, Arial, sans-serif';
  ctx.fillText('FEE DESCRIPTION', pad + 14, curY + 20);
  ctx.fillText('PAYMENT GATEWAY', pad + fCol1 + 14, curY + 20);
  ctx.textAlign = 'right';
  ctx.fillText('AMOUNT (BDT)', pad + innerW - 14, curY + 20);
  ctx.textAlign = 'left';
  curY += 32;

  const feeRows: [string, string, string][] = [
    ['IVAC Visa Processing Fee (1 Webfile)', providerLabel, '800.00'],
    ['Online Payment Gateway / Convenience Fee', providerLabel, '24.00'],
  ];

  feeRows.forEach(([desc, gateway, amt], idx) => {
    const ry = curY + idx * 36;
    ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
    ctx.fillRect(pad, ry, innerW, 36);
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(pad, ry, innerW, 36);

    ctx.fillStyle = '#0F172A';
    ctx.font = '500 13px Inter, Arial, sans-serif';
    ctx.fillText(desc, pad + 14, ry + 23);
    ctx.fillStyle = '#334155';
    ctx.fillText(gateway, pad + fCol1 + 14, ry + 23);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 13.5px monospace';
    ctx.fillText(amt, pad + innerW - 14, ry + 23);
    ctx.textAlign = 'left';
  });
  curY += feeRows.length * 36;

  // Total Paid Row
  ctx.fillStyle = '#ECFDF5';
  ctx.fillRect(pad, curY, innerW, 42);
  ctx.strokeStyle = '#15803D';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(pad, curY, innerW, 42);

  ctx.fillStyle = '#14532D';
  ctx.font = 'bold 13.5px Inter, Arial, sans-serif';
  ctx.fillText('TOTAL PAID AMOUNT (IN BDT)', pad + 14, curY + 26);
  ctx.fillStyle = '#15803D';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('STATUS: PAID', pad + fCol1 + 14, curY + 26);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#14532D';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('BDT 824.00', pad + innerW - 14, curY + 27);
  ctx.textAlign = 'left';

  // Vertical dividers inside fee table
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad + fCol1, curY - feeRows.length * 36 - 32);
  ctx.lineTo(pad + fCol1, curY + 42);
  ctx.moveTo(pad + fCol1 + fCol2, curY - feeRows.length * 36 - 32);
  ctx.lineTo(pad + fCol1 + fCol2, curY + 42);
  ctx.stroke();

  curY += 62;

  // =========================================================================
  // BARCODE + VERIFIED PAID STAMP ROW
  // =========================================================================
  const verifyH = 114;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(pad, curY, innerW, verifyH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad, curY, innerW, verifyH);

  // Left: Scannable Webfile Barcode
  drawBarcode(ctx, webfileNo, pad + 24, curY + 18, 360, 58);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`* ${webfileNo} *`, pad + 204, curY + 96);
  ctx.textAlign = 'left';

  // Right: Official PAID Stamp
  drawPaidStamp(ctx, width - pad - 150, curY + 58, shortStampDate);

  curY += verifyH + 20;

  // =========================================================================
  // SECTION 4: IMPORTANT INSTRUCTIONS FOR APPLICANT
  // =========================================================================
  const noteH = 132;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(pad, curY, innerW, noteH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad, curY, innerW, noteH);

  ctx.fillStyle = '#0B2E59';
  ctx.font = 'bold 12px Inter, Arial, sans-serif';
  ctx.fillText('IMPORTANT INSTRUCTIONS FOR APPLICANT:', pad + 14, curY + 23);

  const instructions = [
    '1. Please bring a printed copy of this Payment Confirmation Slip along with your printed Online Visa Application Form.',
    '2. Bring your Original Passport (minimum 6 months validity), previous passport(s) if any, and supporting documents.',
    '3. Arrive at your selected IVAC Center at least 15 minutes before the scheduled Appointment Time Slot.',
    '4. Visa processing fee is non-refundable. This is a computer-generated payment slip and requires no signature.',
  ];
  ctx.fillStyle = '#334155';
  ctx.font = '11.5px Inter, Arial, sans-serif';
  instructions.forEach((line, idx) => {
    ctx.fillText(line, pad + 14, curY + 46 + idx * 21);
  });

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '11px monospace';
  ctx.fillText(
    `IVAC Bangladesh Online Payment Receipt · Webfile: ${webfileNo} · Ref: ${slip.refId}`,
    pad,
    height - 38
  );
  ctx.textAlign = 'right';
  ctx.fillText('payment.ivacbd.com', width - pad, height - 38);
  ctx.textAlign = 'left';

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode slip PNG'));
      },
      'image/png',
      0.96
    );
  });
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const match = dataUrl.match(/^data:(application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) return null;
    const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    const bin = atob(match[2].replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new Blob([bytes], {type: mime});
  } catch {
    return null;
  }
}

function getSafeWebfileSlug(profile: ProfileSettings, slip: PaymentSlipRecord): string {
  return (
    slip.bgdrNo ||
    profile.extractedApplicant?.bgdrNo ||
    slip.refId ||
    profile.id
  ).replace(/[^A-Za-z0-9_-]/g, '');
}

export async function downloadPaymentSlipPng(
  profile: ProfileSettings,
  slip: PaymentSlipRecord
): Promise<void> {
  const safeWebfile = getSafeWebfileSlug(profile, slip);
  const capturedBlob = slip.downloadedSlipDataUrl
    ? dataUrlToBlob(slip.downloadedSlipDataUrl)
    : null;

  const blob = capturedBlob || (await renderPaymentSlipBlob(profile, slip));
  const ext =
    capturedBlob?.type === 'application/pdf'
      ? 'pdf'
      : capturedBlob?.type === 'image/jpeg'
      ? 'jpg'
      : capturedBlob?.type === 'image/webp'
      ? 'webp'
      : 'png';
  const fileName =
    (capturedBlob && slip.downloadedSlipFileName?.replace(/[^A-Za-z0-9._-]/g, '_')) ||
    `IVAC-Payment-Slip-${safeWebfile || 'booking'}.${ext}`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export async function printPaymentSlip(
  profile: ProfileSettings,
  slip: PaymentSlipRecord
): Promise<boolean> {
  try {
    const capturedBlob = slip.downloadedSlipDataUrl
      ? dataUrlToBlob(slip.downloadedSlipDataUrl)
      : null;

    // If authentic server slip is a PDF, load PDF directly in hidden iframe and print
    if (capturedBlob && capturedBlob.type === 'application/pdf') {
      const pdfUrl = URL.createObjectURL(capturedBlob);
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '1px';
      iframe.style.height = '1px';
      iframe.style.opacity = '0';
      iframe.style.border = '0';
      iframe.src = pdfUrl;
      document.body.appendChild(iframe);
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          // Ignore print errors
        }
        window.setTimeout(() => {
          iframe.remove();
          URL.revokeObjectURL(pdfUrl);
        }, 60_000);
      };
      return true;
    }

    // Otherwise render high-res slip image (server-captured image or crisp official PNG slip) into a safe DOM iframe and print
    const imgBlob = capturedBlob || (await renderPaymentSlipBlob(profile, slip));
    const imgUrl = URL.createObjectURL(imgBlob);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      URL.revokeObjectURL(imgUrl);
      return false;
    }

    doc.open();
    doc.write('<!doctype html><html><head><title>IVAC Payment Slip</title><style>@page{margin:8mm;size:auto;}body{margin:0;padding:0;display:flex;justify-content:center;background:#fff;}img{max-width:100%;height:auto;display:block;}</style></head><body></body></html>');
    doc.close();

    const imgEl = doc.createElement('img');
    imgEl.alt = 'IVAC Payment Slip';
    imgEl.src = imgUrl;
    imgEl.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // Ignore print errors
      }
      window.setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(imgUrl);
      }, 60_000);
    };
    imgEl.onerror = () => {
      iframe.remove();
      URL.revokeObjectURL(imgUrl);
    };
    doc.body.appendChild(imgEl);
    return true;
  } catch {
    return false;
  }
}

export async function sharePaymentSlip(
  profile: ProfileSettings,
  slip: PaymentSlipRecord,
  lang: Language
): Promise<'shared' | 'copied' | 'failed'> {
  const text = buildPaymentSlipText(profile, slip, lang);
  const title = `IVAC Payment Slip — ${slip.applicantName || profile.label} (${slip.refId})`;
  const safeWebfile = getSafeWebfileSlug(profile, slip);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const capturedBlob = slip.downloadedSlipDataUrl
        ? dataUrlToBlob(slip.downloadedSlipDataUrl)
        : null;
      const blob = capturedBlob || (await renderPaymentSlipBlob(profile, slip));
      const ext =
        capturedBlob?.type === 'application/pdf'
          ? 'pdf'
          : capturedBlob?.type === 'image/jpeg'
          ? 'jpg'
          : 'png';
      const file = new File(
        [blob],
        (capturedBlob && slip.downloadedSlipFileName?.replace(/[^A-Za-z0-9._-]/g, '_')) ||
          `IVAC-Payment-Slip-${safeWebfile || 'booking'}.${ext}`,
        {type: blob.type || 'image/png'}
      );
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
