import { createHash } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { lt, sql } from "drizzle-orm";
import { db, rateLimitsTable } from "@workspace/db";
import { asyncHandler } from "./http";

type RateLimitOptions = {
  scope: string;
  limit: number;
  windowMs: number;
  identityFields?: string[];
};

function getIdentity(req: Request, fields: string[]): string | null {
  const body = req.body as Record<string, unknown> | undefined;
  for (const field of fields) {
    const value = body?.[field] ?? req.params[field] ?? req.query[field];
    if (typeof value === "string" && value.trim()) {
      return value.trim().toLowerCase().slice(0, 320);
    }
  }
  return null;
}

function hashedKey(scope: string, value: string): string {
  return createHash("sha256").update(`${scope}\0${value}`).digest("hex");
}

export function createRateLimiter(options: RateLimitOptions): RequestHandler {
  return asyncHandler(async (req, res, next): Promise<void> => {
    const now = new Date();
    const resetAt = new Date(now.getTime() + options.windowMs);
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const identity = getIdentity(req, options.identityFields ?? ["email", "identifier", "serial"]);
    const keys = [
      hashedKey(`${options.scope}:ip`, ip),
      ...(identity ? [hashedKey(`${options.scope}:identity`, identity)] : []),
    ];

    const records = await db.transaction(async (tx) => {
      await tx.delete(rateLimitsTable).where(lt(
        rateLimitsTable.resetAt,
        new Date(now.getTime() - 24 * 60 * 60 * 1000),
      ));

      return Promise.all(keys.map(async (key) => {
        const [record] = await tx.insert(rateLimitsTable)
          .values({ key, windowStartedAt: now, hitCount: 1, resetAt })
          .onConflictDoUpdate({
            target: rateLimitsTable.key,
            set: {
              windowStartedAt: sql`CASE WHEN ${rateLimitsTable.resetAt} <= ${now} THEN ${now} ELSE ${rateLimitsTable.windowStartedAt} END`,
              hitCount: sql`CASE WHEN ${rateLimitsTable.resetAt} <= ${now} THEN 1 ELSE ${rateLimitsTable.hitCount} + 1 END`,
              resetAt: sql`CASE WHEN ${rateLimitsTable.resetAt} <= ${now} THEN ${resetAt} ELSE ${rateLimitsTable.resetAt} END`,
            },
          })
          .returning({
            hitCount: rateLimitsTable.hitCount,
            resetAt: rateLimitsTable.resetAt,
          });
        return record;
      }));
    });

    const exceeded = records.find((record) => record.hitCount > options.limit);
    if (exceeded) {
      const retryAfter = Math.max(1, Math.ceil((exceeded.resetAt.getTime() - now.getTime()) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      res.status(429).json({ error: "محاولات كثيرة. يرجى الانتظار ثم المحاولة مجدداً." });
      return;
    }

    next();
  });
}
