import crypto from "node:crypto";
import { config } from "../config/index.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96 bits recommended for GCM
const AUTH_TAG_LENGTH = 16;

function getKey() {
  const rawKey =
    config.INTEGRATION_SECRET_ENCRYPTION_KEY ||
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

  if (rawKey.length === 64 && /^[0-9a-f]+$/i.test(rawKey)) {
    return Buffer.from(rawKey, "hex");
  }
  if (Buffer.byteLength(rawKey, "utf8") === 32) {
    return Buffer.from(rawKey, "utf8");
  }
  return crypto.createHash("sha256").update(rawKey).digest();
}

/**
 * Encrypts a plaintext secret using AES-256-GCM.
 * Output format: ivHex:authTagHex:encryptedHex
 */
export function encryptSecret(plaintext) {
  if (!plaintext) return null;
  const key = getKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");

  return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}

/**
 * Decrypts an encrypted secret formatted as ivHex:authTagHex:encryptedHex.
 */
export function decryptSecret(encryptedPayload) {
  if (!encryptedPayload) return null;
  const parts = encryptedPayload.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret payload format");
  }

  const [ivHex, authTagHex, encryptedHex] = parts;
  const key = getKey();
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedHex, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

/**
 * Generates a high-entropy webhook secret (hl_sec_ + 32 hex chars).
 */
export function generateWebhookSecret() {
  return `hl_sec_${crypto.randomBytes(16).toString("hex")}`;
}

/**
 * Computes HMAC-SHA256 signature over `<timestamp>.<rawBody>`.
 */
export function computeHmacSignature(secret, timestamp, rawBodyBuffer) {
  const hmac = crypto.createHmac("sha256", secret);
  hmac.update(`${timestamp}.`);
  if (Buffer.isBuffer(rawBodyBuffer)) {
    hmac.update(rawBodyBuffer);
  } else {
    hmac.update(String(rawBodyBuffer || ""));
  }
  return hmac.digest("hex");
}

/**
 * Constant-time comparison of signatures.
 */
export function verifyHmacSignature(secret, timestamp, rawBodyBuffer, signature) {
  if (!signature || typeof signature !== "string") return false;
  const expectedSignature = computeHmacSignature(
    secret,
    timestamp,
    rawBodyBuffer,
  );

  const sigBuffer = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(expectedSignature, "hex");

  if (sigBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
}
