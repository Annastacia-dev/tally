import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Encrypts secrets we must store, such as a user's own Anthropic API key,
// with AES-256-GCM. The key comes from KEY_ENCRYPTION_SECRET, or AUTH_SECRET
// if that is not set. Changing that secret makes stored keys unreadable, and
// users then add their key again.

function key() {
  const secret = process.env.KEY_ENCRYPTION_SECRET || process.env.AUTH_SECRET;
  if (!secret) throw new Error("Set KEY_ENCRYPTION_SECRET or AUTH_SECRET to store API keys.");
  return createHash("sha256").update(`tally:secret-box:${secret}`).digest();
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

/** The plain text, or null if it cannot be opened (for example after the secret changed). */
export function open(sealed: string): string | null {
  try {
    const [v, iv, tag, body] = sealed.split(".");
    if (v !== "v1") return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
