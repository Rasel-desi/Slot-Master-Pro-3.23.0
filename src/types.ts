export type Language = 'en' | 'bn';
export type ThemeMode = 'dark' | 'light';
export type ActiveTab =
  | 'subscription'
  | 'run'
  | 'profiles'
  | 'demo'
  | 'vault'
  | 'analytics'
  | 'android'
  | 'extension'
  | 'settings';

export type AutomationStatus = 'idle' | 'running' | 'paused' | 'stopped' | 'completed';

export type AutomationStage =
  | 'idle'
  | 'login'
  | 'mission'
  | 'upload'
  | 'otp'
  | 'slot'
  | 'payment'
  | 'confirmed';

export type PaymentProvider = 'bkash' | 'nagad' | 'rocket' | 'upay' | 'card';

export type ProfilePriorityTag = 'normal' | 'urgent' | 'medical' | 'family' | 'tourist';

export type LiveIvacTabStage =
  | 'signin'
  | 'otp'
  | 'notice'
  | 'landing'
  | 'pdf_upload'
  | 'form_fill'
  | 'captcha'
  | 'slot_check'
  | 'payment'
  | 'error_recovery';

export interface LiveTabStageInfo {
  tabId: number;
  profileId: string;
  profileLabel: string;
  stage: LiveIvacTabStage;
  url: string;
  hostname: string;
  hint: string;
  captchaActive?: boolean;
  errorCode?: string;
  retryCount?: number;
  updatedAt: number;
}

export interface WebfileSlot {
  slotIndex: number; // 0..3
  fileId: string | null;
  fileName: string | null;
  fileSize: number;
  fileHash?: string | null;
  uploadedAt: string | null;
  status: 'empty' | 'queued' | 'uploading' | 'failed' | 'retrying' | 'uploaded';
  attempts: number;
  maxRetries: number;
  lastError: string | null;
  simulateFailOnce?: boolean;
  extractedApplicant?: ApplicantPdfDetails | null;
}

export interface ApplicantPdfDetails {
  sourceSlotIndex: number;
  sourceFileName: string;
  fullName: string;
  bgdrNo: string;
  mobileNo: string;
  email: string;
  passportNo: string;
  dateOfBirth: string;
  missionName?: string;
  centerName?: string;
  visaCategory?: string;
  photoDataUrl: string | null;
  extractedAt: string;
}

export interface SlotDropHistoryEntry {
  id: string;
  timestamp: number; // epoch ms
  missionId: string;
  missionName: string;
  centerId: string;
  centerName: string;
  visaCategory: string;
  datesCount: number;
  sampleDate: string;
  source: 'live_tab' | 'server_probe' | 'manual';
}

export interface AndroidDeviceHeartbeat {
  pairingCode: string;
  deviceName: string;
  simPhone: string;
  batteryLevel: number | null;
  lastSeenMs: number;
  online: boolean;
}

export interface LiveSessionLogoutAlert {
  id: string;
  active: boolean;
  tabId: number;
  profileId: string;
  profileLabel: string;
  url: string;
  reason?: string;
  ts: number;
}

export type TabWatchdogReason = 'crashed' | 'discarded' | 'frozen' | 'stuck_loading' | 'manual';

export interface TabWatchdogConfig {
  enabled: boolean;
  freezeTimeoutSec: number;
  reloadCooldownSec: number;
  maxReloadsPerTab: number;
  bypassCache: boolean;
}

export interface TabWatchdogEvent {
  id: string;
  tabId: number;
  profileId: string;
  profileLabel: string;
  reason: TabWatchdogReason;
  staleSec: number;
  url: string;
  ok: boolean;
  ts: number;
}

export interface TabWatchdogState {
  enabled: boolean;
  lastScanAt: number;
  totalRecoveries: number;
  frozenDetected: number;
  crashedDetected: number;
  trackedTabCount: number;
}

export interface LivePaymentLinkAlert {
  id: string;
  active: boolean;
  tabId: number;
  profileId: string;
  profileLabel: string;
  applicantName?: string;
  bgdrNo?: string;
  provider: string;
  url: string;
  ts: number;
}

export interface LivePaymentSlipCapturedEvent {
  id: string;
  tabId: number;
  profileId: string;
  profileLabel: string;
  applicantName?: string;
  bgdrNo?: string;
  passportNo?: string;
  mobileNo?: string;
  email?: string;
  refId: string;
  date?: string;
  timeSlot?: string;
  paymentProvider?: PaymentProvider;
  missionName?: string;
  centerName?: string;
  visaCategory?: string;
  slipUrl?: string;
  slipDataUrl?: string;
  slipMime?: string;
  slipFileName?: string;
  autoDownloaded?: boolean;
  ts: number;
}

export interface PaymentSlipRecord {
  refId: string;
  date: string;
  timeSlot: string;
  paymentProvider: PaymentProvider;
  missionName: string;
  centerName: string;
  visaCategory: string;
  applicantName: string;
  bgdrNo?: string;
  passportNo?: string;
  mobileNo?: string;
  email?: string;
  serviceFeeBdt?: number;
  paidAmountBdt?: number;
  billingNote?: string;
  operatorName?: string;
  downloadedSlipDataUrl?: string;
  downloadedSlipMime?: string;
  downloadedSlipFileName?: string;
  downloadedSlipSourceUrl?: string;
  autoDownloadedAt?: string;
  slipDownloadStatus?: 'downloaded' | 'pending_retry' | 'failed';
  slipDownloadAttempts?: number;
  confirmedAt: string; // ISO string
}

export interface ProfileSettings {
  id: string;
  isDemo?: boolean;
  priorityTag?: ProfilePriorityTag;
  label: string;
  applicantName: string;
  dateOfBirth?: string;
  email: string;
  phone: string;
  portalPassword?: string;
  portalUserNote: string;
  missionId: string;
  centerId: string;
  visaCategory: string;
  preferredDates: string[];
  retryIntervalSec: number;
  maxAttemptsPerDate: number;
  autoPdfRetry: boolean;
  maxPdfRetries: number;
  autoSelectMission: boolean;
  autoFillOtp: boolean;
  autoJumpToPayment: boolean;
  paymentProvider: PaymentProvider;
  vaultCredentialId: string | null;
  androidPairingCode: string;
  simPhone?: string;
  serviceFeeBdt?: number;
  paidAmountBdt?: number;
  billingNote?: string;
  assignedOperator?: string;
  smartDateRotation?: boolean;
  autoFailoverOnBlock?: boolean;
  cookieString: string;
  cookieFormat: 'json' | 'header' | 'netscape';
  cookieUpdatedAt: string | null;
  webfiles: WebfileSlot[];
  extractedApplicant?: ApplicantPdfDetails | null;
  lastConfirmed?: PaymentSlipRecord | null;
  createdAt: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  profileId: string;
  profileLabel: string;
  level: 'info' | 'success' | 'warn' | 'error' | 'otp' | 'slot' | 'payment' | 'upload' | 'sync';
  messageEn: string;
  messageBn: string;
}

export type AlertWaveform = 'sine' | 'triangle' | 'square' | 'sawtooth';

export type AlertPattern =
  | 'single'
  | 'double'
  | 'triple'
  | 'ascending'
  | 'pulse'
  | 'chime'
  | 'bell'
  | 'fanfare'
  | 'siren';

export interface AlertToneSettings {
  frequency: number; // Hz (220..2000)
  waveform: AlertWaveform;
  pattern: AlertPattern;
  durationMs: number; // 80..500
  repeatGapMs: number; // 60..400
}

export interface AudioConfig {
  enabled: boolean;
  volume: number; // 0..1
  browserNotifications: boolean;
  emergencySirenOnSlotFound: boolean;
  otpAlert: AlertToneSettings;
  slotAlert: AlertToneSettings;
  paymentAlert: AlertToneSettings;
}

export interface TelegramWebhookConfig {
  enabled: boolean;
  botToken: string;
  chatId: string;
}

export interface DiscordWebhookConfig {
  enabled: boolean;
  webhookUrl: string;
}

export interface WebhookConfig {
  enabled: boolean;
  notifyOnSlotFound: boolean;
  notifyOnConfirmed: boolean;
  includeApplicantDetails: boolean;
  telegram: TelegramWebhookConfig;
  discord: DiscordWebhookConfig;
}

export interface BookingNotificationPayload {
  eventType: 'slot_found' | 'booking_confirmed' | 'otp_delayed' | 'test';
  profileLabel: string;
  applicantName?: string;
  missionName?: string;
  centerName?: string;
  visaCategory?: string;
  date?: string;
  timeSlot?: string;
  paymentProvider?: string;
  bgdrNo?: string;
  passportNo?: string;
  triggeredAt: string;
}

export type ScheduleMode = 'daily' | 'cron';
export type ScheduleTarget = 'selected' | 'all';

export interface ScheduleConfig {
  enabled: boolean;
  mode: ScheduleMode;
  timeOfDay: string; // HH:MM:SS (24-hour)
  daysOfWeek: number[]; // 0=Sun..6=Sat
  cronExpression: string; // 5-field: min hour dom month dow
  repeat: boolean;
  target: ScheduleTarget;
  lastTriggeredAt: string | null;
  lastTriggeredKey: string | null;
}

export interface VaultCredential {
  id: string;
  label: string;
  provider: PaymentProvider;
  accountNumber: string;
  secretPin: string;
  cardHolderName?: string;
  cardIssueDate?: string;
  cardExpiryDate?: string;
  cardCvv?: string;
  updatedAt: string;
}

export interface EncryptedVaultBlob {
  salt: string;
  iv: string;
  ciphertext: string;
  updatedAt: string;
}

export interface AndroidOtpEvent {
  id: string;
  sender: string;
  rawSms: string;
  otpCode: string;
  kind: 'login' | 'payment';
  simPhone?: string;
  receivedAt: string;
}

export interface LiveOtpTimerState {
  profileId?: string;
  active: boolean;
  otpInputVisible: boolean;
  remainingSec: number;
  expiresAt: number | null;
  expired: boolean;
  resendAvailable: boolean;
  resendButtonText?: string;
  rawTimerText?: string;
  portalUrl?: string;
  updatedAt: number;
}

export interface DateServerReportEntry {
  id: string;
  time: string;
  revision: string;
  status: string;
  source?: 'live_ivac_tab' | 'live_probe' | 'relay_probe' | 'demo_sim';
  noteEn: string;
  noteBn: string;
}

export interface DateServerSnapshot {
  schemaVersion: number;
  endpointRevision: string;
  serverOpen?: boolean;
  availableDates: string[];
  availableSlots?: string[];
  dateSlotCounts?: Record<string, number>;
  openSlotCount?: number;
  missionLabel?: string;
  recommendedRetrySec: number;
  lastChangeType: 'initial' | 'dates_updated' | 'endpoint_shifted' | 'session_refresh' | 'slot_opened';
  source?: 'live_ivac_tab' | 'live_probe' | 'relay_probe' | 'demo_sim';
  portalUrl?: string;
  httpStatus?: number;
  latencyMs?: number;
  liveStatus?: 'dates_open' | 'no_slots_yet' | 'waiting_login' | 'cloudflare_or_busy' | 'offline' | 'open_ivac_tab';
  noteEn: string;
  noteBn: string;
  updatedAt: number;
}

export interface DateServerSyncStatus {
  state: 'synced' | 'update_detected' | 'adapting' | 'resolved';
  serverOpen: boolean;
  availableDates: string[];
  availableSlots?: string[];
  dateSlotCounts?: Record<string, number>;
  openSlotCount?: number;
  missionLabel?: string;
  serverOpenedAt: string | null;
  lastChangeType?: DateServerSnapshot['lastChangeType'];
  source?: DateServerSnapshot['source'];
  portalUrl?: string;
  httpStatus?: number;
  latencyMs?: number;
  liveStatus?: DateServerSnapshot['liveStatus'];
  schemaVersion: number;
  endpointRevision: string;
  recommendedRetrySec: number;
  totalAutoHeals: number;
  lastCheckedAt: string | null;
  lastNoteEn: string;
  lastNoteBn: string;
  reportHistory?: DateServerReportEntry[];
}

export interface RoundRobinState {
  stage: AutomationStage;
  status: AutomationStatus;
  attempts: number;
  cycle: number;
  nextInSec: number;
  currentDate: string | null;
  currentDateAttempt: number;
  foundDate: string | null;
  foundTimeSlot: string | null;
  loginOtp: string;
  paymentOtp: string;
  turnstileStatus: 'waiting' | 'ready' | 'manual_required';
  sessionTokenPreview: string;
  paymentStep: 'idle' | 'awaiting_method' | 'pin_filled' | 'awaiting_otp' | 'confirming' | 'paid';
  lastError: string | null;
  serverVersion: number;
  autoHealedCount: number;
}

export type RetryPresetId = 'turbo' | 'balanced' | 'stealth';

export type ConsoleViewMode = 'cards' | 'matrix' | 'split';

export interface SmartRetryConfig {
  preset: RetryPresetId;
  autoCooldownOnBlock: boolean;
  cooldownUntil: number | null;
  cooldownReasonEn: string | null;
  cooldownReasonBn: string | null;
  consecutiveBlocks: number;
  lastCooldownSec: number;
}

export interface ProfileTabBinding {
  profileId: string;
  tabId: number;
  url: string;
  active: boolean;
  updatedAt: number;
}

