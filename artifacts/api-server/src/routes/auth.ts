import { Router, type IRouter, type Request } from "express";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, siteSettingsTable, usersTable } from "@workspace/db";
import { Api } from "@workspace/api-zod";
import { hashPassword, verifyPassword } from "../lib/crypto";
import { sendAdminLoginOtpEmail, sendSignupOtpEmail } from "../lib/mailer";
import { ApiError, asyncHandler, getErrorMessage } from "../lib/http";
import { invalidateOtp, issueOtp, normalizeEmail, validateOtp } from "../lib/otp";
import { logger } from "../lib/logger";
import { LOGIN_LOCKED_MESSAGE } from "../lib/auth-messages";
import { createRateLimiter } from "../lib/rate-limit";

const router: IRouter = Router();

async function establishUserSession(
  req: Request,
  user: Pick<typeof usersTable.$inferSelect, "id" | "role">,
  adminMfaVerified = false,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) {
        reject(new ApiError(500, "تعذر إنشاء جلسة آمنة", { code: "SESSION_REGENERATE_FAILED", cause: error }));
        return;
      }
      req.session.userId = user.id;
      req.session.role = user.role;
      req.session.adminMfaVerified = adminMfaVerified;
      resolve();
    });
  });
}

function sanitizeUser(user: typeof usersTable.$inferSelect) {
  return {
    id: user.id,
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
    username: user.username,
    role: user.role,
    permissions: user.permissions ? JSON.parse(user.permissions) : [],
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}

async function registerFailedLogin(userId: number): Promise<{ locked: boolean; remainingAttempts: number }> {
  const [settings] = await db.select({
    loginLockoutAttempts: siteSettingsTable.loginLockoutAttempts,
  }).from(siteSettingsTable).limit(1);
  const attemptLimit = settings?.loginLockoutAttempts ?? 10;

  const [updatedUser] = await db.update(usersTable)
    .set({
      failedLoginAttempts: sql`${usersTable.failedLoginAttempts} + 1`,
      loginLockedAt: sql`CASE
        WHEN ${usersTable.failedLoginAttempts} + 1 >= ${attemptLimit} THEN NOW()
        ELSE ${usersTable.loginLockedAt}
      END`,
    })
    .where(and(eq(usersTable.id, userId), isNull(usersTable.loginLockedAt)))
    .returning({
      loginLockedAt: usersTable.loginLockedAt,
      failedLoginAttempts: usersTable.failedLoginAttempts,
    });

  if (updatedUser) {
    return {
      locked: updatedUser.loginLockedAt !== null,
      remainingAttempts: Math.max(0, attemptLimit - updatedUser.failedLoginAttempts),
    };
  }

  const [currentUser] = await db.select({
    loginLockedAt: usersTable.loginLockedAt,
    failedLoginAttempts: usersTable.failedLoginAttempts,
  })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  return {
    locked: Boolean(currentUser?.loginLockedAt),
    remainingAttempts: Math.max(0, attemptLimit - (currentUser?.failedLoginAttempts ?? attemptLimit)),
  };
}

// POST /auth/register — create account (unverified), send OTP
router.post("/auth/register", createRateLimiter({
  scope: "auth-register",
  limit: 6,
  windowMs: 60 * 60 * 1000,
}), asyncHandler(async (req, res): Promise<void> => {
  const parsed = Api.RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    throw new ApiError(400, parsed.error.message, { code: "INVALID_REGISTER_BODY" });
  }

  const { fullName, phone, password } = parsed.data;
  const email = normalizeEmail(parsed.data.email);

  const [existingPhone] = await db.select().from(usersTable).where(eq(usersTable.phone, phone));
  if (existingPhone) {
    res.status(409).json({ error: "رقم الهاتف مسجل بالفعل", field: "phone" });
    return;
  }

  const [existingEmail] = await db.select().from(usersTable).where(eq(usersTable.email, email));
  if (existingEmail) {
    // If already registered but unverified, resend OTP
    if (!existingEmail.isVerified) {
      try {
        const { otp } = await issueOtp(email, "signup_verification");
        await sendSignupOtpEmail(email, otp, existingEmail.fullName);
      } catch (error) {
        logger.warn(
          {
            err: error,
            email,
          },
          "Failed to resend signup OTP for existing unverified account",
        );
        res.status(503).json({
          error: getErrorMessage(error),
          field: "email",
          pendingVerification: true,
          otpSent: false,
          email,
        });
        return;
      }
      res.status(409).json({ error: "الحساب موجود لكنه غير مؤكد — أُرسل لك رمز تأكيد جديد", field: "email", pendingVerification: true });
      return;
    }
    res.status(409).json({ error: "الحساب موجود بالفعل", field: "email" });
    return;
  }

  const username = "u_" + phone.replace(/\D/g, "") + "_" + Date.now().toString().slice(-4);
  const passwordHash = await hashPassword(password);

  const [user] = await db.insert(usersTable).values({
    fullName,
    phone,
    email,
    username,
    passwordHash,
    role: "client",
    isVerified: false,
  }).returning();

  const { otp } = await issueOtp(email, "signup_verification");

  try {
    await sendSignupOtpEmail(email, otp, user.fullName);
  } catch (error) {
    logger.error(
      {
        err: error,
        userId: user.id,
        email,
      },
      "Signup OTP delivery failed after account creation",
    );

    res.status(201).json({
      pendingVerification: true,
      email: user.email,
      otpSent: false,
      message: "تم إنشاء الحساب، لكن تعذر إرسال رمز التحقق حالياً. يمكنك طلب إعادة الإرسال من شاشة التحقق.",
      mailError: getErrorMessage(error),
    });
    return;
  }

  res.status(201).json({
    pendingVerification: true,
    email: user.email,
    otpSent: true,
    message: "تم إنشاء الحساب — تحقق من بريدك الإلكتروني للحصول على رمز التأكيد",
  });
}));

// POST /auth/send-signup-otp — resend verification OTP
router.post("/auth/send-signup-otp", createRateLimiter({
  scope: "auth-send-signup-otp",
  limit: 3,
  windowMs: 15 * 60 * 1000,
}), asyncHandler(async (req, res): Promise<void> => {
  const { email } = req.body as { email?: string };
  if (!email || typeof email !== "string") {
    throw new ApiError(400, "البريد الإلكتروني مطلوب", { code: "EMAIL_REQUIRED" });
  }

  const trimmed = normalizeEmail(email);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, trimmed));

  if (!user) {
    res.status(404).json({ error: "لا يوجد حساب مسجل بهذا البريد" });
    return;
  }
  if (user.isVerified) {
    res.status(400).json({ error: "الحساب مؤكد مسبقاً" });
    return;
  }

  const { otp } = await issueOtp(trimmed, "signup_verification");

  try {
    await sendSignupOtpEmail(trimmed, otp, user.fullName);
    res.json({ message: "تم إرسال رمز التأكيد", otpSent: true });
  } catch (error) {
    res.status(503).json({
      error: getErrorMessage(error),
      pendingVerification: true,
      otpSent: false,
      email: trimmed,
    });
  }
}));

// POST /auth/verify-signup-otp — confirm account
router.post("/auth/verify-signup-otp", createRateLimiter({
  scope: "auth-verify-signup-otp",
  limit: 10,
  windowMs: 15 * 60 * 1000,
}), asyncHandler(async (req, res): Promise<void> => {
  const { email, otp } = req.body as { email?: string; otp?: string };

  if (typeof email !== "string" || typeof otp !== "string" || !email.trim() || !otp.trim()) {
    res.status(400).json({ error: "البريد والرمز مطلوبان" });
    return;
  }

  const trimmed = normalizeEmail(email);
  const validation = await validateOtp(trimmed, "signup_verification", otp);

  if (!validation.ok) {
    if (validation.reason === "missing" || validation.reason === "expired") {
      res.status(400).json({ error: "لم يُرسَل رمز أو انتهت صلاحيته — اطلب إرساله مجدداً" });
      return;
    }

    if (validation.reason === "too_many_attempts") {
      res.status(429).json({ error: "تم تجاوز عدد المحاولات المسموح بها. اطلب رمزاً جديداً ثم أعد المحاولة." });
      return;
    }

    res.status(400).json({
      error: "الرمز غير صحيح",
      remainingAttempts: validation.remainingAttempts,
    });
    return;
  }

  const [user] = await db.update(usersTable)
    .set({ isVerified: true })
    .where(eq(usersTable.email, trimmed))
    .returning();

  if (!user) {
    res.status(404).json({ error: "المستخدم غير موجود" });
    return;
  }

  await establishUserSession(req, user);

  res.json({ user: sanitizeUser(user), message: "تم تأكيد الحساب بنجاح" });
}));

// POST /auth/login
router.post("/auth/login", createRateLimiter({
  scope: "auth-login",
  limit: 30,
  windowMs: 15 * 60 * 1000,
  identityFields: ["identifier"],
}), asyncHandler(async (req, res): Promise<void> => {
  const { identifier, password, rememberMe } = req.body as { identifier?: string; password?: string; rememberMe?: boolean };

  if (
    typeof identifier !== "string" ||
    typeof password !== "string" ||
    !identifier.trim() ||
    !password ||
    identifier.length > 320 ||
    password.length > 1024
  ) {
    res.status(400).json({ error: "رقم الهاتف أو البريد وكلمة المرور مطلوبان" });
    return;
  }

  const trimmed = identifier.trim();
  const normalizedEmailIdentifier = normalizeEmail(identifier);

  let [user] = await db.select().from(usersTable).where(eq(usersTable.phone, trimmed));
  if (!user) [user] = await db.select().from(usersTable).where(eq(usersTable.email, normalizedEmailIdentifier));
  if (!user) [user] = await db.select().from(usersTable).where(eq(usersTable.username, trimmed));

  if (!user) {
    res.status(401).json({ error: "بيانات الدخول غير صحيحة" });
    return;
  }

  if (user.loginLockedAt) {
    res.status(403).json({ error: LOGIN_LOCKED_MESSAGE, accountLocked: true, remainingAttempts: 0 });
    return;
  }

  const passwordVerification = await verifyPassword(password, user.passwordHash);
  if (!passwordVerification.valid) {
    const attemptState = await registerFailedLogin(user.id);
    if (attemptState.locked) {
      res.status(403).json({ error: LOGIN_LOCKED_MESSAGE, accountLocked: true, remainingAttempts: 0 });
      return;
    }
    res.status(401).json({
      error: "بيانات الدخول غير صحيحة",
      remainingAttempts: attemptState.remainingAttempts,
    });
    return;
  }

  if (passwordVerification.needsRehash) {
    await db.update(usersTable)
      .set({ passwordHash: await hashPassword(password) })
      .where(eq(usersTable.id, user.id));
  }

  if (!user.isActive) {
    res.status(403).json({ error: "تم تعطيل هذا الحساب، تواصل مع المدير" });
    return;
  }

  if (!user.isVerified) {
    res.status(403).json({ error: "يجب تأكيد بريدك الإلكتروني أولاً", pendingVerification: true, email: user.email });
    return;
  }

  const [unlockedUser] = await db.update(usersTable)
    .set({ failedLoginAttempts: 0, loginLockedAt: null })
    .where(and(eq(usersTable.id, user.id), isNull(usersTable.loginLockedAt)))
    .returning({ id: usersTable.id });
  if (!unlockedUser) {
    res.status(403).json({ error: LOGIN_LOCKED_MESSAGE, accountLocked: true, remainingAttempts: 0 });
    return;
  }

  if (user.role === "admin" || user.role === "subadmin") {
    const { otp } = await issueOtp(user.email, "admin_login");
    try {
      await sendAdminLoginOtpEmail(user.email, otp, user.fullName);
    } catch (error) {
      await invalidateOtp(user.email, "admin_login");
      logger.error({ err: error, userId: user.id }, "Admin login OTP delivery failed");
      throw new ApiError(503, "تعذر إرسال رمز التحقق. حاول مجدداً لاحقاً.", {
        code: "ADMIN_OTP_DELIVERY_FAILED",
        cause: error,
      });
    }

    res.json({
      mfaRequired: true,
      email: user.email,
      message: "تم إرسال رمز تحقق إلى بريدك الإلكتروني",
    });
    return;
  }

  await establishUserSession(req, user);

  // Remember Me:
  // - true  => long-lived cookie
  // - false => session cookie (expires when the browser/app closes)
  //
  // Note: we override the default `cookie.maxAge` configured in express-session.
  if (rememberMe === true) {
    req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000;
    req.session.cookie.expires = undefined;
  } else {
    req.session.cookie.expires = undefined;
    req.session.cookie.maxAge = undefined;
  }

  res.json({ user: sanitizeUser(user), message: "تم تسجيل الدخول بنجاح" });
}));

router.post("/auth/verify-admin-otp", createRateLimiter({
  scope: "auth-verify-admin-otp",
  limit: 8,
  windowMs: 15 * 60 * 1000,
}), asyncHandler(async (req, res): Promise<void> => {
  const { email, otp, rememberMe } = req.body as {
    email?: string;
    otp?: string;
    rememberMe?: boolean;
  };
  if (
    typeof email !== "string" ||
    typeof otp !== "string" ||
    !email.trim() ||
    !/^\d{6}$/.test(otp.trim())
  ) {
    res.status(400).json({ error: "البريد ورمز التحقق مطلوبان" });
    return;
  }

  const normalizedEmail = normalizeEmail(email);
  const validation = await validateOtp(normalizedEmail, "admin_login", otp);
  if (!validation.ok) {
    res.status(401).json({ error: "رمز التحقق غير صحيح أو منتهي الصلاحية" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, normalizedEmail));
  if (user?.loginLockedAt) {
    res.status(403).json({ error: LOGIN_LOCKED_MESSAGE, accountLocked: true, remainingAttempts: 0 });
    return;
  }
  if (!user?.isActive || !user.isVerified || (user.role !== "admin" && user.role !== "subadmin")) {
    res.status(401).json({ error: "تعذر إكمال تسجيل الدخول" });
    return;
  }

  await establishUserSession(req, user, true);
  if (rememberMe === true) {
    req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000;
  } else {
    req.session.cookie.maxAge = undefined;
  }
  req.session.cookie.expires = undefined;

  res.json({ user: sanitizeUser(user), message: "تم تسجيل الدخول بنجاح" });
}));

// POST /auth/logout
router.post("/auth/logout", asyncHandler(async (req, res): Promise<void> => {
  await new Promise<void>((resolve, reject) => {
    req.session.destroy((error) => {
      if (error) {
        reject(new ApiError(500, "تعذر إنهاء الجلسة الحالية", { code: "SESSION_DESTROY_FAILED", cause: error }));
        return;
      }

      resolve();
    });
  });

  res.json({ message: "تم تسجيل الخروج بنجاح" });
}));

// GET /auth/me
router.get("/auth/me", asyncHandler(async (req, res): Promise<void> => {
  const userId = (req.session as unknown as Record<string, unknown>).userId as number | undefined;
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (!user) { res.status(401).json({ error: "المستخدم غير موجود" }); return; }
  if (
    (user.role === "admin" || user.role === "subadmin") &&
    req.session.adminMfaVerified !== true
  ) {
    res.status(401).json({ error: "يلزم إكمال التحقق بخطوتين" });
    return;
  }

  res.json(sanitizeUser(user));
}));

export default router;
