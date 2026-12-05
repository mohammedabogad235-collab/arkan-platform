import { Router, type IRouter } from "express";
import { and, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import {
  couponsTable,
  db,
  ordersTable,
  packagesTable,
  paymentMethodsTable,
  siteSettingsTable,
  usersTable,
  messagesTable,
  notificationsTable,
} from "@workspace/db";
import { Api } from "@workspace/api-zod";
import {
  sendOrderCompletedEmail,
  sendOrderInProgressPaymentDetailsEmail,
  sendOrderPaymentApprovedEmail,
  sendOrderPhaseEmail,
  sendOrderReceiptAcceptedEmail,
  sendOrderReceiptUploadedEmail,
  sendOrderReceivedEmail,
  sendOrderStatusUpdateEmail,
  sendChatReplyEmail,
} from "../lib/mailer";
import { sendPushNotification } from "../lib/push";
import { asyncHandler } from "../lib/http";
import { logger } from "../lib/logger";
import { hasAdminPermission } from "../lib/access-control";

const router: IRouter = Router();

function normalizeCouponCode(code: string): string {
  return code.trim().toUpperCase();
}

function isCouponExpired(coupon: typeof couponsTable.$inferSelect): boolean {
  return Boolean(coupon.expiresAt && coupon.expiresAt.getTime() <= Date.now());
}

function calculateCouponDiscountAmount(coupon: typeof couponsTable.$inferSelect, amount: number): number {
  const rawDiscount =
    coupon.discountType === "percentage"
      ? (amount * coupon.discountValue) / 100
      : coupon.discountValue;

  return Math.min(amount, Math.max(0, Math.round(rawDiscount * 100) / 100));
}

function getOrderBalanceDue(order: typeof ordersTable.$inferSelect): number | null {
  if (order.totalAmount == null) return null;
  return Math.max(0, Number(order.totalAmount) - Number((order as any).discountAmount ?? 0));
}

function isFullyDiscountedOrder(order: typeof ordersTable.$inferSelect): boolean {
  return Number(order.totalAmount) > 0 && getOrderBalanceDue(order) === 0;
}

function isValidDeliveryUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
  } catch {
    return false;
  }
}

async function recalculateOrderCoupon(
  order: typeof ordersTable.$inferSelect,
  nextAmount: number | null | undefined,
  nextCouponCode?: string | null,
): Promise<{ couponCode: string | null; discountAmount: number | null }> {
  const rawCouponCode =
    nextCouponCode !== undefined
      ? nextCouponCode
      : order.couponCode;
  const normalizedCouponCode = rawCouponCode ? normalizeCouponCode(rawCouponCode) : null;

  if (!normalizedCouponCode) {
    return {
      couponCode: null,
      discountAmount: nextAmount != null ? order.discountAmount ?? null : null,
    };
  }

  if (nextAmount == null || nextAmount <= 0) {
    return {
      couponCode: normalizedCouponCode,
      discountAmount: 0,
    };
  }

  const [coupon] = await db.select().from(couponsTable).where(eq(couponsTable.code, normalizedCouponCode));
  if (!coupon) {
    return {
      couponCode: normalizedCouponCode,
      discountAmount: 0,
    };
  }

  if (coupon.minOrderAmount !== null && nextAmount < coupon.minOrderAmount) {
    return {
      couponCode: normalizedCouponCode,
      discountAmount: 0,
    };
  }

  return {
    couponCode: normalizedCouponCode,
    discountAmount: calculateCouponDiscountAmount(coupon, nextAmount),
  };
}

async function resolveNotificationPaymentMethod(order: typeof ordersTable.$inferSelect) {
  if (order.paymentMethodId != null) {
    const [selectedMethod] = await db.select().from(paymentMethodsTable).where(eq(paymentMethodsTable.id, order.paymentMethodId));
    if (selectedMethod) {
      return selectedMethod;
    }
  }

  const methods = await db.select().from(paymentMethodsTable).where(eq(paymentMethodsTable.isActive, true));
  return methods.find((method) => method.currency === order.currency || method.currency === "both") ?? null;
}

export function getSession(req: any): { userId?: number; role?: string } {
  const sessionRole = req.session?.role || req.user?.role;
  const sessionUserId = req.session?.userId || req.user?.id || req.user?.userId;
  
  return {
    userId: sessionUserId as number | undefined,
    role: sessionRole as string | undefined,
  };
}

async function isAdmin(req: any): Promise<boolean> {
  return hasAdminPermission(req, ["orders", "operations"]);
}

async function checkPermission(req: any, permission: "canViewMessages" | "canReplyMessages"): Promise<boolean> {
  const permissions = permission === "canViewMessages" ? ["messages", "view_messages"] : ["reply_messages"];
  return hasAdminPermission(req, permissions);
}

function formatUser(u: typeof usersTable.$inferSelect) {
  return {
    id: u.id,
    fullName: u.fullName,
    phone: u.phone,
    email: u.email,
    username: u.username,
    role: u.role,
    createdAt: u.createdAt.toISOString(),
  };
}

function formatOrderRow(row: {
  order: typeof ordersTable.$inferSelect;
  user: typeof usersTable.$inferSelect;
  pkg?: typeof packagesTable.$inferSelect | null;
  pm?: typeof paymentMethodsTable.$inferSelect | null;
}) {
  const o = row.order;
  return {
    id: o.id,
    userId: o.userId,
    siteName: o.siteName,
    siteType: o.siteType,
    details: o.details,
    packageId: o.packageId ?? null,
    customBudget: o.customBudget ?? null,
    currency: o.currency,
    paymentMethodId: o.paymentMethodId ?? null,
    status: o.status,
    depositPaid: o.depositPaid,
    finalPaid: o.finalPaid,
    totalAmount: o.totalAmount ?? null,
    depositPercentage: o.depositPercentage ?? 50,
    notes: o.notes ?? null,
    adminNotes: (o as any).adminNotes ?? null,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    transferAccount: (o as any).transferAccount ?? null,
    accountName: (o as any).accountName ?? null,
    transferAmount: (o as any).transferAmount ?? null,
    deliveredUrl: (o as any).deliveredUrl ?? null,
    couponCode: (o as any).couponCode ?? null,
    discountAmount: (o as any).discountAmount ?? null,
    user: formatUser(row.user),
    package: row.pkg
      ? { id: row.pkg.id, name: row.pkg.name, priceEgp: row.pkg.priceEgp, priceSar: row.pkg.priceSar }
      : null,
    paymentMethod: row.pm ? { id: row.pm.id, name: row.pm.name, details: row.pm.details } : null,
  };
}

async function loadOrderWithRelations(orderId: number) {
  const rows = await db
    .select({
      order: ordersTable,
      user: usersTable,
      pkg: packagesTable,
      pm: paymentMethodsTable,
    })
    .from(ordersTable)
    .leftJoin(usersTable, eq(ordersTable.userId, usersTable.id))
    .leftJoin(packagesTable, eq(ordersTable.packageId, packagesTable.id))
    .leftJoin(paymentMethodsTable, eq(ordersTable.paymentMethodId, paymentMethodsTable.id))
    .where(eq(ordersTable.id, orderId));

  const row = rows[0];
  if (!row || !row.user) return null;
  return formatOrderRow({
    order: row.order,
    user: row.user,
    pkg: row.pkg ?? null,
    pm: row.pm ?? null,
  });
}

async function getOrCreateSettings() {
  const rows = await db.select().from(siteSettingsTable).limit(1);
  if (rows.length > 0) return rows[0];
  const [row] = await db.insert(siteSettingsTable).values({}).returning();
  return row;
}

async function notifySafely(label: string, task: () => Promise<void>, context?: Record<string, unknown>) {
  try {
    await task();
  } catch (error) {
    logger.error({ err: error, ...context }, label);
  }
}

function hasSubmittedTransferDetails(order: {
  transferAccount?: string | null;
  accountName?: string | null;
  transferAmount?: string | null;
}) {
  return [order.transferAccount, order.accountName, order.transferAmount].every(
    (value) => typeof value === "string" && value.trim().length > 0,
  );
}

function getOrderStatusLabel(status: string): string {
  const statusMap: Record<string, string> = {
    pending: "قيد الانتظار",
    accepted: "مقبول",
    payment_required: "بانتظار الدفع",
    started: "بدأ التنفيذ",
    in_progress: "قيد التنفيذ",
    processing: "قيد التنفيذ",
    payment_confirmed: "تم تأكيد الدفع",
    paid: "مدفوع",
    completed: "مكتمل",
    cancelled: "ملغي",
    refunded: "مسترجع",
  };
  return statusMap[status] || status;
}

function getOrderStatusPushMessage(status: string): { title: string; body: string } {
  // ✅ رسائل عربية مطلوبة حرفياً (مع الإيموجي)
  const title = "تحديث الطلب";

  if (status === "processing" || status === "in_progress" || status === "started") {
    return { title, body: "طلبك الآن قيد التنفيذ ⏳" };
  }

  if (status === "completed") {
    return { title, body: "تم اكتمال طلبك بنجاح! 🎉" };
  }

  if (status === "payment_confirmed" || status === "paid") {
    return { title, body: "تم تأكيد الدفع لطلبك بنجاح 💸" };
  }

  return { title, body: `تم تحديث حالة طلبك إلى: ${getOrderStatusLabel(status)}` };
}

// GET /orders
router.get("/orders", async (req, res): Promise<void> => {
  const parsed = Api.ListOrdersQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const admin = await isAdmin(req);
  const { userId: sessionUserId } = getSession(req);
  if (!sessionUserId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const where: any[] = [];
  const requestedUserId = parsed.data.userId ?? null;
  const requestedStatus = parsed.data.status ?? null;

  if (admin) {
    if (requestedUserId != null) where.push(eq(ordersTable.userId, requestedUserId));
  } else {
    where.push(eq(ordersTable.userId, sessionUserId));
  }
  if (requestedStatus != null) where.push(eq(ordersTable.status, requestedStatus));

  const rows = await db
    .select({ order: ordersTable, user: usersTable, pkg: packagesTable, pm: paymentMethodsTable })
    .from(ordersTable)
    .leftJoin(usersTable, eq(ordersTable.userId, usersTable.id))
    .leftJoin(packagesTable, eq(ordersTable.packageId, packagesTable.id))
    .leftJoin(paymentMethodsTable, eq(ordersTable.paymentMethodId, paymentMethodsTable.id))
    .where(where.length ? (where.length === 1 ? where[0] : and(...where)) : undefined)
    .orderBy(ordersTable.id);

  const formatted = (Array.isArray(rows) ? rows : []).filter((r) => Boolean(r.user)).map((r) =>
    formatOrderRow({ order: r.order, user: r.user!, pkg: r.pkg ?? null, pm: r.pm ?? null })
  );

  res.json(formatted);
});

// POST /orders
router.post("/orders", asyncHandler(async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const parsed = Api.CreateOrderBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (!user) { res.status(401).json({ error: "غير مصرح" }); return; }

  const settings = await getOrCreateSettings();
  const depositPct = settings.depositPercentageValue ?? 50;
  const couponCode = parsed.data.couponCode ? normalizeCouponCode(parsed.data.couponCode) : null;

  const creation = await db.transaction(async (tx) => {
    if (couponCode) {
      const [coupon] = await tx.select().from(couponsTable).where(eq(couponsTable.code, couponCode));
      if (!coupon) return { error: "كود الخصم غير موجود أو غير صحيح" };
      if (!coupon.isActive) return { error: "هذا الكود غير مفعّل حالياً" };
      if (isCouponExpired(coupon)) return { error: "انتهت صلاحية كود الخصم" };
      if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
        return { error: "تم استنفاد الحد الأقصى لاستخدام هذا الكود" };
      }

      let estimatedAmount: number | null = parsed.data.customBudget ?? null;
      if (estimatedAmount === null && parsed.data.packageId != null) {
        const [selectedPackage] = await tx.select().from(packagesTable).where(eq(packagesTable.id, parsed.data.packageId));
        if (selectedPackage) {
          estimatedAmount =
            parsed.data.currency === "SAR"
              ? selectedPackage.priceSar
              : selectedPackage.priceEgp;
        }
      }
      if (
        estimatedAmount !== null
        && coupon.minOrderAmount !== null
        && estimatedAmount < coupon.minOrderAmount
      ) {
        return { error: `الحد الأدنى للطلب ${coupon.minOrderAmount} لاستخدام هذا الكود` };
      }

      const [reservedCoupon] = await tx.update(couponsTable)
        .set({ usedCount: sql`${couponsTable.usedCount} + 1` })
        .where(and(
          eq(couponsTable.id, coupon.id),
          eq(couponsTable.isActive, true),
          or(isNull(couponsTable.maxUses), lt(couponsTable.usedCount, couponsTable.maxUses)),
          or(isNull(couponsTable.expiresAt), gt(couponsTable.expiresAt, new Date())),
        ))
        .returning({ id: couponsTable.id });
      if (!reservedCoupon) return { error: "لم يعد كود الخصم متاحاً" };
    }

    const [order] = await tx.insert(ordersTable).values({
      userId,
      siteName: parsed.data.siteName,
      siteType: parsed.data.siteType,
      details: parsed.data.details,
      packageId: parsed.data.packageId ?? null,
      customBudget: parsed.data.customBudget ?? null,
      currency: parsed.data.currency,
      paymentMethodId: parsed.data.paymentMethodId ?? null,
      status: "pending",
      depositPaid: false,
      finalPaid: false,
      depositPercentage: depositPct,
      couponCode,
    } as any).returning();
    return { order };
  });

  if ("error" in creation) {
    res.status(400).json({ error: creation.error });
    return;
  }
  const { order } = creation;

  await notifySafely("Failed to send order received email", async () => {
    await sendOrderReceivedEmail(user.email, user.fullName, order.id, order.siteName);
  }, { orderId: order.id, userId: user.id });

  const full = await loadOrderWithRelations(order.id);
  res.status(201).json(full ?? { id: order.id });
}));

// GET /orders/:id
router.get("/orders/:id", async (req, res): Promise<void> => {
  const params = Api.GetOrderParams.safeParse({ id: parseInt(req.params.id as string, 10) });
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const admin = await isAdmin(req);
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const order = await loadOrderWithRelations(params.data.id);
  if (!order) { res.status(404).json({ error: "الطلب غير موجود" }); return; }

  if (!admin && order.userId !== userId) { res.status(403).json({ error: "غير مصرح" }); return; }
  res.json(order);
});

// DELETE /orders/:id
router.delete("/orders/:id", asyncHandler(async (req, res): Promise<void> => {
  const orderId = parseInt(req.params.id as string, 10);
  if (isNaN(orderId)) { res.status(400).json({ error: "معرف الطلب غير صالح" }); return; }

  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const admin = await isAdmin(req);
  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  if (!order) { res.status(404).json({ error: "الطلب غير موجود" }); return; }

  if (!admin && order.userId !== userId) {
    res.status(403).json({ error: "غير مصرح لك بحذف هذا الطلب" });
    return;
  }

  try {
    await db.transaction(async (tx) => {
      const normalizedCouponCode = order.couponCode ? normalizeCouponCode(order.couponCode) : null;

      if (normalizedCouponCode) {
        await tx.update(couponsTable)
          .set({ usedCount: sql`${couponsTable.usedCount} - 1` })
          .where(and(eq(couponsTable.code, normalizedCouponCode), gt(couponsTable.usedCount, 0)));
      }

      await tx.delete(ordersTable).where(eq(ordersTable.id, orderId));
    });

    res.status(200).json({ success: true, id: orderId });
  } catch (err) {
    logger.error({ err, orderId, userId }, "Failed to delete order");
    res.status(500).json({ error: "حدث خطأ أثناء حذف الطلب" });
  }
}));

// POST /orders/:id/receipt 
router.post("/orders/:id/receipt", async (req, res): Promise<void> => {
  const orderId = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(orderId)) { res.status(400).json({ error: "معرف غير صالح" }); return; }

  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const {
    transferAccount,
    accountName,
    transferAmount,
  } = req.body as {
    transferAccount?: string;
    accountName?: string;
    transferAmount?: string | number;
  };

  const normalizedTransferAccount = typeof transferAccount === "string" ? transferAccount.trim() : "";
  const normalizedAccountName = typeof accountName === "string" ? accountName.trim() : "";
  const normalizedTransferAmount =
    typeof transferAmount === "number"
      ? String(transferAmount)
      : typeof transferAmount === "string"
        ? transferAmount.trim()
        : "";

  if (!normalizedTransferAccount || !normalizedAccountName || !normalizedTransferAmount) {
    res.status(400).json({ error: "بيانات التحويل مطلوبة بالكامل" }); return;
  }

  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  if (!order) { res.status(404).json({ error: "الطلب غير موجود" }); return; }
  if (order.userId !== userId) { res.status(403).json({ error: "غير مصرح" }); return; }
  if (isFullyDiscountedOrder(order)) {
    res.status(409).json({ error: "غطّى كوبون الخصم كامل قيمة الطلب، ولا توجد دفعة مستحقة" });
    return;
  }

  const [updated] = await db
    .update(ordersTable)
    .set({
      transferAccount: normalizedTransferAccount,
      accountName: normalizedAccountName,
      transferAmount: normalizedTransferAmount,
    } as any)
    .where(eq(ordersTable.id, orderId))
    .returning();
    
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, order.userId));

  if (user) {
    await db.insert(notificationsTable).values({
      userId: 1, 
      message: `تم إرفاق بيانات دفع جديدة للطلب #${order.id}`,
    } as any);

    await notifySafely("Failed to send receipt uploaded email", async () => {
      await sendOrderReceiptUploadedEmail({
        to: user.email, name: user.fullName, orderId, siteName: order.siteName, kind: "deposit",
      });
    });
  }
  res.json(updated);
});

// POST /orders/:id/final-receipt 
router.post("/orders/:id/final-receipt", async (req, res): Promise<void> => {
  const orderId = parseInt(req.params.id as string, 10);
  if (isNaN(orderId)) { res.status(400).json({ error: "معرف غير صالح" }); return; }

  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const {
    transferAccount,
    accountName,
    transferAmount,
  } = req.body as {
    transferAccount?: string;
    accountName?: string;
    transferAmount?: string | number;
  };

  const normalizedTransferAccount = typeof transferAccount === "string" ? transferAccount.trim() : "";
  const normalizedAccountName = typeof accountName === "string" ? accountName.trim() : "";
  const normalizedTransferAmount = typeof transferAmount === "number" ? String(transferAmount) : typeof transferAmount === "string" ? transferAmount.trim() : "";

  if (!normalizedTransferAccount || !normalizedAccountName || !normalizedTransferAmount) { 
    res.status(400).json({ error: "بيانات التحويل مطلوبة بالكامل" }); return; 
  }

  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  if (!order) { res.status(404).json({ error: "الطلب غير موجود" }); return; }
  if (order.userId !== userId) { res.status(403).json({ error: "غير مصرح" }); return; }
  if (isFullyDiscountedOrder(order)) {
    res.status(409).json({ error: "غطّى كوبون الخصم كامل قيمة الطلب، ولا توجد دفعة مستحقة" });
    return;
  }

  const [updated] = await db.update(ordersTable).set({ 
    transferAccount: normalizedTransferAccount,
    accountName: normalizedAccountName,
    transferAmount: normalizedTransferAmount,
  } as any).where(eq(ordersTable.id, orderId)).returning();
  
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, order.userId));

  if (user) {
    await db.insert(notificationsTable).values({
      userId: 1, 
      message: `تأكيد دفعة نهائية للطلب #${order.id}`,
    } as any);

    await notifySafely("Failed to send final receipt uploaded email", async () => {
      await sendOrderReceiptUploadedEmail({
        to: user.email, name: user.fullName, orderId, siteName: order.siteName, kind: "final",
      });
    });
  }
  res.json(updated);
});

// POST /orders/:id/cancel
router.post("/orders/:id/cancel", async (req, res): Promise<void> => {
  const orderId = parseInt(req.params.id as string, 10);
  if (isNaN(orderId)) { res.status(400).json({ error: "معرف غير صالح" }); return; }

  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  if (!order) { res.status(404).json({ error: "الطلب غير موجود" }); return; }
  if (order.userId !== userId) { res.status(403).json({ error: "غير مصرح" }); return; }

  const [updated] = await db.update(ordersTable).set({ status: "cancelled" }).where(eq(ordersTable.id, orderId)).returning();
  res.json(updated);
});

// POST /orders/:id/apply-coupon
router.post("/orders/:id/apply-coupon", asyncHandler(async (req, res): Promise<void> => {
  const orderId = parseInt(req.params.id as string, 10);
  if (isNaN(orderId)) { res.status(400).json({ error: "معرف الطلب غير صالح" }); return; }

  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const { code } = req.body as { code?: string };
  if (!code || typeof code !== "string") { res.status(400).json({ error: "كود الخصم مطلوب" }); return; }

  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  if (!order) { res.status(404).json({ error: "الطلب غير موجود" }); return; }
  if (order.userId !== userId) { res.status(403).json({ error: "غير مصرح لك بتعديل هذا الطلب" }); return; }

  const normalized = normalizeCouponCode(code);
  const [coupon] = await db.select().from(couponsTable).where(eq(couponsTable.code, normalized));
  
  if (!coupon) { res.status(404).json({ error: "كود الخصم غير صحيح أو غير موجود" }); return; }
  if (!coupon.isActive) { res.status(400).json({ error: "هذا الكود غير مفعّل حالياً" }); return; }
  if (isCouponExpired(coupon)) { res.status(400).json({ error: "عذراً، لقد انتهت صلاحية هذا الكود" }); return; }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) { res.status(400).json({ error: "تم استنفاد الحد الأقصى لاستخدام هذا الكود" }); return; }

  if (order.totalAmount == null || order.totalAmount <= 0) {
    res.status(400).json({ error: "لا يمكن تطبيق كود الخصم قبل أن تقوم الإدارة بتحديد السعر الإجمالي للطلب." }); return;
  }

  const amount = order.totalAmount;
  if (coupon.minOrderAmount !== null && amount < coupon.minOrderAmount) {
    res.status(400).json({ error: `يجب أن يكون إجمالي الطلب ${coupon.minOrderAmount} على الأقل لاستخدام هذا الكود` }); return;
  }

  const discountAmount = calculateCouponDiscountAmount(coupon, amount);
  const previousCouponCode = order.couponCode ? normalizeCouponCode(order.couponCode) : null;

  try {
    await db.transaction(async (tx) => {
      if (previousCouponCode && previousCouponCode !== normalized) {
        const [previousCoupon] = await tx.select().from(couponsTable).where(eq(couponsTable.code, previousCouponCode));
        if (previousCoupon && previousCoupon.usedCount > 0) {
          await tx.update(couponsTable).set({ usedCount: previousCoupon.usedCount - 1 }).where(eq(couponsTable.id, previousCoupon.id));
        }
      }

      await tx.update(ordersTable).set({ couponCode: normalized, discountAmount } as any).where(eq(ordersTable.id, orderId));

      if (previousCouponCode !== normalized) {
        await tx.update(couponsTable).set({ usedCount: coupon.usedCount + 1 }).where(eq(couponsTable.id, coupon.id));
      }
    });

    const full = await loadOrderWithRelations(orderId);
    res.json(full);
  } catch (err) {
    logger.error({ err, orderId, code }, "Failed to apply coupon transaction");
    res.status(500).json({ error: "حدث خطأ أثناء تطبيق الكوبون، يرجى المحاولة مرة أخرى." });
  }
}));

// PATCH /orders/:id
router.patch("/orders/:id", asyncHandler(async (req, res): Promise<void> => {
  if (!(await isAdmin(req))) { res.status(403).json({ error: "غير مصرح" }); return; }

  const orderId = parseInt(req.params.id as string, 10);
  if (isNaN(orderId)) { res.status(400).json({ error: "معرف الطلب غير صالح" }); return; }

  const [originalOrder] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  if (!originalOrder) { res.status(404).json({ error: "الطلب غير موجود" }); return; }

  const parsed = Api.UpdateOrderBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const body = req.body as Record<string, unknown>;
  const updateData: Record<string, unknown> = { ...parsed.data };

  if (typeof body.deliveredUrl === "string") updateData.deliveredUrl = body.deliveredUrl.trim();
  if (body.deliveredUrl === null) updateData.deliveredUrl = null;
  if (typeof body.transferAccount === "string" || body.transferAccount === null) updateData.transferAccount = body.transferAccount;
  if (typeof body.accountName === "string" || body.accountName === null) updateData.accountName = body.accountName;
  if (typeof body.transferAmount === "string" || body.transferAmount === null || typeof body.transferAmount === "number") {
    updateData.transferAmount = body.transferAmount === null ? null : String(body.transferAmount);
  }
  if (typeof body.paymentMethodId === "number" || body.paymentMethodId === null) updateData.paymentMethodId = body.paymentMethodId;
  if (typeof body.adminNotes === "string" || body.adminNotes === null) updateData.adminNotes = body.adminNotes;
  if (typeof body.couponCode === "string" || body.couponCode === null) updateData.couponCode = body.couponCode;

  if (updateData.status === "completed" && originalOrder.status !== "completed") {
    const deliveredUrl = typeof updateData.deliveredUrl === "string"
      ? updateData.deliveredUrl
      : originalOrder.deliveredUrl?.trim() ?? "";
    if (!deliveredUrl) {
      res.status(400).json({ error: "أضف واحفظ رابط التسليم قبل إكمال الطلب" });
      return;
    }
    if (!isValidDeliveryUrl(deliveredUrl)) {
      res.status(400).json({ error: "رابط التسليم غير صالح. أدخل رابطاً يبدأ بـ https:// أو http://" });
      return;
    }
  }

  const nextAmount = typeof updateData.totalAmount === "number" ? updateData.totalAmount : originalOrder.totalAmount ?? null;
  const nextCouponCode = typeof updateData.couponCode === "string" || updateData.couponCode === null ? (updateData.couponCode as string | null) : undefined;

  let couponState: { couponCode: string | null; discountAmount: number | null };

  if (nextCouponCode !== undefined) {
    const oldCouponCode = originalOrder.couponCode ? normalizeCouponCode(originalOrder.couponCode) : null;
    const newCouponCode = nextCouponCode ? normalizeCouponCode(nextCouponCode) : null;

    if (oldCouponCode === newCouponCode) {
      couponState = await recalculateOrderCoupon(originalOrder, nextAmount, newCouponCode);
      updateData.couponCode = couponState.couponCode;
      updateData.discountAmount = couponState.discountAmount;
    } else {
      const changeResult = await db.transaction(async (tx) => {
        if (!newCouponCode) {
          if (oldCouponCode) {
            await tx.update(couponsTable)
              .set({ usedCount: sql`${couponsTable.usedCount} - 1` })
              .where(and(eq(couponsTable.code, oldCouponCode), gt(couponsTable.usedCount, 0)));
          }
          return { couponCode: null, discountAmount: null };
        }

        const [coupon] = await tx.select().from(couponsTable).where(eq(couponsTable.code, newCouponCode));
        if (!coupon) return { error: "كود الخصم غير موجود أو غير صحيح" };
        if (!coupon.isActive) return { error: "هذا الكود غير مفعّل حالياً" };
        if (isCouponExpired(coupon)) return { error: "انتهت صلاحية كود الخصم" };
        if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
          return { error: "تم استنفاد الحد الأقصى لاستخدام هذا الكود" };
        }
        if (nextAmount != null && coupon.minOrderAmount !== null && nextAmount < coupon.minOrderAmount) {
          return { error: `الحد الأدنى للطلب ${coupon.minOrderAmount} لاستخدام هذا الكود` };
        }

        const [reservedCoupon] = await tx.update(couponsTable)
          .set({ usedCount: sql`${couponsTable.usedCount} + 1` })
          .where(and(
            eq(couponsTable.id, coupon.id),
            eq(couponsTable.isActive, true),
            or(isNull(couponsTable.maxUses), lt(couponsTable.usedCount, couponsTable.maxUses)),
            or(isNull(couponsTable.expiresAt), gt(couponsTable.expiresAt, new Date())),
          ))
          .returning({ id: couponsTable.id });
        if (!reservedCoupon) return { error: "لم يعد كود الخصم متاحاً" };

        if (oldCouponCode) {
          await tx.update(couponsTable)
            .set({ usedCount: sql`${couponsTable.usedCount} - 1` })
            .where(and(eq(couponsTable.code, oldCouponCode), gt(couponsTable.usedCount, 0)));
        }

        const discountAmount =
          nextAmount == null || nextAmount <= 0
            ? 0
            : calculateCouponDiscountAmount(coupon, nextAmount);
        return { couponCode: newCouponCode, discountAmount };
      });

      if ("error" in changeResult) {
        res.status(400).json({ error: changeResult.error });
        return;
      }
      couponState = changeResult;
      updateData.couponCode = couponState.couponCode;
      updateData.discountAmount = couponState.discountAmount;
    }
  } else {
    couponState = await recalculateOrderCoupon(originalOrder, nextAmount);
    updateData.couponCode = couponState.couponCode;
    updateData.discountAmount = couponState.discountAmount;
  }

  const [updatedOrder] = await db.update(ordersTable).set(updateData as any).where(eq(ordersTable.id, orderId)).returning();
  if (!updatedOrder) { res.status(404).json({ error: "فشل تحديث الطلب" }); return; }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, updatedOrder.userId));
  const pm = await resolveNotificationPaymentMethod(updatedOrder);

  if (user) {
    const statusChanged = originalOrder.status !== updatedOrder.status;
    const pricingChanged = updatedOrder.totalAmount != null && (
      originalOrder.totalAmount !== updatedOrder.totalAmount
      || Number((originalOrder as any).discountAmount ?? 0) !== Number((updatedOrder as any).discountAmount ?? 0)
    );

    if (originalOrder.depositPaid === false && updatedOrder.depositPaid === true) {
      await notifySafely("Failed to send receipt accepted email", async () => {
        await sendOrderReceiptAcceptedEmail({ to: user.email, name: user.fullName, orderId: updatedOrder.id, siteName: updatedOrder.siteName, kind: "deposit" });
      });
    }

    if (originalOrder.finalPaid === false && updatedOrder.finalPaid === true) {
      await notifySafely("Failed to send final payment accepted email", async () => {
        await sendOrderReceiptAcceptedEmail({ to: user.email, name: user.fullName, orderId: updatedOrder.id, siteName: updatedOrder.siteName, kind: "final" });
      });
    }

    if (statusChanged) {
      if (updatedOrder.status === "started") {
        await notifySafely("Failed to send started email", async () => {
          await sendOrderPhaseEmail({ to: user.email, name: user.fullName, orderId: updatedOrder.id, siteName: updatedOrder.siteName, phase: "started" });
        });
      } else if (updatedOrder.status === "in_progress") {
        if (isFullyDiscountedOrder(updatedOrder)) {
          await notifySafely("Failed to send fully discounted order email", async () => {
            await sendOrderStatusUpdateEmail(
              user.email,
              user.fullName,
              updatedOrder.id,
              updatedOrder.siteName,
              "جاري التنفيذ",
              "أنت عميل مميز! غطّى كوبون الخصم كامل قيمة مشروعك، لذلك لا توجد أي مبالغ مستحقة للدفع. سيبدأ فريقنا العمل على مشروعك قريباً، وسنوافيك بكل جديد.",
            );
          }, { orderId: updatedOrder.id });
        } else {
          await notifySafely("Failed to send in-progress email", async () => {
            await sendOrderInProgressPaymentDetailsEmail({
              to: user.email, name: user.fullName, orderId: updatedOrder.id, siteName: updatedOrder.siteName,
              totalAmount: updatedOrder.totalAmount, discountAmount: Number((updatedOrder as any).discountAmount ?? 0),
              depositPercentage: updatedOrder.depositPercentage ?? 50, currency: updatedOrder.currency,
              paymentMethodName: pm?.name ?? null, paymentMethodDetails: pm?.details ?? null,
            });
          });
        }
      } else if (updatedOrder.status !== "completed") {
        const statusMap: Record<string, string> = { "pending": "قيد الانتظار", "cancelled": "ملغي", "refunded": "مسترجع" };
        const statusAr = statusMap[updatedOrder.status as string] || updatedOrder.status;
        await notifySafely("Failed to send status update email", async () => {
          await sendOrderStatusUpdateEmail(user.email, user.fullName, updatedOrder.id, updatedOrder.siteName, statusAr, "يرجى مراجعة لوحة التحكم للإطلاع على أحدث تطورات مشروعك.");
        });
      }
    }

    if (
      pricingChanged
      && !(statusChanged && updatedOrder.status === "in_progress")
      && !["cancelled", "refunded", "completed"].includes(updatedOrder.status)
    ) {
      if (isFullyDiscountedOrder(updatedOrder)) {
        await notifySafely("Failed to send fully discounted order email", async () => {
          await sendOrderStatusUpdateEmail(
            user.email,
            user.fullName,
            updatedOrder.id,
            updatedOrder.siteName,
            "تم تطبيق الخصم بالكامل",
            "أنت عميل مميز! غطّى كوبون الخصم كامل قيمة مشروعك، لذلك لا توجد أي مبالغ مستحقة للدفع. سيبدأ فريقنا العمل على مشروعك قريباً، وسنوافيك بكل جديد.",
          );
        }, { orderId: updatedOrder.id });
      } else {
        await notifySafely("Failed to send payment approved email", async () => {
          await sendOrderPaymentApprovedEmail({
            to: user.email, name: user.fullName, orderId: updatedOrder.id, siteName: updatedOrder.siteName,
            totalAmount: updatedOrder.totalAmount!, discountAmount: Number((updatedOrder as any).discountAmount ?? 0),
            depositPercentage: updatedOrder.depositPercentage ?? 50, currency: updatedOrder.currency,
            paymentMethodName: pm?.name ?? null, paymentMethodDetails: pm?.details ?? null,
          });
        }, { orderId: updatedOrder.id });
      }
    }

    // 🔔 إشعار Push (FCM) — معزول تماماً عن نظام البريد
    if (statusChanged && user.fcmToken) {
      const msg = getOrderStatusPushMessage(updatedOrder.status);
      await notifySafely("Failed to send order status push notification", async () => {
        await sendPushNotification({
          fcmToken: user.fcmToken!,
          title: msg.title,
          body: msg.body,
          data: {
            type: "order_status",
            orderId: String(updatedOrder.id),
            status: String(updatedOrder.status),
          },
        });
      }, { orderId: updatedOrder.id, userId: user.id, status: updatedOrder.status });
    }

    const becameCompleted = statusChanged && updatedOrder.status === "completed";
    const deliveredUrlChangedOrAdded = originalOrder.deliveredUrl !== updatedOrder.deliveredUrl && Boolean(updatedOrder.deliveredUrl);
    
    if (becameCompleted || (updatedOrder.status === "completed" && deliveredUrlChangedOrAdded)) {
      const deliveredUrl = typeof updatedOrder.deliveredUrl === "string" && updatedOrder.deliveredUrl.trim().length > 0 ? updatedOrder.deliveredUrl : null;
      await notifySafely("Failed to send completed email", async () => {
        await sendOrderCompletedEmail({
          to: user.email, name: user.fullName, orderId: updatedOrder.id, siteName: updatedOrder.siteName,
          deliveredUrl: deliveredUrl ?? "",
          requireFinalPaymentNotice: !updatedOrder.finalPaid && !isFullyDiscountedOrder(updatedOrder),
          paymentMethodName: pm?.name ?? null, paymentMethodDetails: pm?.details ?? null,
        });
      });
    }

    if (statusChanged) {
      await db.insert(notificationsTable).values({
        userId: user.id,
        message: `تم تحديث حالة طلبك إلى: ${getOrderStatusLabel(updatedOrder.status)}`,
        isRead: false,
      } as any);
    }
  }

  const full = await loadOrderWithRelations(orderId);
  res.json(full ?? updatedOrder);
}));

// ==========================================
// 💬 نظام الرسائل والشات الدقيق والتصفير
// ==========================================

router.get("/admin/chat-users", asyncHandler(async (req, res): Promise<void> => {
  const hasAccess = await checkPermission(req, "canViewMessages");
  if (!hasAccess) { res.status(403).json({ error: "غير مصرح لك برؤية الرسائل" }); return; }

  const clients = await db.select().from(usersTable).where(
    or(eq(usersTable.role, "user"), eq(usersTable.role, "client"))
  );
  
  const unreadMessages = await db.select().from(messagesTable).where(eq(messagesTable.isRead, false));

  const formattedClients = (Array.isArray(clients) ? clients : []).map(c => {
    const count = (Array.isArray(unreadMessages) ? unreadMessages : []).filter(m => m.senderId === c.id).length;
    return {
      id: c.id,
      fullName: c.fullName,
      email: c.email,
      unreadCount: count 
    };
  });

  formattedClients.sort((a, b) => b.unreadCount - a.unreadCount || b.id - a.id);

  res.json(formattedClients);
}));

router.get("/messages/unread-count", asyncHandler(async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.json({ unreadCount: 0 }); return; }

  const count = await db.select({ id: messagesTable.id })
    .from(messagesTable)
    .where(and(eq(messagesTable.receiverId, userId), eq(messagesTable.isRead, false)));

  res.json({ unreadCount: count.length });
}));

// 🚀 جلب الرسائل مع ربطها بجدول المستخدمين لكي يظهر دور المُرسِل (senderRole) بدقة
router.get(["/messages", "/messages/:userId"], asyncHandler(async (req, res): Promise<void> => {
  const { userId: sessionUserId } = getSession(req);
  if (!sessionUserId) { res.status(401).json({ error: "غير مصرح" }); return; }

  let targetUserId = sessionUserId; 
  const canViewMessages = await checkPermission(req, "canViewMessages");

  if (canViewMessages) {
    if (req.params.userId) {
      targetUserId = parseInt(req.params.userId as string, 10);
    }
  }

  const allUserMsgsRaw = await db.select({
    id: messagesTable.id,
    senderId: messagesTable.senderId,
    receiverId: messagesTable.receiverId,
    content: messagesTable.content,
    isRead: messagesTable.isRead,
    isEdited: messagesTable.isEdited,
    isDeleted: messagesTable.isDeleted,
    createdAt: messagesTable.createdAt,
    senderRole: usersTable.role,
  })
  .from(messagesTable)
  .leftJoin(usersTable, eq(messagesTable.senderId, usersTable.id))
  .where(
    or(
      eq(messagesTable.senderId, targetUserId),
      eq(messagesTable.receiverId, targetUserId)
    )
  )
  .orderBy(messagesTable.createdAt);

  if (canViewMessages) {
    await db.update(messagesTable)
      .set({ isRead: true })
      .where(and(eq(messagesTable.senderId, targetUserId), eq(messagesTable.isRead, false)));
  } else {
    await db.update(messagesTable)
      .set({ isRead: true })
      .where(and(eq(messagesTable.receiverId, sessionUserId), eq(messagesTable.isRead, false)));
  }

  res.json(allUserMsgsRaw);
}));

router.post("/messages", asyncHandler(async (req, res): Promise<void> => {
  const { userId: senderId } = getSession(req);
  if (!senderId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const { receiverId, content } = req.body;
  if (!content) { res.status(400).json({ error: "محتوى الرسالة مطلوب" }); return; }

  const [sender] = await db.select({ role: usersTable.role, isActive: usersTable.isActive })
    .from(usersTable)
    .where(eq(usersTable.id, senderId));
  if (!sender?.isActive) { res.status(401).json({ error: "الحساب غير نشط" }); return; }

  const canReplyMessages = await checkPermission(req, "canReplyMessages");
  const isAdminUser = sender.role === "admin" || sender.role === "subadmin";
  if (isAdminUser && !canReplyMessages) {
    res.status(403).json({ error: "ليس لديك صلاحية للرد على الرسائل" });
    return;
  }

  let actualReceiverId = receiverId ? Number(receiverId) : null;

  if (!isAdminUser || !actualReceiverId) {
    const adminUser = await db.select().from(usersTable).where(or(eq(usersTable.role, "admin"), eq(usersTable.role, "subadmin"))).limit(1);
    
    if (adminUser && adminUser.length > 0) {
      actualReceiverId = adminUser[0].id;
    } else {
      actualReceiverId = 1;
    }
  }

  const [newMessage] = await db.insert(messagesTable).values({
    senderId,
    receiverId: actualReceiverId,
    content,
    isRead: false,
  } as any).returning();

  if (isAdminUser) {
    await db.insert(notificationsTable).values({
      userId: actualReceiverId,
      message: "تم الرد على استفسارك من الإدارة",
      isRead: false,
    } as any);

    const [client] = await db.select().from(usersTable).where(eq(usersTable.id, actualReceiverId));
    if (client) {
      await notifySafely("Failed to send chat reply email", async () => {
        await sendChatReplyEmail(client.email, client.fullName, content);
      });
    }
  } else {
    await db.insert(notificationsTable).values({
      userId: actualReceiverId, 
      message: "توجد رسالة جديدة من أحد العملاء",
      isRead: false,
    } as any);
  }

  res.status(201).json(newMessage);
}));

// ==========================================
// 🔔 نظام الإشعارات (Notifications System)
// ==========================================

router.get("/notifications", asyncHandler(async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const notifs = await db.select().from(notificationsTable)
    .where(eq(notificationsTable.userId, userId))
    .orderBy(desc(notificationsTable.createdAt));

  res.json(notifs);
}));

router.patch("/notifications/:id/read", asyncHandler(async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  const notifId = parseInt(req.params.id as string, 10); 
  
  if (!userId || isNaN(notifId)) { res.status(400).json({ error: "بيانات غير صالحة" }); return; }

  await db.update(notificationsTable)
    .set({ isRead: true })
    .where(and(eq(notificationsTable.id, notifId), eq(notificationsTable.userId, userId)));

  res.json({ success: true });
}));

// ==========================================
// 🛠️ تعديل وحذف الرسائل (Edit & Soft Delete مع الصلاحيات الصارمة)
// ==========================================

async function canUserModifyMessage(req: any, msg: any): Promise<boolean> {
  const { userId } = getSession(req);
  if (!userId) return false;

  const [currentUser] = await db.select({
    role: usersTable.role,
    isActive: usersTable.isActive,
  }).from(usersTable).where(eq(usersTable.id, userId));
  if (!currentUser?.isActive) return false;

  // جلب معلومات مُرسِل الرسالة الأصلي
  const [senderUser] = await db.select().from(usersTable).where(eq(usersTable.id, msg.senderId));
  const senderRole = senderUser?.role; // "admin", "subadmin", "user", "client"

  const isMainAdmin = currentUser.role === "admin";
  const isSubadmin = currentUser.role === "subadmin";
  const isOwner = Number(msg.senderId) === Number(userId);

  // 1. المدير الرئيسي (Admin) يستطيع تعديل أو حذف أي رسالة خاصة به أو خاصة بالمشرف الفرعي
  if (isMainAdmin) {
    return true;
  }

  // 2. المشرف الفرعي (Subadmin)
  if (isSubadmin) {
    const hasPermission = await hasAdminPermission(req, ["modify_messages"]);
    if (!hasPermission) return false;

    // المشرف الفرعي ممنوع تماماً من تعديل أو حذف رسائل المدير الرئيسي (Admin)
    if (senderRole === "admin") {
      return false;
    }

    // المشرف الفرعي يمكنه تعديل وحذف رسائله الشخصية فقط
    if (isOwner) {
      return true;
    }

    return false;
  }

  // 3. العميل العادي يمكنه تعديل وحذف رسائله الخاصة فقط
  if (isOwner) {
    return true;
  }

  return false;
}

// تعديل رسالة
router.patch("/messages/:id", asyncHandler(async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }
  
  const msgId = parseInt(req.params.id as string, 10);
  if (isNaN(msgId)) { res.status(400).json({ error: "معرف الرسالة غير صالح" }); return; }

  const { content } = req.body;
  if (!content || typeof content !== "string") { res.status(400).json({ error: "المحتوى مطلوب" }); return; }

  const [msg] = await db.select().from(messagesTable).where(eq(messagesTable.id, msgId));
  if (!msg) { res.status(404).json({ error: "الرسالة غير موجودة" }); return; }
  
  const allowed = await canUserModifyMessage(req, msg);
  if (!allowed) { 
    res.status(403).json({ error: "ليس لديك صلاحية لتعديل هذه الرسالة" }); 
    return; 
  }
  if ((msg as any).isDeleted) { res.status(400).json({ error: "لا يمكن تعديل رسالة محذوفة" }); return; }

  await db.update(messagesTable).set({ content, isEdited: true } as any).where(eq(messagesTable.id, msgId));
  res.json({ success: true });
}));

// حذف رسالة
router.delete("/messages/:id", asyncHandler(async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }
  
  const msgId = parseInt(req.params.id as string, 10);
  if (isNaN(msgId)) { res.status(400).json({ error: "معرف الرسالة غير صالح" }); return; }

  const [msg] = await db.select().from(messagesTable).where(eq(messagesTable.id, msgId));
  if (!msg) { res.status(404).json({ error: "الطلب غير موجود أو الرسالة محذوفة" }); return; }
  
  const allowed = await canUserModifyMessage(req, msg);
  if (!allowed) { 
    res.status(403).json({ error: "ليس لديك صلاحية لحذف هذه الرسالة" }); 
    return; 
  }

  await db.update(messagesTable).set({ isDeleted: true, content: "" } as any).where(eq(messagesTable.id, msgId));
  res.json({ success: true });
}));

export default router;
