import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";

const SECRET_KEY = import.meta.env.VITE_PHI_ENCRYPTION_KEY || "fallback-key-32-chars-long-secure-!";

async function getEncryptionKey() {
  const enc = new TextEncoder();
  const keyData = enc.encode(SECRET_KEY.padEnd(32, "0").substring(0, 32));
  return crypto.subtle.importKey("raw", keyData, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptPHI(data: string | number | undefined | null): Promise<string> {
  if (data === undefined || data === null || data === "") return "";
  const stringData = String(data);
  try {
    const key = await getEncryptionKey();
    const enc = new TextEncoder();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(stringData));
    const combined = new Uint8Array(iv.length + ciphertext.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(ciphertext), iv.length);
    return btoa(String.fromCharCode(...combined));
  } catch (e) {
    console.error("Encryption failed", e);
    return "[[ ENCRYPTION ERROR ]]";
  }
}

export async function decryptPHI(ciphertextBase64: string | undefined | null): Promise<string> {
  if (!ciphertextBase64 || typeof ciphertextBase64 !== 'string' || ciphertextBase64.length < 10) return String(ciphertextBase64 || "");
  try {
    const key = await getEncryptionKey();
    const combined = Uint8Array.from(atob(ciphertextBase64), c => c.charCodeAt(0));
    const iv = combined.slice(0, 12);
    const data = combined.slice(12);
    const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
    return new TextDecoder().decode(decrypted);
  } catch (e) {
    return String(ciphertextBase64);
  }
}

export async function decryptObject<T extends Record<string, any>>(obj: T, fields: string[]): Promise<T> {
  const decrypted = { ...obj };
  for (const field of fields) {
    if (decrypted[field]) {
      decrypted[field as keyof T] = (await decryptPHI(decrypted[field])) as any;
    }
  }
  return decrypted;
}

export async function logAudit(userId: string, userName: string, action: string, patientId: string) {
  try {
    await addDoc(collection(db, "audit_logs"), {
      userId, userName, action, patientId,
      timestamp: serverTimestamp(),
      platform: "Web-Frontend",
    });
  } catch (e) {
    console.error("Audit log failed", e);
  }
}
