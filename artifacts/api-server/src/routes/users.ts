import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { Api } from "@workspace/api-zod";
import { hashPassword } from "../lib/crypto";
import { hasAdminPermission } from "../lib/access-control";

const router: IRouter = Router();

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
    failedLoginAttempts: user.failedLoginAttempts,
    loginLockedAt: user.loginLockedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

router.get("/users", async (req, res): Promise<void> => {
  if (!(await hasAdminPermission(req, ["users"]))) {
    res.status(403).json({ error: "غير مصرح" });
    return;
  }
  const users = await db.select().from(usersTable).orderBy(usersTable.createdAt);
  res.json(users.map(sanitizeUser));
});

router.get("/users/:id", async (req, res): Promise<void> => {
  if (!(await hasAdminPermission(req, ["users"]))) {
    res.status(403).json({ error: "غير مصرح" });
    return;
  }
  const params = Api.GetUserParams.safeParse({ id: parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, params.data.id));
  if (!user) {
    res.status(404).json({ error: "المستخدم غير موجود" });
    return;
  }

  res.json(sanitizeUser(user));
});

router.patch("/users/:id/role", async (req, res): Promise<void> => {
  if (!(await hasAdminPermission(req))) {
    res.status(403).json({ error: "غير مصرح" });
    return;
  }
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "معرّف غير صالح" }); return; }

  const sessionUserId = (req as any).session?.userId as number | undefined;
  if (sessionUserId && sessionUserId === id) {
    res.status(403).json({ error: "لا يمكنك تغيير صلاحيتك بنفسك" }); return;
  }

  const { role } = req.body as { role?: string };
  if (role !== "admin" && role !== "user") {
    res.status(400).json({ error: "الصلاحية يجب أن تكون admin أو user" }); return;
  }

  const [user] = await db.update(usersTable).set({ role }).where(eq(usersTable.id, id)).returning();
  if (!user) { res.status(404).json({ error: "المستخدم غير موجود" }); return; }

  res.json(sanitizeUser(user));
});

router.patch("/users/:id/activate", async (req, res): Promise<void> => {
  if (!(await hasAdminPermission(req))) {
    res.status(403).json({ error: "غير مصرح" });
    return;
  }

  const params = Api.GetUserParams.safeParse({
    id: parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10),
  });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [user] = await db.update(usersTable)
    .set({ isActive: true, failedLoginAttempts: 0, loginLockedAt: null })
    .where(eq(usersTable.id, params.data.id))
    .returning();
  if (!user) {
    res.status(404).json({ error: "المستخدم غير موجود" });
    return;
  }

  res.json(sanitizeUser(user));
});

router.patch("/admin/change-password", async (req, res): Promise<void> => {
  const userId = (req as any).session?.userId as number | undefined;
  if (!userId) { res.status(401).json({ error: "غير مصرح" }); return; }

  const { newPassword } = req.body as { newPassword?: string };
  if (!newPassword || newPassword.length < 6) {
    res.status(400).json({ error: "كلمة المرور يجب أن تكون 6 أحرف على الأقل" }); return;
  }

  const [user] = await db.update(usersTable)
    .set({ passwordHash: await hashPassword(newPassword) })
    .where(eq(usersTable.id, userId))
    .returning();
  if (!user) { res.status(404).json({ error: "المستخدم غير موجود" }); return; }

  res.json({ success: true });
});

router.post("/admin/create-admin", async (req, res): Promise<void> => {
  if (!(await hasAdminPermission(req))) {
    res.status(403).json({ error: "غير مصرح" });
    return;
  }
  const { fullName, phone, email, username, password } = req.body as Record<string, string>;
  if (!fullName || !phone || !email || !username || !password) {
    res.status(400).json({ error: "جميع الحقول مطلوبة" }); return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: "كلمة المرور يجب أن تكون 6 أحرف على الأقل" }); return;
  }

  const [existing] = await db.select().from(usersTable).where(eq(usersTable.username, username));
  if (existing) { res.status(409).json({ error: "اسم المستخدم مستخدم بالفعل" }); return; }

  const [newUser] = await db.insert(usersTable)
    .values({ fullName, phone, email, username, passwordHash: await hashPassword(password), role: "admin", isVerified: true })
    .returning();
  res.status(201).json(sanitizeUser(newUser));
});

router.delete("/users/:id", async (req, res): Promise<void> => {
  if (!(await hasAdminPermission(req, ["users"]))) {
    res.status(403).json({ error: "غير مصرح" });
    return;
  }
  const params = Api.DeleteUserParams.safeParse({ id: parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  if (req.session?.userId === params.data.id) {
    res.status(403).json({ error: "لا يمكنك حذف حسابك الحالي" });
    return;
  }

  const [target] = await db.select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, params.data.id))
    .limit(1);
  if (!target) {
    res.status(404).json({ error: "المستخدم غير موجود" });
    return;
  }

  const isMainAdmin = await hasAdminPermission(req);
  if (!isMainAdmin && target.role !== "user" && target.role !== "client") {
    res.status(403).json({ error: "لا تملك صلاحية حذف هذا الحساب" });
    return;
  }

  const [user] = await db.delete(usersTable)
    .where(and(eq(usersTable.id, params.data.id), eq(usersTable.role, target.role)))
    .returning();
  if (!user) {
    res.status(409).json({ error: "تغيرت بيانات المستخدم. أعد المحاولة" });
    return;
  }

  res.sendStatus(204);
});

export default router;
