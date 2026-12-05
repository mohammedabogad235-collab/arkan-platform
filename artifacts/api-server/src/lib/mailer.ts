import nodemailer, { type Transporter } from "nodemailer";
import { db, siteSettingsTable } from "@workspace/db";
import { ApiError, getErrorMessage } from "./http";
import { logger } from "./logger";
import QRCode from "qrcode";

type MailTransportInfo = {
  transporter: Transporter;
  fromEmail: string;
};

// تقليل مهلة الاتصال لعدم تعليق السيرفر (10 ثوانٍ كحد أقصى)
const SMTP_CONNECTION_TIMEOUT_MS = 10000;
const SMTP_GREETING_TIMEOUT_MS = 10000;
const SMTP_SOCKET_TIMEOUT_MS = 10000;
const SMTP_SEND_TIMEOUT_MS = 15000;
const DEFAULT_FRONTEND_URL = process.env.FRONTEND_URL?.trim() || "https://arkan-platform.onrender.com";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatMultilineText(value?: string | null): string {
  const normalized = (value ?? "").trim();
  if (!normalized) return "";
  return escapeHtml(normalized).replace(/\r?\n/g, "<br />");
}

function safeName(name?: string): string {
  const trimmed = (name ?? "").trim();
  return trimmed || "عميلنا العزيز";
}

function closeTransporter(transporter: Transporter) {
  if ("close" in transporter && typeof transporter.close === "function") {
    transporter.close();
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, onTimeout?: () => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      onTimeout?.();
      reject(new Error(`SMTP send timeout after ${ms}ms`));
    }, ms);

    void promise
      .then((result) => {
        clearTimeout(timeoutId);
        resolve(result);
      })
      .catch((error) => {
        clearTimeout(timeoutId);
        reject(error);
      });
  });
}

function toMailError(error: unknown): ApiError {
  const rawMessage = getErrorMessage(error, "تعذر إرسال البريد الإلكتروني حالياً");
  const normalized = rawMessage.toLowerCase();

  if (
    normalized.includes("timeout")
    || normalized.includes("timed out")
    || normalized.includes("etimedout")
    || normalized.includes("greetingneverreceived")
    || normalized.includes("enetunreach")
  ) {
    return new ApiError(
      503,
      "تعذر إرسال البريد الإلكتروني بسبب مشكلة في الاتصال بخادم البريد. يرجى المحاولة مرة أخرى.",
      { code: "SMTP_TIMEOUT", cause: error }
    );
  }

  if (normalized.includes("auth") || normalized.includes("invalid login") || normalized.includes("sender denied")) {
    return new ApiError(503, "فشل المصادقة مع خادم البريد أو أن البريد المُرسل غير موثق.", {
      code: "SMTP_AUTH_FAILED",
      cause: error,
    });
  }

  return new ApiError(503, rawMessage, { code: "MAIL_SEND_FAILED", cause: error });
}

async function getMailTransport(): Promise<MailTransportInfo> {
  const [settings] = await db.select().from(siteSettingsTable).limit(1);
  
  // بيانات تسجيل الدخول لسيرفر Brevo
  const smtpUser = settings?.emailUser?.trim() || process.env.SMTP_USER?.trim() || process.env.EMAIL_USER?.trim();
  const smtpPass = settings?.emailPass?.trim() || process.env.SMTP_PASS?.trim() || process.env.EMAIL_PASS?.trim();

  if (!smtpUser || !smtpPass) {
    throw new ApiError(503, "إعدادات البريد الإلكتروني غير مكتملة. يرجى إضافة بيانات SMTP.", {
      code: "MAIL_NOT_CONFIGURED",
    });
  }

  // 🔴 الإيميل الفعلي اللي هيظهر للعميل (يجب أن يكون هو نفس الإيميل الموثق في Brevo)
  const senderEmail = "support.arkan.web@gmail.com";

  // التعرف التلقائي على ما إذا كان المستخدم يود استخدام Brevo
  const isBrevo = smtpUser.includes("smtp-brevo.com") || smtpUser.includes("@smtp-brevo.com") || (process.env.SMTP_HOST?.includes("brevo.com") ?? false);

  const host = process.env.SMTP_HOST?.trim() || (isBrevo ? "smtp-relay.brevo.com" : "smtp.gmail.com");
  
  // 🔴 إجبار السيرفر على استخدام بورت 2525 في حالة Brevo لتخطي حظر Render
  const port = Number(process.env.SMTP_PORT || (isBrevo ? 2525 : 465));
  const secure = port === 465; // بورت 465 آمن بشكل مباشر، باقي البورتات بتستخدم TLS

  return {
    fromEmail: senderEmail, // ده الإيميل اللي هيظهر للمستلم (support.arkan.web@gmail.com)
    transporter: nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user: smtpUser, // ده يوزر الدخول بتاع Brevo (b4f52d001@smtp-brevo.com)
        pass: smtpPass, // الباسورد الطويل
      },
      pool: false,
      family: 4, // إجبار السيرفر على استخدام IPv4 لمنع أخطاء الشبكة على Render
      connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
      greetingTimeout: SMTP_GREETING_TIMEOUT_MS,
      socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
      dnsTimeout: SMTP_CONNECTION_TIMEOUT_MS,
    } as any),
  };
}

async function sendEmail(options: { to: string; subject: string; html: string; }) {
  const { transporter, fromEmail } = await getMailTransport();

  try {
    await withTimeout(
      transporter.sendMail({
        from: `"أركان-ويب " <${fromEmail}>`,
        to: options.to,
        subject: options.subject,
        html: options.html,
      }),
      SMTP_SEND_TIMEOUT_MS,
      () => closeTransporter(transporter),
    );
  } catch (error) {
    logger.error({ err: error, subject: options.subject, to: options.to }, "Email delivery failed");
    throw toMailError(error);
  } finally {
    closeTransporter(transporter);
  }
}

export async function sendCertificateEmail(options: {
  to: string;
  recipientName: string;
  certificateName: string;
  serialNumber: string;
  validationUrl: string;
  fileName: string;
  pdf: Buffer;
  png?: Buffer;
  subject?: string;
  language?: "ar" | "en";
  trainingHours?: number | null;
  issueDate?: Date | null;
  issuerName?: string | null;
  websiteUrl?: string | null;
}): Promise<{ messageId?: string; accepted: string[]; response: string }> {
  const { transporter, fromEmail } = await getMailTransport();
  const recipientName = escapeHtml(options.recipientName);
  const certificateName = escapeHtml(options.certificateName);
  const serialNumber = escapeHtml(options.serialNumber);
  const validationUrl = escapeHtml(options.validationUrl);
  const subject = options.subject?.trim()
    || (options.language === "en"
      ? `Your ${options.certificateName} Certificate Is Ready! | ARKAN WEB 🧡`
      : "شهادتك الرسمية أصبحت جاهزة! | ARKAN WEB 🧡");
  const isEnglish = options.language === "en";
  const issuerName = escapeHtml(options.issuerName?.trim() || "Arkan Web");
  const issueDate = options.issueDate
    ? options.issueDate.toLocaleDateString(options.language === "en" ? "en-US" : "ar-EG", {
      year: "numeric",
      month: "long",
      day: "numeric",
    })
    : "";
  const trainingHours = Number.isInteger(options.trainingHours) && Number(options.trainingHours) > 0
    ? Number(options.trainingHours)
    : null;

  try {
    const qrBuffer = await QRCode.toBuffer(options.validationUrl, {
      type: "png",
      width: 320,
      margin: 2,
      errorCorrectionLevel: "H",
    });
    const result = await withTimeout(
      transporter.sendMail({
        from: `"أركان-ويب " <${fromEmail}>`,
        to: options.to,
        subject,
        html: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>ARKAN WEB - Certificate</title>
</head>
<body style="margin:0;padding:0;background-color:#eef1f5;font-family:Arial,Tahoma,sans-serif;">
<div style="display:none;font-size:1px;color:#eef1f5;line-height:1px;">شهادتك الرسمية من ARKAN WEB أصبحت جاهزة.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eef1f5;padding:28px 10px;">
<tr><td align="center">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;">
<tr><td style="background:#0a192b;padding:30px 25px;text-align:center;">
<div dir="ltr" style="font-size:29px;font-weight:900;letter-spacing:3px;color:#ffffff;text-align:right;">ARKAN <span style="color:#e28a43;">WEB</span></div>
<div style="font-size:10px;letter-spacing:3px;color:#dca16e;margin-top:7px;">${issuerName}</div>
<div style="height:1px;background:#34455a;margin-top:23px;"></div>
<div style="font-size:34px;margin-top:24px;color:#e5a064;">✦</div>
<h1 style="font-size:27px;color:#ffffff;margin:8px 0;">CONGRATULATIONS!</h1>
<p style="font-size:12px;letter-spacing:2px;color:#e5a064;margin:0;">YOUR ACHIEVEMENT MATTERS</p>
</td></tr>
<tr><td style="padding:32px 28px;text-align:right;color:#25364b;">
<h2 style="font-size:23px;color:#172e49;margin:0 0 20px;">شهادتك أصبحت جاهزة!</h2>
<p style="font-size:15px;line-height:2;color:#4d5c6e;">مرحبًا <strong>${recipientName}</strong>،</p>
<p style="font-size:15px;line-height:2;color:#4d5c6e;">يسعد فريق <strong>ARKAN WEB</strong> أن يهنئك بمناسبة إتمام دورة <strong>${certificateName}</strong>. نحن سعداء بكونك جزءًا من هذه التجربة، ونتمنى لك مزيدًا من النجاح والتقدم.</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f6f2ec;border:1px solid #e7ddd0;border-radius:10px;">
<tr><td style="padding:22px;text-align:right;">
<p style="font-size:11px;letter-spacing:2px;color:#b8793e;font-weight:bold;margin:0 0 12px;">YOUR ACHIEVEMENT</p>
<h2 style="font-size:21px;color:#172e49;margin:0 0 18px;">${certificateName}</h2>
<p style="font-size:13px;color:#65758a;margin:8px 0;">Recipient</p>
<p style="font-size:15px;font-weight:bold;color:#172e49;margin:0;">${recipientName}</p>
<p style="font-size:13px;color:#65758a;margin:15px 0 6px;">Certificate ID</p>
<p style="font-size:14px;font-weight:bold;color:#172e49;margin:0;direction:ltr;text-align:right;">${serialNumber}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
${issueDate ? `<tr><td style="padding-top:18px;border-top:1px solid #ded2c3;"><span style="font-size:13px;color:#65758a;">Issue Date</span></td>
<td align="left" style="padding-top:18px;border-top:1px solid #ded2c3;"><strong style="font-size:14px;color:#263244;">${escapeHtml(issueDate)}</strong></td></tr>` : ""}
${trainingHours === null ? "" : `<tr><td style="padding-top:18px;border-top:1px solid #ded2c3;"><span style="font-size:13px;color:#65758a;">Training Hours</span></td>
<td align="left" style="padding-top:18px;border-top:1px solid #ded2c3;"><strong style="font-size:23px;color:#d47b37;">${trainingHours} HOURS</strong></td></tr>`}
</table>
</td></tr></table>
<div style="text-align:center;padding:22px 12px;margin-top:15px;border:1px solid #e8e1d7;border-radius:9px;">
<img src="cid:certificate-qr" alt="QR للتحقق من الشهادة" width="120" height="120" style="display:block;width:120px;height:120px;margin:0 auto 10px;border:0;">
<p style="font-size:15px;font-weight:bold;color:#172e49;margin:8px 0;">Your Official Certificate</p>
<p style="font-size:12px;color:#68778a;line-height:1.8;margin:0;">ستجد شهادتك الرسمية مرفقة بهذه الرسالة بصيغة PNG وبجودة عالية.</p>
</div>
<div style="text-align:center;padding:26px 0 12px;">
<a href="${validationUrl}" style="display:inline-block;background:#d47b37;color:#ffffff;text-decoration:none;padding:15px 30px;border-radius:6px;font-size:13px;font-weight:bold;letter-spacing:1px;">VERIFY YOUR CERTIFICATE</a>
</div>
<p style="font-size:13px;line-height:1.9;text-align:center;color:#68778a;">نتمنى لك دوام النجاح والتوفيق في رحلتك التعليمية والمهنية.</p>
</td></tr>
<tr><td style="background:#0a192b;padding:26px 20px;text-align:center;">
<p style="font-size:20px;font-weight:900;letter-spacing:2px;color:#ffffff;margin:0;">ARKAN WEB</p>
<p style="font-size:10px;letter-spacing:2px;color:#dca16e;margin:8px 0 15px;">DIGITAL SOLUTIONS &amp; DEVELOPMENT</p>
<div style="height:1px;background:#34455a;"></div>
<p style="font-size:11px;color:#aab8c9;margin:15px 0 0;">Creating Digital Experiences.</p>
<p style="font-size:11px;color:#dca16e;margin:8px 0 0;">Thank you for being part of our journey 🧡</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
        text: isEnglish
          ? `Dear ${options.recipientName},\n\nYour certificate for ${options.certificateName} is ready.\nCertificate ID: ${options.serialNumber}${trainingHours === null ? "" : `\nTraining Hours: ${trainingHours}`}\nVerify: ${options.validationUrl}`
          : `مرحبًا ${options.recipientName}،\n\nشهادتك لدورة ${options.certificateName} أصبحت جاهزة.\nكود الشهادة: ${options.serialNumber}${trainingHours === null ? "" : `\nعدد ساعات التدريب: ${trainingHours}`}\nالتحقق: ${options.validationUrl}`,
        attachments: [
          { filename: options.fileName, content: options.pdf, contentType: "application/pdf" },
          ...(options.png
            ? [{ filename: options.fileName.replace(/\.pdf$/i, ".png"), content: options.png, contentType: "image/png" }]
            : []),
          {
            filename: `QR-${options.serialNumber}.png`,
            content: qrBuffer,
            contentType: "image/png",
            cid: "certificate-qr",
          },
        ],
      }),
      SMTP_SEND_TIMEOUT_MS,
      () => closeTransporter(transporter),
    );
    return {
      messageId: typeof result.messageId === "string" ? result.messageId : undefined,
      accepted: Array.isArray(result.accepted) ? result.accepted.map(String) : [],
      response: typeof result.response === "string" ? result.response : "",
    };
  } catch (error) {
    logger.error({ err: error, subject, to: options.to }, "Certificate email delivery failed");
    throw toMailError(error);
  } finally {
    closeTransporter(transporter);
  }
}

// ==========================================
// قوالب التصميم الفخمة (Ultra-Premium HTML)
// ==========================================

function createBaseEmail({
  title, preheader, brandLine, content, accent, background,
}: {
  title: string; preheader: string; brandLine: string; content: string; accent: string; background: string;
}): string {
  return `
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        * { box-sizing: border-box; }
        body { margin: 0; padding: 0; background-color: #f8fafc; font-family: 'Cairo', -apple-system, sans-serif; color: #0f172a; -webkit-font-smoothing: antialiased; }
        .wrap { width: 100%; padding: 40px 15px; }
        .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 24px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 20px 40px -15px rgba(0,0,0,0.05); }
        .header { padding: 40px 32px 30px; background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: #fff; text-align: right; }
        .brand { font-weight: 800; font-size: 16px; color: ${accent}; letter-spacing: 0.5px; text-transform: uppercase; }
        .title { margin: 16px 0 0; font-size: 26px; font-weight: 800; line-height: 1.4; color: #ffffff; }
        .content { padding: 32px; background: #ffffff; }
        .content p { margin: 0 0 16px; color: #334155; font-size: 16px; line-height: 1.8; font-weight: 600; }
        .muted { color: #64748b !important; font-size: 14px; font-weight: 400 !important; }
        .panel { margin: 24px 0; padding: 20px; border-radius: 16px; background: #f8fafc; border: 1px solid #e2e8f0; }
        .payment-box { margin: 24px 0; padding: 24px; border-radius: 16px; background: linear-gradient(to left, #f8fafc, #ffffff); border-right: 4px solid ${accent}; box-shadow: 0 4px 12px rgba(0,0,0,0.02); border-left: 1px solid #e2e8f0; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; }
        .payment-box p { color: #0f172a; }
        .otp-card { margin: 32px 0; padding: 32px 24px; border-radius: 20px; text-align: center; background: #f8fafc; border: 1px dashed #cbd5e1; }
        .otp-label { margin-bottom: 12px; color: #64748b; font-size: 14px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; }
        .otp-code { display: inline-block; padding: 12px 32px; border-radius: 16px; background: #ffffff; border: 2px solid ${accent}; color: ${accent}; font-size: 36px; letter-spacing: 12px; font-weight: 800; font-family: ui-monospace, monospace; box-shadow: 0 8px 20px -8px ${accent}40; }
        .button { display: inline-block; padding: 16px 32px; border-radius: 12px; background: ${accent}; color: #ffffff !important; text-decoration: none; font-weight: 700; font-size: 16px; transition: opacity 0.2s; text-align: center; width: 100%; box-shadow: 0 8px 16px -4px ${accent}40; }
        .footer { padding: 24px 32px; border-top: 1px solid #e2e8f0; background: #f8fafc; color: #94a3b8; font-size: 13px; text-align: center; font-weight: 600; }
        .preheader { display:none!important; visibility:hidden; opacity:0; color:transparent; height:0; width:0; overflow:hidden; }
        @media (max-width: 600px) {
          .wrap { padding: 20px 10px; }
          .header, .content, .footer { padding: 24px 20px; }
          .title { font-size: 22px; }
          .otp-code { font-size: 28px; letter-spacing: 8px; width: 100%; padding: 12px 16px; }
        }
      </style>
    </head>
    <body>
      <span class="preheader">${escapeHtml(preheader)}</span>
      <div class="wrap">
        <div class="card">
          <div class="header">
            <div class="brand">${escapeHtml(brandLine)}</div>
            <h1 class="title">${escapeHtml(title)}</h1>
          </div>
          <div class="content">
            ${content}
          </div>
          <div class="footer">
            &copy; ${new Date().getFullYear()} أركان — جميع الحقوق محفوظة.
          </div>
        </div>
      </div>
    </body>
    </html>
  `;
}

function createOtpContent(params: { greeting: string; intro: string; otp: string; helperText: string; footerNote: string; }) {
  return `
    <p>${escapeHtml(params.greeting)}</p>
    <p>${escapeHtml(params.intro)}</p>
    <div class="otp-card">
      <div class="otp-label">رمز التحقق الآمن</div>
      <div class="otp-code">${escapeHtml(params.otp)}</div>
    </div>
    <div class="panel">
      <p style="margin:0;" class="muted">${escapeHtml(params.helperText)}</p>
    </div>
    <p class="muted">${escapeHtml(params.footerNote)}</p>
  `;
}

export async function sendSignupOtpEmail(to: string, otp: string, name?: string) {
  const userName = safeName(name);
  const title = `مرحباً بك في أركان، خطوة واحدة متبقية`;
  const content = createOtpContent({
    greeting: `أهلاً بك يا ${userName}،`,
    intro: "سعداء بانضمامك إلى منصة أركان-ويب. يرجى استخدام رمز التحقق أدناه لتفعيل حسابك والبدء في استخدام خدماتنا.",
    otp,
    helperText: "الرمز صالح لمدة 5 دقائق فقط. نرجو عدم مشاركة هذا الرمز مع أي شخص لضمان أمان حسابك.",
    footerNote: "إذا لم تقم بإنشاء هذا الحساب، يمكنك تجاهل هذه الرسالة بأمان.",
  });

  const html = createBaseEmail({ title, preheader: `رمز تفعيل الحساب: ${otp}`, brandLine: "أركان-ويب | حماية الحساب", content, accent: "#3b82f6", background: "#f8fafc" });
  await sendEmail({ to, subject: "تفعيل حسابك في أركان", html });
}

export async function sendResetPasswordOtpEmail(to: string, otp: string, name?: string) {
  const userName = safeName(name);
  const title = `طلب إعادة تعيين كلمة المرور`;
  const content = createOtpContent({
    greeting: `أهلاً بك يا ${userName}،`,
    intro: "لقد تلقينا طلباً لإعادة تعيين كلمة المرور الخاصة بحسابك. يرجى استخدام الرمز أدناه لإكمال العملية.",
    otp,
    helperText: "تنتهي صلاحية هذا الرمز خلال 5 دقائق. إذا لم تقم بهذا الطلب، يرجى تجاهل الرسالة.",
    footerNote: "فريق أركان لن يطلب منك كلمة المرور أو رمز التحقق بأي شكل من الأشكال.",
  });

  const html = createBaseEmail({ title, preheader: `رمز إعادة تعيين كلمة المرور: ${otp}`, brandLine: "أركان | الأمان والخصوصية", content, accent: "#f59e0b", background: "#f8fafc" });
  await sendEmail({ to, subject: "رمز إعادة تعيين كلمة المرور - أركان", html });
}

export async function sendAdminLoginOtpEmail(to: string, otp: string, name?: string) {
  const title = "رمز التحقق لتسجيل دخول الإدارة";
  const content = createOtpContent({
    greeting: `أهلاً بك يا ${safeName(name)}،`,
    intro: "استخدم الرمز التالي لإكمال تسجيل دخولك إلى لوحة الإدارة.",
    otp,
    helperText: "ينتهي الرمز خلال 5 دقائق. لا تشاركه مع أي شخص.",
    footerNote: "إذا لم تطلب تسجيل الدخول، غيّر كلمة مرورك فوراً.",
  });
  const html = createBaseEmail({
    title,
    preheader: `رمز تسجيل دخول الإدارة: ${otp}`,
    brandLine: "أركان-ويب | حماية الحساب",
    content,
    accent: "#dc2626",
    background: "#f8fafc",
  });
  await sendEmail({ to, subject: "رمز التحقق لتسجيل دخول الإدارة - أركان", html });
}

function currencyLabel(currency: string): string { return currency === "SAR" ? "ر.س" : "ج.م"; }
function money(value: number, currency: string): string { return `${Math.round(value).toLocaleString("ar-EG")} ${currencyLabel(currency)}`; }
function discountedAmount(totalAmount: number, discountAmount = 0): number {
  return Math.max(0, totalAmount - discountAmount);
}

export async function sendOrderReceivedEmail(to: string, name: string, orderId: number, siteName: string) {
  const safeSiteName = escapeHtml(siteName);
  const title = `تم استلام طلبك بنجاح`;
  const content = `
    <p>أهلاً بك يا ${safeName(name)}،</p>
    <p>نشكرك على ثقتك في أركان-ويب. لقد قمنا باستلام طلبك الخاص بمشروعك، وجاري مراجعته من قبل فريق التقييم لتحديد خطة العمل.</p>
    <div class="panel">
      <p style="margin:0 0 8px;"><strong>رقم الطلب المرجعي:</strong> #${orderId}</p>
      <p style="margin:0;"><strong>اسم المشروع:</strong> ${safeSiteName}</p>
    </div>
    <p class="muted">سيتم إرسال رسالة أخرى فور اعتماد الطلب وتجهيز تفاصيل الدفع.</p>
  `;
  const html = createBaseEmail({ title, preheader: `تم استلام طلبك #${orderId} بنجاح`, brandLine: "أركان | إدارة الطلبات", content, accent: "#0ea5e9", background: "#f8fafc" });
  await sendEmail({ to, subject: `تأكيد استلام الطلب #${orderId} - أركان`, html });
}

export async function sendOrderPaymentApprovedEmail(opts: { to: string; name: string; orderId: number; siteName: string; totalAmount: number; discountAmount?: number | null; depositPercentage: number; currency: string; paymentMethodName?: string | null; paymentMethodDetails?: string | null; }) {
  const discountAmount = Math.min(Math.max(0, opts.totalAmount), Math.max(0, opts.discountAmount ?? 0));
  const amountAfterDiscount = discountedAmount(opts.totalAmount, discountAmount);
  const depositAmount = Math.round((amountAfterDiscount * opts.depositPercentage) / 100);
  const safeSiteName = escapeHtml(opts.siteName);
  const safePaymentMethodName = opts.paymentMethodName ? escapeHtml(opts.paymentMethodName) : "";
  const paymentDetailsHtml = formatMultilineText(opts.paymentMethodDetails);

  const title = `تمت الموافقة على طلبك`;
  const content = `
    <p>أهلاً بك يا ${safeName(opts.name)}،</p>
    <p>يسعدنا إخبارك بأنه تمت مراجعة طلبك والموافقة عليه. يرجى سداد <strong>الدفعة المقدمة بعد تطبيق الخصم</strong> للبدء في التنفيذ.</p>
    <div class="panel">
      <p style="margin:0 0 8px;"><strong>رقم الطلب:</strong> #${opts.orderId} | <strong>المشروع:</strong> ${safeSiteName}</p>
      ${discountAmount > 0 ? `<p style="margin:0 0 8px;"><strong>السعر الأصلي:</strong> ${money(opts.totalAmount, opts.currency)}</p><p style="margin:0 0 8px; color:#7c3aed;"><strong>قيمة الخصم:</strong> − ${money(discountAmount, opts.currency)}</p>` : ""}
      <p style="margin:0 0 8px;"><strong>${discountAmount > 0 ? "الإجمالي بعد الخصم" : "إجمالي التكلفة"}:</strong> ${money(amountAfterDiscount, opts.currency)}</p>
      <p style="margin:0; color:#0ea5e9; font-weight:800;"><strong>الدفعة المطلوبة الآن (${opts.depositPercentage}%):</strong> ${money(depositAmount, opts.currency)}</p>
    </div>
    <div class="payment-box">
      <p style="margin:0 0 12px; font-weight:800; font-size:18px;">💳 بيانات حساب الدفع ${safePaymentMethodName ? `(${safePaymentMethodName})` : ""}</p>
      <p style="margin:0; font-family: ui-monospace, monospace; font-size: 15px; font-weight: 600; white-space: pre-line; line-height: 1.6;">${paymentDetailsHtml || "الرجاء مراجعة لوحة التحكم لعرض بيانات الدفع المتاحة."}</p>
    </div>
    <p class="muted">بعد إتمام التحويل، نرجو منك إدخال بيانات التحويل عبر صفحة طلباتك ليتم البدء فوراً.</p>
  `;
  const html = createBaseEmail({ title, preheader: `تم اعتماد الطلب #${opts.orderId} — تفاصيل الدفع بالداخل`, brandLine: "أركان-ويب | الإدارة المالية", content, accent: "#8b5cf6", background: "#f8fafc" });
  await sendEmail({ to: opts.to, subject: `تم اعتماد الطلب #${opts.orderId} — تفاصيل الدفع`, html });
}

export async function sendOrderInProgressPaymentDetailsEmail(opts: { to: string; name: string; orderId: number; siteName: string; totalAmount?: number | null; discountAmount?: number | null; depositPercentage?: number | null; currency: string; paymentMethodName?: string | null; paymentMethodDetails?: string | null; }) {
  const safeSiteName = escapeHtml(opts.siteName);
  const safePaymentMethodName = opts.paymentMethodName ? escapeHtml(opts.paymentMethodName) : "";
  const paymentDetailsHtml = formatMultilineText(opts.paymentMethodDetails);
  const depositPercentage = opts.depositPercentage ?? 50;
  const discountAmount = typeof opts.totalAmount === "number"
    ? Math.min(Math.max(0, opts.totalAmount), Math.max(0, opts.discountAmount ?? 0))
    : 0;
  const amountAfterDiscount = typeof opts.totalAmount === "number"
    ? discountedAmount(opts.totalAmount, discountAmount)
    : null;
  const depositAmount = amountAfterDiscount !== null
    ? Math.round((amountAfterDiscount * depositPercentage) / 100)
    : null;

  const title = `طلبك الآن قيد التنفيذ`;
  const content = `
    <p>أهلاً بك يا ${safeName(opts.name)}،</p>
    <p>تم تحديث حالة مشروعك إلى <strong>قيد التنفيذ</strong>. ${discountAmount > 0 ? "المبالغ الموضحة أدناه محسوبة بعد تطبيق الخصم." : "لتجنب أي تأخير في سير العمل، نرجو منك إتمام عملية الدفع."}</p>
    <div class="panel">
      <p style="margin:0 0 8px;"><strong>رقم الطلب:</strong> #${opts.orderId} | <strong>المشروع:</strong> ${safeSiteName}</p>
      ${typeof opts.totalAmount === "number" && discountAmount > 0 ? `<p style="margin:0 0 8px;"><strong>السعر الأصلي:</strong> ${money(opts.totalAmount, opts.currency)}</p><p style="margin:0 0 8px; color:#7c3aed;"><strong>قيمة الخصم:</strong> − ${money(discountAmount, opts.currency)}</p>` : ""}
      ${amountAfterDiscount !== null ? `<p style="margin:0 0 8px;"><strong>${discountAmount > 0 ? "الإجمالي بعد الخصم" : "الإجمالي"}:</strong> ${money(amountAfterDiscount, opts.currency)}</p>` : ""}
      ${depositAmount !== null ? `<p style="margin:0; color:#10b981; font-weight:800;"><strong>المطلوب سداده الآن:</strong> ${money(depositAmount, opts.currency)}</p>` : ""}
    </div>
    <div class="payment-box">
      <p style="margin:0 0 12px; font-weight:800; font-size:18px;">🏦 تفاصيل حساب التحويل ${safePaymentMethodName ? `(${safePaymentMethodName})` : ""}</p>
      <p style="margin:0; font-family: ui-monospace, monospace; font-size: 15px; font-weight: 600; white-space: pre-line; line-height: 1.6;">${paymentDetailsHtml || "بيانات الحساب غير مدرجة، يرجى التواصل مع الإدارة."}</p>
    </div>
    <div style="margin-top: 32px;">
      <a class="button" href="${escapeHtml(`${DEFAULT_FRONTEND_URL}`)}" target="_blank">
        الذهاب إلى الموقع
      </a>
    </div>
  `;
  const html = createBaseEmail({ title, preheader: `طلبك #${opts.orderId} قيد التنفيذ - يرجى إتمام الدفع`, brandLine: "أركان-ويب | قيد التنفيذ", content, accent: "#10b981", background: "#f8fafc" });
  await sendEmail({ to: opts.to, subject: `مشروعك #${opts.orderId} قيد التنفيذ — بيانات التحويل`, html });
}

export async function sendOrderReceiptUploadedEmail(opts: { to: string; name: string; orderId: number; siteName: string; receiptUrl?: string | null; kind: "deposit" | "final"; }) {
  const kindLabel = opts.kind === "final" ? "النهائي" : "المقدم";
  const safeSiteName = escapeHtml(opts.siteName);
  const title = `تم استلام بيانات التحويل`;
  const content = `
    <p>أهلاً بك يا ${safeName(opts.name)}،</p>
    <p>لقد استلمنا بنجاح بيانات التحويل (<strong>الدفعة ${kindLabel === "النهائي" ? "النهائية" : "المقدمة"}</strong>) الخاصة بك، وهي الآن قيد المراجعة والمطابقة من قِبل قسم الحسابات.</p>
    <div class="panel">
      <p style="margin:0 0 8px;"><strong>رقم الطلب:</strong> #${opts.orderId}</p>
      <p style="margin:0;"><strong>اسم المشروع:</strong> ${safeSiteName}</p>
    </div>
    <p class="muted">سنقوم بتحديث حالة طلبك فور الانتهاء من التأكد من الحوالة.</p>
  `;
  const html = createBaseEmail({ title, preheader: `استلام بيانات تحويل الطلب #${opts.orderId}`, brandLine: "أركان-ويب | قسم الحسابات", content, accent: "#0ea5e9", background: "#f8fafc" });
  await sendEmail({ to: opts.to, subject: `استلام بيانات الدفع — الطلب #${opts.orderId}`, html });
}

export async function sendOrderReceiptAcceptedEmail(opts: { to: string; name: string; orderId: number; siteName: string; kind: "deposit" | "final"; }) {
  const title = `تم تأكيد التحويل بنجاح`;
  const content = `
    <p>أهلاً بك يا ${safeName(opts.name)}،</p>
    <p>نود إعلامك بأنه تم التأكد من التحويل وقبول الدفعة الخاصة بك بنجاح.</p>
    <div class="panel" style="background: #f0fdf4; border-color: #bbf7d0;">
      <p style="margin:0 0 8px; color:#15803d;"><strong>رقم الطلب:</strong> #${opts.orderId}</p>
      <p style="margin:0; color:#15803d;"><strong>المشروع:</strong> ${escapeHtml(opts.siteName)}</p>
    </div>
    <p class="muted">شكراً لتعاونك، سنوافيك بآخر تطورات المشروع قريباً.</p>
  `;
  const html = createBaseEmail({ title, preheader: `تأكيد استلام وقبول الدفعة للطلب #${opts.orderId}`, brandLine: "أركان-ويب | تأكيد الدفع", content, accent: "#22c55e", background: "#f8fafc" });
  await sendEmail({ to: opts.to, subject: `تأكيد الدفع — الطلب #${opts.orderId}`, html });
}

export async function sendOrderPhaseEmail(opts: { to: string; name: string; orderId: number; siteName: string; phase: "started" | "in_progress"; }) {
  const phaseTitle = opts.phase === "started" ? "بدء التنفيذ" : "قيد التنفيذ";
  const title = `تم تحديث حالة مشروعك`;
  const content = `
    <p>أهلاً بك يا ${safeName(opts.name)}،</p>
    <p>تم انتقال مشروعك إلى مرحلة <strong>${phaseTitle}</strong> ونعمل حالياً بجهد على إنجازه وفق أعلى معايير الجودة.</p>
    <div class="panel">
      <p style="margin:0 0 8px;"><strong>رقم الطلب:</strong> #${opts.orderId}</p>
      <p style="margin:0;"><strong>اسم المشروع:</strong> ${escapeHtml(opts.siteName)}</p>
    </div>
  `;
  const html = createBaseEmail({ title, preheader: `حالة الطلب #${opts.orderId}: ${phaseTitle}`, brandLine: "أركان-ويب | تحديثات المشروع", content, accent: "#3b82f6", background: "#f8fafc" });
  await sendEmail({ to: opts.to, subject: `تحديث الطلب #${opts.orderId} - ${phaseTitle}`, html });
}

export async function sendOrderCompletedEmail(opts: { to: string; name: string; orderId: number; siteName: string; deliveredUrl: string; requireFinalPaymentNotice: boolean; paymentMethodName?: string | null; paymentMethodDetails?: string | null; }) {
  const title = `تهانينا! تم إنجاز مشروعك`;
  const safeDeliveredUrl = escapeHtml(opts.deliveredUrl);
  const paymentDetailsHtml = formatMultilineText(opts.paymentMethodDetails);
  const notice = opts.requireFinalPaymentNotice
    ? `
      <div class="payment-box" style="border-right-color: #f59e0b; background: linear-gradient(to left, #fffbeb, #ffffff);">
        <p style="margin:0 0 8px; font-weight:800; color:#b45309; font-size:16px;">⚠️ خطوة أخيرة لاستلام كامل الملفات</p>
        <p style="margin:0 0 12px; font-weight:600;">يرجى استكمال الدفعة النهائية لتسليمك كافة الصلاحيات والبيانات.</p>
        ${paymentDetailsHtml ? `<p style="margin:0; font-family: ui-monospace, monospace; font-size: 14px; white-space: pre-line; color: #78350f;">${paymentDetailsHtml}</p>` : ""}
      </div>
    ` : "";

  const content = `
    <p>أهلاً بك يا ${safeName(opts.name)}،</p>
    <p>يسعدنا إخبارك بأنه تم الانتهاء من العمل على مشروعك بالكامل. يمكنك الآن معاينة النتيجة النهائية عبر الرابط المرفق.</p>
    <div class="panel" style="text-align: center; background: #f0fdf4; border-color: #bbf7d0;">
      <p style="margin:0 0 12px; font-weight: 800; color:#166534;">رابط المعاينة المباشر</p>
      <a href="${safeDeliveredUrl}" target="_blank" style="color:#15803d; font-weight:700; text-decoration:underline;">${safeDeliveredUrl}</a>
    </div>
    ${notice}
    <p class="muted">إذا كان لديك أي استفسار، نحن متواجدون لخدمتك دائماً.</p>
  `;
  const html = createBaseEmail({ title, preheader: `تم إنجاز طلبك #${opts.orderId} — استلم مشروعك الآن`, brandLine: "أركان | تسليم المشروع", content, accent: "#10b981", background: "#f8fafc" });
  await sendEmail({ to: opts.to, subject: `تسليم المشروع #${opts.orderId} - أركان`, html });
}

export async function sendOrderStatusUpdateEmail(to: string, name: string, orderId: number, orderName: string, status: string, message: string) {
  const ordersUrl = escapeHtml(`${DEFAULT_FRONTEND_URL}`);
  const title = `تحديث بخصوص طلبك #${orderId}`;
  const content = `
    <p>أهلاً بك يا ${escapeHtml(name)}،</p>
    <p>هنالك تحديث جديد بخصوص مشروعك: <strong>${escapeHtml(orderName)}</strong>.</p>
    <div class="panel">
      <p style="margin:0 0 8px;"><strong>الحالة الحالية:</strong> <span style="color:#2563eb; font-weight:800;">${escapeHtml(status)}</span></p>
    </div>
    <p style="font-weight:600; color:#334155; line-height: 1.8;">${formatMultilineText(message)}</p>
    <div style="margin-top: 32px;">
      <a class="button" href="${ordersUrl}" target="_blank">
        الذهاب إلى الموقع
      </a>
    </div>
  `;
  const html = createBaseEmail({ title, preheader: `تحديث جديد بخصوص طلبك #${orderId}`, brandLine: "أركان-ويب | تنبيهات النظام", content, accent: "#3b82f6", background: "#f8fafc" });
  await sendEmail({ to, subject: `تحديث الطلب #${orderId}`, html });
}

// 💬 👈 الدالة الجديدة المسؤولة عن إرسال إيميل عند رد الإدارة على رسائل الشات
export async function sendChatReplyEmail(to: string, name: string, messageContent: string) {
  const chatUrl = escapeHtml(`${DEFAULT_FRONTEND_URL}`);
  const title = `رد جديد من الدعم الفني`;
  
  // رسالة مصغرة تظهر في سطر الإيميل قبل فتحه
  const snippet = escapeHtml(messageContent).length > 40 
    ? escapeHtml(messageContent).substring(0, 40) + "..." 
    : escapeHtml(messageContent);

  const content = `
    <p>أهلاً بك يا ${safeName(name)}،</p>
    <p>لقد قام فريق الدعم الفني في أركان بالرد على استفسارك الأخير:</p>
    <div class="panel" style="background: #eff6ff; border-right: 4px solid #3b82f6;">
      <p style="margin:0; font-size: 16px; line-height: 1.6; white-space: pre-line; color: #1e3a8a;">"${escapeHtml(messageContent)}"</p>
    </div>
    <div style="margin-top: 32px;">
      <a class="button" href="${chatUrl}" target="_blank">
        الذهاب للموقع لمتابعة المحادثة
      </a>
    </div>
    <p class="muted" style="margin-top: 20px;">نحن هنا دائماً لخدمتك والرد على كافة تساؤلاتك.</p>
  `;
  const html = createBaseEmail({ 
    title, 
    preheader: `لديك رسالة جديدة: ${snippet}`, 
    brandLine: "أركان-ويب | الدعم الفني", 
    content, 
    accent: "#3b82f6", 
    background: "#f8fafc" 
  });
  
  await sendEmail({ to, subject: `رد جديد من الدعم الفني - أركان`, html });
}