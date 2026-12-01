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
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const frontendDistPath = resolve(__dirname, "../../website-builder/dist");
const frontendIndexPath = resolve(frontendDistPath, "index.html");
const sessionSecret = process.env.SESSION_SECRET?.trim();
const seoSiteOrigin = "https://arkan-platform.onrender.com";
const publicSeoPages: Record<string, { title: string; description: string }> = {
  "/": {
    title: "أركان ويب | تصميم وتطوير مواقع إلكترونية احترافية",
    description:
      "أركان ويب لتصميم وتطوير مواقع إلكترونية احترافية ومتوافقة مع الجوال، من المواقع التعريفية إلى المتاجر الإلكترونية. ابدأ مشروعك معنا.",
  },
  "/testimonials": {
    title: "آراء العملاء وتجاربهم | أركان ويب",
    description:
      "تعرّف على تجارب عملاء أركان ويب وآرائهم في خدمات تصميم وتطوير المواقع الإلكترونية.",
  },
  "/privacy": {
    title: "سياسة الخصوصية | أركان ويب",
    description: "اطّلع على سياسة الخصوصية وكيفية تعامل أركان ويب مع بياناتك.",
  },
  "/terms": {
    title: "الشروط والأحكام | أركان ويب",
    description: "الشروط والأحكام المنظمة لاستخدام منصة وخدمات أركان ويب.",
  },
  "/certificate/verify": {
    title: "التحقق من الشهادات | أركان ويب",
    description: "تحقق من صحة الشهادات الصادرة عن أركان ويب باستخدام رقم الشهادة أو رمز QR.",
  },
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
  const page = publicSeoPages[normalizedPath];
  const title = page?.title ?? "أركان ويب | خدمات رقمية";
  const description =
    page?.description ?? "منصة أركان ويب لخدمات تصميم وتطوير المواقع الإلكترونية.";
  const canonicalUrl = `${seoSiteOrigin}${normalizedPath === "/" ? "/" : normalizedPath}`;
  const robots = page ? "index,follow,max-image-preview:large" : "noindex,follow";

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
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    },
  })
);

app.use("/api", router);
app.use("/api", (_req, res) => {
  res.status(404).json({
    error: "المسار المطلوب غير موجود",
    code: "API_ROUTE_NOT_FOUND",
  });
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

  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  void readFile(frontendIndexPath, "utf8")
    .then((html) => {
      res.type("html").send(renderSeoHtml(html, req.path));
    })
    .catch(next);
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  const statusCode = isApiError(err) ? err.statusCode : 500;
  const errorCode = isApiError(err) ? err.code : "INTERNAL_SERVER_ERROR";
  const details = isApiError(err) ? err.details : undefined;

  logger.error(
    {
      err,
      statusCode,
      errorCode,
    },
    "An unhandled error occurred",
  );

  res.status(statusCode).json({
    error: err.message || "حدث خطأ في السيرفر",
    code: errorCode,
    ...(details !== undefined ? { details } : {}),
  });
});

export default app;
