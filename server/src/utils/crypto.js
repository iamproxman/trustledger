import crypto from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_BYTES = 12;

export function encryptNote(plaintext, hexKey) {
  if (!plaintext) return null;
  const key = Buffer.from(hexKey, "hex");
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptNote(payload, hexKey) {
  if (!payload) return "";
  const parts = String(payload).split(":");
  if (parts.length !== 3) return "[Encrypted note unreadable]";
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const key = Buffer.from(hexKey, "hex");
    const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivB64, "base64"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, "base64")), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return "[Encrypted note unreadable]";
  }
}
