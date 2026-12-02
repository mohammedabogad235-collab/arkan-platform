import { createHash, timingSafeEqual } from "node:crypto";
import { compare, hash } from "bcryptjs";

const BCRYPT_ROUNDS = 12;
const LEGACY_PASSWORD_SALT = "arkan-pwd-salt-2024";

export async function hashPassword(password: string): Promise<string> {
  return hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (/^\$2[aby]\$/.test(storedHash)) {
    return { valid: await compare(password, storedHash), needsRehash: false };
  }

  if (!/^[a-f\d]{64}$/i.test(storedHash)) {
    return { valid: false, needsRehash: false };
  }

  const legacyHash = createHash("sha256")
    .update(password + LEGACY_PASSWORD_SALT)
    .digest();
  const storedDigest = Buffer.from(storedHash, "hex");
  const valid = timingSafeEqual(legacyHash, storedDigest);
  return { valid, needsRehash: valid };
}
