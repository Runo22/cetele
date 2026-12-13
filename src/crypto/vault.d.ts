export const DEFAULT_ITERATIONS: number;

export interface VaultEntry {
  salt: string;
  iv: string;
  wrapped: string;
}

export interface Vault {
  v: 1;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number };
  users: VaultEntry[];
  token: { iv: string; ct: string };
  createdAt: string;
}

export class WrongPasswordError extends Error {}

export function bytesToB64(bytes: Uint8Array): string;
export function b64ToBytes(b64: string): Uint8Array;
export function importDek(raw: Uint8Array): Promise<CryptoKey>;
export function createVault(opts: {
  token: string;
  users: { id: string; password: string }[];
  iterations?: number;
}): Promise<Vault>;
export function unlockVault(vault: Vault, password: string): Promise<{ id: string; dek: CryptoKey }>;
export function decryptToken(vault: Vault, dek: CryptoKey): Promise<string>;
export function generatePassword(): string;
