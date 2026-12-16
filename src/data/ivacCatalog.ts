import type {PaymentProvider, ProfileSettings, WebfileSlot} from '../types';

export interface IvacCenter {
  id: string;
  nameEn: string;
  nameBn: string;
}

export interface IvacMission {
  id: string;
  nameEn: string;
  nameBn: string;
  centers: IvacCenter[];
}

export const IVAC_MISSIONS: IvacMission[] = [
  {
    id: 'dhaka',
    nameEn: 'Dhaka',
    nameBn: 'ঢাকা',
    centers: [
      {id: 'dhaka-jfp', nameEn: 'IVAC Dhaka (Jamuna Future Park)', nameBn: 'আইভ্যাক ঢাকা (যমুনা ফিউচার পার্ক)'},
      {id: 'dhaka-gulshan', nameEn: 'IVAC Dhaka (Motijheel / Sub-center)', nameBn: 'আইভ্যাক ঢাকা (মতিঝিল / সাব-সেন্টার)'},
    ],
  },
  {
    id: 'chattogram',
    nameEn: 'Chattogram',
    nameBn: 'চট্টগ্রাম',
    centers: [
      {id: 'ctg-zakir', nameEn: 'IVAC Chattogram', nameBn: 'আইভ্যাক চট্টগ্রাম'},
      {id: 'cumilla', nameEn: 'IVAC Cumilla', nameBn: 'আইভ্যাক কুমিল্লা'},
      {id: 'noakhali', nameEn: 'IVAC Noakhali', nameBn: 'আইভ্যাক নোয়াখালী'},
      {id: 'brahmanbaria', nameEn: 'IVAC Brahmanbaria', nameBn: 'আইভ্যাক ব্রাহ্মণবাড়িয়া'},
    ],
  },
  {
    id: 'rajshahi',
    nameEn: 'Rajshahi',
    nameBn: 'রাজশাহী',
    centers: [
      {id: 'raj-main', nameEn: 'IVAC Rajshahi', nameBn: 'আইভ্যাক রাজশাহী'},
      {id: 'bogura', nameEn: 'IVAC Bogura', nameBn: 'আইভ্যাক বগুড়া'},
      {id: 'rangpur', nameEn: 'IVAC Rangpur', nameBn: 'আইভ্যাক রংপুর'},
      {id: 'thakurgaon', nameEn: 'IVAC Thakurgaon', nameBn: 'আইভ্যাক ঠাকুরগাঁও'},
      {id: 'kushtia', nameEn: 'IVAC Kushtia', nameBn: 'আইভ্যাক কুষ্টিয়া'},
    ],
  },
  {
    id: 'khulna',
    nameEn: 'Khulna',
    nameBn: 'খুলনা',
    centers: [
      {id: 'khulna-main', nameEn: 'IVAC Khulna', nameBn: 'আইভ্যাক খুলনা'},
      {id: 'jashore', nameEn: 'IVAC Jashore', nameBn: 'আইভ্যাক যশোর'},
      {id: 'satkhira', nameEn: 'IVAC Satkhira', nameBn: 'আইভ্যাক সাতক্ষীরা'},
      {id: 'barishal', nameEn: 'IVAC Barishal', nameBn: 'আইভ্যাক বরিশাল'},
    ],
  },
  {
    id: 'sylhet',
    nameEn: 'Sylhet',
    nameBn: 'সিলেট',
    centers: [
      {id: 'sylhet-main', nameEn: 'IVAC Sylhet', nameBn: 'আইভ্যাক সিলেট'},
      {id: 'mymensingh', nameEn: 'IVAC Mymensingh', nameBn: 'আইভ্যাক ময়মনসিংহ'},
    ],
  },
];

export const VISA_CATEGORIES = [
  {id: 'medical', nameEn: 'Medical Visa', nameBn: 'মেডিকেল ভিসা'},
  {id: 'medical-attendant', nameEn: 'Medical Attendant', nameBn: 'মেডিকেল অ্যাটেনডেন্ট'},
  {id: 'tourist', nameEn: 'Tourist Visa', nameBn: 'ট্যুরিস্ট ভিসা'},
  {id: 'business', nameEn: 'Business Visa', nameBn: 'বিজনেস ভিসা'},
  {id: 'student', nameEn: 'Student Visa', nameBn: 'স্টুডেন্ট ভিসা'},
  {id: 'entry', nameEn: 'Entry Visa (X)', nameBn: 'এন্ট্রি ভিসা (X)'},
  {id: 'double-entry', nameEn: 'Double Entry Visa', nameBn: 'ডাবল এন্ট্রি ভিসা'},
  {id: 'transit', nameEn: 'Transit Visa', nameBn: 'ট্রানজিট ভিসা'},
  {id: 'employment', nameEn: 'Employment Visa', nameBn: 'এমপ্লয়মেন্ট ভিসা'},
  {id: 'conference', nameEn: 'Conference Visa', nameBn: 'কনফারেন্স ভিসা'},
  {id: 'research', nameEn: 'Research Visa', nameBn: 'রিসার্চ ভিসা'},
  {id: 'journalist', nameEn: 'Journalist Visa', nameBn: 'জার্নালিস্ট ভিসা'},
  {id: 'others', nameEn: 'Others', nameBn: 'অন্যান্য'},
];

export const PAYMENT_PROVIDERS: {
  id: PaymentProvider;
  nameEn: string;
  nameBn: string;
  accent: string;
}[] = [
  {id: 'bkash', nameEn: 'bKash', nameBn: 'বিকাশ', accent: '#E2136E'},
  {id: 'nagad', nameEn: 'Nagad', nameBn: 'নগদ', accent: '#F26522'},
  {id: 'rocket', nameEn: 'Rocket', nameBn: 'রকেট', accent: '#8C3494'},
  {id: 'upay', nameEn: 'Upay', nameBn: 'উপায়', accent: '#0056A6'},
  {id: 'card', nameEn: 'Visa / MasterCard', nameBn: 'ভিসা / মাস্টারকার্ড', accent: '#0891B2'},
];

export const DEFAULT_AVAILABLE_DATES = [
  '2026-12-14',
  '2026-12-15',
  '2026-12-16',
  '2026-12-17',
  '2026-12-20',
  '2026-12-21',
  '2026-12-22',
  '2026-12-23',
  '2026-12-24',
];

export const TIME_SLOTS = ['08:30 - 09:30', '09:30 - 10:30', '10:30 - 11:30', '11:30 - 12:30'];

export function createEmptyWebfiles(maxRetries = 3): WebfileSlot[] {
  return Array.from({length: 4}, (_, index) => ({
    slotIndex: index,
    fileId: null,
    fileName: null,
    fileSize: 0,
    uploadedAt: null,
    status: 'empty',
    attempts: 0,
    maxRetries,
    lastError: null,
    simulateFailOnce: index === 1, // Demonstrates auto-retry seamlessly on slot #2 when testing
  }));
}

export function generatePairingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${result.slice(0, 3)}-${result.slice(3)}`;
}

export function createDefaultProfile(index = 1): ProfileSettings {
  return {
    id: `profile-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label: `Person ${index}`,
    applicantName: index === 1 ? 'MD Rasel Hossain' : `Applicant ${index}`,
    email: index === 1 ? 'applicant1@example.com' : '',
    phone: index === 1 ? '01700000000' : '',
    portalUserNote: '',
    missionId: 'dhaka',
    centerId: 'dhaka-jfp',
    visaCategory: 'medical',
    preferredDates: [...DEFAULT_AVAILABLE_DATES],
    retryIntervalSec: 2,
    maxAttemptsPerDate: 16,
    autoPdfRetry: true,
    maxPdfRetries: 3,
    autoSelectMission: true,
    autoFillOtp: true,
    autoJumpToPayment: true,
    paymentProvider: 'bkash',
    vaultCredentialId: null,
    androidPairingCode: generatePairingCode(),
    cookieString: '',
    cookieFormat: 'json',
    cookieUpdatedAt: null,
    webfiles: createEmptyWebfiles(3),
    createdAt: new Date().toISOString(),
  };
}
