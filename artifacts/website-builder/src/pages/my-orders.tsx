import { useAuth } from "@/lib/auth";
import { useListOrders, useListPaymentMethods, getListOrdersQueryKey } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { AlertCircle, ArrowLeft, CalendarDays, CheckCircle2, Clock3, CreditCard, ExternalLink, Hash, Info, Lock, MessageCircle, Package as PackageIcon, PartyPopper, Plus, ShoppingBag, Tag, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import { ar } from "date-fns/locale";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/lib/use-settings";
import { apiFetch } from "@/lib/api-fetch";

function hasTransferDetails(order: any): boolean {
  return [order?.transferAccount, order?.accountName, order?.transferAmount].every(
    (value) => typeof value === "string" && value.trim().length > 0,
  );
}

function getDisplayStatus(order: any): { label: string; color: string } {
  const { status, totalAmount, discountAmount, depositPaid, finalPaid } = order;
  const balanceDue = totalAmount == null
    ? null
    : Math.max(0, Number(totalAmount) - Number(discountAmount ?? 0));
  if (status === 'cancelled') {
    return { label: "ملغي", color: "text-red-700 border-red-300 bg-red-50" };
  }
  if (status === 'completed') {
    if (finalPaid) return { label: "مُسلّم بالكامل", color: "text-emerald-700 border-emerald-300 bg-emerald-50" };
    return { label: "مكتمل", color: "text-green-700 border-green-300 bg-green-50" };
  }
  if (status === "payment_required") {
    return { label: "بانتظار الدفع", color: "text-amber-700 border-amber-300 bg-amber-50" };
  }
  if (status === "in_progress" || status === "started" || status === "processing") {
    return { label: "جاري التنفيذ", color: "text-blue-700 border-blue-300 bg-blue-50" };
  }
  if (status === 'pending') {
    if (balanceDue === 0 && Number(totalAmount) > 0) {
      return { label: "مغطى بالكامل بالخصم", color: "text-emerald-700 border-emerald-300 bg-emerald-50" };
    }
    if (hasTransferDetails(order) && !depositPaid) return { label: "بانتظار مراجعة التحويل", color: "text-orange-600 border-orange-300 bg-orange-50" };
    if (totalAmount) return { label: "بانتظار الدفعة المقدمة", color: "text-amber-600 border-amber-300 bg-amber-50" };
    return { label: "قيد المراجعة", color: "text-gray-600 border-gray-300 bg-gray-50" };
  }
  return { label: status, color: "text-gray-600 border-gray-300 bg-gray-50" };
}

function TransferDetailsForm({
  orderId,
  expectedAmount,
  currencyLabel,
}: {
  orderId: number;
  expectedAmount: number | null;
  currencyLabel: string;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    transferAccount: "",
    accountName: "",
    transferAmount: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    const payload = {
      transferAccount: formData.transferAccount.trim(),
      accountName: formData.accountName.trim(),
      transferAmount: formData.transferAmount.trim(),
    };

    if (!payload.transferAccount || !payload.accountName || !payload.transferAmount) {
      toast({ variant: "destructive", title: "البيانات غير مكتملة", description: "يرجى تعبئة كل حقول التحويل قبل الإرسال" });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiFetch(`/api/orders/${orderId}/receipt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
        toast({ title: "تم إرسال بيانات التحويل", description: "سيتم مراجعتها من قِبل الإدارة وتحديث حالة طلبك" });
      } else {
        const data = await res.json().catch(() => ({}));
        toast({ variant: "destructive", title: "خطأ", description: data.error || "تعذر حفظ بيانات التحويل" });
      }
    } catch {
      toast({ variant: "destructive", title: "خطأ", description: "تعذر حفظ بيانات التحويل، حاول مرة أخرى" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <CreditCard className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900">تأكيد التحويل البنكي</p>
          <p className="mt-0.5 text-xs text-slate-500">أدخل بيانات الحساب الذي أرسلت منه المبلغ</p>
        </div>
        {expectedAmount !== null && (
          <div className="shrink-0 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-end">
            <p className="text-[10px] font-semibold text-emerald-700">المبلغ المطلوب</p>
            <p className="mt-0.5 text-sm font-extrabold text-emerald-800" dir="ltr">
              {expectedAmount.toLocaleString()} {currencyLabel}
            </p>
          </div>
        )}
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={`transfer-account-${orderId}`} className="text-xs font-semibold text-slate-600">رقم الجوال أو الحساب</label>
          <Input
            id={`transfer-account-${orderId}`}
            value={formData.transferAccount}
            onChange={(e) => setFormData((current) => ({ ...current, transferAccount: e.target.value }))}
            placeholder="أدخل رقم الحساب المحوّل منه"
            className="h-11 bg-white"
            dir="ltr"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`account-name-${orderId}`} className="text-xs font-semibold text-slate-600">اسم صاحب الحساب</label>
          <Input
            id={`account-name-${orderId}`}
            value={formData.accountName}
            onChange={(e) => setFormData((current) => ({ ...current, accountName: e.target.value }))}
            placeholder="الاسم المسجل لدى البنك أو المحفظة"
            className="h-11 bg-white"
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor={`transfer-amount-${orderId}`} className="text-xs font-semibold text-slate-600">المبلغ المحوّل</label>
          <Input
            id={`transfer-amount-${orderId}`}
            value={formData.transferAmount}
            onChange={(e) => setFormData((current) => ({ ...current, transferAmount: e.target.value }))}
            placeholder={expectedAmount !== null ? `${expectedAmount.toLocaleString()} ${currencyLabel}` : `أدخل المبلغ بـ${currencyLabel}`}
            className="h-11 bg-white sm:max-w-xs"
            inputMode="decimal"
            dir="ltr"
          />
        </div>
        <Button
          variant="default"
          className="h-11 w-full gap-2 sm:col-span-2"
          disabled={isSubmitting}
          onClick={handleSubmit}
        >
          <CreditCard className="h-4 w-4" />
          {isSubmitting ? "جاري الإرسال..." : "إرسال بيانات التحويل للمراجعة"}
        </Button>
      </div>
    </div>
  );
}

function FinalTransferDetailsForm({ order }: { order: any }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    transferAccount: order.transferAccount || "",
    accountName: order.accountName || "",
    transferAmount: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async () => {
    const payload = {
      transferAccount: formData.transferAccount.trim(),
      accountName: formData.accountName.trim(),
      transferAmount: formData.transferAmount.trim(),
    };

    if (!payload.transferAccount || !payload.accountName || !payload.transferAmount) {
      toast({ variant: "destructive", title: "البيانات غير مكتملة", description: "يرجى إدخال بيانات تحويل الدفعة النهائية" });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiFetch(`/api/orders/${order.id}/final-receipt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
        toast({ title: "تم إرسال بيانات الدفع النهائي", description: "سيتم المراجعة وتسليم كافة الصلاحيات قريباً" });
        setSubmitted(true);
      } else {
        const data = await res.json().catch(() => ({}));
        toast({ variant: "destructive", title: "خطأ", description: data.error || "تعذر إرسال البيانات" });
      }
    } catch {
      toast({ variant: "destructive", title: "خطأ", description: "حدث خطأ في الاتصال، حاول مرة أخرى" });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="flex items-center gap-2 bg-blue-100 rounded-lg px-3 py-3 text-blue-700 mt-2">
        <CheckCircle2 className="w-5 h-5 shrink-0" />
        <span className="text-sm font-medium">تم إرسال بيانات التحويل النهائي بنجاح — بانتظار تأكيد الإدارة.</span>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm">
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={`final-transfer-account-${order.id}`} className="text-xs font-semibold text-slate-600">رقم الجوال أو الحساب</label>
          <Input
            id={`final-transfer-account-${order.id}`}
            value={formData.transferAccount}
            onChange={(e) => setFormData((current) => ({ ...current, transferAccount: e.target.value }))}
            placeholder="رقم الحساب المحوّل منه"
            className="h-11 bg-white"
            dir="ltr"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`final-account-name-${order.id}`} className="text-xs font-semibold text-slate-600">اسم صاحب الحساب</label>
          <Input
            id={`final-account-name-${order.id}`}
            value={formData.accountName}
            onChange={(e) => setFormData((current) => ({ ...current, accountName: e.target.value }))}
            placeholder="الاسم المسجل لدى البنك أو المحفظة"
            className="h-11 bg-white"
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor={`final-transfer-amount-${order.id}`} className="text-xs font-semibold text-slate-600">المبلغ المحوّل</label>
          <Input
            id={`final-transfer-amount-${order.id}`}
            value={formData.transferAmount}
            onChange={(e) => setFormData((current) => ({ ...current, transferAmount: e.target.value }))}
            placeholder="أدخل قيمة الدفعة النهائية"
            className="h-11 bg-white sm:max-w-xs"
            inputMode="decimal"
            dir="ltr"
          />
        </div>
        <Button
          variant="default"
          className="h-11 w-full gap-2 sm:col-span-2"
          disabled={isSubmitting}
          onClick={handleSubmit}
        >
          <CreditCard className="h-4 w-4" />
          {isSubmitting ? "جاري الإرسال..." : "إرسال بيانات الدفع النهائي للمراجعة"}
        </Button>
      </div>
    </div>
  );
}

function DeleteOrderButton({ order }: { order: any }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  const hasPaid = order.depositPaid || order.finalPaid;

  const handleDelete = async (e: React.MouseEvent) => {
    e.preventDefault(); 
    setLoading(true);
    try {
      const res = await apiFetch(`/api/orders/${order.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      if (res.ok) {
        queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
        toast({ title: "تم حذف الطلب بنجاح" });
        setOpen(false); 
      } else {
        const data = await res.json().catch(() => ({}));
        toast({ variant: "destructive", title: "خطأ", description: data.error || "تعذر حذف الطلب" });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-destructive border-destructive/30 hover:bg-destructive/5 hover:text-destructive border gap-1.5">
          <Trash2 className="w-4 h-4" />
          حذف الطلب
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent dir="rtl">
        <AlertDialogHeader>
          <AlertDialogTitle>تأكيد حذف الطلب</AlertDialogTitle>
          <AlertDialogDescription className="leading-relaxed">
            {hasPaid
              ? "⚠️ لقد قمت بالدفع مسبقاً — حذف الطلب لا يُتيح استرداد المبالغ المدفوعة. هل أنت متأكد من الحذف؟"
              : "هل أنت متأكد من حذف هذا الطلب نهائياً؟ لن تتمكن من التراجع عن هذا الإجراء."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-row-reverse gap-2 sm:flex-row-reverse">
          <AlertDialogCancel disabled={loading}>تراجع</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            disabled={loading}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {loading ? "جاري الحذف..." : "تأكيد الحذف"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function CouponApplier({ orderId, onApplied }: { orderId: number; onApplied: () => void }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleApply = async () => {
    if (!code.trim()) return;
    setStatus("loading");
    setErrorMsg("");
    try {
      const res = await apiFetch(`/api/orders/${orderId}/apply-coupon`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim().toUpperCase() }),
      });
      let data: any = {};
      try { data = await res.json(); } catch { }
      if (!res.ok) {
        setStatus("error");
        setErrorMsg(data.error || "الكود غير صحيح أو غير نشط");
      } else {
        toast({ title: "تم تطبيق الكوبون بنجاح!" });
        queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
        setOpen(false);
        setCode("");
        setStatus("idle");
      }
    } catch {
      setStatus("error");
      setErrorMsg("تعذّر تطبيق الكود، حاول مرة أخرى");
    }
  };

  if (!open) {
    return (
      <div className="border-t pt-4">
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors"
        >
          <Tag className="w-3.5 h-3.5" />
          هل لديك كود خصم؟ أضفه الآن
        </button>
      </div>
    );
  }

  return (
    <div className="border-t pt-4 space-y-2">
      <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
        <Tag className="w-3.5 h-3.5" />
        إضافة كود خصم
      </p>
      <div className="flex gap-2">
        <Input
          value={code}
          onChange={e => { setCode(e.target.value.toUpperCase()); setStatus("idle"); setErrorMsg(""); }}
          placeholder="أدخل الكود"
          dir="ltr"
          className="font-mono tracking-widest uppercase flex-1 h-9 text-sm"
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); handleApply(); } }}
        />
        <Button size="sm" onClick={handleApply} disabled={!code.trim() || status === "loading"} className="h-9 shrink-0">
          {status === "loading" ? "..." : "تطبيق"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => { setOpen(false); setCode(""); setStatus("idle"); setErrorMsg(""); }} className="h-9 shrink-0 text-muted-foreground">
          إلغاء
        </Button>
      </div>
      {status === "error" && <p className="text-xs text-destructive">{errorMsg}</p>}
    </div>
  );
}

export default function MyOrders() {
  const { user } = useAuth();
  const { data: orders, isLoading, error, refetch } = useListOrders({ userId: user?.id });
  const { data: settings } = useSettings();
  const { data: allPaymentMethods } = useListPaymentMethods();
  const safeOrders = Array.isArray(orders) ? orders : [];
  const activePMs = (Array.isArray(allPaymentMethods) ? allPaymentMethods : []).filter((pm: any) => pm?.isActive);
  const activeOrders = safeOrders.filter((order) => ["pending", "payment_required", "in_progress", "started", "processing"].includes(order.status));
  const completedOrders = safeOrders.filter((order) => order.status === "completed");

  if (isLoading) {
    return (
      <div className="min-h-full bg-slate-50 px-4 py-8 sm:py-12">
        <div className="mx-auto max-w-5xl">
          <div className="mb-6 h-36 animate-pulse rounded-3xl bg-slate-200" />
          <div className="grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-white" />)}
          </div>
          <div className="mt-6 space-y-4">
          {[1, 2, 3].map(i => (
            <Card key={i} className="animate-pulse border-slate-200">
              <CardHeader className="h-24 bg-muted/50 rounded-t-xl" />
              <CardContent className="h-32" />
            </Card>
          ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-slate-50 px-4 py-6 sm:px-6 sm:py-10" dir="rtl">
      <div className="mx-auto max-w-5xl space-y-6 sm:space-y-8">
        <header className="relative isolate overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-slate-950 via-[#10234a] to-blue-800 px-5 py-7 text-white shadow-xl shadow-blue-950/10 sm:px-8 sm:py-9">
          <div aria-hidden="true" className="pointer-events-none absolute -left-16 -top-20 -z-10 h-56 w-56 rounded-full bg-amber-300/20 blur-3xl" />
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-wide text-blue-200">مساحة العميل · متابعة المشاريع</p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">طلباتي ومشاريعي</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100/80 sm:text-base">
                كل تفاصيل طلبك، حالة التنفيذ، الدفعات، والتسليم في مكان واحد.
              </p>
            </div>
            <div className="flex flex-col gap-2 min-[420px]:flex-row">
              <Button asChild className="h-11 rounded-xl bg-amber-500 px-4 font-bold text-slate-950 hover:bg-amber-400">
                <Link href="/order"><Plus className="ms-2 h-4 w-4" />طلب جديد</Link>
              </Button>
              <Button asChild variant="outline" className="h-11 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/15 hover:text-white">
                <Link href="/chat"><MessageCircle className="ms-2 h-4 w-4" />الدعم الفني</Link>
              </Button>
            </div>
          </div>
        </header>

        <section aria-label="ملخص الطلبات" className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "إجمالي الطلبات", value: safeOrders.length, icon: ShoppingBag, accent: "bg-blue-50 text-blue-700" },
            { label: "قيد المتابعة", value: activeOrders.length, icon: Clock3, accent: "bg-amber-50 text-amber-700" },
            { label: "مشاريع مكتملة", value: completedOrders.length, icon: CheckCircle2, accent: "bg-emerald-50 text-emerald-700" },
          ].map((item) => (
            <Card key={item.label} className="rounded-2xl border-slate-200/80 shadow-sm">
              <CardContent className="flex items-center gap-4 p-4 sm:p-5">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${item.accent}`}>
                  <item.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm text-slate-600">{item.label}</p>
                  <p className="mt-0.5 text-2xl font-extrabold text-slate-900">{item.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      </div>

      {error ? (
        <div role="alert" className="mx-auto mt-6 flex max-w-5xl flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between">
          <span>تعذر تحميل طلباتك الآن. تحقق من اتصالك ثم أعد المحاولة.</span>
          <Button type="button" variant="outline" className="rounded-xl border-red-200 bg-white text-red-700 hover:bg-red-100" onClick={() => refetch()}>
            إعادة المحاولة
          </Button>
        </div>
      ) : safeOrders.length === 0 ? (
        <Card className="mx-auto mt-6 max-w-5xl rounded-3xl border-2 border-dashed border-slate-300 py-12 text-center sm:py-16">
          <CardContent className="flex flex-col items-center justify-center space-y-4">
            <div className="mb-2 flex h-16 w-16 items-center justify-center rounded-3xl bg-blue-50 text-blue-700">
              <PackageIcon className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">ما عندك طلبات حتى الآن</h2>
            <p className="mx-auto max-w-md text-sm leading-6 text-slate-600">
              ابدأ بإرسال فكرة موقعك، وسيتابع فريق أركان طلبك معك خطوة بخطوة.
            </p>
            <Button asChild className="mt-2 h-11 rounded-xl px-5"><Link href="/order">ابدأ طلبك الأول<ArrowLeft className="me-2 h-4 w-4" /></Link></Button>
          </CardContent>
        </Card>
      ) : (
        <div className="mx-auto mt-8 max-w-5xl space-y-8 sm:space-y-10">
          {[
            { key: "waiting", statuses: ["pending", "payment_required"], label: "بانتظار المتابعة", dot: "bg-amber-500", badge: "text-amber-800 bg-amber-50 border-amber-200", card: "border-amber-200/80", header: "from-amber-50 via-white to-orange-50/70", icon: "bg-amber-100 text-amber-700" },
            { key: "in-progress", statuses: ["in_progress", "started", "processing"], label: "قيد التنفيذ", dot: "bg-blue-500", badge: "text-blue-800 bg-blue-50 border-blue-200", card: "border-blue-200/80", header: "from-blue-50 via-white to-cyan-50/70", icon: "bg-blue-100 text-blue-700" },
            { key: "completed", statuses: ["completed"], label: "مشاريع مكتملة · سجل الطلبات السابقة", dot: "bg-emerald-500", badge: "text-emerald-800 bg-emerald-50 border-emerald-200", card: "border-emerald-200/80", header: "from-emerald-50 via-white to-teal-50/70", icon: "bg-emerald-100 text-emerald-700" },
            { key: "cancelled", statuses: ["cancelled"], label: "طلبات ملغاة", dot: "bg-red-500", badge: "text-red-800 bg-red-50 border-red-200", card: "border-red-200/70", header: "from-red-50 via-white to-slate-50", icon: "bg-red-100 text-red-700" },
          ].map(({ key, statuses, label: grpLabel, dot, badge, card, header, icon }) => {
            const groupOrders = safeOrders
              .filter((order) => statuses.includes(order.status))
              .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
            if (groupOrders.length === 0) return null;
            return (
              <section key={key} aria-label={`${grpLabel} (${groupOrders.length})`} className="space-y-4">
                <div className="mb-4 flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white/80 px-4 py-3 shadow-sm">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />
                  <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">{grpLabel}</h2>
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${badge}`}>{groupOrders.length}</span>
                  <div className="flex-1 h-px bg-border/60" />
                </div>
                <div className="space-y-4">
                {(Array.isArray(groupOrders) ? groupOrders : []).map((order) => {
            const requireDeposit = settings?.requireDeposit ?? true;
            const depositPct = order.depositPercentage ?? settings?.depositPercentageValue ?? 50;
            const totalAmount = (order as any).totalAmount ? Number((order as any).totalAmount) : null;
            const discountAmt = (order as any).discountAmount ? Number((order as any).discountAmount) : 0;
            const effectiveAmount = totalAmount !== null ? Math.max(0, totalAmount - discountAmt) : null;
            const depositAmount = effectiveAmount ? Math.round(effectiveAmount * depositPct / 100) : null;
            const remainingAmount = effectiveAmount && depositAmount !== null ? effectiveAmount - depositAmount : null;
            const currencyLabel = order.currency === "EGP" ? "جنيه" : "ريال";
            const orderPaymentMethods = [
              ...(order.paymentMethod ? [order.paymentMethod] : []),
              ...activePMs.filter((pm: any) => pm.currency === order.currency || pm.currency === "both" || !pm.currency),
            ].filter((method, index, methods) => methods.findIndex((candidate) => candidate.id === method.id) === index);

            const priceSet = totalAmount !== null && totalAmount > 0;
            const fullyDiscounted = priceSet && effectiveAmount === 0;
            const awaitingPayment = order.status === "pending" || order.status === "payment_required";
            const showReceiptUpload = awaitingPayment && priceSet && !fullyDiscounted && !hasTransferDetails(order);
            const receiptUploaded = hasTransferDetails(order);
            const canCancel = order.status === "pending" || order.status === "in_progress";
            const displayStatus = getDisplayStatus(order);

            return (
              <Card key={order.id} className={`overflow-hidden rounded-2xl border shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg ${card}`}>
                <CardHeader className={`border-b bg-gradient-to-l px-4 py-5 sm:px-6 ${header}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="mb-2 flex flex-wrap items-center gap-3">
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl shadow-sm ${icon}`}>
                          {order.status === "completed" ? <CheckCircle2 className="h-5 w-5" /> : <PackageIcon className="h-5 w-5" />}
                        </div>
                        <CardTitle className="text-xl font-extrabold tracking-tight text-slate-900">{order.siteName}</CardTitle>
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${displayStatus.color}`}>
                          {displayStatus.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/80 px-2.5 py-1">
                          <Hash className="w-3.5 h-3.5" />
                          <span className="font-mono font-medium text-foreground">#{String(order.id).padStart(5, "0")}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="w-3.5 h-3.5" />
                          {format(new Date(order.createdAt), "dd MMMM yyyy", { locale: ar })}
                        </span>
                        <span className="rounded-full bg-slate-900/5 px-2.5 py-1 text-xs font-semibold text-slate-600">{order.siteType}</span>
                      </div>
                    </div>
                    {canCancel && (
                      <div className="shrink-0">
                        <DeleteOrderButton order={order} />
                      </div>
                    )}
                  </div>
                </CardHeader>

                {awaitingPayment && (
                  fullyDiscounted ? (
                    <div className="px-6 py-4 border-b bg-emerald-50 text-emerald-800 text-sm flex items-start gap-3">
                      <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>أنت عميل مميز! غطّى كوبون الخصم كامل قيمة المشروع، ولا توجد أي مبالغ للدفع أو حاجة لإرسال بيانات تحويل. سيبدأ فريقنا العمل على مشروعك قريباً.</span>
                    </div>
                  ) : receiptUploaded ? (
                    <div className="px-6 py-3 border-b text-sm flex items-start gap-3 bg-green-50 text-green-800">
                      <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>تم إرسال بيانات التحويل — بانتظار مراجعة الإدارة لبدء التنفيذ.</span>
                    </div>
                  ) : priceSet ? (
                    <div className="border-b border-slate-200 bg-gradient-to-b from-slate-50 to-white p-4 sm:p-6">
                      <div className="space-y-4">
                        <div className="flex flex-col gap-3 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center gap-3">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/20">
                              <CreditCard className="h-5 w-5" />
                            </span>
                            <div>
                              <p className="text-sm font-extrabold text-slate-900">أكمل دفعتك بأمان</p>
                              <p className="mt-1 text-xs text-slate-500">حوّل المبلغ ثم أرسل بيانات التحويل للمراجعة</p>
                            </div>
                          </div>
                          <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-2.5 sm:text-end">
                            <p className="text-[11px] font-semibold text-emerald-700">
                              {requireDeposit ? `الدفعة المقدمة · ${depositPct}%` : "المبلغ المطلوب"}
                            </p>
                            <p className="mt-0.5 text-lg font-extrabold text-emerald-800">
                              {requireDeposit ? depositAmount?.toLocaleString() : effectiveAmount?.toLocaleString()} {currencyLabel}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-3">
                          {discountAmt > 0 && totalAmount && (
                            <div className="space-y-1 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs">
                              <div className="flex justify-between text-muted-foreground">
                                <span>السعر الأصلي</span>
                                <span>{totalAmount.toLocaleString()} {currencyLabel}</span>
                              </div>
                              <div className="flex justify-between text-purple-700 font-semibold">
                                <span>🎟 خصم كوبون ({(order as any).couponCode})</span>
                                <span>− {discountAmt.toLocaleString()} {currencyLabel}</span>
                              </div>
                              <div className="flex justify-between text-green-700 font-bold border-t border-purple-200 pt-1">
                                <span>المبلغ بعد الخصم</span>
                                <span>{effectiveAmount ? effectiveAmount.toLocaleString() : ''} {currencyLabel}</span>
                              </div>
                            </div>
                          )}
                          {orderPaymentMethods.length > 0 ? (
                            <div className="grid gap-3 sm:grid-cols-2">
                              {orderPaymentMethods.map((method: any) => (
                                <div key={method.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                                  <div className="flex items-center gap-2.5 border-b border-slate-100 bg-slate-50/80 px-3.5 py-3">
                                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
                                      <CreditCard className="h-4 w-4" />
                                    </span>
                                    <p className="text-sm font-bold text-slate-800">{method.name}</p>
                                  </div>
                                  {method.details && (
                                    <p className="whitespace-pre-line break-words px-3.5 py-3 text-sm leading-6 text-slate-700">
                                      {method.details}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800">
                              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                              <p>لا توجد طريقة دفع متاحة لهذه العملة حاليًا. تواصل مع فريق الدعم قبل التحويل.</p>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="mt-4">
                        <TransferDetailsForm
                          orderId={order.id}
                          expectedAmount={requireDeposit ? depositAmount : effectiveAmount}
                          currencyLabel={currencyLabel}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="px-6 py-4 border-b bg-blue-50 space-y-3">
                      <div className="flex items-start gap-3 text-blue-700 text-sm">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span className="font-medium">طلبك قيد المراجعة — يرجى الانتظار حتى تحديد السعر من قِبل الإدارة.</span>
                      </div>
                      {orderPaymentMethods.length > 0 && (
                        <div className="space-y-2 pt-1">
                          <p className="text-xs font-bold text-blue-700">طرق الدفع المتاحة</p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {orderPaymentMethods.map((method: any) => (
                              <div key={method.id} className="overflow-hidden rounded-xl border border-blue-100 bg-white">
                                <div className="flex items-center gap-2 border-b border-blue-50 px-3 py-2">
                                  <CreditCard className="h-4 w-4 text-blue-600" />
                                  <p className="text-xs font-bold text-slate-800">{method.name}</p>
                                </div>
                                {method.details && (
                                  <p className="whitespace-pre-line break-words px-3 py-2 text-xs leading-5 text-slate-600">{method.details}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                )}

                {order.status === "completed" && (order as any).deliveredUrl && (
                  <div className="px-6 py-4 border-b bg-gradient-to-l from-green-50 to-emerald-50 space-y-3">
                    <div className="flex items-center gap-2 text-green-700 font-semibold text-sm">
                      <PartyPopper className="w-4 h-4" />
                      تم تسليم موقعك بنجاح! 🎉
                    </div>
                    <a
                      href={(order as any).deliveredUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 bg-white border border-green-200 rounded-xl px-4 py-3 text-sm font-medium text-green-700 hover:bg-green-50 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4 shrink-0" />
                      <span className="truncate">{(order as any).deliveredUrl}</span>
                    </a>
                    <p className="text-xs text-green-600">يمكنك زيارة موقعك والتحقق من كافة الصفحات.</p>
                  </div>
                )}

                {order.status === "completed" && !order.finalPaid && remainingAmount !== null && !fullyDiscounted && (
                  <div className="px-6 py-4 border-b bg-blue-50 border-blue-100 text-sm text-blue-800 space-y-3">
                    <div className="flex items-start gap-3">
                      <Lock className="w-4 h-4 mt-0.5 shrink-0 text-blue-500" />
                      <div>
                        <p className="font-semibold mb-1">الموقع مكتمل — يُرجى سداد المبلغ المتبقي لاستلام كافة الصلاحيات</p>
                        <p>
                          المبلغ المتبقي: <strong>{remainingAmount.toFixed(0)} {currencyLabel}</strong>
                          {order.paymentMethod && <span className="text-blue-700"> — عبر {order.paymentMethod.name}</span>}
                        </p>
                        {order.paymentMethod?.details && (
                          <p className="mt-1 text-xs text-blue-600 whitespace-pre-line">{order.paymentMethod.details}</p>
                        )}
                      </div>
                    </div>
                    {/* التعديل هنا: دمج النموذج الجديد مكان زرار الرفع */}
                    <div className="mt-4 border-t border-blue-200 pt-4">
                      <h4 className="text-xs font-semibold text-blue-800 uppercase tracking-wide flex items-center gap-1.5 mb-2">
                        <CreditCard className="w-3.5 h-3.5" />
                        بيانات تحويل الدفعة النهائية
                      </h4>
                      <FinalTransferDetailsForm order={order} />
                    </div>
                  </div>
                )}

                {order.status === "completed" && order.finalPaid && (
                  <div className="px-6 py-3 border-b bg-emerald-50 text-emerald-700 text-sm flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    تم السداد الكامل — جميع الصلاحيات مُسلَّمة.
                  </div>
                )}

                <CardContent className="pt-6 pb-6 px-6">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                    <div className="lg:col-span-2 space-y-5">
                      <div>
                        <h4 className="text-sm font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
                          <Info className="w-4 h-4" />
                          تفاصيل الطلب
                        </h4>
                        <div className="bg-muted/20 p-4 rounded-xl border text-base leading-relaxed whitespace-pre-line break-words">
                          {order.details}
                        </div>
                      </div>
                      {order.notes && (
                        <div>
                          <h4 className="text-sm font-semibold text-muted-foreground mb-2">ملاحظات الإدارة</h4>
                          <div className="bg-secondary/10 p-4 rounded-xl border border-secondary/20 text-base leading-relaxed whitespace-pre-line break-words">
                            {order.notes}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-4 bg-muted/10 p-5 rounded-2xl border border-border/50">

                      <div>
                        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5 mb-2">
                          <PackageIcon className="w-3.5 h-3.5" />
                          الباقة / الميزانية
                        </h4>
                        {order.package ? (
                          <p className="font-semibold">{order.package.name}</p>
                        ) : (
                          <p className="font-semibold">
                            ميزانية مخصصة: {order.customBudget} {order.currency === "EGP" ? "جنيه 🇪🇬" : "ريال 🇸🇦"}
                          </p>
                        )}
                      </div>

                      <div className="border-t pt-4">
                        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5 mb-2">
                          <CreditCard className="w-3.5 h-3.5" />
                          طريقة الدفع
                        </h4>
                        {order.paymentMethod ? (
                          <div className="space-y-1">
                            <p className="font-semibold text-sm">{order.paymentMethod.name}</p>
                            {order.paymentMethod.details && (
                              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line break-words">
                                {order.paymentMethod.details}
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground">لم يتم التحديد</p>
                        )}
                      </div>

                      <div className="border-t pt-4">
                        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">ملخص مالي</h4>
                        <div className="space-y-2 text-sm">
                          {totalAmount ? (
                            <>
                              {discountAmt > 0 && (
                                <div className="flex justify-between items-center text-muted-foreground line-through">
                                  <span>السعر الأصلي</span>
                                  <span>{totalAmount?.toLocaleString()} {currencyLabel}</span>
                                </div>
                              )}
                              {(order as any).couponCode && discountAmt > 0 && (
                                <div className="flex justify-between items-center bg-purple-50 rounded-lg px-2 py-1.5">
                                  <span className="text-purple-700 flex items-center gap-1 text-xs">
                                    🎟 خصم: <span className="font-mono font-bold">{(order as any).couponCode}</span>
                                  </span>
                                  <span className="text-purple-600 font-semibold text-xs">− {discountAmt.toLocaleString()} {currencyLabel}</span>
                                </div>
                              )}
                              {(order as any).couponCode && discountAmt === 0 && (
                                <div className="flex justify-between items-center bg-purple-50 rounded-lg px-2 py-1.5">
                                  <span className="text-purple-700 flex items-center gap-1 text-xs">
                                    🎟 كوبون: <span className="font-mono font-bold">{(order as any).couponCode}</span>
                                  </span>
                                  <span className="text-purple-500 text-xs">سيُحسب الخصم عند تحديد المبلغ</span>
                                </div>
                              )}
                              <div className="flex justify-between items-center border-t pt-1">
                                <span className="text-muted-foreground font-medium">
                                  {discountAmt > 0 ? "المبلغ بعد الخصم" : "إجمالي الطلب"}
                                </span>
                                <span className="font-bold text-base text-green-700">
                                  {effectiveAmount?.toLocaleString()} {currencyLabel}
                                </span>
                              </div>
                              {fullyDiscounted ? (
                                <div className="rounded-lg bg-emerald-50 px-2 py-2 text-emerald-700 font-semibold">
                                  {order.status === "completed"
                                    ? "تمت تغطية قيمة المشروع بالكامل بالكوبون، ولا توجد مبالغ مستحقة."
                                    : ["in_progress", "started", "processing"].includes(order.status)
                                      ? "أنت عميل مميز! تمت تغطية قيمة المشروع بالكامل، وبدأ فريقنا العمل عليه."
                                      : "أنت عميل مميز! تمت تغطية قيمة المشروع بالكامل، ولا توجد مبالغ مستحقة. سيبدأ فريقنا العمل قريباً."}
                                </div>
                              ) : requireDeposit && depositAmount !== null && (
                                <div className="flex justify-between items-center">
                                  <span className="text-muted-foreground">المقدم ({depositPct}%)</span>
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold">{depositAmount.toLocaleString()} {currencyLabel}</span>
                                    <Badge variant={order.depositPaid ? "default" : "outline"} className="text-[10px] px-1.5 py-0">
                                      {order.depositPaid ? "✓ مدفوع" : "معلق"}
                                    </Badge>
                                  </div>
                                </div>
                              )}
                              {!fullyDiscounted && requireDeposit && remainingAmount !== null && (
                                <div className="flex justify-between items-center">
                                  <span className="text-muted-foreground">المتبقي</span>
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold">{remainingAmount.toLocaleString()} {currencyLabel}</span>
                                    <Badge variant={order.finalPaid ? "default" : "outline"} className="text-[10px] px-1.5 py-0">
                                      {order.finalPaid ? "✓ مدفوع" : "معلق"}
                                    </Badge>
                                  </div>
                                </div>
                              )}
                              {!fullyDiscounted && !requireDeposit && (
                                <div className="flex justify-between items-center">
                                  <span className="text-muted-foreground">حالة الدفع</span>
                                  <Badge variant={order.finalPaid ? "default" : "outline"} className="text-xs">
                                    {order.finalPaid ? "✓ مدفوع" : "معلق"}
                                  </Badge>
                                </div>
                              )}
                            </>
                          ) : (
                            <>
                              <p className="text-muted-foreground text-xs">لم يُحدد المبلغ بعد — ستصلك رسالة من الإدارة.</p>
                              {(order as any).couponCode && (
                                <div className="flex justify-between items-center bg-purple-50 rounded-lg px-2 py-1.5">
                                  <span className="text-purple-700 flex items-center gap-1 text-xs">
                                    🎟 كوبون مطبّق: <span className="font-mono font-bold">{(order as any).couponCode}</span>
                                  </span>
                                  <span className="text-purple-500 text-xs">سيُحسب الخصم مع المبلغ</span>
                                </div>
                              )}
                              <div className="flex justify-between items-center">
                                <span className="text-muted-foreground">المقدم ({depositPct}%)</span>
                                <Badge variant={order.depositPaid ? "default" : "outline"} className="text-xs">
                                  {order.depositPaid ? "✓ مدفوع" : "معلق"}
                                </Badge>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-muted-foreground">المتبقي</span>
                                <Badge variant={order.finalPaid ? "default" : "outline"} className="text-xs">
                                  {order.finalPaid ? "✓ مدفوع" : "معلق"}
                                </Badge>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {!(order as any).couponCode && order.status !== "cancelled" && (
                        <CouponApplier orderId={order.id} onApplied={() => {}} />
                      )}

                      {receiptUploaded && awaitingPayment && (
                        <div className="border-t pt-4 space-y-3">
                          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">بيانات التحويل المرسلة</h4>
                          <div className="grid gap-2 text-sm">
                            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2">
                              <span className="text-muted-foreground">رقم الجوال أو الحساب</span>
                              <span className="font-medium" dir="ltr">{(order as any).transferAccount}</span>
                            </div>
                            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2">
                              <span className="text-muted-foreground">اسم صاحب الحساب</span>
                              <span className="font-medium">{(order as any).accountName}</span>
                            </div>
                            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2">
                              <span className="text-muted-foreground">المبلغ المحول</span>
                              <span className="font-medium">{(order as any).transferAmount}</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
