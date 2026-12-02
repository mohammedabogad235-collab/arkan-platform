import { Router, type IRouter } from "express";
import { and, eq, isNull } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { hashPassword } from "../lib/crypto";
import { sendResetPasswordOtpEmail } from "../lib/mailer";
import { ApiError, asyncHandler } from "../lib/http";
import { invalidateOtp, issueOtp, normalizeEmail, validateOtp } from "../lib/otp";
import { logger } from "../lib/logger";
import { createRateLimiter } from "../lib/rate-limit";
import { LOGIN_LOCKED_MESSAGE } from "../lib/auth-messages";

const router: IRouter = Router();

// POST /auth/send-otp  — send OTP to email
router.post("/auth/send-otp", createRateLimiter({
  scope: "auth-password-reset-send",
  limit: 3,
  windowMs: 15 * 60 * 1000,
}), asyncHandler(async (req, res): Promise<void> => {
  const { email } = req.body as { email?: string };

  if (!email || typeof email !== "string") {
    throw new ApiError(400, "البريد الإلكتروني مطلوب", { code: "EMAIL_REQUIRED" });
  }

  const trimmed = normalizeEmail(email);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, trimmed));
  if (user?.loginLockedAt) {
    res.status(403).json({ error: LOGIN_LOCKED_MESSAGE, accountLocked: true });
    return;
  }
  if (user?.isActive) {
    const { otp } = await issueOtp(trimmed, "password_reset");
    try {
      await sendResetPasswordOtpEmail(trimmed, otp, user.fullName);
    } catch (error) {
      logger.error({ err: error, userId: user.id }, "Password reset OTP delivery failed");
      await invalidateOtp(trimmed, "password_reset");
    }
  }
  res.json({ message: "إذا كان البريد مرتبطاً بحساب نشط، فسيصلك رمز التحقق.", otpSent: true });
}));

// POST /auth/verify-otp  — verify OTP and reset password
router.post("/auth/verify-otp", createRateLimiter({
  scope: "auth-password-reset-verify",
  limit: 10,
  windowMs: 15 * 60 * 1000,
}), asyncHandler(async (req, res): Promise<void> => {
  const { email, otp, newPassword } = req.body as { email?: string; otp?: string; newPassword?: string };

  if (
    typeof email !== "string" ||
    typeof otp !== "string" ||
    typeof newPassword !== "string" ||
    !email.trim() ||
    !otp.trim() ||
    newPassword.length < 6 ||
    newPassword.length > 1024
  ) {
    res.status(400).json({ error: "البريد والرمز وكلمة المرور الجديدة مطلوبة" });
    return;
  }

  const trimmed = normalizeEmail(email);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, trimmed));
  if (user?.loginLockedAt) {
    res.status(403).json({ error: LOGIN_LOCKED_MESSAGE, accountLocked: true });
    return;
  }

  const validation = await validateOtp(trimmed, "password_reset", otp);

  if (!validation.ok) {
    if (validation.reason === "missing" || validation.reason === "expired") {
      res.status(400).json({ error: "لم يتم إرسال رمز أو انتهت صلاحيته — أعد الطلب" });
      return;
    }

    if (validation.reason === "too_many_attempts") {
      res.status(429).json({ error: "تم استهلاك عدد المحاولات المسموح بها. اطلب رمزاً جديداً." });
      return;
    }

    res.status(400).json({
      error: "الرمز غير صحيح",
      remainingAttempts: validation.remainingAttempts,
    });
    return;
  }

  if (!user?.isActive) {
    res.status(400).json({ error: "تعذر إعادة تعيين كلمة المرور لهذا الحساب" });
    return;
  }

  const [updatedUser] = await db.update(usersTable)
    .set({ passwordHash: await hashPassword(newPassword), failedLoginAttempts: 0 })
    .where(and(eq(usersTable.id, user.id), eq(usersTable.isActive, true), isNull(usersTable.loginLockedAt)))
    .returning({ id: usersTable.id });
  if (!updatedUser) {
    const [currentUser] = await db.select({ loginLockedAt: usersTable.loginLockedAt })
      .from(usersTable)
      .where(eq(usersTable.id, user.id))
      .limit(1);
    if (currentUser?.loginLockedAt) {
      res.status(403).json({ error: LOGIN_LOCKED_MESSAGE, accountLocked: true });
      return;
    }
    res.status(400).json({ error: "تعذر إعادة تعيين كلمة المرور لهذا الحساب" });
    return;
  }

  res.json({ message: "تم إعادة تعيين كلمة المرور بنجاح" });
}));

export default router;
