import type {Language, PaymentSlipRecord} from '../types';

/**
 * Normalizes a Bangladesh / international phone string for safe `https://wa.me/` links.
 * Returns empty string if fewer than 10 digits exist.
 */
export function normalizeBdPhoneForWa(raw?: string | null): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length < 10) return '';
  if (digits.startsWith('880') && digits.length >= 12) return digits;
  if (digits.startsWith('0') && digits.length === 11) return `88${digits}`;
  if (digits.length === 10) return `880${digits}`;
  return digits.startsWith('88') ? digits : `88${digits}`;
}

function getBillingAmounts(rec: PaymentSlipRecord): {fee: number; paid: number; due: number} {
  const fee = Math.max(0, Number(rec.serviceFeeBdt) || 0);
  const paid = Math.max(0, Number(rec.paidAmountBdt) || 0);
  const due = Math.max(0, fee - paid);
  return {fee, paid, due};
}

/**
 * Builds a structured multi-line WhatsApp confirmation message for an agency client.
 */
export function buildClientWhatsAppSlip(rec: PaymentSlipRecord, lang: Language): string {
  const {fee, paid, due} = getBillingAmounts(rec);
  const lines =
    lang === 'bn'
      ? [
          'আসসালামু আলাইকুম,',
          'আপনার ভারতীয় ভিসা (IVAC) অ্যাপয়েন্টমেন্ট সফলভাবে কনফার্ম হয়েছে।',
          '',
          `আবেদনকারী: ${rec.applicantName}`,
          rec.bgdrNo ? `BGDR / Webfile: ${rec.bgdrNo}` : '',
          rec.passportNo ? `পাসপোর্ট: ${rec.passportNo}` : '',
          `সেন্টার: ${rec.centerName} (${rec.missionName})`,
          `ভিসা ক্যাটাগরি: ${rec.visaCategory}`,
          `তারিখ ও সময়: ${rec.date} · ${rec.timeSlot}`,
          `রেফারেন্স: ${rec.refId}`,
          fee > 0 ? `মোট ফি: ৳${fee} | জমা: ৳${paid} | বাকি: ৳${due}` : '',
          rec.billingNote ? `নোট: ${rec.billingNote}` : '',
        ]
      : [
          'Hello,',
          'Your Indian Visa (IVAC) appointment has been confirmed.',
          '',
          `Applicant: ${rec.applicantName}`,
          rec.bgdrNo ? `BGDR / Webfile: ${rec.bgdrNo}` : '',
          rec.passportNo ? `Passport: ${rec.passportNo}` : '',
          `Center: ${rec.centerName} (${rec.missionName})`,
          `Visa Category: ${rec.visaCategory}`,
          `Slot Date & Time: ${rec.date} · ${rec.timeSlot}`,
          `Ref ID: ${rec.refId}`,
          fee > 0 ? `Service Fee: ৳${fee} | Paid: ৳${paid} | Due: ৳${due}` : '',
          rec.billingNote ? `Note: ${rec.billingNote}` : '',
        ];
  return lines.filter(Boolean).join('\n');
}

/**
 * Builds a concise SMS confirmation message suitable for plain SMS gateways.
 */
export function buildClientSmsSlip(rec: PaymentSlipRecord, lang: Language): string {
  const {fee, paid, due} = getBillingAmounts(rec);
  const parts: string[] = [];
  if (lang === 'bn') {
    parts.push(`IVAC স্লট কনফার্ম: ${rec.applicantName}`);
    if (rec.bgdrNo) parts.push(`BGDR: ${rec.bgdrNo}`);
    parts.push(`${rec.centerName} | ${rec.date} ${rec.timeSlot}`);
    parts.push(`Ref: ${rec.refId}`);
    if (fee > 0) parts.push(`ফি ৳${fee}, জমা ৳${paid}, বাকি ৳${due}`);
  } else {
    parts.push(`IVAC Slot Confirmed: ${rec.applicantName}`);
    if (rec.bgdrNo) parts.push(`BGDR: ${rec.bgdrNo}`);
    parts.push(`${rec.centerName} | ${rec.date} ${rec.timeSlot}`);
    parts.push(`Ref: ${rec.refId}`);
    if (fee > 0) parts.push(`Fee BDT ${fee}, Paid ${paid}, Due ${due}`);
  }
  return parts.join(' · ');
}

/**
 * Builds a safe WhatsApp share URL (`https://wa.me/...`) without using `window.open`.
 */
export function buildClientWhatsAppUrl(rec: PaymentSlipRecord, lang: Language): string {
  const intl = normalizeBdPhoneForWa(rec.mobileNo);
  const encoded = encodeURIComponent(buildClientWhatsAppSlip(rec, lang));
  return intl ? `https://wa.me/${intl}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
