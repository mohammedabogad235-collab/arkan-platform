import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import router from "./routes";
import { isApiError } from "./lib/http";
import { logger } from "./lib/logger";
import { normalizedDatabaseUrl } from "@workspace/db";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const app: Express = express();
app.disable("x-powered-by");
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const frontendDistPath = resolve(__dirname, "../../website-builder/dist");
const frontendIndexPath = resolve(frontendDistPath, "index.html");
const sessionSecret = process.env.SESSION_SECRET?.trim();
const seoSiteOrigin = "https://arkan-platform.onrender.com";
const frontendPages: Record<string, { title: string; description: string; indexable: boolean }> = {
  "/": {
    title: "أركان ويب | تصميم وتطوير مواقع إلكترونية احترافية",
    description:
      "أركان ويب لتصميم وتطوير مواقع إلكترونية احترافية ومتوافقة مع الجوال، من المواقع التعريفية إلى المتاجر الإلكترونية. ابدأ مشروعك معنا.",
    indexable: true,
  },
  "/login": {
    title: "تسجيل الدخول | أركان ويب",
    description: "سجّل الدخول إلى حسابك في منصة أركان ويب.",
    indexable: false,
  },
  "/forgot-password": {
    title: "استعادة كلمة المرور | أركان ويب",
    description: "استعد الوصول إلى حسابك في منصة أركان ويب.",
    indexable: false,
  },
  "/register": {
    title: "إنشاء حساب جديد | أركان ويب",
    description: "أنشئ حسابك وابدأ طلب خدمات تصميم المواقع من أركان ويب.",
    indexable: false,
  },
  "/verify-email": {
    title: "تأكيد البريد الإلكتروني | أركان ويب",
    description: "أكمل تأكيد بريدك الإلكتروني لحساب أركان ويب.",
    indexable: false,
  },
  "/testimonials": {
    title: "آراء العملاء وتجاربهم | أركان ويب",
    description:
      "تعرّف على تجارب عملاء أركان ويب وآرائهم في خدمات تصميم وتطوير المواقع الإلكترونية.",
    indexable: true,
  },
  "/privacy": {
    title: "سياسة الخصوصية | أركان ويب",
    description: "اطّلع على سياسة الخصوصية وكيفية تعامل أركان ويب مع بياناتك.",
    indexable: true,
  },
  "/terms": {
    title: "الشروط والأحكام | أركان ويب",
    description: "الشروط والأحكام المنظمة لاستخدام منصة وخدمات أركان ويب.",
    indexable: true,
  },
  "/certificate/verify": {
    title: "التحقق من الشهادات | أركان ويب",
    description: "تحقق من صحة الشهادات الصادرة عن أركان ويب باستخدام رقم الشهادة أو رمز QR.",
    indexable: true,
  },
  "/admin/system-status": {
    title: "حالة النظام | أركان ويب",
    description: "حالة خدمات ونظام منصة أركان ويب.",
    indexable: false,
  },
  "/order": {
    title: "طلب تصميم موقع | أركان ويب",
    description: "ابدأ طلب تصميم وتطوير موقعك الإلكتروني مع أركان ويب.",
    indexable: false,
  },
  "/account": {
    title: "حسابي | أركان ويب",
    description: "إدارة حسابك وملخص طلباتك في أركان ويب.",
    indexable: false,
  },
  "/my-orders": {
    title: "طلباتي | أركان ويب",
    description: "تابع طلبات تصميم المواقع الخاصة بك في أركان ويب.",
    indexable: false,
  },
  "/chat": {
    title: "المحادثة مع الدعم | أركان ويب",
    description: "تواصل مع فريق دعم أركان ويب.",
    indexable: false,
  },
  "/admin": {
    title: "لوحة التحكم | أركان ويب",
    description: "لوحة إدارة منصة أركان ويب.",
    indexable: false,
  },
};
const notFoundPage = {
  title: "الصفحة غير موجودة | أركان ويب",
  description: "عذراً، الصفحة التي تبحث عنها غير موجودة أو تم نقلها.",
  indexable: false,
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function replaceMetaContent(
  html: string,
  attribute: "name" | "property",
  key: string,
  content: string,
): string {
  const tagPattern = new RegExp(
    `<meta\\s+${attribute}="${key}"\\s+content="[^"]*"\\s*\\/?>`,
    "i",
  );
  return html.replace(
    tagPattern,
    `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`,
  );
}

function renderSeoHtml(html: string, requestPath: string): string {
  const normalizedPath = requestPath.replace(/\/+$/, "") || "/";
  const page = frontendPages[normalizedPath] ?? notFoundPage;
  const title = page.title;
  const description = page.description;
  const canonicalUrl = `${seoSiteOrigin}${normalizedPath === "/" ? "/" : normalizedPath}`;
  const robots = page.indexable ? "index,follow,max-image-preview:large" : "noindex,follow";

  let result = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  result = replaceMetaContent(result, "name", "description", description);
  result = replaceMetaContent(result, "name", "robots", robots);
  result = replaceMetaContent(result, "property", "og:title", title);
  result = replaceMetaContent(result, "property", "og:description", description);
  result = replaceMetaContent(result, "property", "og:url", canonicalUrl);
  result = replaceMetaContent(result, "property", "og:image", `${seoSiteOrigin}/opengraph.jpg`);
  result = replaceMetaContent(result, "name", "twitter:title", title);
  result = replaceMetaContent(result, "name", "twitter:description", description);
  result = replaceMetaContent(result, "name", "twitter:image", `${seoSiteOrigin}/opengraph.jpg`);
  return result.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
  );
}

if (process.env.NODE_ENV === "production" && (!sessionSecret || sessionSecret.length < 32)) {
  throw new Error("SESSION_SECRET must be configured with at least 32 characters in production");
}

logger.info(
  {
    frontendDistPath,
    frontendDistExists: existsSync(frontendDistPath),
    frontendIndexExists: existsSync(frontendIndexPath),
  },
  "Resolved frontend static assets path",
);

app.set("trust proxy", 1);
app.use((_req, res, next) => {
  res.removeHeader("Server");
  res.setHeader("Content-Security-Policy", [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https: wss:",
    "frame-src 'self' https:",
    "upgrade-insecure-requests",
  ].join("; "));
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

function normalizeOrigin(value: string): string {
  const url = new URL(value.trim());
  if (!["http:", "https:"].includes(url.protocol) || url.origin === "null") {
    throw new Error(`Invalid allowed origin: ${value}`);
  }
  return url.origin;
}

const configuredOrigins = [
  ...(process.env.ALLOWED_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean),
  process.env.PUBLIC_APP_URL?.trim() || "https://arkan-platform.onrender.com",
  process.env.FRONTEND_URL?.trim(),
  ...(process.env.NODE_ENV === "production"
    ? []
    : ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"]),
].filter((origin): origin is string => Boolean(origin));
const allowedOrigins = new Set(configuredOrigins.map(normalizeOrigin));
const nativeAppOrigins = new Set([
  "http://localhost",
  "https://localhost",
  "capacitor://localhost",
]);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.use((req, res, next) => {
  const origin = req.get("Origin");
  const forwardedProtocol = req.get("X-Forwarded-Proto")?.split(",")[0]?.trim();
  const requestOrigin = req.get("Host")
    ? `${forwardedProtocol || (req.secure ? "https" : "http")}://${req.get("Host")}`
    : undefined;
  if (process.env.NODE_ENV === "production" && !req.secure) {
    const httpsOrigin = req.get("Host") ? `https://${req.get("Host")}` : "";
    if (allowedOrigins.has(httpsOrigin)) {
      res.redirect(308, `${httpsOrigin}${req.originalUrl}`);
    } else {
      res.status(400).json({ error: "حصلت مشكلة" });
    }
    return;
  }
  if (
    origin &&
    !allowedOrigins.has(origin) &&
    !nativeAppOrigins.has(origin) &&
    origin !== requestOrigin
  ) {
    res.status(403).json({ error: "مصدر الطلب غير مسموح" });
    return;
  }
  next();
});

app.use(
  cors({
    origin: true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Accept",
      "Origin",
      "X-Requested-With",
      "X-CSRF-Token",
    ],
    optionsSuccessStatus: 204,
  })
);

app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true, limit: "25mb" }));

const securityTxtPath = resolve(frontendDistPath, ".well-known/security.txt");
app.get("/.well-known/security.txt", (_req, res, next) => {
  void readFile(securityTxtPath, "utf8")
    .then((contents) => res.type("text/plain").send(contents))
    .catch(next);
});

app.use(
  express.static(frontendDistPath, {
    index: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith(".html")) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
        return;
      }
      if (/[/\\]assets[/\\]/.test(filePath)) {
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      }
    },
  }),
);

const PgSession = connectPgSimple(session);
app.use(
  session({
    store: new PgSession({
      conString: normalizedDatabaseUrl,
      tableName: "session",
      createTableIfMissing: false, // تم التعديل لمنع البحث عن ملف table.sql المفقود
    }),
    secret: sessionSecret ?? "development-only-session-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 30 * 24 * 60 * 60 * 1000,
      sameSite: "lax",
    },
  })
);

app.use("/api", router);
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "حصلت مشكلة" });
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

const integratedCertificateStudioPath = resolve(__dirname, "../../website-builder/public/arkan-certificate-studio-integrated-v2.html");
app.get("/arkan-certificate-studio-integrated-v2.html", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  if (existsSync(integratedCertificateStudioPath)) {
    res.sendFile(integratedCertificateStudioPath);
    return;
  }
  next();
});

app.get(/^(?!\/api(?:\/|$)).*/, (req: Request, res: Response, next: NextFunction) => {
  if (extname(req.path)) {
    return next();
  }

  const normalizedPath = req.path.replace(/\/+$/, "") || "/";
  const isKnownPage = Object.hasOwn(frontendPages, normalizedPath);
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  void readFile(frontendIndexPath, "utf8")
    .then((html) => {
      res.status(isKnownPage ? 200 : 404).type("html").send(renderSeoHtml(html, normalizedPath));
    })
    .catch(next);
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  const statusCode = isApiError(err) ? err.statusCode : 500;
  const errorCode = isApiError(err) ? err.code : "INTERNAL_SERVER_ERROR";

  logger.error(
    {
      err,
      statusCode,
      errorCode,
    },
    "An unhandled error occurred",
  );

  res.status(statusCode).json({ error: "حصلت مشكلة" });
});

export default app;
