import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import { authOtpsTable, db } from "@workspace/db";

export type OtpPurpose = "signup_verification" | "password_reset" | "admin_login";

type OtpValidationResult =
  | { ok: true }
  | {
      ok: false;
      reason: "missing" | "expired" | "invalid" | "too_many_attempts";
      remainingAttempts?: number;
    };

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function getOtpHashSecret(): string {
  const secret = process.env.OTP_HASH_SECRET?.trim()
    || process.env.SESSION_SECRET?.trim()
    || (process.env.NODE_ENV === "production" ? "" : "development-only-session-secret");
  if (!secret || secret.length < 32) {
    throw new Error("OTP_HASH_SECRET or a SESSION_SECRET of at least 32 characters is required");
  }
  return secret;
}

function createOtpHash(email: string, purpose: OtpPurpose, otp: string): string {
  return createHmac("sha256", getOtpHashSecret())
    .update(`${normalizeEmail(email)}\0${purpose}\0${otp.trim()}`)
    .digest("hex");
}

function isMatchingOtp(storedHash: string, expectedHash: string): boolean {
  const stored = Buffer.from(storedHash, "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return stored.length === expected.length && timingSafeEqual(stored, expected);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function generateOtp(): string {
  return randomInt(100000, 1_000_000).toString();
}

export async function issueOtp(email: string, purpose: OtpPurpose, ttlMs = OTP_TTL_MS) {
  const normalizedEmail = normalizeEmail(email);
  const otp = generateOtp();
  const expiresAt = new Date(Date.now() + ttlMs);

  await db.delete(authOtpsTable).where(lt(authOtpsTable.expiresAt, new Date()));
  await db.insert(authOtpsTable).values({
    email: normalizedEmail,
    purpose,
    otpHash: createOtpHash(normalizedEmail, purpose, otp),
    expiresAt,
    attempts: 0,
  }).onConflictDoUpdate({
    target: [authOtpsTable.email, authOtpsTable.purpose],
    set: {
      otpHash: createOtpHash(normalizedEmail, purpose, otp),
      expiresAt,
      attempts: 0,
      createdAt: new Date(),
    },
  });

  return { otp, expiresAt: expiresAt.getTime() };
}

export async function invalidateOtp(email: string, purpose: OtpPurpose): Promise<void> {
  await db.delete(authOtpsTable).where(and(
    eq(authOtpsTable.email, normalizeEmail(email)),
    eq(authOtpsTable.purpose, purpose),
  ));
}

export async function validateOtp(
  email: string,
  purpose: OtpPurpose,
  providedOtp: string,
): Promise<OtpValidationResult> {
  const normalizedEmail = normalizeEmail(email);
  const now = new Date();

  return db.transaction(async (tx) => {
    const [entry] = await tx.select().from(authOtpsTable)
      .where(and(
        eq(authOtpsTable.email, normalizedEmail),
        eq(authOtpsTable.purpose, purpose),
      ))
      .for("update");
    if (!entry) {
      return { ok: false, reason: "missing" };
    }

    if (entry.expiresAt <= now) {
      await tx.delete(authOtpsTable).where(eq(authOtpsTable.id, entry.id));
      return { ok: false, reason: "expired" };
    }

    const normalizedOtp = typeof providedOtp === "string" ? providedOtp.trim() : "";
    if (!/^\d{6}$/.test(normalizedOtp) ||
      !isMatchingOtp(entry.otpHash, createOtpHash(normalizedEmail, purpose, normalizedOtp))) {
      const attempts = entry.attempts + 1;
      if (attempts >= MAX_OTP_ATTEMPTS) {
        await tx.delete(authOtpsTable).where(eq(authOtpsTable.id, entry.id));
        return { ok: false, reason: "too_many_attempts" };
      }

      await tx.update(authOtpsTable)
        .set({ attempts })
        .where(eq(authOtpsTable.id, entry.id));
      return {
        ok: false,
        reason: "invalid",
        remainingAttempts: MAX_OTP_ATTEMPTS - attempts,
      };
    }

    await tx.delete(authOtpsTable).where(eq(authOtpsTable.id, entry.id));
    return { ok: true };
  });
}
