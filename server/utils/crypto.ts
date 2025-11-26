import crypto from 'crypto';

/**
 * AES-256-GCM encryption utilities for securing sensitive credentials
 * Uses a master encryption key from environment variable SECRET_ENC_KEY
 */

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96 bits recommended for GCM
const AUTH_TAG_LENGTH = 16; // 128 bits
const KEY_LENGTH = 32; // 256 bits

/**
 * Get the encryption key from environment
 * The key should be a base64-encoded 32-byte (256-bit) key
 */
function getEncryptionKey(): Buffer {
  const keyBase64 = process.env.SECRET_ENC_KEY;
  
  if (!keyBase64) {
    throw new Error('SECRET_ENC_KEY environment variable not set. Please generate a secure 32-byte key.');
  }
  
  const key = Buffer.from(keyBase64, 'base64');
  
  if (key.length !== KEY_LENGTH) {
    throw new Error(`SECRET_ENC_KEY must be ${KEY_LENGTH} bytes (256 bits). Current length: ${key.length}`);
  }
  
  return key;
}

/**
 * Encrypt plaintext using AES-256-GCM
 * Returns base64-encoded ciphertext and IV
 */
export function encrypt(plaintext: string): { ciphertext: string; iv: string } {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  
  let encrypted = cipher.update(plaintext, 'utf8', 'base64');
  encrypted += cipher.final('base64');
  
  const authTag = cipher.getAuthTag();
  
  // Concatenate encrypted data with auth tag
  const combined = Buffer.concat([
    Buffer.from(encrypted, 'base64'),
    authTag
  ]);
  
  return {
    ciphertext: combined.toString('base64'),
    iv: iv.toString('base64'),
  };
}

/**
 * Decrypt ciphertext using AES-256-GCM
 * Expects base64-encoded ciphertext and IV
 */
export function decrypt(ciphertext: string, iv: string): string {
  const key = getEncryptionKey();
  const ivBuffer = Buffer.from(iv, 'base64');
  const combined = Buffer.from(ciphertext, 'base64');
  
  // Extract auth tag (last 16 bytes) and ciphertext
  const authTag = combined.subarray(combined.length - AUTH_TAG_LENGTH);
  const encrypted = combined.subarray(0, combined.length - AUTH_TAG_LENGTH);
  
  const decipher = crypto.createDecipheriv(ALGORITHM, key, ivBuffer);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encrypted, undefined, 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}

/**
 * Generate a random base64-encoded 32-byte key for SECRET_ENC_KEY
 * This is a helper function for initial setup
 */
export function generateEncryptionKey(): string {
  return crypto.randomBytes(KEY_LENGTH).toString('base64');
}

/**
 * Mask a secret value for display (show only last 4 characters)
 */
export function maskSecret(secret: string, visibleChars: number = 4): string {
  if (!secret || secret.length <= visibleChars) {
    return '***';
  }
  
  return '***' + secret.slice(-visibleChars);
}
