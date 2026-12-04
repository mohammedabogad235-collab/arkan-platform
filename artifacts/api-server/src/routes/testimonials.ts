import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import { db, testimonialsTable, usersTable } from "@workspace/db";
import { Api } from "@workspace/api-zod";
import { hasAdminPermission } from "../lib/access-control";

const router: IRouter = Router();

function formatTestimonial(t: typeof testimonialsTable.$inferSelect) {
  return { ...t, createdAt: t.createdAt.toISOString() };
}

router.get("/testimonials", async (req, res): Promise<void> => {
  const isAdmin = await hasAdminPermission(req, ["reviews"]);
  const testimonials = isAdmin
    ? await db.select().from(testimonialsTable).orderBy(testimonialsTable.id)
    : await db.select().from(testimonialsTable)
      .where(eq(testimonialsTable.isActive, true))
      .orderBy(testimonialsTable.id);
  res.json(testimonials.map(formatTestimonial));
});

router.get("/testimonials/mine", async (req, res): Promise<void> => {
  const userId = req.session?.userId;
  if (typeof userId !== "number" || !Number.isInteger(userId) || userId < 1) {
    res.status(401).json({ error: "سجل الدخول لعرض تقييمك" });
    return;
  }

  const [user] = await db.select({
    role: usersTable.role,
    isActive: usersTable.isActive,
  }).from(usersTable).where(eq(usersTable.id, userId)).limit(1);

  if (!user?.isActive) {
    res.status(401).json({ error: "الحساب غير متاح" });
    return;
  }
  if (user.role !== "client" && user.role !== "user") {
    res.status(403).json({ error: "غير مصرح" });
    return;
  }

  const testimonials = await db.select().from(testimonialsTable)
    .where(eq(testimonialsTable.userId, userId))
    .orderBy(desc(testimonialsTable.id));
  res.json({ testimonials: testimonials.map(formatTestimonial) });
});

router.post("/testimonials", async (req, res): Promise<void> => {
  const isAdmin = await hasAdminPermission(req, ["reviews"]);
  let clientName: string | null = null;
  let clientUserId: number | null = null;
  if (!isAdmin) {
    const userId = req.session?.userId;
    if (typeof userId !== "number" || !Number.isInteger(userId) || userId < 1) {
      res.status(401).json({ error: "سجل الدخول لإرسال تقييمك" });
      return;
    }

    const [user] = await db.select({
      fullName: usersTable.fullName,
      role: usersTable.role,
      isActive: usersTable.isActive,
    }).from(usersTable).where(eq(usersTable.id, userId)).limit(1);

    if (!user?.isActive) {
      res.status(401).json({ error: "الحساب غير متاح" });
      return;
    }
    if (user.role !== "client" && user.role !== "user") {
      res.status(403).json({ error: "غير مصرح" });
      return;
    }
    clientName = user.fullName;
    clientUserId = userId;
  }

  const parsed = Api.CreateTestimonialBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (
    !parsed.data.comment.trim() ||
    parsed.data.comment.length > 2000 ||
    !Number.isInteger(parsed.data.rating) ||
    parsed.data.rating < 1 ||
    parsed.data.rating > 5
  ) {
    res.status(400).json({ error: "اكتب رأيًا لا يتجاوز 2000 حرف واختر تقييمًا من 1 إلى 5" });
    return;
  }

  const authorName = isAdmin ? parsed.data.clientName : clientName;
  if (!authorName) {
    res.status(401).json({ error: "سجل الدخول لإرسال تقييمك" });
    return;
  }

  const [testimonial] = await db.insert(testimonialsTable).values({
    userId: clientUserId,
    clientName: authorName,
    comment: parsed.data.comment,
    rating: parsed.data.rating,
    imageUrl: isAdmin ? parsed.data.imageUrl : null,
    isActive: isAdmin ? parsed.data.isActive ?? true : false,
  }).returning();

  res.status(201).json(formatTestimonial(testimonial));
});

router.patch("/testimonials/:id", async (req, res): Promise<void> => {
  if (!(await hasAdminPermission(req, ["reviews"]))) {
    res.status(403).json({ error: "غير مصرح" });
    return;
  }

  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = Api.UpdateTestimonialParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = Api.UpdateTestimonialBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.clientName != null) updateData.clientName = parsed.data.clientName;
  if (parsed.data.comment != null) updateData.comment = parsed.data.comment;
  if (parsed.data.rating != null) updateData.rating = parsed.data.rating;
  if (parsed.data.imageUrl != null) updateData.imageUrl = parsed.data.imageUrl;
  if (parsed.data.isActive != null) updateData.isActive = parsed.data.isActive;

  const [testimonial] = await db.update(testimonialsTable).set(updateData).where(eq(testimonialsTable.id, params.data.id)).returning();
  if (!testimonial) {
    res.status(404).json({ error: "التقييم غير موجود" });
    return;
  }

  res.json(formatTestimonial(testimonial));
});

router.delete("/testimonials/:id", async (req, res): Promise<void> => {
  if (!(await hasAdminPermission(req, ["reviews"]))) {
    res.status(403).json({ error: "غير مصرح" });
    return;
  }

  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = Api.DeleteTestimonialParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [testimonial] = await db.delete(testimonialsTable).where(eq(testimonialsTable.id, params.data.id)).returning();
  if (!testimonial) {
    res.status(404).json({ error: "التقييم غير موجود" });
    return;
  }

  res.sendStatus(204);
});

export default router;
