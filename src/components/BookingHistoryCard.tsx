import {useMemo, useState} from 'react';
import {
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileSpreadsheet,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Printer,
  ReceiptText,
  Search,
  Trash2,
} from 'lucide-react';
import type {Language, PaymentSlipRecord} from '../types';
import {
  buildClientSmsSlip,
  buildClientWhatsAppSlip,
  buildClientWhatsAppUrl,
} from '../utils/slipTemplates';

export interface BookingHistoryCardProps {
  lang: Language;
  records: PaymentSlipRecord[];
  onDeleteRecord: (refId: string) => void;
  onUpdateRecord?: (refId: string, patch: Partial<PaymentSlipRecord>) => void;
  onClearAll: () => void;
  onLog?: (level: 'info' | 'success' | 'warn' | 'error', en: string, bn: string) => void;
}

function escapeHtml(raw: string | undefined | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(raw: string | undefined | null): string {
  const s = String(raw ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Prints a clean A4/thermal-ready client booking receipt using a hidden sandbox-safe iframe
 * (never uses window.open or window.alert so it works reliably inside iframes & extensions).
 */
export function printBookingReceiptIframe(record: PaymentSlipRecord, lang: Language): boolean {
  if (typeof document === 'undefined') return false;
  const confirmedDisplay = new Date(record.confirmedAt).toLocaleString(
    lang === 'bn' ? 'bn-BD' : 'en-GB'
  );

  const html = `<!DOCTYPE html>
<html lang="${lang === 'bn' ? 'bn' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <title>IVAC Booking Receipt - ${escapeHtml(record.refId)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 24px;
    }
    .receipt {
      max-width: 640px;
      margin: 0 auto;
      border: 2px solid #0f172a;
      border-radius: 10px;
      overflow: hidden;
    }
    .header {
      background: #0f172a;
      color: #ffffff;
      padding: 16px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .header h1 {
      margin: 0;
      font-size: 18px;
      letter-spacing: 0.2px;
    }
    .header p {
      margin: 3px 0 0;
      font-size: 11px;
      color: #cbd5e1;
    }
    .badge {
      background: #10b981;
      color: #022c22;
      font-weight: 800;
      font-size: 11px;
      padding: 5px 10px;
      border-radius: 6px;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .ref-strip {
      background: #f1f5f9;
      border-bottom: 1px solid #cbd5e1;
      padding: 10px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .body {
      padding: 18px 20px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    th, td {
      text-align: left;
      padding: 9px 8px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    th {
      width: 38%;
      color: #475569;
      font-weight: 600;
    }
    td {
      font-weight: 700;
      color: #0f172a;
      word-break: break-word;
    }
    .slot-box {
      margin-top: 14px;
      padding: 12px 14px;
      border: 1.5px dashed #10b981;
      background: #ecfdf5;
      border-radius: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .slot-box .label {
      font-size: 11px;
      text-transform: uppercase;
      color: #065f46;
      font-weight: 700;
    }
    .slot-box .value {
      font-size: 16px;
      font-weight: 800;
      color: #064e3b;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .footer {
      padding: 12px 20px 16px;
      border-top: 1px solid #e2e8f0;
      font-size: 11px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    @media print {
      body { padding: 0; }
      .receipt { border-width: 1.5px; }
    }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="header">
      <div>
        <h1>IVAC Appointment Payment Receipt</h1>
        <p>${lang === 'bn' ? 'স্লট ও পেমেন্ট কনফার্মেশন রিসিট · Slot Master Pro' : 'Confirmed Appointment Slip · Slot Master Pro'}</p>
      </div>
      <div class="badge">${lang === 'bn' ? 'PAID · কনফার্ম' : 'PAID CONFIRMED'}</div>
    </div>
    <div class="ref-strip">
      <span>REF: <strong>${escapeHtml(record.refId)}</strong></span>
      <span>${escapeHtml(confirmedDisplay)}</span>
    </div>
    <div class="body">
      <div class="slot-box">
        <div>
          <div class="label">${lang === 'bn' ? 'অ্যাপয়েন্টমেন্ট তারিখ' : 'Appointment Date'}</div>
          <div class="value">${escapeHtml(record.date)}</div>
        </div>
        <div style="text-align:right">
          <div class="label">${lang === 'bn' ? 'সময় স্লট' : 'Time Slot'}</div>
          <div class="value">${escapeHtml(record.timeSlot)}</div>
        </div>
      </div>
      <table style="margin-top:14px">
        <tr><th>${lang === 'bn' ? 'আবেদনকারীর নাম' : 'Applicant Name'}</th><td>${escapeHtml(record.applicantName)}</td></tr>
        ${record.bgdrNo ? `<tr><th>${lang === 'bn' ? 'BGDR / Webfile নং' : 'BGDR / Webfile No.'}</th><td>${escapeHtml(record.bgdrNo)}</td></tr>` : ''}
        ${record.passportNo ? `<tr><th>${lang === 'bn' ? 'পাসপোর্ট নম্বর' : 'Passport No.'}</th><td>${escapeHtml(record.passportNo)}</td></tr>` : ''}
        ${record.mobileNo ? `<tr><th>${lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'}</th><td>${escapeHtml(record.mobileNo)}</td></tr>` : ''}
        ${record.email ? `<tr><th>${lang === 'bn' ? 'ইমেইল' : 'Email'}</th><td>${escapeHtml(record.email)}</td></tr>` : ''}
        <tr><th>${lang === 'bn' ? 'মিশন ও সেন্টার' : 'Mission & IVAC Center'}</th><td>${escapeHtml(record.missionName)} — ${escapeHtml(record.centerName)}</td></tr>
        <tr><th>${lang === 'bn' ? 'ভিসা ক্যাটাগরি' : 'Visa Category'}</th><td>${escapeHtml(record.visaCategory)}</td></tr>
        <tr><th>${lang === 'bn' ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}</th><td>${escapeHtml(record.paymentProvider.toUpperCase())}</td></tr>
      </table>
    </div>
    <div class="footer">
      <span>${lang === 'bn' ? 'লোকাল রেকর্ড থেকে প্রিন্টকৃত' : 'Printed from Local Booking Ledger'}</span>
      <span>Ref: ${escapeHtml(record.refId)}</span>
    </div>
  </div>
</body>
</html>`;

  try {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    document.body.appendChild(iframe);

    const cleanup = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1000);
    };

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      cleanup();
      return false;
    }

    doc.open();
    doc.write(html);
    doc.close();

    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // Ignore browser print cancellation
      } finally {
        cleanup();
      }
    }, 120);

    return true;
  } catch {
    return false;
  }
}

/**
 * Prints a compact one-page A4 landscape Daily Booking Manifest table of confirmed appointments
 * using a hidden sandbox-safe iframe (no window.open / window.alert).
 */
export function printDailyManifestIframe(
  list: PaymentSlipRecord[],
  lang: Language,
  scopeLabel: string
): boolean {
  if (typeof document === 'undefined' || list.length === 0) return false;
  const generatedAt = new Date().toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB');
  let sumFee = 0;
  let sumPaid = 0;

  const rowsHtml = list
    .map((r, i) => {
      const fee = Math.max(0, Number(r.serviceFeeBdt) || 0);
      const paid = Math.max(0, Number(r.paidAmountBdt) || 0);
      const due = Math.max(0, fee - paid);
      sumFee += fee;
      sumPaid += paid;
      return `<tr>
        <td class="num">${i + 1}</td>
        <td><strong>${escapeHtml(r.applicantName)}</strong></td>
        <td class="mono">${escapeHtml(r.bgdrNo || '—')}</td>
        <td class="mono">${escapeHtml(r.passportNo || '—')}</td>
        <td>${escapeHtml(r.centerName)}</td>
        <td class="mono">${escapeHtml(r.date)}<br/><span class="muted">${escapeHtml(r.timeSlot)}</span></td>
        <td class="mono">${escapeHtml(r.refId)}</td>
        <td>${escapeHtml(r.paymentProvider.toUpperCase())}</td>
        <td>${escapeHtml(r.operatorName || '—')}</td>
        <td class="num">${fee.toLocaleString()}</td>
        <td class="num">${paid.toLocaleString()}</td>
        <td class="num ${due > 0 ? 'due' : ''}">${due.toLocaleString()}</td>
      </tr>`;
    })
    .join('');

  const sumDue = Math.max(0, sumFee - sumPaid);

  const html = `<!DOCTYPE html>
<html lang="${lang === 'bn' ? 'bn' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <title>Daily Booking Manifest - ${escapeHtml(scopeLabel)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #fff;
      margin: 0;
      padding: 0;
      font-size: 11px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
    .header h1 { margin: 0; font-size: 17px; }
    .header p { margin: 2px 0 0; font-size: 11px; color: #475569; }
    .meta { text-align: right; font-size: 11px; color: #334155; }
    table { width: 100%; border-collapse: collapse; }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 5px 6px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #0f172a;
      color: #ffffff;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.2px;
      white-space: nowrap;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; }
    .muted { color: #64748b; font-size: 9.5px; }
    .num { text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap; }
    .due { color: #b45309; font-weight: 700; }
    tfoot td {
      background: #ecfdf5 !important;
      color: #064e3b;
      font-weight: 800;
      border-top: 2px solid #059669;
    }
    .sign-row {
      margin-top: 18px;
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      color: #475569;
    }
    .sign-box { border-top: 1px solid #94a3b8; padding-top: 4px; width: 180px; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${lang === 'bn' ? 'দৈনিক কনফার্মড বুকিং ম্যানিফেস্ট' : 'Daily Confirmed Booking Manifest'}</h1>
      <p>Slot Master Pro · ${escapeHtml(scopeLabel)}</p>
    </div>
    <div class="meta">
      <div><strong>${lang === 'bn' ? 'মোট স্লট:' : 'Total Slots:'}</strong> ${list.length}</div>
      <div>${lang === 'bn' ? 'প্রিন্ট সময়:' : 'Printed:'} ${escapeHtml(generatedAt)}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>${lang === 'bn' ? 'আবেদনকারী' : 'Applicant'}</th>
        <th>BGDR</th>
        <th>${lang === 'bn' ? 'পাসপোর্ট' : 'Passport'}</th>
        <th>${lang === 'bn' ? 'সেন্টার' : 'Center'}</th>
        <th>${lang === 'bn' ? 'তারিখ ও স্লট' : 'Date / Slot'}</th>
        <th>${lang === 'bn' ? 'রেফ আইডি' : 'Ref ID'}</th>
        <th>${lang === 'bn' ? 'পেমেন্ট' : 'Pay'}</th>
        <th>${lang === 'bn' ? 'অপারেটর' : 'Operator'}</th>
        <th class="num">${lang === 'bn' ? 'ফি (৳)' : 'Fee (৳)'}</th>
        <th class="num">${lang === 'bn' ? 'আদায় (৳)' : 'Paid (৳)'}</th>
        <th class="num">${lang === 'bn' ? 'বাকি (৳)' : 'Due (৳)'}</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="9">${lang === 'bn' ? `সর্বমোট (${list.length}টি কনফার্ম বুকিং)` : `TOTAL (${list.length} confirmed booking${list.length === 1 ? '' : 's'})`}</td>
        <td class="num">${sumFee.toLocaleString()}</td>
        <td class="num">${sumPaid.toLocaleString()}</td>
        <td class="num">${sumDue.toLocaleString()}</td>
      </tr>
    </tfoot>
  </table>
  <div class="sign-row">
    <div class="sign-box">${lang === 'bn' ? 'অপারেটর স্বাক্ষর' : 'Operator Signature'}</div>
    <div class="sign-box">${lang === 'bn' ? 'এজেন্সি সুপারভাইজার' : 'Agency Supervisor'}</div>
  </div>
</body>
</html>`;

  try {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    document.body.appendChild(iframe);

    const cleanup = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1200);
    };

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      cleanup();
      return false;
    }

    doc.open();
    doc.write(html);
    doc.close();

    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // Ignore browser print cancellation
      } finally {
        cleanup();
      }
    }, 150);

    return true;
  } catch {
    return false;
  }
}

export function BookingHistoryCard({
  lang,
  records,
  onDeleteRecord,
  onUpdateRecord,
  onClearAll,
  onLog,
}: BookingHistoryCardProps) {
  const [expanded, setExpanded] = useState(records.length > 0);
  const [query, setQuery] = useState('');
  const [dateRange, setDateRange] = useState<'all' | 'today' | '7d' | 'month'>('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [copiedWaRef, setCopiedWaRef] = useState<string | null>(null);
  const [copiedSmsRef, setCopiedSmsRef] = useState<string | null>(null);
  const [editingBillingRef, setEditingBillingRef] = useState<string | null>(null);
  const [draftFee, setDraftFee] = useState<string>('');
  const [draftPaid, setDraftPaid] = useState<string>('');
  const [draftNote, setDraftNote] = useState<string>('');
  const [draftOperator, setDraftOperator] = useState<string>('');

  const todayCount = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    return records.filter((r) => {
      const dt = new Date(r.confirmedAt);
      return dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d;
    }).length;
  }, [records]);

  const filtered = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      const ts = Date.parse(r.confirmedAt);
      if (!Number.isNaN(ts)) {
        if (dateRange === 'today' && ts < startOfToday) return false;
        if (dateRange === '7d' && ts < sevenDaysAgo) return false;
        if (dateRange === 'month' && ts < startOfMonth) return false;
      }
      if (!q) return true;
      return (
        r.applicantName.toLowerCase().includes(q) ||
        r.refId.toLowerCase().includes(q) ||
        (r.bgdrNo || '').toLowerCase().includes(q) ||
        (r.passportNo || '').toLowerCase().includes(q) ||
        (r.mobileNo || '').toLowerCase().includes(q) ||
        (r.operatorName || '').toLowerCase().includes(q) ||
        r.missionName.toLowerCase().includes(q) ||
        r.centerName.toLowerCase().includes(q) ||
        r.date.toLowerCase().includes(q)
      );
    });
  }, [query, records, dateRange]);

  const billingTotals = useMemo(() => {
    const list = filtered.length > 0 || query.trim() || dateRange !== 'all' ? filtered : records;
    let totalFee = 0;
    let totalPaid = 0;
    for (const r of list) {
      const fee = Math.max(0, Number(r.serviceFeeBdt) || 0);
      const paid = Math.max(0, Number(r.paidAmountBdt) || 0);
      totalFee += fee;
      totalPaid += paid;
    }
    return {
      totalFee,
      totalPaid,
      totalDue: Math.max(0, totalFee - totalPaid),
    };
  }, [filtered, records, query, dateRange]);

  const handleCopyWhatsAppReceipt = async (rec: PaymentSlipRecord) => {
    try {
      await navigator.clipboard.writeText(buildClientWhatsAppSlip(rec, lang));
      setCopiedWaRef(rec.refId);
      window.setTimeout(
        () => setCopiedWaRef((prev) => (prev === rec.refId ? null : prev)),
        1800
      );
      onLog?.(
        'success',
        `Copied WhatsApp receipt message for ${rec.applicantName}.`,
        `${rec.applicantName}-এর হোয়াটসঅ্যাপ রিসিট মেসেজ কপি হয়েছে।`
      );
    } catch {
      // Ignore clipboard denial
    }
  };

  const handleCopySmsReceipt = async (rec: PaymentSlipRecord) => {
    try {
      await navigator.clipboard.writeText(buildClientSmsSlip(rec, lang));
      setCopiedSmsRef(rec.refId);
      window.setTimeout(
        () => setCopiedSmsRef((prev) => (prev === rec.refId ? null : prev)),
        1800
      );
      onLog?.(
        'success',
        `Copied SMS confirmation template for ${rec.applicantName}.`,
        `${rec.applicantName}-এর SMS কনফার্মেশন মেসেজ কপি হয়েছে।`
      );
    } catch {
      // Ignore clipboard denial
    }
  };

  const handlePrint = (rec: PaymentSlipRecord) => {
    const ok = printBookingReceiptIframe(rec, lang);
    if (ok) {
      onLog?.(
        'success',
        `Opened print receipt dialog for ${rec.applicantName} (${rec.refId}).`,
        `${rec.applicantName} (${rec.refId})-এর প্রিন্ট রিসিট খোলা হয়েছে।`
      );
    } else {
      onLog?.(
        'warn',
        'Could not launch print preview in this browser.',
        'এই ব্রাউজারে প্রিন্ট প্রিভিউ খোলা যায়নি।'
      );
    }
  };

  const handlePrintManifest = () => {
    const exportList = filtered.length > 0 ? filtered : records;
    if (exportList.length === 0) return;
    const scopeLabel =
      dateRange === 'today'
        ? lang === 'en'
          ? `Today (${new Date().toISOString().slice(0, 10)})`
          : `আজ (${new Date().toISOString().slice(0, 10)})`
        : dateRange === '7d'
        ? lang === 'en'
          ? 'Last 7 Days'
          : 'গত ৭ দিন'
        : dateRange === 'month'
        ? lang === 'en'
          ? 'This Month'
          : 'এই মাস'
        : lang === 'en'
        ? 'All Records'
        : 'সব রেকর্ড';
    const ok = printDailyManifestIframe(exportList, lang, scopeLabel);
    if (ok) {
      onLog?.(
        'success',
        `Opened one-page printable manifest for ${exportList.length} booking(s).`,
        `${exportList.length}টি বুকিংয়ের ১-পেজ প্রিন্ট ম্যানিফেস্ট খোলা হয়েছে।`
      );
    } else {
      onLog?.(
        'warn',
        'Could not launch manifest print preview.',
        'ম্যানিফেস্ট প্রিন্ট প্রিভিউ খোলা যায়নি।'
      );
    }
  };

  const handleExportCsv = () => {
    const exportList = filtered.length > 0 ? filtered : records;
    if (exportList.length === 0) return;
    const headers = [
      'Ref ID',
      'Confirmed At',
      'Applicant Name',
      'BGDR No',
      'Passport No',
      'Mobile',
      'Email',
      'Mission',
      'Center',
      'Visa Category',
      'Appointment Date',
      'Time Slot',
      'Payment Provider',
      'Operator',
      'Service Fee (BDT)',
      'Paid (BDT)',
      'Due (BDT)',
      'Billing Note',
    ];
    const rows = exportList.map((r) => {
      const fee = Math.max(0, Number(r.serviceFeeBdt) || 0);
      const paid = Math.max(0, Number(r.paidAmountBdt) || 0);
      const due = Math.max(0, fee - paid);
      return [
        r.refId,
        new Date(r.confirmedAt).toLocaleString('en-GB'),
        r.applicantName,
        r.bgdrNo || '',
        r.passportNo || '',
        r.mobileNo || '',
        r.email || '',
        r.missionName,
        r.centerName,
        r.visaCategory,
        r.date,
        r.timeSlot,
        r.paymentProvider.toUpperCase(),
        r.operatorName || '',
        String(fee),
        String(paid),
        String(due),
        r.billingNote || '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = `\uFEFF${headers.map(escapeCsvCell).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const suffix = dateRange === 'all' ? 'all' : dateRange;
    a.download = `ivac-bookings-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onLog?.(
      'success',
      `Exported ${exportList.length} confirmed booking(s) to CSV (${suffix}).`,
      `${exportList.length}টি কনফার্ম বুকিং CSV রিপোর্টে ডাউনলোড হয়েছে।`
    );
  };

  const handleExportExcel = () => {
    const exportList = filtered.length > 0 ? filtered : records;
    if (exportList.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 10);
    const suffix = dateRange === 'all' ? 'all' : dateRange;
    let sumFee = 0;
    let sumPaid = 0;
    const rowsHtml = exportList
      .map((r, i) => {
        const fee = Math.max(0, Number(r.serviceFeeBdt) || 0);
        const paid = Math.max(0, Number(r.paidAmountBdt) || 0);
        const due = Math.max(0, fee - paid);
        sumFee += fee;
        sumPaid += paid;
        return `<tr>
          <td>${i + 1}</td>
          <td>${escapeHtml(r.refId)}</td>
          <td>${escapeHtml(new Date(r.confirmedAt).toLocaleString('en-GB'))}</td>
          <td>${escapeHtml(r.applicantName)}</td>
          <td>${escapeHtml(r.bgdrNo || '')}</td>
          <td>${escapeHtml(r.passportNo || '')}</td>
          <td style="mso-number-format:'\\@'">${escapeHtml(r.mobileNo || '')}</td>
          <td>${escapeHtml(r.email || '')}</td>
          <td>${escapeHtml(r.missionName)}</td>
          <td>${escapeHtml(r.centerName)}</td>
          <td>${escapeHtml(r.visaCategory)}</td>
          <td>${escapeHtml(r.date)}</td>
          <td>${escapeHtml(r.timeSlot)}</td>
          <td>${escapeHtml(r.paymentProvider.toUpperCase())}</td>
          <td>${escapeHtml(r.operatorName || '')}</td>
          <td>${fee}</td>
          <td>${paid}</td>
          <td>${due}</td>
          <td>${escapeHtml(r.billingNote || '')}</td>
        </tr>`;
      })
      .join('');
    const sumDue = Math.max(0, sumFee - sumPaid);

    const excelHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8" /><style>
table { border-collapse: collapse; font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
th { background: #0f172a; color: #ffffff; font-weight: bold; padding: 6px 10px; border: 1px solid #334155; text-align: left; }
td { padding: 5px 10px; border: 1px solid #cbd5e1; }
tr:nth-child(even) td { background: #f8fafc; }
.summary td { background: #ecfdf5; font-weight: bold; color: #065f46; }
</style></head>
<body>
  <table>
    <thead>
      <tr>
        <th>#</th><th>Ref ID</th><th>Confirmed At</th><th>Applicant Name</th><th>BGDR No</th><th>Passport No</th><th>Mobile</th><th>Email</th><th>Mission</th><th>Center</th><th>Visa Category</th><th>Appointment Date</th><th>Time Slot</th><th>Payment</th><th>Operator</th><th>Fee (BDT)</th><th>Paid (BDT)</th><th>Due (BDT)</th><th>Note</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      <tr class="summary">
        <td colspan="15">Total Confirmed Slots (${escapeHtml(suffix.toUpperCase())} · ${escapeHtml(stamp)}): ${exportList.length}</td>
        <td>${sumFee}</td>
        <td>${sumPaid}</td>
        <td>${sumDue}</td>
        <td></td>
      </tr>
    </tbody>
  </table>
</body></html>`;

    const blob = new Blob(['\uFEFF', excelHtml], {type: 'application/vnd.ms-excel;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ivac-daily-report-${suffix}-${stamp}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onLog?.(
      'success',
      `Exported ${exportList.length} booking(s) to Excel (.xls) report.`,
      `${exportList.length}টি কনফার্ম বুকিং Excel (.xls) রিপোর্টে ডাউনলোড হয়েছে।`
    );
  };

  return (
    <section className="rounded-xl border border-emerald-500/30 bg-white dark:bg-[#0D1624] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/50 dark:bg-emerald-950/15">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-2 text-left cursor-pointer min-w-0"
        >
          <ReceiptText className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {lang === 'en'
                  ? 'Local Booking History & Daily Excel/CSV Report'
                  : 'বুকিং হিস্ট্রি, রিসিট ও দৈনিক CSV/Excel রিপোর্ট'}
              </h3>
              <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                {records.length}
              </span>
              {todayCount > 0 && (
                <span className="rounded border border-cyan-500/40 bg-cyan-500/12 px-1.5 py-0.5 text-[10px] font-mono font-bold tabular-nums text-cyan-700 dark:text-cyan-300">
                  {lang === 'en' ? `Today: ${todayCount}` : `আজ: ${todayCount}`}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'en'
                ? 'Saved locally on this PC · Filter by Today/Week/Month, export Excel/CSV, or print client receipt'
                : 'এই পিসিতে সংরক্ষিত · আজকের/সাপ্তাহিক/মাসিক ফিল্টার, Excel/CSV রিপোর্ট ও ১ ক্লিকে রিসিট প্রিন্ট'}
            </p>
          </div>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-slate-400 shrink-0 ml-1" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400 shrink-0 ml-1" />
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {records.length > 0 && (
            <>
              <button
                type="button"
                onClick={handlePrintManifest}
                title={
                  lang === 'en'
                    ? 'Print one-page daily booking manifest (A4 Landscape)'
                    : '১-পেজ দৈনিক কনফার্মড বুকিং ম্যানিফেস্ট প্রিন্ট করুন (A4 Landscape)'
                }
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/45 bg-cyan-500/12 hover:bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-bold text-cyan-800 dark:text-cyan-300 cursor-pointer whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Manifest' : 'ম্যানিফেস্ট'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Excel (.xls)' : 'এক্সেল (.xls)'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0A1320] hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-emerald-500" />
                <span>CSV</span>
              </button>
              {!confirmClearAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Clear' : 'সব মুছুন'}</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClearAll(false);
                      onClearAll();
                    }}
                    className="rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'en' ? 'Confirm Clear' : 'নিশ্চিত মুছুন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    {lang === 'en' ? 'Cancel' : 'বাতিল'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {expanded && (
        <div className="p-4 space-y-3">
          {records.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? 'Search by applicant name, BGDR, passport, mobile, ref ID, or date...'
                      : 'আবেদনকারীর নাম, BGDR, পাসপোর্ট, মোবাইল, রেফারেন্স বা তারিখ দিয়ে খুঁজুন...'
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-0.5">
                {(
                  [
                    {id: 'all' as const, en: 'All', bn: 'সব'},
                    {id: 'today' as const, en: 'Today', bn: 'আজ'},
                    {id: '7d' as const, en: '7 Days', bn: '৭ দিন'},
                    {id: 'month' as const, en: 'Month', bn: 'এই মাস'},
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDateRange(p.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      dateRange === p.id
                        ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {lang === 'en' ? p.en : p.bn}
                  </button>
                ))}
              </div>
            </div>
          )}

          {records.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070E17] px-3 py-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {lang === 'en' ? 'Agency Client Billing Summary:' : 'এজেন্সি ক্লায়েন্ট বিলিং হিসাব:'}
              </span>
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span className="text-slate-700 dark:text-slate-200">
                  {lang === 'en' ? 'Fee:' : 'মোট ফি:'}{' '}
                  <strong>৳{billingTotals.totalFee.toLocaleString()}</strong>
                </span>
                <span className="text-emerald-700 dark:text-emerald-400">
                  {lang === 'en' ? 'Paid:' : 'জমা:'}{' '}
                  <strong>৳{billingTotals.totalPaid.toLocaleString()}</strong>
                </span>
                <span
                  className={
                    billingTotals.totalDue > 0
                      ? 'text-amber-700 dark:text-amber-300 font-bold'
                      : 'text-slate-500 dark:text-slate-400'
                  }
                >
                  {lang === 'en' ? 'Due:' : 'বাকি:'}{' '}
                  <strong>৳{billingTotals.totalDue.toLocaleString()}</strong>
                </span>
              </div>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 py-6 px-4 text-center">
              <CalendarCheck2 className="h-6 w-6 text-slate-400 mx-auto mb-1.5" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {records.length === 0
                  ? lang === 'en'
                    ? 'No confirmed bookings recorded yet. Every confirmed payment slip automatically appears here for 1-click receipt printing.'
                    : 'এখনো কোনো কনফার্ম বুকিং রেকর্ড নেই। প্রতিটি কনফার্ম হওয়া পেমেন্ট স্লিপ এখানে স্বয়ংক্রিয়ভাবে জমা হবে এবং ১ ক্লিকে প্রিন্ট করা যাবে।'
                  : lang === 'en'
                  ? 'No booking matched your search query.'
                  : 'আপনার সার্চের সাথে কোনো বুকিং মেলেনি।'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-0.5">
              {filtered.map((rec) => {
                const fee = Math.max(0, Number(rec.serviceFeeBdt) || 0);
                const paid = Math.max(0, Number(rec.paidAmountBdt) || 0);
                const due = Math.max(0, fee - paid);
                const isEditingBill = editingBillingRef === rec.refId;
                return (
                  <div
                    key={rec.refId}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#08101C] p-3 flex flex-col justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {rec.applicantName}
                          </div>
                          <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 font-semibold">
                            {rec.date} · {rec.timeSlot}
                          </div>
                        </div>
                        <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                          {rec.paymentProvider.toUpperCase()}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                        <span>Ref: {rec.refId}</span>
                        {rec.bgdrNo && <span>BGDR: {rec.bgdrNo}</span>}
                        {rec.passportNo && <span>PP: {rec.passportNo}</span>}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {rec.missionName} · {rec.centerName} ({rec.visaCategory})
                        {rec.operatorName ? (
                          <span className="ml-1.5 font-semibold text-sky-700 dark:text-sky-400">
                            · {lang === 'en' ? 'Operator:' : 'অপারেটর:'} {rec.operatorName}
                          </span>
                        ) : null}
                      </div>

                      {/* Client Billing Row (Fee / Paid / Due / Operator) */}
                      {isEditingBill && onUpdateRecord ? (
                        <div className="pt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <input
                            type="number"
                            min={0}
                            value={draftFee}
                            onChange={(e) => setDraftFee(e.target.value)}
                            placeholder={lang === 'en' ? 'Fee ৳' : 'ফি ৳'}
                            className="w-20 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 font-mono text-xs"
                          />
                          <input
                            type="number"
                            min={0}
                            value={draftPaid}
                            onChange={(e) => setDraftPaid(e.target.value)}
                            placeholder={lang === 'en' ? 'Paid ৳' : 'জমা ৳'}
                            className="w-20 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 font-mono text-xs"
                          />
                          <input
                            type="text"
                            value={draftOperator}
                            onChange={(e) => setDraftOperator(e.target.value)}
                            placeholder={lang === 'en' ? 'Operator' : 'অপারেটর'}
                            className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={draftNote}
                            onChange={(e) => setDraftNote(e.target.value)}
                            placeholder={lang === 'en' ? 'Note' : 'নোট'}
                            className="flex-1 min-w-[90px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateRecord(rec.refId, {
                                serviceFeeBdt: Math.max(0, Number(draftFee) || 0),
                                paidAmountBdt: Math.max(0, Number(draftPaid) || 0),
                                operatorName: draftOperator.trim() || undefined,
                                billingNote: draftNote.trim(),
                              });
                              setEditingBillingRef(null);
                            }}
                            className="rounded bg-emerald-600 hover:bg-emerald-500 px-2 py-1 font-bold text-white cursor-pointer"
                          >
                            {lang === 'en' ? 'Save' : 'সেভ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingBillingRef(null)}
                            className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-slate-500 cursor-pointer"
                          >
                            {lang === 'en' ? 'Cancel' : 'বাতিল'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono tabular-nums">
                          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                            <span>
                              {lang === 'en' ? 'Fee' : 'ফি'}: ৳{fee}
                            </span>
                            <span>·</span>
                            <span className="text-emerald-700 dark:text-emerald-400">
                              {lang === 'en' ? 'Paid' : 'জমা'}: ৳{paid}
                            </span>
                            <span>·</span>
                            <span
                              className={
                                due > 0
                                  ? 'text-amber-700 dark:text-amber-300 font-bold'
                                  : 'text-slate-500'
                              }
                            >
                              {lang === 'en' ? 'Due' : 'বাকি'}: ৳{due}
                            </span>
                          </div>
                          {onUpdateRecord && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBillingRef(rec.refId);
                                setDraftFee(String(fee || ''));
                                setDraftPaid(String(paid || ''));
                                setDraftOperator(rec.operatorName || '');
                                setDraftNote(rec.billingNote || '');
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-sans font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                              <span>{lang === 'en' ? 'Edit Fee' : 'হিসাব লিখুন'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {new Date(rec.confirmedAt).toLocaleString(
                          lang === 'bn' ? 'bn-BD' : 'en-GB'
                        )}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={buildClientWhatsAppUrl(rec, lang)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={
                            lang === 'en'
                              ? 'Send confirmed receipt on WhatsApp'
                              : 'হোয়াটসঅ্যাপে কনফার্ম রিসিট পাঠান'
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/20 px-2 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap"
                        >
                          <MessageCircle className="h-3 w-3 shrink-0" />
                          <span>WA</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleCopyWhatsAppReceipt(rec)}
                          title={
                            lang === 'en'
                              ? 'Copy WhatsApp receipt text'
                              : 'হোয়াটসঅ্যাপ রিসিট কপি করুন'
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-1.5 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          {copiedWaRef === rec.refId ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedWaRef === rec.refId ? (lang === 'en' ? 'Copied' : 'কপি') : 'WA'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopySmsReceipt(rec)}
                          title={
                            lang === 'en'
                              ? 'Copy concise SMS template'
                              : 'সংক্ষিপ্ত SMS টেমপ্লেট কপি করুন'
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-1.5 py-1 text-[10px] font-semibold text-sky-700 dark:text-sky-300 cursor-pointer whitespace-nowrap"
                        >
                          {copiedSmsRef === rec.refId ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <MessageSquareText className="h-3 w-3" />
                          )}
                          <span>{copiedSmsRef === rec.refId ? (lang === 'en' ? 'Copied' : 'কপি') : 'SMS'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrint(rec)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-2 py-1 text-[11px] font-bold text-white dark:text-slate-950 cursor-pointer whitespace-nowrap"
                        >
                          <Printer className="h-3 w-3 shrink-0" />
                          <span>{lang === 'en' ? 'Print' : 'প্রিন্ট'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(rec.refId)}
                          className="p-1 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          title={lang === 'en' ? 'Remove record' : 'রেকর্ড মুছুন'}
                          aria-label={`Delete booking ${rec.refId}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
