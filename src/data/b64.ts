import { b64ToBytes, bytesToB64 } from "../crypto/vault.js";

/** UTF-8 metni base64'e çevirir (btoa tek başına Türkçe karakter ve emojide bozulur). */
export function utf8ToB64(text: string): string {
  return bytesToB64(new TextEncoder().encode(text));
}

/** GitHub'ın satır sonlu base64'ünü UTF-8 metne çevirir. */
export function b64ToUtf8(b64: string): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(b64ToBytes(b64));
}

export { b64ToBytes, bytesToB64 };
