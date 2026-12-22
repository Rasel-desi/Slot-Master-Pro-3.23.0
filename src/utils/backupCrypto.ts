import type {
  AudioConfig,
  EncryptedVaultBlob,
  Language,
  PaymentProvider,
  ProfileSettings,
  ScheduleConfig,
  ThemeMode,
  VaultCredential,
  WebhookConfig,
} from '../types';
import {
  fromBase64,
  getRawEncryptedVaultBlob,
  toArrayBuffer,
  toBase64,
} from './cryptoVault';
import {mergeAudioConfig} from './audio';
import {BUILD_APP_VERSION, formatBrandTitle} from './appVersion';
import {mergeScheduleConfig} from './cronScheduler';
import {mergeWebhookConfig} from './webhook';

export const BACKUP_FORMAT = 'slot-master-pro-encrypted-backup';
export const BACKUP_VERSION = 1;
export const BACKUP_KDF_ITERATIONS = 210_000;
export const MIN_BACKUP_PASSPHRASE_LENGTH = 8;
export const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface CredentialMetadataEntry {
  id: string;
  label: string;
  provider: PaymentProvider;
  accountMasked: string;
  accountLast4: string;
  updatedAt: string;
}

export interface BackupPayload {
  app: string;
  appVersion: string;
  exportedAt: string;
  includes: {
    profiles: boolean;
    sessionCookies: boolean;
    credentialsMetadata: boolean;
    encryptedVaultBlob: boolean;
    webhooks: boolean;
    preferences: boolean;
  };
  profiles?: ProfileSettings[];
  credentialsMetadata?: {
    vaultLockedAtExport: boolean;
    totalCount: number | null;
    items: CredentialMetadataEntry[];
    encryptedVaultBlob?: EncryptedVaultBlob | null;
  };
  webhooks?: WebhookConfig;
  preferences?: {
    lang: Language;
    theme: ThemeMode;
    audio: AudioConfig;
    schedule: ScheduleConfig;
  };
}

export interface EncryptedBackupEnvelope {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  app: string;
  createdAt: string;
  kdf: {
    name: 'PBKDF2';
    hash: 'SHA-256';
    iterations: number;
    salt: string;
  };
  cipher: {
    name: 'AES-GCM';
    iv: string;
  };
  ciphertext: string;
}

export interface BuildBackupOptions {
  includeProfiles: boolean;
  includeSessionCookies: boolean;
  includeCredentialsMetadata: boolean;
  includeEncryptedVaultBlob: boolean;
  includeWebhooks: boolean;
  includePreferences: boolean;
}

export interface BuildBackupInput {
  profiles: ProfileSettings[];
  vaultUnlocked: boolean;
  vaultCredentials: VaultCredential[];
  webhook: WebhookConfig;
  lang: Language;
  theme: ThemeMode;
  audio: AudioConfig;
  schedule: ScheduleConfig;
  options: BuildBackupOptions;
}

function buildAadString(
  format: string,
  version: number,
  iterations: number,
  saltBase64: string
): Uint8Array {
  const enc = new TextEncoder();
  return enc.encode(`${format}:v${version}:PBKDF2-SHA256:${iterations}:${saltBase64}`);
}

async function deriveBackupKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    {name: 'PBKDF2'},
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt']
  );
}

function maskAccountNumber(accountNumber: string): {masked: string; last4: string} {
  const clean = accountNumber.replace(/[\s-]+/g, '').trim();
  if (!clean) return {masked: '••••', last4: ''};
  if (clean.length <= 4) {
    return {masked: '••••', last4: clean};
  }
  const last4 = clean.slice(-4);
  return {
    masked: `${'•'.repeat(Math.min(8, Math.max(4, clean.length - 4)))}${last4}`,
    last4,
  };
}

export function extractCredentialMetadata(
  credentials: VaultCredential[]
): CredentialMetadataEntry[] {
  return credentials.map((cred) => {
    const {masked, last4} = maskAccountNumber(cred.accountNumber);
    return {
      id: cred.id,
      label: cred.label,
      provider: cred.provider,
      accountMasked: masked,
      accountLast4: last4,
      updatedAt: cred.updatedAt,
    };
  });
}

function sanitizeProfileForBackup(
  profile: ProfileSettings,
  includeSessionCookies: boolean
): ProfileSettings {
  return {
    ...profile,
    cookieString: includeSessionCookies ? profile.cookieString : '',
    cookieUpdatedAt: includeSessionCookies ? profile.cookieUpdatedAt : null,
    webfiles: Array.isArray(profile.webfiles)
      ? profile.webfiles.map((slot) => ({
          ...slot,
        }))
      : [],
  };
}

export function buildBackupPayload(input: BuildBackupInput): BackupPayload {
  const {options} = input;
  const rawVaultBlob = options.includeEncryptedVaultBlob
    ? getRawEncryptedVaultBlob()
    : null;

  const payload: BackupPayload = {
    app: 'Slot Master Pro',
    appVersion: BUILD_APP_VERSION,
    exportedAt: new Date().toISOString(),
    includes: {
      profiles: options.includeProfiles,
      sessionCookies: options.includeProfiles && options.includeSessionCookies,
      credentialsMetadata: options.includeCredentialsMetadata,
      encryptedVaultBlob: Boolean(rawVaultBlob),
      webhooks: options.includeWebhooks,
      preferences: options.includePreferences,
    },
  };

  if (options.includeProfiles) {
    payload.profiles = input.profiles.map((p) =>
      sanitizeProfileForBackup(p, options.includeSessionCookies)
    );
  }

  if (options.includeCredentialsMetadata || options.includeEncryptedVaultBlob) {
    const items =
      options.includeCredentialsMetadata && input.vaultUnlocked
        ? extractCredentialMetadata(input.vaultCredentials)
        : [];
    payload.credentialsMetadata = {
      vaultLockedAtExport: !input.vaultUnlocked,
      totalCount: input.vaultUnlocked ? items.length : null,
      items,
      ...(rawVaultBlob ? {encryptedVaultBlob: rawVaultBlob} : {}),
    };
  }

  if (options.includeWebhooks) {
    payload.webhooks = mergeWebhookConfig(input.webhook);
  }

  if (options.includePreferences) {
    payload.preferences = {
      lang: input.lang,
      theme: input.theme,
      audio: mergeAudioConfig(input.audio),
      schedule: mergeScheduleConfig(input.schedule),
    };
  }

  return payload;
}

export async function encryptBackupPayload(
  payload: BackupPayload,
  passphrase: string
): Promise<EncryptedBackupEnvelope> {
  if (passphrase.length < MIN_BACKUP_PASSPHRASE_LENGTH) {
    throw new Error(
      `Passphrase must be at least ${MIN_BACKUP_PASSPHRASE_LENGTH} characters.`
    );
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const saltB64 = toBase64(salt);
  const key = await deriveBackupKey(passphrase, salt, BACKUP_KDF_ITERATIONS);
  const enc = new TextEncoder();
  const plaintext = enc.encode(JSON.stringify(payload));
  const aad = buildAadString(BACKUP_FORMAT, BACKUP_VERSION, BACKUP_KDF_ITERATIONS, saltB64);

  const ciphertextBuf = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(aad),
    },
    key,
    plaintext
  );

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    app: formatBrandTitle(BUILD_APP_VERSION),
    createdAt: payload.exportedAt,
    kdf: {
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations: BACKUP_KDF_ITERATIONS,
      salt: saltB64,
    },
    cipher: {
      name: 'AES-GCM',
      iv: toBase64(iv),
    },
    ciphertext: toBase64(ciphertextBuf),
  };
}

export function validateBackupEnvelope(raw: unknown): EncryptedBackupEnvelope {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid backup file: expected a JSON object.');
  }
  const env = raw as Partial<EncryptedBackupEnvelope>;
  if (env.format !== BACKUP_FORMAT || env.version !== BACKUP_VERSION) {
    throw new Error('Unrecognized backup format or unsupported version.');
  }
  if (
    !env.kdf ||
    env.kdf.name !== 'PBKDF2' ||
    env.kdf.hash !== 'SHA-256' ||
    typeof env.kdf.iterations !== 'number' ||
    !Number.isInteger(env.kdf.iterations) ||
    env.kdf.iterations < 100_000 ||
    env.kdf.iterations > 600_000 ||
    typeof env.kdf.salt !== 'string' ||
    env.kdf.salt.length < 16 ||
    env.kdf.salt.length > 128
  ) {
    throw new Error('Invalid key derivation parameters in backup file.');
  }
  if (
    !env.cipher ||
    env.cipher.name !== 'AES-GCM' ||
    typeof env.cipher.iv !== 'string' ||
    env.cipher.iv.length < 12 ||
    env.cipher.iv.length > 64
  ) {
    throw new Error('Invalid encryption parameters in backup file.');
  }
  if (typeof env.ciphertext !== 'string' || env.ciphertext.length < 24) {
    throw new Error('Backup ciphertext is missing or truncated.');
  }
  return env as EncryptedBackupEnvelope;
}

export async function decryptBackupEnvelope(
  rawEnvelope: unknown,
  passphrase: string
): Promise<BackupPayload> {
  const env = validateBackupEnvelope(rawEnvelope);
  if (!passphrase) {
    throw new Error('Please enter the backup passphrase.');
  }
  const salt = fromBase64(env.kdf.salt);
  const iv = fromBase64(env.cipher.iv);
  const ciphertext = fromBase64(env.ciphertext);
  if (salt.byteLength !== 16 || iv.byteLength !== 12) {
    throw new Error('Invalid salt or IV length in backup file.');
  }

  const key = await deriveBackupKey(passphrase, salt, env.kdf.iterations);
  const aad = buildAadString(env.format, env.version, env.kdf.iterations, env.kdf.salt);

  let decryptedBuf: ArrayBuffer;
  try {
    decryptedBuf = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(aad),
      },
      key,
      toArrayBuffer(ciphertext)
    );
  } catch {
    throw new Error('Incorrect passphrase or corrupted backup file.');
  }

  const dec = new TextDecoder();
  const parsed = JSON.parse(dec.decode(decryptedBuf)) as Partial<BackupPayload>;
  if (!parsed || typeof parsed !== 'object' || typeof parsed.exportedAt !== 'string') {
    throw new Error('Decrypted backup payload is malformed.');
  }
  return parsed as BackupPayload;
}

export function buildBackupFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `slot-master-pro-backup-${stamp}.enc.json`;
}

export function downloadEncryptedBackupFile(
  envelope: EncryptedBackupEnvelope,
  fileName = buildBackupFileName()
): string {
  const json = JSON.stringify(envelope, null, 2);
  const blob = new Blob([json], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}

export function getPassphraseStrength(passphrase: string): 'empty' | 'short' | 'fair' | 'strong' {
  if (!passphrase) return 'empty';
  if (passphrase.length < MIN_BACKUP_PASSPHRASE_LENGTH) return 'short';
  const classes = [
    /[a-z]/.test(passphrase),
    /[A-Z]/.test(passphrase),
    /\d/.test(passphrase),
    /[^A-Za-z0-9]/.test(passphrase),
  ].filter(Boolean).length;
  if (passphrase.length >= 12 && classes >= 3) return 'strong';
  return 'fair';
}
