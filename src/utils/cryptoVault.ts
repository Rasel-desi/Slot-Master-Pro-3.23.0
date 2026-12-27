import type {EncryptedVaultBlob, VaultCredential} from '../types';

const STORAGE_KEY = 'ivac_pro_encrypted_vault_v1';

export function toBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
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
      iterations: 100000,
      hash: 'SHA-256',
    },
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt']
  );
}

export function hasEncryptedVault(): boolean {
  try {
    return Boolean(localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

export function getRawEncryptedVaultBlob(): EncryptedVaultBlob | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EncryptedVaultBlob>;
    if (
      typeof parsed?.salt === 'string' &&
      typeof parsed?.iv === 'string' &&
      typeof parsed?.ciphertext === 'string' &&
      typeof parsed?.updatedAt === 'string'
    ) {
      return {
        salt: parsed.salt,
        iv: parsed.iv,
        ciphertext: parsed.ciphertext,
        updatedAt: parsed.updatedAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveEncryptedVault(
  passphrase: string,
  credentials: VaultCredential[]
): Promise<EncryptedVaultBlob> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const enc = new TextEncoder();
  const payload = enc.encode(JSON.stringify(credentials));

  const ciphertext = await crypto.subtle.encrypt(
    {name: 'AES-GCM', iv: toArrayBuffer(iv)},
    key,
    payload
  );

  const blob: EncryptedVaultBlob = {
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(ciphertext),
    updatedAt: new Date().toISOString(),
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(blob));
  return blob;
}

export async function unlockEncryptedVault(passphrase: string): Promise<VaultCredential[]> {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return [];
  }
  const blob = JSON.parse(raw) as EncryptedVaultBlob;
  const salt = fromBase64(blob.salt);
  const iv = fromBase64(blob.iv);
  const ciphertext = fromBase64(blob.ciphertext);

  const key = await deriveKey(passphrase, salt);
  const decrypted = await crypto.subtle.decrypt(
    {name: 'AES-GCM', iv: toArrayBuffer(iv)},
    key,
    toArrayBuffer(ciphertext)
  );

  const dec = new TextDecoder();
  return JSON.parse(dec.decode(decrypted)) as VaultCredential[];
}

export function restoreRawEncryptedVaultBlob(blob: {
  salt: string;
  iv: string;
  ciphertext: string;
  updatedAt?: string;
}): EncryptedVaultBlob {
  const clean: EncryptedVaultBlob = {
    salt: blob.salt,
    iv: blob.iv,
    ciphertext: blob.ciphertext,
    updatedAt: blob.updatedAt || new Date().toISOString(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  return clean;
}

export function clearEncryptedVault(): void {
  localStorage.removeItem(STORAGE_KEY);
}
