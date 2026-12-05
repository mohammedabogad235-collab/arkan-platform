import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { useAuth } from "@/lib/auth";
import { useSettings, useUpdateSettings, SETTINGS_KEY } from "@/lib/use-settings";
import {
  useGetAdminStats,
  useListOrders,
  useUpdateOrder,
  useDeleteOrder,
  useListPackages,
  useCreatePackage,
  useUpdatePackage,
  useListTestimonials,
  useUpdateTestimonial,
  useListPaymentMethods,
  useCreatePaymentMethod,
  useUpdatePaymentMethod,
  useListUsers,
  useDeleteUser,
  useDeletePackage,
  useDeletePaymentMethod,
  useDeleteTestimonial,
  getGetAdminStatsQueryKey,
  getListOrdersQueryKey,
  getListUsersQueryKey,
  getListPackagesQueryKey,
  getListPaymentMethodsQueryKey,
  getListTestimonialsQueryKey,
} from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Users, ShoppingCart, DollarSign, CheckCircle, Trash2, Plus, Pencil,
  ShieldCheck, ShieldOff, UserPlus, Settings, Eye, EyeOff,
  TrendingUp, FileImage, BadgeCheck, Percent, MessageSquare,
  CreditCard, Package, BarChart3, Globe, Phone, Mail, MapPin,
  Facebook, Instagram, Twitter, ChevronDown, ChevronUp, Check, X,
  Clock, Banknote, Star, ArrowUpRight, Tag, Calendar, Shield,
  MessageCircle, Bell, Send, Ban, Edit2, MoreHorizontal, LockKeyhole, ChevronRight
} from "lucide-react";
import { format } from "date-fns";
import { ar } from "date-fns/locale";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { apiFetch, apiFetchJson } from "@/lib/api-fetch";
import {
  DEFAULT_PRIVACY_SECTIONS,
  DEFAULT_TERMS_SECTIONS,
  readLegalContent,
  serializeLegalSections,
  type LegalSection,
} from "@/lib/legal-content";
const CertificateStudio = lazy(() => import("@/pages/certificate-studio"));

function hasTransferDetails(order: any): boolean {
  return [order?.transferAccount, order?.accountName, order?.transferAmount].every(
    (value) => typeof value === "string" && value.trim().length > 0,
  );
}

function getAdminOrderStatus(order: any): { label: string; color: string; bg: string; dot: string } {
  const { status, totalAmount, depositPaid, finalPaid } = order;

  if (status === 'cancelled') return { label: "ملغي", color: "text-red-700", bg: "bg-red-50 border-red-200", dot: "bg-red-400" };
  if (status === 'completed') {
    if (finalPaid) return { label: "مكتمل ومدفوع", color: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200", dot: "bg-emerald-500" };
    return { label: "مكتمل بانتظار الدفع", color: "text-green-700", bg: "bg-green-50 border-green-200", dot: "bg-green-500" };
  }
  if (status === 'in_progress') return { label: "قيد التنفيذ", color: "text-blue-700", bg: "bg-blue-50 border-blue-200", dot: "bg-blue-500" };
  if (status === 'started') return { label: "بدأ التنفيذ", color: "text-sky-700", bg: "bg-sky-50 border-sky-200", dot: "bg-sky-500" };
  if (status === 'pending') {
    if (hasTransferDetails(order) && !depositPaid) return { label: "مراجعة التحويل مطلوبة", color: "text-orange-700", bg: "bg-orange-50 border-orange-200", dot: "bg-orange-500" };
    if (totalAmount) return { label: "بانتظار دفع العميل", color: "text-amber-700", bg: "bg-amber-50 border-amber-200", dot: "bg-amber-500" };
    return { label: "قيد المراجعة (تحديد السعر)", color: "text-gray-700", bg: "bg-gray-100 border-gray-200", dot: "bg-gray-500" };
  }

  return { label: status, color: "text-gray-700", bg: "bg-gray-100 border-gray-200", dot: "bg-gray-500" };
}

const ALL_NAV = [
  { id: "overview",          label: "الإحصائيات",       icon: BarChart3,       adminOnly: false },
  { id: "orders",            label: "الطلبات",           icon: ShoppingCart,    adminOnly: false },
  { id: "operations",        label: "قسم العمليات",     icon: Clock,           adminOnly: false },
  { id: "messages",          label: "الرسائل",           icon: MessageCircle,   adminOnly: false },
  { id: "finances",          label: "المالية",           icon: TrendingUp,      adminOnly: false },
  { id: "users",             label: "المستخدمين",        icon: Users,           adminOnly: false },
  { id: "packages",          label: "الباقات",           icon: Package,         adminOnly: false },
  { id: "payments",          label: "طرق الدفع",         icon: CreditCard,      adminOnly: false },
  { id: "reviews",           label: "الآراء",            icon: MessageSquare,   adminOnly: false },
  { id: "coupons",           label: "الكوبونات",         icon: Tag,             adminOnly: false },
  { id: "certificate-studio", label: "إدارة الشهادات",    icon: FileImage,      adminOnly: false },
  { id: "settings",          label: "الإعدادات",         icon: Settings,        adminOnly: false },
  { id: "otp-settings",      label: "إعدادات البريد",    icon: Mail,            adminOnly: true  },
  { id: "subadmins",         label: "مشرفون فرعيون",     icon: Shield,          adminOnly: true  },
];

const NAV_GROUPS = [
  { label: "الرئيسية", ids: ["overview"] },
  { label: "العملاء والطلبات", ids: ["orders", "operations", "messages", "users"] },
  { label: "المبيعات والخدمات", ids: ["finances", "packages", "payments", "reviews", "coupons"] },
  { label: "إدارة المنصة", ids: ["certificate-studio", "settings", "otp-settings", "subadmins"] },
];

const MOBILE_PRIMARY_NAV_IDS = ["overview", "orders", "operations", "messages", "finances"];

const PERMISSIONS_LIST = [
  { id: "overview",  label: "الإحصائيات" },
  { id: "orders",    label: "الطلبات" },
  { id: "operations", label: "قسم العمليات" },
  { id: "finances",  label: "المالية" },
  { id: "users",     label: "المستخدمين" },
  { id: "packages",  label: "الباقات" },
  { id: "payments",  label: "طرق الدفع" },
  { id: "reviews",   label: "الآراء" },
  { id: "coupons",   label: "الكوبونات" },
  { id: "certificate-studio", label: "إدارة الشهادات" },
  { id: "settings",  label: "الإعدادات" },
  { id: "messages",  label: "رؤية الرسائل" }, 
  { id: "reply_messages", label: "الرد على الرسائل" },
  { id: "modify_messages", label: "تعديل وحذف الرسائل" },
  { id: "system-status", label: "إعدادات المنصة ووضع الصيانة" },
];

function hasNavPermission(navId: string, permissions: string[] = []): boolean {
  const cleanPerms = (Array.isArray(permissions) ? permissions : []).map((p) => p.trim());
  if (navId === "messages") return cleanPerms.includes("messages") || cleanPerms.includes("view_messages");
  if (navId === "operations") return cleanPerms.includes("operations") || cleanPerms.includes("orders");
  return cleanPerms.includes(navId);
}

function StatCard({ icon: Icon, label, value, sub, color }: { icon: any; label: string; value: string | number; sub?: string; color: string }) {
  return (
    <div className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg">
      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-transform group-hover:scale-105 ${color}`}>
        <Icon className="w-6 h-6" />
      </div>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground mb-0.5 truncate">{label}</p>
        <p className="text-2xl font-bold text-foreground leading-tight">{value}</p>
        {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

function DeliveredUrlInput({ order }: { order: any }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const updateOrder = useUpdateOrder();
  const [urlInput, setUrlInput] = useState(order.deliveredUrl ?? "");
  const [saving, setSaving] = useState(false);
  const isValidUrl = (value: string) => {
    try {
      const url = new URL(value);
      return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
    } catch {
      return false;
    }
  };
  return (
    <div className="bg-white rounded-xl border p-3 space-y-1.5">
      <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
        <Globe className="w-3.5 h-3.5" />
        رابط الموقع المُسلَّم (مطلوب قبل إكمال الطلب)
      </Label>
      <div className="flex gap-2">
        <Input
          type="url"
          placeholder="https://example.com"
          value={urlInput}
          onChange={e => setUrlInput(e.target.value)}
          className="h-9 text-sm"
          dir="ltr"
        />
        <Button size="sm" className="h-9 px-3 text-xs shrink-0" disabled={saving}
          onClick={() => {
            const normalizedUrl = urlInput.trim();
            if (normalizedUrl && !isValidUrl(normalizedUrl)) {
              toast({ variant: "destructive", title: "رابط غير صالح", description: "أدخل رابطاً يبدأ بـ https:// أو http://" });
              return;
            }
            if (!normalizedUrl && order.status === "completed") {
              toast({ variant: "destructive", title: "لا يمكن حذف رابط التسليم", description: "يجب أن يبقى رابط التسليم متاحاً للعميل بعد اكتمال الطلب." });
              return;
            }
            setSaving(true);
            updateOrder.mutate(
              { id: order.id, data: { deliveredUrl: normalizedUrl || null } as any },
              {
                onSuccess: () => {
                  queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
                  toast({ title: "تم حفظ الرابط" });
                  setSaving(false);
                },
                onError: () => {
                  toast({ variant: "destructive", title: "خطأ", description: "تعذر حفظ الرابط" });
                  setSaving(false);
                },
              }
            );
          }}>
          {saving ? "..." : "حفظ"}
        </Button>
      </div>
    </div>
  );
}

function OrderCard({ order, expanded, onToggle, onStatusChange, onPaymentChange, onDelete, onConfirmReceipt, globalDepositPct, coupons, onAmountSave }: {
  order: any;
  expanded: boolean;
  onToggle: (id: number) => void;
  onStatusChange: (id: number, status: string) => void;
  onPaymentChange: (id: number, field: string, val: boolean) => void;
  onDelete: (id: number) => void;
  onConfirmReceipt: (id: number) => void;
  globalDepositPct?: number;
  coupons: any[];
  onAmountSave: (id: number, amount: number | null, depositPct: number, couponCode?: string) => void;
}) {
  const pct = order.depositPercentage ?? globalDepositPct ?? 50;
  const [amountInput, setAmountInput] = useState(order.totalAmount?.toString() ?? "");
  const [savingAmount, setSavingAmount] = useState(false);
  const liveAmount = amountInput !== "" ? Number(amountInput) : null;
  const displayStatus = getAdminOrderStatus(order);
  const cardTone = order.status === "completed"
    ? { border: "border-emerald-200", header: "from-emerald-50/80 via-white to-teal-50/70", icon: "bg-emerald-100 text-emerald-700" }
    : order.status === "cancelled"
      ? { border: "border-red-200", header: "from-red-50/80 via-white to-slate-50", icon: "bg-red-100 text-red-700" }
      : { border: "border-slate-200", header: "from-blue-50/70 via-white to-slate-50", icon: "bg-primary/10 text-primary" };

  return (
    <div className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${cardTone.border}`}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={`admin-order-${order.id}-details`}
        className={`flex w-full items-center justify-between border-b bg-gradient-to-l px-4 py-4 text-right transition-colors sm:px-5 ${cardTone.header}`}
        onClick={() => onToggle(order.id)}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${cardTone.icon}`}>
            <Globe className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-foreground truncate">{order.siteName}</span>
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${displayStatus.bg} ${displayStatus.color}`}><span className={`w-1.5 h-1.5 rounded-full ${displayStatus.dot}`} />{displayStatus.label}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{order.siteType} · <span className="font-mono font-semibold text-slate-600">#{String(order.id).padStart(5, "0")}</span></p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground hidden sm:block">
            {format(new Date(order.createdAt), "dd MMM yyyy", { locale: ar })}
          </span>
          <div className="p-1.5 rounded-lg text-muted-foreground">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>
      </button>

      <div className="px-5 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <div className="flex items-center gap-2">
          <Users className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="font-medium">{order.user?.fullName}</span>
          <span className="text-muted-foreground">{order.user?.phone}</span>
        </div>
        {order.totalAmount ? (
          <div className="flex items-center gap-1 font-semibold text-primary">
            <DollarSign className="w-3.5 h-3.5" />
            {order.totalAmount.toLocaleString()} {order.currency}
          </div>
        ) : (
          <span className="text-muted-foreground text-xs">لم يُحدَّد المبلغ بعد</span>
        )}
        <div className="flex items-center gap-2 ms-auto">
          {(order as any).couponCode && <Badge className="bg-purple-50 text-purple-700 border-purple-200 text-xs font-mono">{(order as any).couponCode}</Badge>}
          {order.depositPaid && <Badge className="bg-green-100 text-green-700 border-green-200 text-xs">✓ مقدم</Badge>}
          {order.finalPaid && <Badge className="bg-blue-100 text-blue-700 border-blue-200 text-xs">✓ متبقي</Badge>}
        </div>
      </div>

      {expanded && (
        <div id={`admin-order-${order.id}-details`} className="space-y-5 border-t bg-slate-50/70 px-4 py-4 sm:px-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">تفاصيل الطلب</h4>
              <p className="text-sm leading-relaxed bg-white p-3 rounded-xl border whitespace-pre-line break-words overflow-hidden">{order.details}</p>
              {order.package && (
                <div className="flex items-center gap-2 text-sm">
                  <Package className="w-4 h-4 text-muted-foreground" />
                  <span>الباقة: <strong>{order.package.name}</strong></span>
                </div>
              )}
              {order.customBudget && (
                <div className="flex items-center gap-2 text-sm">
                  <DollarSign className="w-4 h-4 text-muted-foreground" />
                  <span>ميزانية مخصصة: <strong>{order.customBudget} {order.currency}</strong></span>
                </div>
              )}
              {order.paymentMethod && (
                <div className="flex items-center gap-2 text-sm">
                  <CreditCard className="w-4 h-4 text-muted-foreground" />
                  <span>طريقة الدفع: <strong>{order.paymentMethod.name}</strong></span>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">الحالة المالية</h4>
              <div className="bg-white rounded-xl border p-4 space-y-3">
                <div className="space-y-2">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">إجمالي المبلغ ({order.currency})</Label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        min={0}
                        placeholder="أدخل المبلغ الإجمالي..."
                        value={amountInput}
                        onChange={e => setAmountInput(e.target.value)}
                        className="h-9 text-sm"
                      />
                      <Button
                        size="sm"
                        className="h-9 px-4 text-xs shrink-0"
                        disabled={savingAmount}
                        onClick={async () => {
                          setSavingAmount(true);
                          const amt = amountInput === "" ? null : Number(amountInput);
                          await onAmountSave(order.id, amt, pct, (order as any).couponCode);
                          setSavingAmount(false);
                        }}
                      >
                        {savingAmount ? "..." : "حفظ"}
                      </Button>
                    </div>
                  </div>
                  {liveAmount !== null && liveAmount > 0 && (() => {
                    const coupon = coupons.find((item) => item.code === (order as any).couponCode);
                    const meetsMinimum = !coupon?.minOrderAmount || liveAmount >= Number(coupon.minOrderAmount);
                    const calculatedDiscount = coupon && meetsMinimum
                      ? coupon.discountType === "percentage"
                        ? (liveAmount * Number(coupon.discountValue)) / 100
                        : Number(coupon.discountValue)
                      : 0;
                    const liveDiscount = Math.min(liveAmount, Math.max(0, Math.round(calculatedDiscount * 100) / 100));
                    const liveEffective = Math.max(0, liveAmount - liveDiscount);
                    const liveDeposit = Math.round(liveEffective * pct / 100);
                    const liveRemaining = liveEffective - liveDeposit;
                    return (
                      <div className="rounded-lg bg-muted/30 border p-2.5 space-y-1.5 text-xs">
                        {liveDiscount > 0 && (
                          <>
                            <div className="flex justify-between text-muted-foreground line-through">
                              <span>الأصلي</span>
                              <span>{liveAmount.toLocaleString()} {order.currency}</span>
                            </div>
                            <div className="flex justify-between text-purple-700">
                              <span>خصم ({(order as any).couponCode})</span>
                              <span>− {liveDiscount.toLocaleString()} {order.currency}</span>
                            </div>
                            <div className="flex justify-between text-green-700 font-semibold border-t pt-1">
                              <span>صافي</span>
                              <span>{liveEffective.toLocaleString()} {order.currency}</span>
                            </div>
                          </>
                        )}
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">المقدم ({pct}%)</span>
                          <span className="font-semibold text-amber-600">{liveDeposit.toLocaleString()} {order.currency}</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                          <div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">المتبقي ({100 - pct}%)</span>
                          <span className="font-semibold text-blue-600">{liveRemaining.toLocaleString()} {order.currency}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
                {(() => {
                  const savedAmt = order.totalAmount ? Number(order.totalAmount) : null;
                  const savedDiscount = order.discountAmount ? Number(order.discountAmount) : 0;
                  const savedEffective = savedAmt !== null ? Math.max(0, savedAmt - savedDiscount) : null;
                  const savedDeposit = savedEffective ? Math.round((savedEffective * pct) / 100) : null;
                  const savedRemaining = savedEffective && savedDeposit !== null ? savedEffective - savedDeposit : null;
                  return savedAmt ? (
                    <>
                      {(order as any).couponCode && (
                        <div className="pt-1 border-t space-y-1 text-xs">
                          {savedDiscount > 0 ? (
                            <>
                              <div className="flex justify-between text-muted-foreground line-through">
                                <span>السعر الأصلي</span>
                                <span>{savedAmt.toLocaleString()} {order.currency}</span>
                              </div>
                              <div className="flex justify-between text-purple-700 bg-purple-50 rounded px-2 py-1">
                                <span className="flex items-center gap-1"><Tag className="w-3 h-3" /> خصم ({(order as any).couponCode})</span>
                                <span className="font-bold">− {savedDiscount.toLocaleString()} {order.currency}</span>
                              </div>
                              <div className="flex justify-between text-green-700 font-bold">
                                <span>صافي المبلغ</span>
                                <span>{savedEffective?.toLocaleString()} {order.currency}</span>
                              </div>
                            </>
                          ) : (
                            <div className="flex justify-between text-purple-600 bg-purple-50 rounded px-2 py-1">
                              <span className="flex items-center gap-1"><Tag className="w-3 h-3" /> كوبون: {(order as any).couponCode}</span>
                              <span className="text-purple-400 text-xs">الخصم سيُحسب بعد الحفظ</span>
                            </div>
                          )}
                        </div>
                      )}
                      <div className="flex justify-between items-center text-sm pt-1 border-t">
                        <span className="text-muted-foreground">المقدم ({pct}%)</span>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-amber-600">{savedDeposit?.toLocaleString()} {order.currency}</span>
                          <Switch checked={order.depositPaid} onCheckedChange={v => onPaymentChange(order.id, "depositPaid", v)} className="scale-75" />
                        </div>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground">المتبقي ({100 - pct}%)</span>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-blue-600">{savedRemaining?.toLocaleString()} {order.currency}</span>
                          <Switch checked={order.finalPaid} onCheckedChange={v => onPaymentChange(order.id, "finalPaid", v)} className="scale-75" />
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      {(order as any).couponCode && (
                        <div className="pt-1 border-t">
                          <div className="flex justify-between text-purple-600 bg-purple-50 rounded px-2 py-1 text-xs">
                            <span className="flex items-center gap-1"><Tag className="w-3 h-3" /> كوبون: {(order as any).couponCode}</span>
                            <span className="text-purple-400">سيُطبّق عند تحديد المبلغ</span>
                          </div>
                        </div>
                      )}
                      <div className="flex gap-2 pt-1 border-t">
                        <Switch checked={order.depositPaid} onCheckedChange={v => onPaymentChange(order.id, "depositPaid", v)} className="scale-75" />
                        <Label className="text-xs text-muted-foreground">مقدم</Label>
                        <Switch checked={order.finalPaid} onCheckedChange={v => onPaymentChange(order.id, "finalPaid", v)} className="scale-75 ms-3" />
                        <Label className="text-xs text-muted-foreground">متبقي</Label>
                      </div>
                    </>
                  );
                })()}
              </div>

              <DeliveredUrlInput order={order} />

              {hasTransferDetails(order) && (
                <div className="bg-white rounded-xl border p-3 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">بيانات تحويل الدفعة</p>
                      <p className="text-xs text-muted-foreground mt-1">راجع بيانات التحويل المدخلة من العميل.</p>
                    </div>
                    {!order.depositPaid && (
                      <Button size="sm" className="bg-green-600 hover:bg-green-700 h-7 text-xs gap-1" onClick={() => onConfirmReceipt(order.id)}>
                        <BadgeCheck className="w-3.5 h-3.5" />
                        تأكيد التحويل
                      </Button>
                    )}
                    {order.depositPaid && (
                      <Badge className="bg-green-50 text-green-700 border-green-200 text-xs">✓ مؤكد</Badge>
                    )}
                  </div>
                  <div className="grid gap-2 text-sm">
                    <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2">
                      <span className="text-muted-foreground">رقم الحساب/الجوال</span>
                      <span className="font-medium" dir="ltr">{(order as any).transferAccount}</span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2">
                      <span className="text-muted-foreground">اسم صاحب الحساب</span>
                      <span className="font-medium">{(order as any).accountName}</span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2">
                      <span className="text-muted-foreground">المبلغ المحول</span>
                      <span className="font-medium">{(order as any).transferAmount}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">الحالة:</span>
              <Select value={order.status} onValueChange={v => onStatusChange(order.id, v)}>
                <SelectTrigger className="h-8 w-40 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">قيد الانتظار</SelectItem>
                  <SelectItem value="started">بدأ التنفيذ</SelectItem>
                  <SelectItem value="in_progress">قيد التنفيذ</SelectItem>
                  <SelectItem value="completed">مكتمل</SelectItem>
                  <SelectItem value="cancelled">ملغي</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="destructive"
              size="sm"
              className="ms-auto h-8 text-xs gap-1"
              onClick={() => onDelete(order.id)}
            >
              <Trash2 className="w-3.5 h-3.5" />
              حذف الطلب
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Admin() {
  const { user: currentUser } = useAuth();
  const isMainAdmin = currentUser?.role === "admin";
  const userPermissions: string[] = Array.isArray((currentUser as any)?.permissions) ? (currentUser as any).permissions : [];
  
  const canViewMessages = isMainAdmin || hasNavPermission("messages", userPermissions);
  const canManageSystemStatus = isMainAdmin || userPermissions.includes("system-status");
  const canReplyMessages = isMainAdmin || userPermissions.includes("reply_messages");
  const canModifyMessages = isMainAdmin || userPermissions.includes("modify_messages");

  const { data: stats } = useGetAdminStats();
  const { data: orders } = useListOrders();
  const { data: users } = useListUsers();
  const { data: packages } = useListPackages();
  const { data: paymentMethods } = useListPaymentMethods();
  const { data: testimonials } = useListTestimonials();

  const updateOrder = useUpdateOrder();
  const deleteOrder = useDeleteOrder();
  const deleteUser = useDeleteUser();
  const deletePackage = useDeletePackage();
  const createPackage = useCreatePackage();
  const updatePackage = useUpdatePackage();
  const deletePaymentMethod = useDeletePaymentMethod();
  const createPaymentMethod = useCreatePaymentMethod();
  const updatePaymentMethod = useUpdatePaymentMethod();
  const deleteTestimonial = useDeleteTestimonial();
  const updateTestimonial = useUpdateTestimonial();

  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("overview");
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [expandedOrders, setExpandedOrders] = useState<Set<number>>(new Set());
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({ phone: "", email: "", password: "", confirm: "" });
  const [profileSaving, setProfileSaving] = useState(false);

  const [notifications, setNotifications] = useState<any[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [chatUsers, setChatUsers] = useState<any[]>([]);
  const [selectedChatUser, setSelectedChatUser] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const selectedChatUserIdRef = useRef<number | null>(null);
  const messageFetchSequenceRef = useRef(0);
  const [msgInput, setMsgInput] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const safeMessages = Array.isArray(messages) ? messages : [];
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");

  const toggleOrder = (id: number) =>
    setExpandedOrders(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const { data: siteSettings } = useSettings();
  const updateSettings = useUpdateSettings();
  const [contactForm, setContactForm] = useState({ phone1: "", phone2: "", email: "", whatsapp: "", address: "", facebookUrl: "", instagramUrl: "", twitterUrl: "" });
  const [contactSaving, setContactSaving] = useState(false);
  const [depositRequire, setDepositRequire] = useState(true);
  const [depositPct, setDepositPct] = useState(50);
  const [depositSaving, setDepositSaving] = useState(false);
  const [loginLockoutAttempts, setLoginLockoutAttempts] = useState(10);
  const [loginLockoutSaving, setLoginLockoutSaving] = useState(false);
  const [termsSections, setTermsSections] = useState<LegalSection[]>(DEFAULT_TERMS_SECTIONS);
  const [privacySections, setPrivacySections] = useState<LegalSection[]>(DEFAULT_PRIVACY_SECTIONS);
  const [termsIntroduction, setTermsIntroduction] = useState("");
  const [privacyIntroduction, setPrivacyIntroduction] = useState("");
  const [savedTermsContent, setSavedTermsContent] = useState("");
  const [savedPrivacyContent, setSavedPrivacyContent] = useState("");
  const [termsSaving, setTermsSaving] = useState(false);
  const [privacySaving, setPrivacySaving] = useState(false);

  const [otpForm, setOtpForm] = useState({ emailUser: "", emailPass: "" });
  const [savedOtpForm, setSavedOtpForm] = useState({ emailUser: "", emailPass: "" });
  const [savedOtpConfigured, setSavedOtpConfigured] = useState(false);
  const [otpSaving, setOtpSaving] = useState(false);
  const [otpTestLoading, setOtpTestLoading] = useState(false);
  const [otpTestEmail, setOtpTestEmail] = useState("");

  useEffect(() => {
    if (siteSettings) {
      setContactForm({ phone1: siteSettings.phone1 || "", phone2: siteSettings.phone2 || "", email: siteSettings.email || "", whatsapp: siteSettings.whatsapp || "", address: siteSettings.address || "", facebookUrl: siteSettings.facebookUrl || "", instagramUrl: siteSettings.instagramUrl || "", twitterUrl: siteSettings.twitterUrl || "" });
      setDepositRequire(siteSettings.requireDeposit ?? true);
      setDepositPct(siteSettings.depositPercentageValue ?? 50);
      setLoginLockoutAttempts(siteSettings.loginLockoutAttempts ?? 10);
      const loadedTerms = readLegalContent((siteSettings as any).termsAndConditions || "", DEFAULT_TERMS_SECTIONS);
      const loadedPrivacy = readLegalContent((siteSettings as any).privacyPolicy || "", DEFAULT_PRIVACY_SECTIONS);
      setTermsSections(loadedTerms.sections);
      setPrivacySections(loadedPrivacy.sections);
      setTermsIntroduction(loadedTerms.introduction);
      setPrivacyIntroduction(loadedPrivacy.introduction);
      setSavedTermsContent(serializeLegalSections(loadedTerms.sections, loadedTerms.introduction));
      setSavedPrivacyContent(serializeLegalSections(loadedPrivacy.sections, loadedPrivacy.introduction));
      const emailUser = siteSettings.emailUser || "";
      setOtpForm({ emailUser, emailPass: "" });
      setSavedOtpForm({ emailUser, emailPass: "" });
      setSavedOtpConfigured(Boolean(siteSettings.emailPassConfigured));
    }
  }, [siteSettings]);

  useEffect(() => {
    if (activeTab === "coupons") fetchCoupons();
    if (activeTab === "subadmins") fetchSubadmins();
    if (activeTab === "messages") fetchChatUsers();
  }, [activeTab]);

  const fetchNotifications = async () => {
    try {
      const res = await apiFetch("/api/notifications");
      if (res.ok) {
        const data = await res.json();
        setNotifications(Array.isArray(data) ? data : []);
      }
    } catch (err) { }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleMarkNotifRead = async (id: number) => {
    try {
      await apiFetchJson(`/api/notifications/${id}/read`, { method: "PATCH" });
      fetchNotifications();
    } catch (err) {}
  };

  const fetchChatUsers = async () => {
    try {
      const res = await apiFetch("/api/admin/chat-users");
      if (res.ok) {
        const data = await res.json();
        const usersList = Array.isArray(data) ? data : [];
        setChatUsers(usersList);
        if (selectedChatUser?.id) {
          const refreshedSelectedUser = usersList.find((user: any) => user.id === selectedChatUser.id) ?? null;
          if (refreshedSelectedUser) {
            setSelectedChatUser(refreshedSelectedUser);
          }
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (activeTab === "messages" && canViewMessages) {
      fetchChatUsers();
      const interval = setInterval(fetchChatUsers, 4000);
      return () => clearInterval(interval);
    }
    return undefined;
  }, [activeTab, canViewMessages, selectedChatUser?.id]);

  const fetchMessages = async (userId: number) => {
    if (!userId) return;
    const requestSequence = ++messageFetchSequenceRef.current;
    try {
      const res = await apiFetch(`/api/messages/${userId}`);
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "تعذر جلب الرسائل");
      }
      const data = await res.json();
      if (selectedChatUserIdRef.current === userId && messageFetchSequenceRef.current === requestSequence) {
        setMessages(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (activeTab !== "messages" || !selectedChatUser?.id || !canViewMessages) return undefined;
    fetchMessages(selectedChatUser.id);
    const interval = setInterval(() => {
      fetchMessages(selectedChatUser.id);
    }, 4000);
    return () => clearInterval(interval);
  }, [activeTab, selectedChatUser?.id, canViewMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [safeMessages.length]);

  const handleSelectChatUser = (u: any) => {
    selectedChatUserIdRef.current = u.id;
    setSelectedChatUser(u);
    setMessages([]);
  };

  const handleActivateUser = async (userId: number) => {
    try {
      await apiFetchJson(`/api/users/${userId}/activate`, { method: "PATCH" });
      queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      toast({ title: "تم تفعيل الحساب", description: "تم فتح الحساب وإعادة عداد محاولات الدخول." });
    } catch (error: any) {
      toast({ variant: "destructive", title: "تعذر تفعيل الحساب", description: error?.message || "حاول مرة أخرى" });
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgInput.trim() || !selectedChatUser || sendingMsg) return;
    setSendingMsg(true);
    try {
      const res = await apiFetchJson("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          receiverId: selectedChatUser.id, 
          content: msgInput.trim() 
        })
      });
      if (res) {
        setMsgInput("");
        fetchMessages(selectedChatUser.id);
      }
    } catch (err: any) {
      toast({ variant: "destructive", title: "خطأ في الإرسال", description: err.message });
    } finally {
      setSendingMsg(false);
    }
  };

  const handleDeleteMessage = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذه الرسالة؟")) return;
    try {
      const res = await apiFetch(`/api/messages/${id}`, { method: "DELETE" });
      if (res.ok) {
        toast({ title: "تم الحذف بنجاح" });
        fetchMessages(selectedChatUser.id);
      } else {
        toast({ variant: "destructive", title: "خطأ", description: "ليس لديك صلاحية لحذف هذه الرسالة" });
      }
    } catch (err) {
      toast({ variant: "destructive", title: "خطأ", description: "تعذر الحذف" });
    }
  };

  const submitEditMessage = async (id: number) => {
    if (!editContent.trim()) return;
    try {
      const res = await apiFetch(`/api/messages/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: editContent.trim() }),
      });
      if (res.ok) {
        setEditingMsgId(null);
        setEditContent("");
        fetchMessages(selectedChatUser.id);
        toast({ title: "تم التعديل بنجاح" });
      } else {
        toast({ variant: "destructive", title: "خطأ", description: "ليس لديك صلاحية لتعديل هذه الرسالة" });
      }
    } catch (err) {
      toast({ variant: "destructive", title: "خطأ", description: "تعذر التعديل" });
    }
  };

  useEffect(() => {
    if (currentUser?.role === "subadmin") {
      const perms: string[] = (currentUser as any).permissions || [];
      const firstAllowed = ALL_NAV.find((navItem) => !navItem.adminOnly && hasNavPermission(navItem.id, perms));
      if (firstAllowed) setActiveTab(firstAllowed.id);
      setProfileForm(f => ({
        ...f,
        phone: (currentUser as any).phone?.startsWith("sub_") ? "" : ((currentUser as any).phone || ""),
        email: (currentUser as any).email?.includes("@subadmin.internal") ? "" : ((currentUser as any).email || ""),
      }));
    }
  }, [currentUser?.id]);

  const [createAdminOpen, setCreateAdminOpen] = useState(false);
  const [adminForm, setAdminForm] = useState({ fullName: "", phone: "", email: "", username: "", password: "" });
  const [adminFormLoading, setAdminFormLoading] = useState(false);
  const [pwForm, setPwForm] = useState({ newPassword: "", confirm: "" });
  const [pwLoading, setPwLoading] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const emptyPkg = { name: "", description: "", priceEgp: 0, priceSar: 0, features: "", isActive: true };
  const [pkgDialogOpen, setPkgDialogOpen] = useState(false);
  const [pkgEditTarget, setPkgEditTarget] = useState<{ id: number } | null>(null);
  const [pkgForm, setPkgForm] = useState(emptyPkg);

  const emptyPm = { name: "", details: "", isActive: true, currency: "both" };
  const [pmDialogOpen, setPmDialogOpen] = useState(false);
  const [pmEditTarget, setPmEditTarget] = useState<{ id: number } | null>(null);
  const [pmForm, setPmForm] = useState(emptyPm);

  const emptyCoupon = { code: "", discountType: "percentage", discountValue: 10, minOrderAmount: "" as string | number, maxUses: "" as string | number, isActive: true, expiresAt: "" };
  const [couponDialogOpen, setCouponDialogOpen] = useState(false);
  const [couponEditId, setCouponEditId] = useState<number | null>(null);
  const [couponForm, setCouponForm] = useState<typeof emptyCoupon>(emptyCoupon);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [couponsLoading, setCouponsLoading] = useState(false);

  const emptySubAdmin = { fullName: "", phone: "", email: "", username: "", password: "", permissions: [] as string[] };
  const [subadmins, setSubadmins] = useState<any[]>([]);
  const [subadminsLoading, setSubadminsLoading] = useState(false);
  const [subadminDialogOpen, setSubadminDialogOpen] = useState(false);
  const [subadminEditId, setSubadminEditId] = useState<number | null>(null);
  const [subadminForm, setSubadminForm] = useState<typeof emptySubAdmin>(emptySubAdmin);
  const [subadminFormLoading, setSubadminFormLoading] = useState(false);
  const safeOrders = Array.isArray(orders) ? orders : [];
  const safeUsers = Array.isArray(users) ? users : [];
  const safePackages = Array.isArray(packages) ? packages : [];
  const safePaymentMethods = Array.isArray(paymentMethods) ? paymentMethods : [];
  const safeTestimonials = Array.isArray(testimonials) ? testimonials : [];
  const safeNotifications = Array.isArray(notifications) ? notifications : [];
  const safeChatUsers = Array.isArray(chatUsers) ? chatUsers : [];
  const safeCoupons = Array.isArray(coupons) ? coupons : [];
  const safeSubadmins = Array.isArray(subadmins) ? subadmins : [];

  const handleUpdateOrderStatus = (orderId: number, status: string) => {
    const order = safeOrders.find((item) => item.id === orderId);
    if (status === "completed" && !(order as any)?.deliveredUrl?.trim()) {
      toast({ variant: "destructive", title: "أضف رابط التسليم أولاً", description: "احفظ رابطاً صحيحاً للموقع قبل تحويل حالة الطلب إلى مكتمل." });
      return;
    }
    updateOrder.mutate({ id: orderId, data: { status } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
        toast({ title: "تم التحديث" });
      },
      onError: () => toast({
        variant: "destructive",
        title: "تعذر تحديث الحالة",
        description: status === "completed"
          ? "تأكد من حفظ رابط تسليم صحيح يبدأ بـ https:// أو http://."
          : "تعذر تحديث الحالة",
      }),
    });
  };

  const handleUpdateOrderPayment = (orderId: number, field: string, value: boolean) => {
    updateOrder.mutate({ id: orderId, data: { [field]: value } }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() }),
      onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذر تحديث الدفع" }),
    });
  };

  const handleAmountSave = (orderId: number, amount: number | null, depositPct: number, couponCode?: string): Promise<void> => {
    return new Promise(async (resolve) => {
      updateOrder.mutate({ id: orderId, data: { totalAmount: amount, depositPercentage: depositPct, couponCode } as any }, {
        onSuccess: (updatedOrder) => {
          queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
          const savedOrder = updatedOrder as typeof updatedOrder & { couponCode?: string | null; discountAmount?: number | null };
          const discountAmount = Number(savedOrder.discountAmount ?? 0);
          toast(savedOrder.couponCode && discountAmount === 0
            ? { title: "تم حفظ المبلغ دون خصم", description: "تحقق من الحد الأدنى للطلب وإعدادات الكوبون." }
            : { title: savedOrder.couponCode ? "تم حفظ المبلغ وتطبيق الخصم" : "تم حفظ المبلغ بنجاح" });
          resolve();
        },
        onError: () => {
          toast({ variant: "destructive", title: "خطأ", description: "تعذر حفظ المبلغ" });
          resolve();
        },
      });
    });
  };

  const handleDeleteOrder = (orderId: number) => {
    if (!confirm("هل أنت متأكد من حذف هذا الطلب؟")) return;
    deleteOrder.mutate({ id: orderId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
        toast({ title: "تم الحذف" });
      },
      onError: () => toast({ variant: "destructive", title: "خطأ" }),
    });
  };

  const handleConfirmReceipt = async (orderId: number) => {
    updateOrder.mutate({ id: orderId, data: { depositPaid: true, status: 'started' } as any }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
        toast({ title: "تم التأكيد", description: "تم التأكيد وتغيير الحالة إلى 'بدأ التنفيذ'" });
      },
      onError: (err: any) => toast({ variant: "destructive", title: "خطأ", description: (err as any)?.response?.data?.error || "تعذر التأكيد" }),
    });
  };

  const handleDeleteUser = (userId: number) => {
    if (!confirm("هل أنت متأكد من حذف هذا المستخدم؟")) return;
    deleteUser.mutate({ id: userId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
        toast({ title: "تم الحذف" });
      },
    });
  };

  const handleToggleRole = async (userId: number, currentRole: string) => {
    const newRole = currentRole === "admin" ? "user" : "admin";
    try {
      await apiFetchJson(`/api/users/${userId}/role`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: newRole }) });
      queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      toast({ title: "تم التحديث", description: `تم تغيير الصلاحية إلى ${newRole === "admin" ? "مدير" : "مستخدم"}` });
    } catch (err: any) {
      toast({ variant: "destructive", title: "خطأ", description: err?.message });
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminFormLoading(true);
    try {
      await apiFetchJson("/api/admin/create-admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(adminForm) });
      queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      toast({ title: "تم الإنشاء", description: "تم إنشاء حساب الأدمن بنجاح" });
      setCreateAdminOpen(false);
      setAdminForm({ fullName: "", phone: "", email: "", username: "", password: "" });
    } catch (err: any) {
      toast({ variant: "destructive", title: "خطأ", description: err?.message });
    } finally { setAdminFormLoading(false); }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirm) { toast({ variant: "destructive", title: "خطأ", description: "كلمتا المرور غير متطابقتين" }); return; }
    if (pwForm.newPassword.length < 6) { toast({ variant: "destructive", title: "خطأ", description: "كلمة المرور يجب أن تكون 6 أحرف على الأقل" }); return; }
    setPwLoading(true);
    try {
      await apiFetchJson("/api/admin/change-password", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ newPassword: pwForm.newPassword }) });
      toast({ title: "تم التحديث", description: "تم تغيير كلمة المرور بنجاح" });
      setPwForm({ newPassword: "", confirm: "" });
    } catch (err: any) {
      toast({ variant: "destructive", title: "خطأ", description: err?.message });
    } finally { setPwLoading(false); }
  };

  const handleDeletePackage = (id: number) => {
    if (!confirm("هل أنت متأكد؟")) return;
    deletePackage.mutate({ id }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListPackagesQueryKey() }); toast({ title: "تم الحذف" }); } });
  };

  const openAddPkg = () => { setPkgEditTarget(null); setPkgForm(emptyPkg); setPkgDialogOpen(true); };
  const openEditPkg = (pkg: any) => { setPkgEditTarget({ id: pkg.id }); setPkgForm({ name: pkg.name, description: pkg.description, priceEgp: pkg.priceEgp, priceSar: pkg.priceSar, features: pkg.features, isActive: pkg.isActive }); setPkgDialogOpen(true); };

  const handleSavePkg = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...pkgForm, priceEgp: Number(pkgForm.priceEgp), priceSar: Number(pkgForm.priceSar) };
    if (pkgEditTarget) {
      updatePackage.mutate({ id: pkgEditTarget.id, data: payload }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListPackagesQueryKey() }); toast({ title: "تم التحديث" }); setPkgDialogOpen(false); }, onError: () => toast({ variant: "destructive", title: "خطأ" }) });
    } else {
      createPackage.mutate({ data: payload }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListPackagesQueryKey() }); toast({ title: "تمت الإضافة" }); setPkgDialogOpen(false); }, onError: () => toast({ variant: "destructive", title: "خطأ" }) });
    }
  };

  const handleDeletePaymentMethod = (id: number) => {
    if (!confirm("هل أنت متأكد؟")) return;
    deletePaymentMethod.mutate({ id }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListPaymentMethodsQueryKey() }); toast({ title: "تم الحذف" }); } });
  };

  const openAddPm = () => { setPmEditTarget(null); setPmForm(emptyPm); setPmDialogOpen(true); };
  const openEditPm = (pm: any) => { setPmEditTarget({ id: pm.id }); setPmForm({ name: pm.name, details: pm.details, isActive: pm.isActive, currency: pm.currency || "both" }); setPmDialogOpen(true); };

  const handleSavePm = (e: React.FormEvent) => {
    e.preventDefault();
    if (pmEditTarget) {
      updatePaymentMethod.mutate({ id: pmEditTarget.id, data: pmForm }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListPaymentMethodsQueryKey() }); toast({ title: "تم التحديث" }); setPmDialogOpen(false); }, onError: () => toast({ variant: "destructive", title: "خطأ" }) });
    } else {
      createPaymentMethod.mutate({ data: pmForm }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListPaymentMethodsQueryKey() }); toast({ title: "تمت الإضافة" }); setPmDialogOpen(false); }, onError: () => toast({ variant: "destructive", title: "خطأ" }) });
    }
  };

  const handleDeleteTestimonial = (id: number) => {
    if (!confirm("هل أنت متأكد؟")) return;
    deleteTestimonial.mutate({ id }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListTestimonialsQueryKey() }); toast({ title: "تم الحذف" }); } });
  };

  const handleToggleTestimonial = (id: number, current: boolean) => {
    updateTestimonial.mutate({ id, data: { isActive: !current } }, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListTestimonialsQueryKey() }); toast({ title: current ? "تم الإخفاء" : "تم النشر" }); },
      onError: () => toast({ variant: "destructive", title: "خطأ" }),
    });
  };

  const fetchCoupons = async () => {
    setCouponsLoading(true);
    try {
      const res = await apiFetch("/api/coupons");
      if (res.ok) {
        const data = await res.json();
        setCoupons(Array.isArray(data) ? data : []);
      }
    } finally { setCouponsLoading(false); }
  };

  const handleOpenCouponDialog = (coupon?: any) => {
    if (coupon) {
      setCouponEditId(coupon.id);
      setCouponForm({ code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue, minOrderAmount: coupon.minOrderAmount ?? "", maxUses: coupon.maxUses ?? "", isActive: coupon.isActive, expiresAt: coupon.expiresAt ? coupon.expiresAt.split("T")[0] : "" });
    } else {
      setCouponEditId(null);
      setCouponForm(emptyCoupon);
    }
    setCouponDialogOpen(true);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const body = { ...couponForm, minOrderAmount: couponForm.minOrderAmount === "" ? null : Number(couponForm.minOrderAmount), maxUses: couponForm.maxUses === "" ? null : Number(couponForm.maxUses), expiresAt: couponForm.expiresAt || null };
      if (couponEditId) {
        await apiFetchJson(`/api/coupons/${couponEditId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        toast({ title: "تم تحديث الكوبون" });
      } else {
        await apiFetchJson("/api/coupons", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        toast({ title: "تم إنشاء الكوبون" });
      }
      setCouponDialogOpen(false);
      fetchCoupons();
    } catch (err: any) {
      toast({ variant: "destructive", title: "خطأ", description: err.message });
    }
  };

  const handleDeleteCoupon = async (id: number) => {
    if (!confirm("حذف هذا الكوبون؟")) return;
    try {
      await apiFetchJson(`/api/coupons/${id}`, { method: "DELETE" });
      toast({ title: "تم الحذف" });
      fetchCoupons();
    } catch {
      toast({ variant: "destructive", title: "خطأ في الحذف" });
    }
  };

  const handleToggleCoupon = async (id: number, current: boolean) => {
    try {
      await apiFetchJson(`/api/coupons/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isActive: !current }) });
      fetchCoupons();
    } catch {
      toast({ variant: "destructive", title: "خطأ" });
    }
  };

  const fetchSubadmins = async () => {
    setSubadminsLoading(true);
    try {
      const res = await apiFetch("/api/subadmins");
      if (res.ok) {
        const data = await res.json();
        setSubadmins(Array.isArray(data) ? data : []);
      }
    } finally { setSubadminsLoading(false); }
  };

  const handleOpenSubadminDialog = (sub?: any) => {
    if (sub) {
      setSubadminEditId(sub.id);
      setSubadminForm({ fullName: sub.fullName, phone: sub.phone?.startsWith("sub_") ? "" : (sub.phone || ""), email: sub.email?.includes("@subadmin.internal") ? "" : (sub.email || ""), username: sub.username, password: "", permissions: sub.permissions || [] });
    } else {
      setSubadminEditId(null);
      setSubadminForm(emptySubAdmin);
    }
    setSubadminDialogOpen(true);
  };

  const handleSaveSubadmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubadminFormLoading(true);
    try {
      if (subadminEditId) {
        const body: any = { permissions: subadminForm.permissions, fullName: subadminForm.fullName, phone: subadminForm.phone, email: subadminForm.email };
        if (subadminForm.password) body.password = subadminForm.password;
        await apiFetchJson(`/api/subadmins/${subadminEditId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        toast({ title: "تم التحديث", description: "تم تحديث بيانات المشرف الفرعي" });
      } else {
        await apiFetchJson("/api/subadmins", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(subadminForm) });
        toast({ title: "تم الإنشاء", description: "تم إنشاء حساب المشرف الفرعي بنجاح" });
      }
      setSubadminDialogOpen(false);
      fetchSubadmins();
    } catch (err: any) {
      toast({ variant: "destructive", title: "خطأ", description: err.message });
    } finally { setSubadminFormLoading(false); }
  };

  const handleToggleSubadmin = async (id: number) => {
    try {
      await apiFetchJson(`/api/subadmins/${id}/toggle`, { method: "PATCH" });
      fetchSubadmins();
    } catch {
      toast({ variant: "destructive", title: "خطأ في تغيير الحالة" });
    }
  };

  const handleDeleteSubadmin = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذا المشرف؟")) return;
    try {
      await apiFetchJson(`/api/subadmins/${id}`, { method: "DELETE" });
      toast({ title: "تم الحذف" });
      fetchSubadmins();
    } catch {
      toast({ variant: "destructive", title: "خطأ في الحذف" });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profileForm.password && profileForm.password !== profileForm.confirm) {
      toast({ variant: "destructive", title: "كلمتا المرور غير متطابقتين", duration: 2000 }); return;
    }
    setProfileSaving(true);
    try {
      const body: any = {};
      if (profileForm.phone.trim()) body.phone = profileForm.phone.trim();
      if (profileForm.email.trim()) body.email = profileForm.email.trim();
      if (profileForm.password) body.password = profileForm.password;
      if (Object.keys(body).length === 0) { toast({ title: "لا يوجد تغيير", duration: 2000 }); setProfileSaving(false); return; }
      await apiFetchJson("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      toast({ title: "تم تحديث بيانات حسابك", duration: 2000 });
      setProfileForm(f => ({ ...f, password: "", confirm: "" }));
      setProfileOpen(false);
    } catch (err: any) {
      toast({ variant: "destructive", title: "خطأ", description: err.message, duration: 2000 });
    } finally { setProfileSaving(false); }
  };

  const handleSaveOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setOtpSaving(true);
    updateSettings.mutate({
      emailUser: otpForm.emailUser,
      ...(otpForm.emailPass ? { emailPass: otpForm.emailPass } : {}),
    }, {
      onSuccess: (savedSettings) => {
        queryClient.invalidateQueries({ queryKey: SETTINGS_KEY });
        setOtpForm({ emailUser: otpForm.emailUser, emailPass: "" });
        setSavedOtpForm({ emailUser: otpForm.emailUser, emailPass: "" });
        setSavedOtpConfigured(Boolean(savedSettings.emailPassConfigured));
        toast({ title: "تم حفظ إعدادات البريد", duration: 2000 });
        setOtpSaving(false);
      },
      onError: () => { toast({ variant: "destructive", title: "خطأ في الحفظ", duration: 2000 }); setOtpSaving(false); },
    });
  };

  const handleTestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpTestEmail) { toast({ variant: "destructive", title: "أدخل بريداً للاختبار", duration: 2000 }); return; }
    setOtpTestLoading(true);
    try {
      const res = await apiFetch("/api/auth/send-otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: otpTestEmail }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل الإرسال");
      toast({ title: "✅ تم الإرسال", description: `تحقق من صندوق الوارد لـ ${otpTestEmail}`, duration: 4000 });
    } catch (err: any) {
      toast({ variant: "destructive", title: "فشل الإرسال", description: err.message, duration: 4000 });
    } finally { setOtpTestLoading(false); }
  };

  const handleSaveTerms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (termsSections.some((section) => !section.title.trim() || !section.body.trim())) {
      toast({ variant: "destructive", title: "أكمل عنوان ومحتوى كل بند قبل الحفظ" });
      return;
    }
    const content = serializeLegalSections(termsSections, termsIntroduction);
    setTermsSaving(true);
    updateSettings.mutate({ termsAndConditions: content } as any, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }); setSavedTermsContent(content); toast({ title: "تم حفظ الشروط والأحكام", duration: 2000 }); setTermsSaving(false); },
      onError: () => { toast({ variant: "destructive", title: "خطأ في الحفظ", duration: 2000 }); setTermsSaving(false); },
    });
  };

  const handleSavePrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (privacySections.some((section) => !section.title.trim() || !section.body.trim())) {
      toast({ variant: "destructive", title: "أكمل عنوان ومحتوى كل بند قبل الحفظ" });
      return;
    }
    const content = serializeLegalSections(privacySections, privacyIntroduction);
    setPrivacySaving(true);
    updateSettings.mutate({ privacyPolicy: content } as any, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }); setSavedPrivacyContent(content); toast({ title: "تم حفظ سياسة الخصوصية", duration: 2000 }); setPrivacySaving(false); },
      onError: () => { toast({ variant: "destructive", title: "خطأ في الحفظ", duration: 2000 }); setPrivacySaving(false); },
    });
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault(); setContactSaving(true);
    updateSettings.mutate(contactForm, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }); toast({ title: "تم الحفظ" }); setContactSaving(false); },
      onError: () => { toast({ variant: "destructive", title: "خطأ" }); setContactSaving(false); },
    });
  };

  const handleSaveDeposit = async (e: React.FormEvent) => {
    e.preventDefault(); setDepositSaving(true);
    updateSettings.mutate({ requireDeposit: depositRequire, depositPercentageValue: depositPct }, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }); toast({ title: "تم الحفظ" }); setDepositSaving(false); },
      onError: () => { toast({ variant: "destructive", title: "خطأ" }); setDepositSaving(false); },
    });
  };

  const handleSaveLoginLockoutAttempts = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLockoutSaving(true);
    updateSettings.mutate({ loginLockoutAttempts }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: SETTINGS_KEY });
        toast({ title: "تم حفظ حد محاولات الدخول" });
        setLoginLockoutSaving(false);
      },
      onError: () => {
        toast({ variant: "destructive", title: "تعذر حفظ الإعداد" });
        setLoginLockoutSaving(false);
      },
    });
  };

  const allOrders = Array.isArray(safeOrders) ? safeOrders : [];
  const effectiveAmt = (o: any) => Math.max(0, (o.totalAmount || 0) - (o.discountAmount || 0));
  const totalRevenue = allOrders.reduce((s, o) => s + effectiveAmt(o as any), 0);
  const totalDiscounts = allOrders.reduce((s, o) => s + ((o as any).discountAmount || 0), 0);
  const depositCollected = (Array.isArray(allOrders) ? allOrders : []).filter(o => o.depositPaid).reduce((s, o) => { const p = o.depositPercentage ?? 50; return s + (effectiveAmt(o as any) * p / 100); }, 0);
  const finalCollected = (Array.isArray(allOrders) ? allOrders : []).filter(o => o.finalPaid).reduce((s, o) => { const p = o.depositPercentage ?? 50; return s + (effectiveAmt(o as any) * (100 - p) / 100); }, 0);
  const pendingReceipts = (Array.isArray(allOrders) ? allOrders : []).filter(o => hasTransferDetails(o) && !o.depositPaid).length;

  const NAV = isMainAdmin
    ? (Array.isArray(ALL_NAV) ? ALL_NAV : [])
    : (Array.isArray(ALL_NAV) ? ALL_NAV : []).filter((navItem) => !navItem.adminOnly && hasNavPermission(navItem.id, userPermissions));
  const mobilePrimaryNav = NAV.filter((item) => MOBILE_PRIMARY_NAV_IDS.includes(item.id));
  const mobileMoreNav = NAV.filter((item) => !MOBILE_PRIMARY_NAV_IDS.includes(item.id));
  const mobileMoreIsActive = mobileMoreNav.some((item) => item.id === activeTab);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col" dir="rtl">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur md:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-amber-300 shadow-sm">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <span className="font-extrabold text-base text-slate-900">مركز الإدارة</span>
            <span className="mt-1 block text-[10px] font-medium text-slate-500">الطلبات · العملاء · العمليات</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {pendingReceipts > 0 && (
            <div className="flex items-center gap-1.5 bg-orange-50 border border-orange-200 text-orange-700 text-xs px-2.5 py-1.5 rounded-full cursor-pointer hover:bg-orange-100 transition-colors" onClick={() => setActiveTab("orders")}>
              <FileImage className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{pendingReceipts} تحويل بانتظار المراجعة</span>
              <span className="sm:hidden">{pendingReceipts} تحويل</span>
            </div>
          )}

          {canManageSystemStatus && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="gap-2 rounded-xl border-gray-200 bg-white hover:bg-gray-50"
              title="حالة النظام والصيانة"
              aria-label="حالة النظام والصيانة"
            >
              <Link href="/admin/system-status">
                <Shield className="w-4 h-4" />
                <span className="hidden sm:inline">حالة النظام والصيانة</span>
              </Link>
            </Button>
          )}

          <div className="relative">
            <Button variant="ghost" size="icon" className="relative" onClick={() => setNotifOpen(true)}>
              <Bell className="w-5 h-5 text-muted-foreground" />
              {(Array.isArray(safeNotifications) ? safeNotifications : []).filter((n) => !n?.isRead).length > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white" />
              )}
            </Button>
            <Dialog open={notifOpen} onOpenChange={setNotifOpen}>
              <DialogContent className="max-w-sm max-h-[80vh] overflow-hidden flex flex-col" dir="rtl">
                <DialogHeader className="border-b pb-3">
                  <DialogTitle>الإشعارات</DialogTitle>
                </DialogHeader>
                <div className="overflow-y-auto flex-1 p-2 space-y-2">
                  {safeNotifications.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8 text-sm">لا توجد إشعارات</p>
                  ) : (
                    (Array.isArray(safeNotifications) ? safeNotifications : []).map((n) => (
                      <div key={n.id} className={`p-3 rounded-lg border ${!n.isRead ? "bg-primary/5 border-primary/20" : "bg-white"} cursor-pointer hover:bg-muted transition-colors`} onClick={() => { handleMarkNotifRead(n.id); setActiveTab("messages"); setNotifOpen(false); }}>
                        <p className={`text-sm ${!n.isRead ? "font-bold text-primary" : "text-muted-foreground"}`}>{n.message}</p>
                        <p className="text-xs text-muted-foreground mt-1">{format(new Date(n.createdAt), "dd MMM HH:mm", { locale: ar })}</p>
                      </div>
                    ))
                  )}
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {!isMainAdmin && (
            <button
              onClick={() => setProfileOpen(true)}
              className="flex items-center gap-2 bg-muted hover:bg-muted/80 border rounded-xl px-3 py-1.5 text-sm transition-colors"
              title="إعدادات حسابي"
            >
              <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                {currentUser?.fullName?.[0] || "م"}
              </div>
              <span className="hidden sm:inline text-foreground font-medium">{currentUser?.fullName}</span>
              <Settings className="w-3.5 h-3.5 text-muted-foreground" />
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 self-start flex-col overflow-y-auto border-l border-white/10 bg-[#111c33] py-5 shadow-xl shadow-slate-950/10 md:flex">
          <nav className="flex flex-col gap-4 px-3">
            {NAV_GROUPS.map((group) => {
              const items = NAV.filter((item) => group.ids.includes(item.id));
              if (items.length === 0) return null;
              return (
                <section key={group.label} aria-label={group.label}>
                  <h2 className="mb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">{group.label}</h2>
                  <div className="flex flex-col gap-1">
                    {items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => setActiveTab(item.id)}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-sm font-semibold transition-all ${isActive ? "bg-gradient-to-l from-blue-500 to-blue-700 text-white shadow-lg shadow-blue-950/30 ring-1 ring-white/15" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}

            {canManageSystemStatus && (
              <Button
                asChild
                variant="outline"
                className="mt-3 h-auto w-full justify-start gap-3 rounded-xl border-amber-300/30 bg-amber-400/10 px-3 py-2.5 text-right text-sm font-semibold text-amber-200 hover:bg-amber-400/15 hover:text-amber-100"
              >
                <Link href="/admin/system-status">
                  <Shield className="w-4 h-4 shrink-0" />
                  حالة النظام والصيانة
                </Link>
              </Button>
            )}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 p-3 pb-20 md:p-7 md:pb-7">

          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="relative isolate overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-slate-950 via-[#10234a] to-blue-800 px-5 py-7 text-white shadow-xl shadow-blue-950/10 sm:px-8 sm:py-9">
                <div aria-hidden="true" className="pointer-events-none absolute -left-16 -top-20 -z-10 h-56 w-56 rounded-full bg-amber-300/20 blur-3xl" />
                <div className="flex flex-wrap items-end justify-between gap-5">
                  <div>
                    <p className="text-xs font-bold tracking-[0.16em] text-blue-200">ARKAN · CONTROL CENTER</p>
                    <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">إدارة أركان من مكان واحد</h1>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100/80">
                      تابع الطلبات والعملاء والرسائل والمدفوعات، واتخذ الإجراء التالي بسرعة.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white/90">
                    <ShieldCheck className="h-4 w-4 text-amber-300" />
                    لوحة إدارة آمنة
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard icon={ShoppingCart} label="إجمالي الطلبات" value={stats?.totalOrders || 0} sub={`${stats?.pendingOrders || 0} قيد الانتظار`} color="bg-blue-100 text-blue-600" />
                <StatCard icon={CheckCircle} label="طلبات مكتملة" value={stats?.completedOrders || 0} color="bg-green-100 text-green-600" />
                <StatCard icon={Users} label="المستخدمين" value={stats?.totalUsers || 0} color="bg-purple-100 text-purple-600" />
                <StatCard icon={DollarSign} label="إجمالي الإيرادات" value={`${totalRevenue.toLocaleString()}`} sub="قيمة جميع الطلبات" color="bg-amber-100 text-amber-600" />
              </div>

              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold">آخر الطلبات</h2>
                  <Button variant="ghost" size="sm" onClick={() => setActiveTab("orders")} className="text-primary gap-1">
                    عرض الكل <ArrowUpRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
                <div className="space-y-3">
                  {(Array.isArray(allOrders) ? allOrders : []).slice(-5).reverse().map(order => (
                    <div key={order.id} className="bg-white rounded-xl border px-4 py-3 flex items-center gap-4">
                      <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                        <Globe className="w-4 h-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold truncate">{order.siteName}</p>
                        <p className="text-xs text-muted-foreground">{order.user?.fullName} · {format(new Date(order.createdAt), "dd MMM", { locale: ar })}</p>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold border ${getAdminOrderStatus(order).bg} ${getAdminOrderStatus(order).color}`}><span className={`w-1.5 h-1.5 rounded-full ${getAdminOrderStatus(order).dot}`} />{getAdminOrderStatus(order).label}</span>
                    </div>
                  ))}
                  {allOrders.length === 0 && <p className="text-muted-foreground text-sm text-center py-8">لا توجد طلبات حتى الآن</p>}
                </div>
              </div>
            </div>
          )}

          {activeTab === "operations" && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold">قسم العمليات والمتابعة</h1>
                <p className="text-muted-foreground text-sm mt-1">متابعة الطلبات قيد التنفيذ، التحويلات المعلقة، وإجراءات التشغيل السريعة</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-2xl border p-5 shadow-sm flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-bold shrink-0">
                    <FileImage className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">تحويلات بانتظار التأكيد</p>
                    <p className="text-2xl font-bold">{(Array.isArray(allOrders) ? allOrders : []).filter(o => hasTransferDetails(o) && !o.depositPaid).length}</p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border p-5 shadow-sm flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center font-bold shrink-0">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">طلبات قيد التنفيذ</p>
                    <p className="text-2xl font-bold">{(Array.isArray(allOrders) ? allOrders : []).filter(o => o.status === 'in_progress' || o.status === 'started').length}</p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border p-5 shadow-sm flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-green-100 text-green-600 flex items-center justify-center font-bold shrink-0">
                    <CheckCircle className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">طلبات جاهزة للتسليم</p>
                    <p className="text-2xl font-bold">{(Array.isArray(allOrders) ? allOrders : []).filter(o => o.status === 'completed').length}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border shadow-sm overflow-hidden p-6 space-y-4">
                <h2 className="font-bold text-lg">الطلبات النشطة والعمليات الجارية</h2>
                <div className="space-y-3">
                  {(Array.isArray(allOrders) ? allOrders : []).filter(o => o.status !== 'cancelled').map(order => {
                    const statusInfo = getAdminOrderStatus(order);
                    return (
                      <div key={order.id} className="border rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-muted/10">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-base">{order.siteName}</span>
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusInfo.bg} ${statusInfo.color}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dot}`} />
                              {statusInfo.label}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            العميل: <strong className="text-foreground">{order.user?.fullName}</strong> ({order.user?.phone || order.user?.email}) · نوع الموقع: {order.siteType}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                          <Button 
                            size="sm" 
                            variant="outline" 
                            onClick={() => {
                              setActiveTab("orders");
                              setExpandedOrders(prev => new Set(prev).add(order.id));
                            }}
                          >
                            إدارة الطلب
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                  {(Array.isArray(allOrders) ? allOrders : []).filter(o => o.status !== 'cancelled').length === 0 && (
                    <p className="text-center text-muted-foreground py-8 text-sm">لا توجد عمليات جارية حالياً</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "messages" && (
            <div className="flex h-[min(72dvh,44rem)] min-h-[32rem] flex-col gap-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold tracking-wide text-blue-700">خدمة العملاء · مركز التواصل</p>
                  <h1 className="mt-1 text-2xl font-extrabold text-slate-900">الرسائل والدعم الفني</h1>
                  <p className="mt-1 text-sm text-slate-600">تابع محادثات العملاء ورد عليهم من لوحة واحدة.</p>
                </div>
                <Badge variant="outline" className="rounded-full border-blue-200 bg-blue-50 px-3 py-1 text-blue-800">
                  {safeChatUsers.length} محادثة
                </Badge>
              </div>
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white shadow-lg shadow-slate-200/50 md:flex-row">
                <div className={`${selectedChatUser ? "hidden md:flex" : "flex"} h-full min-h-0 w-full shrink-0 flex-col border-b bg-slate-50 md:h-full md:min-h-0 md:w-[19rem] md:border-b-0 md:border-l`}>
                  <div className="shrink-0 border-b bg-white px-4 py-3">
                    <p className="text-sm font-bold text-slate-900">قائمة المحادثات</p>
                    <p className="mt-0.5 text-xs text-slate-500">اختر عميلاً لعرض الرسائل</p>
                  </div>
                  <div className="overflow-y-auto flex-1">
                    {(Array.isArray(safeChatUsers) ? safeChatUsers : []).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        aria-pressed={selectedChatUser?.id === u.id}
                        onClick={() => handleSelectChatUser(u)}
                        className={`flex w-full items-center justify-between border-b px-4 py-3 text-right transition-colors ${selectedChatUser?.id === u.id ? "border-r-4 border-r-blue-600 bg-blue-50" : "border-slate-100 hover:bg-white"}`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-100 to-indigo-100 font-bold text-blue-800">{u.fullName?.[0] || "م"}</div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900">{u.fullName}</p>
                            <p className="truncate text-xs text-slate-500">{u.email}</p>
                          </div>
                        </div>
                        {u.unreadCount > 0 && <Badge variant="destructive" className="h-5 min-w-[1.25rem] rounded-full px-1">{u.unreadCount}</Badge>}
                      </button>
                    ))}
                    {safeChatUsers.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">لا توجد محادثات حتى الآن.</p>}
                  </div>
                </div>
                <div className={`${selectedChatUser ? "flex" : "hidden md:flex"} relative h-full min-h-0 flex-1 flex-col bg-[linear-gradient(180deg,_#f8fbff,_#f1f5f9)] md:h-full`}>
                  {selectedChatUser ? (
                    <>
                      <div className="z-10 flex shrink-0 items-center gap-3 border-b bg-white px-4 py-3 shadow-sm sm:px-5">
                        <Button type="button" variant="ghost" size="icon" className="md:hidden" aria-label="العودة لقائمة المحادثات" onClick={() => {
                          selectedChatUserIdRef.current = null;
                          setSelectedChatUser(null);
                          setMessages([]);
                        }}>
                          <ChevronRight className="h-5 w-5" />
                        </Button>
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-100 to-indigo-100 font-bold text-blue-800">{selectedChatUser.fullName?.[0] || "م"}</div>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-900">{selectedChatUser.fullName}</p>
                          <p className="text-xs text-slate-500">محادثة العميل مع فريق أركان</p>
                        </div>
                      </div>
                      <div className="flex-1 space-y-4 overflow-y-auto p-3 sm:p-5">
                        {(Array.isArray(safeMessages) ? safeMessages : []).map((m: any) => {
                          const isSenderAdmin = m.senderRole === "admin" || m.senderRole === "subadmin";
                          const isMyMessage = m.senderId === currentUser?.id;
                          const hasModifyPerm = isMainAdmin || userPermissions.includes("modify_messages");
                          
                          const isSenderMainAdmin = m.senderRole === "admin";
                          
                          // 🚀 الأزرار ظاهرة وثابتة دائماً بجانب الرسالة
                          const showModifyButtons = !m.isDeleted && editingMsgId !== m.id && (
                            isMainAdmin ? true : (hasModifyPerm && isMyMessage && !isSenderMainAdmin)
                          );

                          const showOnRight = isSenderAdmin;
                          const showEditedTag = m.isEdited;

                          return (
                            <div key={m.id} className={`flex flex-col ${showOnRight ? "items-end" : "items-start"}`}>
                              
                              {m.isDeleted ? (
                                <div className={`flex max-w-[85%] items-center gap-2 rounded-2xl px-4 py-3 text-sm italic shadow-sm ${showOnRight ? "rounded-bl-md bg-slate-200 text-slate-600" : "rounded-br-md border border-slate-200 bg-white text-slate-500"}`}>
                                  <Ban className="w-4 h-4 opacity-50" />
                                  تم حذف هذه الرسالة
                                </div>
                              ) : (
                                <div className={`flex max-w-full items-end gap-2 ${showOnRight ? "flex-row-reverse" : "flex-row"}`}>
                                  {showModifyButtons && (
                                    <div className="flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
                                      <button type="button" onClick={() => { setEditingMsgId(m.id); setEditContent(m.content); }} className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-blue-50 hover:text-blue-700" title="تعديل" aria-label="تعديل الرسالة">
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>
                                      <button type="button" onClick={() => handleDeleteMessage(m.id)} className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600" title="حذف" aria-label="حذف الرسالة">
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}

                                  <div className={`max-w-[min(85%,38rem)] break-words rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm [overflow-wrap:anywhere] ${showOnRight ? "rounded-tl-md bg-gradient-to-br from-blue-600 to-blue-700 text-white" : "rounded-tr-md border border-slate-200 bg-white text-slate-800"}`}>
                                    {editingMsgId === m.id ? (
                                      <div className="flex flex-col gap-2 min-w-[250px]">
                                        <Input value={editContent} onChange={e => setEditContent(e.target.value)} className="h-8 text-black bg-white" />
                                        <div className="flex gap-2 justify-end">
                                          <Button size="sm" variant="ghost" onClick={() => setEditingMsgId(null)} className="h-7 text-xs text-white hover:text-gray-200">إلغاء</Button>
                                          <Button size="sm" onClick={() => submitEditMessage(m.id)} className="h-7 text-xs">حفظ</Button>
                                        </div>
                                      </div>
                                    ) : (
                                      <p className="whitespace-pre-line">{m.content}</p>
                                    )}
                                  </div>
                                </div>
                              )}

                              <div className="flex items-center gap-2 mt-1 px-1">
                                <span className={`text-[10px] text-muted-foreground ${showOnRight ? "text-right" : "text-left"}`}>
                                  {m.createdAt ? format(new Date(m.createdAt), "hh:mm a - dd MMM", { locale: ar }) : ""}
                                </span>
                                {showEditedTag && !m.isDeleted && (
                                  <span className="text-[10px] text-muted-foreground/70 italic">(تم التعديل)</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        {safeMessages.length === 0 && (
                          <div className="flex h-full items-center justify-center p-6 text-center">
                            <div>
                              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-blue-600 shadow-sm"><MessageCircle className="h-6 w-6" /></div>
                              <p className="mt-3 font-semibold text-slate-700">لا توجد رسائل سابقة</p>
                              <p className="mt-1 text-sm text-slate-500">ابدأ المحادثة بالرد على العميل.</p>
                            </div>
                          </div>
                        )}
                        <div ref={messagesEndRef} />
                      </div>
                      {canReplyMessages ? (
                        <form onSubmit={handleSendMessage} className="flex shrink-0 gap-2 border-t bg-white p-3 sm:p-4">
                          <Input
                            value={msgInput}
                            onChange={e => setMsgInput(e.target.value)}
                            placeholder="اكتب ردك للعميل..."
                            aria-label="ردك للعميل"
                            className="h-11 min-w-0 rounded-xl bg-slate-50"
                          />
                          <Button type="submit" aria-label="إرسال الرد" disabled={sendingMsg || !msgInput.trim()} className="h-11 shrink-0 rounded-xl px-4 sm:px-5">
                            <Send className="h-4 w-4 rtl:-scale-x-100" />
                          </Button>
                        </form>
                      ) : (
                        <div className="p-4 border-t bg-muted/30 text-center text-muted-foreground text-sm shrink-0">ليس لديك صلاحية للرد على الرسائل.</div>
                      )}
                    </>
                  ) : (
                    <div className="flex h-full items-center justify-center text-slate-500">
                      <div className="text-center">
                        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-white text-blue-600 shadow-sm"><MessageCircle className="h-7 w-7" /></div>
                        <p className="mt-4 font-bold text-slate-700">اختر محادثة من القائمة</p>
                        <p className="mt-1 text-sm">ستظهر الرسائل هنا لمتابعتها والرد عليها.</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "orders" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3 rounded-3xl bg-gradient-to-l from-slate-950 via-[#10234a] to-blue-800 px-5 py-6 text-white shadow-lg shadow-blue-950/10 sm:px-7">
                <div>
                  <p className="text-xs font-bold tracking-wide text-blue-200">مركز العمليات · إدارة المشاريع</p>
                  <h1 className="mt-1 text-2xl font-extrabold">طلبات العملاء</h1>
                  <p className="mt-1 text-sm text-blue-100/80">راجع تفاصيل كل طلب، حدّث حالته، وتابع الدفعات من نفس البطاقة.</p>
                </div>
                <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2 text-sm font-bold">
                  {allOrders.length} طلب إجمالاً
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { label: "بانتظار المتابعة", count: allOrders.filter(order => ["pending", "payment_required"].includes(order.status)).length, icon: Clock, tone: "border-amber-200 bg-amber-50 text-amber-800" },
                  { label: "قيد التنفيذ", count: allOrders.filter(order => ["started", "in_progress", "processing"].includes(order.status)).length, icon: TrendingUp, tone: "border-blue-200 bg-blue-50 text-blue-800" },
                  { label: "طلبات مكتملة", count: allOrders.filter(order => order.status === "completed").length, icon: CheckCircle, tone: "border-emerald-200 bg-emerald-50 text-emerald-800" },
                ].map((item) => (
                  <div key={item.label} className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${item.tone}`}>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/80">
                      <item.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold opacity-80">{item.label}</p>
                      <p className="text-xl font-extrabold leading-tight">{item.count}</p>
                    </div>
                  </div>
                ))}
              </div>
              {allOrders.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                  <ShoppingCart className="mx-auto mb-3 h-12 w-12 text-slate-300" />
                  <p className="font-semibold text-slate-700">لا توجد طلبات حتى الآن</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {[...(Array.isArray(allOrders) ? allOrders : [])].reverse().map(order => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      expanded={expandedOrders.has(order.id)}
                      onToggle={toggleOrder}
                      onStatusChange={handleUpdateOrderStatus}
                      onPaymentChange={handleUpdateOrderPayment}
                      onDelete={handleDeleteOrder}
                      onConfirmReceipt={handleConfirmReceipt}
                      globalDepositPct={siteSettings?.depositPercentageValue}
                      coupons={safeCoupons}
                      onAmountSave={handleAmountSave}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "finances" && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold">التقرير المالي</h1>
                <p className="text-muted-foreground text-sm mt-1">ملخص الإيرادات والمدفوعات</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard icon={DollarSign}  label="صافي الإيرادات (بعد الخصم)" value={totalRevenue.toLocaleString()}     color="bg-primary/10 text-primary" />
                <StatCard icon={Banknote}    label="مقدمات محصلة"               value={depositCollected.toFixed(0)}         color="bg-amber-100 text-amber-600" />
                <StatCard icon={CheckCircle} label="مبالغ نهائية محصلة"       value={finalCollected.toFixed(0)}          color="bg-green-100 text-green-600" />
                <StatCard icon={Tag}         label="إجمالي الخصومات الممنوحة"    value={totalDiscounts.toLocaleString()}     color="bg-purple-100 text-purple-600" />
              </div>
              <div className="bg-white rounded-2xl border shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b">
                  <h2 className="font-bold text-base">تفاصيل الطلبات المالية</h2>
                </div>
                <div className="divide-y">
                  {(Array.isArray(allOrders) ? allOrders : []).filter(o => o.totalAmount).length === 0 && (
                    <p className="text-center text-muted-foreground py-10 text-sm">لا توجد طلبات بمبالغ محددة</p>
                  )}
                  {(Array.isArray(allOrders) ? allOrders : []).filter(o => o.totalAmount).map(order => {
                    const p = order.depositPercentage ?? siteSettings?.depositPercentageValue ?? 50;
                    const disc = (order as any).discountAmount ? Number((order as any).discountAmount) : 0;
                    const eff = Math.max(0, (order.totalAmount || 0) - disc);
                    const dep = Math.round(eff * p / 100);
                    const rem = eff - dep;
                    return (
                      <div key={order.id} className="px-6 py-4 flex flex-wrap items-center gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold">{order.siteName}</p>
                            {(order as any).couponCode && (
                              <span className="inline-flex items-center gap-1 text-xs bg-purple-50 text-purple-700 border border-purple-200 rounded-full px-2 py-0.5 font-mono">
                                🎟 {(order as any).couponCode}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">{order.user?.fullName}</p>
                        </div>
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold border ${getAdminOrderStatus(order).bg} ${getAdminOrderStatus(order).color}`}>
                          {getAdminOrderStatus(order).label}
                        </span>
                        <div className="text-sm text-end space-y-0.5">
                          {disc > 0 ? (
                            <>
                              <div className="text-muted-foreground line-through text-xs">{order.totalAmount!.toLocaleString()} {order.currency}</div>
                              <div className="text-xs text-purple-600">خصم − {disc.toLocaleString()}</div>
                              <div className="font-bold text-green-700">{eff.toLocaleString()} {order.currency}</div>
                            </>
                          ) : (
                            <div><span className="text-muted-foreground text-xs">الإجمالي: </span><strong>{order.totalAmount!.toLocaleString()} {order.currency}</strong></div>
                          )}
                        </div>
                        <div className="flex gap-3 text-sm">
                          <span className={`flex items-center gap-1 ${order.depositPaid ? "text-green-600" : "text-muted-foreground"}`}>
                            {order.depositPaid ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                            مقدم {dep.toLocaleString()}
                          </span>
                          <span className={`flex items-center gap-1 ${order.finalPaid ? "text-green-600" : "text-muted-foreground"}`}>
                            {order.finalPaid ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                            متبقي {rem.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === "users" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold">المستخدمين</h1>
                  <p className="text-muted-foreground text-sm mt-1">{safeUsers.length} مستخدم</p>
                </div>
                {isMainAdmin && (
                  <Button size="sm" onClick={() => setCreateAdminOpen(true)} className="gap-1.5">
                    <UserPlus className="w-4 h-4" /> إضافة أدمن
                  </Button>
                )}
              </div>
              <div className="bg-white rounded-2xl border shadow-sm overflow-hidden">
                <div className="divide-y">
                  {(Array.isArray(safeUsers) ? safeUsers : []).map((user) => (
                    <div key={user.id} className="px-5 py-4 flex items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-base shrink-0">
                        {user.fullName?.[0] || "U"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold">{user.fullName}</p>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                          <span className="flex items-center gap-1"><Mail className="w-3 h-3" />{user.email}</span>
                          {user.phone && <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{user.phone}</span>}
                        </div>
                      </div>
                      <Badge variant={user.role === "admin" ? "default" : "outline"} className="shrink-0">
                        {user.role === "admin" ? "مدير" : "مستخدم"}
                      </Badge>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {(user as any).loginLockedAt && (
                          <Badge variant="destructive" className="gap-1">
                            <LockKeyhole className="h-3 w-3" /> مقفل
                          </Badge>
                        )}
                        {isMainAdmin && (!(user as any).isActive || (user as any).loginLockedAt) && (
                          <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={() => handleActivateUser(user.id)}>
                            <ShieldCheck className="h-3.5 w-3.5" /> تفعيل الحساب
                          </Button>
                        )}
                        {isMainAdmin && (
                          <Button variant="outline" size="icon" className="h-8 w-8" title={user.role === "admin" ? "إزالة من المديرين" : "ترقية لمدير"} onClick={() => handleToggleRole(user.id, user.role)}>
                            {user.role === "admin" ? <ShieldOff className="h-3.5 w-3.5 text-orange-500" /> : <ShieldCheck className="h-3.5 w-3.5 text-green-600" />}
                          </Button>
                        )}
                        {user.id !== currentUser?.id && (isMainAdmin || (user.role !== "admin" && user.role !== "subadmin")) && (
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleDeleteUser(user.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                  {safeUsers.length === 0 && (
                    <p className="text-center text-muted-foreground py-10 text-sm">لا يوجد مستخدمون</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "packages" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold">الباقات</h1>
                  <p className="text-muted-foreground text-sm mt-1">إدارة باقات التصميم</p>
                </div>
                <Button size="sm" onClick={openAddPkg} className="gap-1.5"><Plus className="w-4 h-4" /> إضافة باقة</Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {(Array.isArray(safePackages) ? safePackages : []).map((pkg) => (
                  <div key={pkg.id} className={`bg-white rounded-2xl border shadow-sm p-5 flex flex-col gap-3 ${!pkg.isActive ? "opacity-60" : ""}`}>
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-bold text-base">{pkg.name}</p>
                        <p className="text-sm text-muted-foreground mt-0.5">{pkg.description}</p>
                      </div>
                      <Badge variant={pkg.isActive ? "default" : "outline"} className="shrink-0 ms-2">
                        {pkg.isActive ? "مفعّلة" : "غير مفعّلة"}
                      </Badge>
                    </div>
                    <div className="flex gap-3 text-sm">
                      <div className="flex-1 bg-muted/30 rounded-lg p-2.5 text-center">
                        <p className="text-xs text-muted-foreground">مصر</p>
                        <p className="font-bold text-primary">{pkg.priceEgp.toLocaleString()} ج.م</p>
                      </div>
                      <div className="flex-1 bg-muted/30 rounded-lg p-2.5 text-center">
                        <p className="text-xs text-muted-foreground">السعودية</p>
                        <p className="font-bold text-primary">{pkg.priceSar.toLocaleString()} ر.س</p>
                      </div>
                    </div>
                    {pkg.features && (
                      <div className="text-xs text-muted-foreground">
                        {pkg.features.split(",").slice(0, 3).map((f: string, i: number) => (
                          <span key={i} className="inline-flex items-center gap-1 me-2"><Check className="w-3 h-3 text-green-500" />{f.trim()}</span>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2 pt-1 border-t mt-1">
                      <Button variant="outline" size="sm" className="flex-1 gap-1" onClick={() => openEditPkg(pkg)}><Pencil className="w-3.5 h-3.5" />تعديل</Button>
                      <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive gap-1" onClick={() => handleDeletePackage(pkg.id)}><Trash2 className="w-3.5 h-3.5" />حذف</Button>
                    </div>
                  </div>
                ))}
                {safePackages.length === 0 && (
                  <div className="col-span-3 bg-white rounded-2xl border p-16 text-center">
                    <Package className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-muted-foreground text-sm">لا توجد باقات — اضغط "إضافة باقة" للبدء</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "payments" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold">طرق الدفع</h1>
                  <p className="text-muted-foreground text-sm mt-1">إدارة طرق الدفع المتاحة للعملاء</p>
                </div>
                <Button size="sm" onClick={openAddPm} className="gap-1.5"><Plus className="w-4 h-4" /> إضافة طريقة</Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(Array.isArray(safePaymentMethods) ? safePaymentMethods : []).map((pm) => (
                  <div key={pm.id} className={`bg-white rounded-2xl border shadow-sm p-5 ${!pm.isActive ? "opacity-60" : ""}`}>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                          <CreditCard className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-bold">{pm.name}</p>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <Badge variant={pm.isActive ? "default" : "outline"} className="text-xs">
                              {pm.isActive ? "مفعّلة" : "غير مفعّلة"}
                            </Badge>
                            <Badge variant="outline" className="text-xs">
                              {(pm as any).currency === "EGP" ? "🇪🇬 مصري" : (pm as any).currency === "SAR" ? "🇸🇦 سعودي" : "🌍 الاثنين"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => openEditPm(pm)}><Pencil className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleDeletePaymentMethod(pm.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground whitespace-pre-line bg-muted/20 rounded-lg p-3 leading-relaxed">{pm.details}</p>
                  </div>
                ))}
                {safePaymentMethods.length === 0 && (
                  <div className="col-span-2 bg-white rounded-2xl border p-16 text-center">
                    <CreditCard className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-muted-foreground text-sm">لا توجد طرق دفع</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "reviews" && (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold">آراء العملاء</h1>
                <p className="text-muted-foreground text-sm mt-1">راجع وانشر آراء عملائك</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(Array.isArray(safeTestimonials) ? safeTestimonials : []).map((t) => (
                  <div key={t.id} className={`bg-white rounded-2xl border shadow-sm p-5 ${!t.isActive ? "opacity-70 border-dashed" : ""}`}>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                          {t.clientName?.[0] || "?"}
                        </div>
                        <div>
                          <p className="font-bold">{t.clientName}</p>
                          <div className="flex gap-0.5 mt-0.5">
                            {Array.from({ length: 5 }).map((_, j) => (
                              <Star key={j} className={`w-3.5 h-3.5 ${j < t.rating ? "text-yellow-400 fill-yellow-400" : "text-muted-foreground/30"}`} />
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge variant={t.isActive ? "default" : "outline"} className="text-xs">
                          {t.isActive ? "منشور" : "بانتظار"}
                        </Badge>
                        <Button variant="outline" size="icon" className="h-7 w-7" title={t.isActive ? "إيقاف" : "نشر"} onClick={() => handleToggleTestimonial(t.id, t.isActive)}>
                          {t.isActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDeleteTestimonial(t.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed bg-muted/20 rounded-lg p-3">"{t.comment}"</p>
                  </div>
                ))}
                {safeTestimonials.length === 0 && (
                  <div className="col-span-2 bg-white rounded-2xl border p-16 text-center">
                    <MessageSquare className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-muted-foreground text-sm">لا توجد آراء حتى الآن</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "certificate-studio" && (
            <Suspense fallback={<div className="min-h-64 animate-pulse rounded-2xl bg-muted/50" aria-label="جاري تحميل إدارة الشهادات" />}>
              <CertificateStudio />
            </Suspense>
          )}

          {activeTab === "coupons" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold">كوبونات الخصم</h1>
                  <p className="text-muted-foreground text-sm mt-1">{safeCoupons.length} كوبون</p>
                </div>
                <Button size="sm" onClick={() => handleOpenCouponDialog()} className="gap-1.5">
                  <Plus className="w-4 h-4" /> كوبون جديد
                </Button>
              </div>

              {couponsLoading ? (
                <div className="text-center py-12 text-muted-foreground text-sm">جاري التحميل...</div>
              ) : safeCoupons.length === 0 ? (
                <div className="bg-white rounded-2xl border p-16 text-center">
                  <Tag className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-muted-foreground text-sm">لا توجد كوبونات حتى الآن</p>
                  <Button size="sm" variant="outline" className="mt-4 gap-1" onClick={() => handleOpenCouponDialog()}>
                    <Plus className="w-4 h-4" /> أضف أول كوبون
                  </Button>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border shadow-sm overflow-hidden">
                  <div className="divide-y">
                    {(Array.isArray(safeCoupons) ? safeCoupons : []).map((coupon: any) => (
                      <div key={coupon.id} className={`px-5 py-4 flex items-center gap-4 ${!coupon.isActive ? "opacity-60" : ""}`}>
                        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                          <Tag className="w-5 h-5 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold font-mono text-lg tracking-widest">{coupon.code}</span>
                            <Badge className={
                              coupon.expiresAt && new Date(coupon.expiresAt).getTime() <= Date.now()
                                ? "bg-red-50 text-red-700 border-red-200"
                                : coupon.maxUses && coupon.usedCount >= coupon.maxUses
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : coupon.isActive
                                    ? "bg-green-50 text-green-700 border-green-200"
                                    : "bg-gray-100 text-gray-500 border-gray-200"
                            }>
                              {coupon.expiresAt && new Date(coupon.expiresAt).getTime() <= Date.now()
                                ? "منتهي"
                                : coupon.maxUses && coupon.usedCount >= coupon.maxUses
                                  ? "مستنفد"
                                  : coupon.isActive ? "نشط" : "موقوف"}
                            </Badge>
                            <Badge variant="outline" className="text-xs">
                              {coupon.discountType === "percentage"
                                ? `خصم ${coupon.discountValue}%`
                                : `خصم ${coupon.discountValue} ثابت`}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground mt-1">
                            {coupon.minOrderAmount && <span>حد أدنى: {coupon.minOrderAmount}</span>}
                            {coupon.maxUses && <span>الاستخدام: {coupon.usedCount}/{coupon.maxUses}</span>}
                            {!coupon.maxUses && <span>مستخدم: {coupon.usedCount} مرة</span>}
                            {coupon.expiresAt && <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />ينتهي: {format(new Date(coupon.expiresAt), "dd/MM/yyyy")}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button variant="outline" size="icon" className="h-8 w-8" title={coupon.isActive ? "إيقاف" : "تفعيل"} onClick={() => handleToggleCoupon(coupon.id, coupon.isActive)}>
                            {coupon.isActive ? <EyeOff className="h-3.5 w-3.5 text-orange-500" /> : <Eye className="h-3.5 w-3.5 text-green-600" />}
                          </Button>
                          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleOpenCouponDialog(coupon)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleDeleteCoupon(coupon.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "settings" && (
            <div className="space-y-6 max-w-2xl">
              <div>
                <h1 className="text-2xl font-bold">الإعدادات</h1>
                <p className="text-muted-foreground text-sm mt-1">ضبط إعدادات الموقع والتواصل</p>
              </div>

              <div className="bg-white rounded-2xl border shadow-sm p-6">
                <h2 className="font-bold mb-1 flex items-center gap-2"><Phone className="w-4 h-4 text-primary" />بيانات التواصل</h2>
                <p className="text-sm text-muted-foreground mb-5">تظهر في أسفل الصفحة الرئيسية</p>
                <form onSubmit={handleSaveContact} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5"><Label>رقم الهاتف الأول</Label><Input value={contactForm.phone1} onChange={e => setContactForm(f => ({ ...f, phone1: e.target.value }))} placeholder="+20 100 000 0000" dir="ltr" /></div>
                    <div className="space-y-1.5"><Label>رقم الهاتف الثاني</Label><Input value={contactForm.phone2} onChange={e => setContactForm(f => ({ ...f, phone2: e.target.value }))} placeholder="+20 100 000 0000" dir="ltr" /></div>
                    <div className="space-y-1.5"><Label>البريد الإلكتروني</Label><Input type="email" value={contactForm.email} onChange={e => setContactForm(f => ({ ...f, email: e.target.value }))} placeholder="info@example.com" dir="ltr" /></div>
                    <div className="space-y-1.5"><Label>واتساب</Label><Input value={contactForm.whatsapp} onChange={e => setContactForm(f => ({ ...f, whatsapp: e.target.value }))} placeholder="+20 100 000 0000" dir="ltr" /></div>
                    <div className="space-y-1.5 sm:col-span-2"><Label className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />العنوان</Label><Input value={contactForm.address} onChange={e => setContactForm(f => ({ ...f, address: e.target.value }))} placeholder="القاهرة، مصر" /></div>
                  </div>
                  <div className="border-t pt-4">
                    <p className="text-sm font-medium text-muted-foreground mb-3">روابط السوشيال ميديا</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-1.5"><Label className="flex items-center gap-1"><Facebook className="w-3.5 h-3.5 text-blue-600" />فيسبوك</Label><Input value={contactForm.facebookUrl} onChange={e => setContactForm(f => ({ ...f, facebookUrl: e.target.value }))} placeholder="https://facebook.com/..." dir="ltr" /></div>
                      <div className="space-y-1.5"><Label className="flex items-center gap-1"><Instagram className="w-3.5 h-3.5 text-pink-500" />إنستغرام</Label><Input value={contactForm.instagramUrl} onChange={e => setContactForm(f => ({ ...f, instagramUrl: e.target.value }))} placeholder="https://instagram.com/..." dir="ltr" /></div>
                      <div className="space-y-1.5"><Label className="flex items-center gap-1"><Twitter className="w-3.5 h-3.5" />تويتر / X</Label><Input value={contactForm.twitterUrl} onChange={e => setContactForm(f => ({ ...f, twitterUrl: e.target.value }))} placeholder="https://x.com/..." dir="ltr" /></div>
                    </div>
                  </div>
                  <Button type="submit" disabled={contactSaving} className="gap-1.5">
                    {contactSaving ? "جاري الحفظ..." : "حفظ بيانات التواصل"}
                  </Button>
                </form>
              </div>

              <div className="bg-white rounded-2xl border shadow-sm p-6">
                <h2 className="font-bold mb-1 flex items-center gap-2"><Percent className="w-4 h-4 text-primary" />إعدادات المقدّم</h2>
                <p className="text-sm text-muted-foreground mb-5">تحكم في اشتراط دفع مقدم ونسبته</p>
                <form onSubmit={handleSaveDeposit} className="space-y-4">
                  <div className="flex items-center justify-between bg-muted/20 rounded-xl p-4 border">
                    <div>
                      <p className="font-medium text-sm">اشتراط دفع مقدّم</p>
                      <p className="text-xs text-muted-foreground mt-0.5">يُطلب من العميل إدخال بيانات الدفع قبل بدء التنفيذ</p>
                    </div>
                    <Switch checked={depositRequire} onCheckedChange={setDepositRequire} />
                  </div>
                  {depositRequire && (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label>نسبة المقدم</Label>
                        <div className="flex items-center gap-3">
                          <Input type="number" min={1} max={99} value={depositPct} onChange={e => setDepositPct(Math.min(99, Math.max(1, Number(e.target.value) || 50)))} className="w-28" />
                          <span className="text-muted-foreground font-bold">%</span>
                          <span className="text-sm text-muted-foreground">من إجمالي قيمة الطلب</span>
                        </div>
                      </div>
                      <div className="rounded-xl border bg-muted/20 p-4 space-y-3">
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">معاينة التقسيم</p>
                        <div className="w-full h-4 rounded-full overflow-hidden flex">
                          <div className="h-full bg-amber-400 transition-all duration-200 flex items-center justify-center" style={{ width: `${depositPct}%` }}>
                            {depositPct >= 15 && <span className="text-white text-[9px] font-bold">{depositPct}%</span>}
                          </div>
                          <div className="h-full bg-blue-400 flex-1 flex items-center justify-center">
                            {(100 - depositPct) >= 15 && <span className="text-white text-[9px] font-bold">{100 - depositPct}%</span>}
                          </div>
                        </div>
                        <div className="flex justify-between text-sm">
                          <div className="flex items-center gap-2">
                            <span className="w-3 h-3 rounded-full bg-amber-400 inline-block" />
                            <span className="text-muted-foreground">المقدم</span>
                            <span className="font-bold text-amber-600">{depositPct}%</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">المتبقي</span>
                            <span className="font-bold text-blue-600">{100 - depositPct}%</span>
                            <span className="w-3 h-3 rounded-full bg-blue-400 inline-block" />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  <Button type="submit" disabled={depositSaving} className="gap-1.5">
                    {depositSaving ? "جاري الحفظ..." : "حفظ إعدادات المقدّم"}
                  </Button>
                </form>
              </div>

              {isMainAdmin && (
                <div className="bg-white rounded-2xl border shadow-sm p-6">
                  <h2 className="font-bold mb-1 flex items-center gap-2"><LockKeyhole className="w-4 h-4 text-primary" />محاولات تسجيل الدخول</h2>
                  <p className="text-sm text-muted-foreground mb-5">بعد هذا العدد من كلمات المرور الخاطئة يُقفل الحساب، ولا يفتحه إلا تفعيل الإدارة.</p>
                  <form onSubmit={handleSaveLoginLockoutAttempts} className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="login-lockout-attempts">عدد المحاولات قبل القفل (1–20)</Label>
                      <Input id="login-lockout-attempts" type="number" min={1} max={20} step={1} value={loginLockoutAttempts} onChange={(e) => setLoginLockoutAttempts(Number(e.target.value))} className="w-36" />
                    </div>
                    <Button type="submit" disabled={loginLockoutSaving || loginLockoutAttempts < 1 || loginLockoutAttempts > 20 || !Number.isInteger(loginLockoutAttempts)}>
                      {loginLockoutSaving ? "جاري الحفظ..." : "حفظ الحد"}
                    </Button>
                  </form>
                </div>
              )}

              <div className="bg-white rounded-2xl border shadow-sm p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-bold flex items-center gap-2"><BadgeCheck className="w-4 h-4 text-primary" />الشروط والأحكام</h2>
                    <p className="mt-1 text-sm text-muted-foreground">اكتب كل بند في مربع مستقل، وستظهر البنود كأقسام مرتبة للعملاء.</p>
                  </div>
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{termsSections.length} بنود</span>
                </div>
                <form onSubmit={handleSaveTerms} className="space-y-4">
                  <div className="rounded-2xl border border-primary/20 bg-primary/[0.03] p-4 sm:p-5">
                    <div className="mb-2 space-y-1">
                      <Label htmlFor="terms-introduction">مقدمة عامة</Label>
                      <p className="text-xs text-muted-foreground">خانة مستقلة تظهر قبل البنود ولا تدخل ضمن ترقيمها.</p>
                    </div>
                    <textarea
                      id="terms-introduction"
                      value={termsIntroduction}
                      onChange={(event) => setTermsIntroduction(event.target.value)}
                      rows={3}
                      placeholder="اكتب مقدمة عامة للشروط والأحكام (اختياري)..."
                      className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm leading-7 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                  {termsSections.map((section, index) => (
                    <section key={index} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-white">{index + 1}</span>
                          <h3 className="text-sm font-bold text-slate-800">{section.title || `بند ${index + 1}`}</h3>
                        </div>
                        {termsSections.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`حذف البند ${index + 1}`}
                            className="h-9 gap-1.5 text-destructive hover:bg-destructive/5 hover:text-destructive"
                            onClick={() => setTermsSections((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                          >
                            <Trash2 className="h-4 w-4" />
                            <span className="hidden sm:inline">حذف البند</span>
                          </Button>
                        )}
                      </div>
                      <div className="grid gap-4">
                        <div className="space-y-1.5">
                          <Label htmlFor={`terms-title-${index}`}>عنوان البند</Label>
                          <Input
                            id={`terms-title-${index}`}
                            value={section.title}
                            onChange={(event) => setTermsSections((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item))}
                            placeholder="مثال: سياسة الدفع"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor={`terms-body-${index}`}>نص البند</Label>
                          <textarea
                            id={`terms-body-${index}`}
                            value={section.body}
                            onChange={(event) => setTermsSections((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, body: event.target.value } : item))}
                            rows={4}
                            placeholder="اكتب تفاصيل هذا البند هنا..."
                            required
                            className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm leading-7 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </div>
                      </div>
                    </section>
                  ))}
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="button" variant="outline" className="gap-2" onClick={() => setTermsSections((current) => [...current, { title: "", body: "" }])}>
                      <Plus className="h-4 w-4" />
                      إضافة بند
                    </Button>
                    {serializeLegalSections(termsSections, termsIntroduction) !== savedTermsContent && (
                      <Button type="submit" disabled={termsSaving || termsSections.some((section) => !section.title.trim() || !section.body.trim())} className="gap-1.5">
                        {termsSaving ? "جاري الحفظ..." : "حفظ الشروط والأحكام"}
                      </Button>
                    )}
                  </div>
                </form>
              </div>

              <div className="bg-white rounded-2xl border shadow-sm p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-bold flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-primary" />سياسة الخصوصية</h2>
                    <p className="mt-1 text-sm text-muted-foreground">قسّم سياسة الخصوصية إلى بنود واضحة وسهلة القراءة.</p>
                  </div>
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{privacySections.length} بنود</span>
                </div>
                <form onSubmit={handleSavePrivacy} className="space-y-4">
                  <div className="rounded-2xl border border-primary/20 bg-primary/[0.03] p-4 sm:p-5">
                    <div className="mb-2 space-y-1">
                      <Label htmlFor="privacy-introduction">مقدمة عامة</Label>
                      <p className="text-xs text-muted-foreground">خانة مستقلة تظهر قبل البنود ولا تدخل ضمن ترقيمها.</p>
                    </div>
                    <textarea
                      id="privacy-introduction"
                      value={privacyIntroduction}
                      onChange={(event) => setPrivacyIntroduction(event.target.value)}
                      rows={3}
                      placeholder="اكتب مقدمة عامة لسياسة الخصوصية (اختياري)..."
                      className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm leading-7 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                  {privacySections.map((section, index) => (
                    <section key={index} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-white">{index + 1}</span>
                          <h3 className="text-sm font-bold text-slate-800">{section.title || `بند ${index + 1}`}</h3>
                        </div>
                        {privacySections.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`حذف البند ${index + 1}`}
                            className="h-9 gap-1.5 text-destructive hover:bg-destructive/5 hover:text-destructive"
                            onClick={() => setPrivacySections((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                          >
                            <Trash2 className="h-4 w-4" />
                            <span className="hidden sm:inline">حذف البند</span>
                          </Button>
                        )}
                      </div>
                      <div className="grid gap-4">
                        <div className="space-y-1.5">
                          <Label htmlFor={`privacy-title-${index}`}>عنوان البند</Label>
                          <Input
                            id={`privacy-title-${index}`}
                            value={section.title}
                            onChange={(event) => setPrivacySections((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item))}
                            placeholder="مثال: البيانات التي نجمعها"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor={`privacy-body-${index}`}>نص البند</Label>
                          <textarea
                            id={`privacy-body-${index}`}
                            value={section.body}
                            onChange={(event) => setPrivacySections((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, body: event.target.value } : item))}
                            rows={4}
                            placeholder="اكتب تفاصيل هذا البند هنا..."
                            required
                            className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm leading-7 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </div>
                      </div>
                    </section>
                  ))}
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="button" variant="outline" className="gap-2" onClick={() => setPrivacySections((current) => [...current, { title: "", body: "" }])}>
                      <Plus className="h-4 w-4" />
                      إضافة بند
                    </Button>
                    {serializeLegalSections(privacySections, privacyIntroduction) !== savedPrivacyContent && (
                      <Button type="submit" disabled={privacySaving || privacySections.some((section) => !section.title.trim() || !section.body.trim())} className="gap-1.5">
                        {privacySaving ? "جاري الحفظ..." : "حفظ سياسة الخصوصية"}
                      </Button>
                    )}
                  </div>
                </form>
              </div>

              <div className="bg-white rounded-2xl border shadow-sm p-6 max-w-sm">
                <h2 className="font-bold mb-1">تغيير كلمة المرور</h2>
                <p className="text-sm text-muted-foreground mb-5">تغيير كلمة مرور حساب الأدمن</p>
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>كلمة المرور الجديدة</Label>
                    <div className="relative" dir="ltr">
                      <Input type={showNewPw ? "text" : "password"} value={pwForm.newPassword} onChange={e => setPwForm(f => ({ ...f, newPassword: e.target.value }))} required placeholder="6 أحرف على الأقل" dir="ltr" className="pe-11" />
                      <button type="button" onClick={() => setShowNewPw(v => !v)} aria-label={showNewPw ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} aria-pressed={showNewPw} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
                        {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>تأكيد كلمة المرور</Label>
                    <div className="relative" dir="ltr">
                      <Input type={showConfirmPw ? "text" : "password"} value={pwForm.confirm} onChange={e => setPwForm(f => ({ ...f, confirm: e.target.value }))} required placeholder="أعد كتابة كلمة المرور" dir="ltr" className="pe-11" />
                      <button type="button" onClick={() => setShowConfirmPw(v => !v)} aria-label={showConfirmPw ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} aria-pressed={showConfirmPw} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
                        {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" disabled={pwLoading}>{pwLoading ? "جاري الحفظ..." : "حفظ كلمة المرور"}</Button>
                </form>
              </div>
            </div>
          )}

          {activeTab === "otp-settings" && isMainAdmin && (
            <div className="space-y-6 max-w-xl">
              <div>
                <h1 className="text-2xl font-bold flex items-center gap-2"><Mail className="w-6 h-6 text-primary" />إعدادات البريد الإلكتروني (SMTP / Brevo)</h1>
                <p className="text-muted-foreground text-sm mt-1">أدخل بيانات مزود البريد لإرسال الردود، رموز التحقق وإشعارات النظام بدقة</p>
              </div>

              <div className="bg-white rounded-2xl border shadow-sm p-6">
                <h2 className="font-bold mb-1 flex items-center gap-2"><Settings className="w-4 h-4 text-primary" />بيانات خادم البريد (SMTP)</h2>
                <p className="text-sm text-muted-foreground mb-5">
                  أدخل اسم المستخدم (Username/Email) ومفتاح المرور السري الخاص بالخدمة (مثل Brevo).
                </p>
                <form onSubmit={handleSaveOtp} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>اسم المستخدم / البريد (Username / Email) <span className="text-red-500">*</span></Label>
                    <Input
                      type="text"
                      value={otpForm.emailUser}
                      onChange={e => setOtpForm(f => ({ ...f, emailUser: e.target.value }))}
                      placeholder="b4f52d001@smtp-brevo.com أو بريدك"
                      dir="ltr"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>كلمة المرور / مفتاح SMTP (Password / API Key) <span className="text-red-500">*</span></Label>
                    <Input
                      type="password"
                      value={otpForm.emailPass}
                      onChange={e => setOtpForm(f => ({ ...f, emailPass: e.target.value }))}
                      placeholder={savedOtpConfigured ? "اتركه فارغاً للاحتفاظ بالمفتاح الحالي" : "أدخل مفتاح SMTP"}
                      dir="ltr"
                    />
                    <p className="text-xs text-muted-foreground">مفتاح السر الخاص بخدمة الإرسال أو App Password</p>
                  </div>
                  {(otpForm.emailUser !== savedOtpForm.emailUser || Boolean(otpForm.emailPass)) && (
                    <Button type="submit" disabled={otpSaving} className="gap-1.5">
                      {otpSaving ? "جاري الحفظ..." : "حفظ الإعدادات"}
                    </Button>
                  )}
                </form>
              </div>

              <div className="bg-white rounded-2xl border shadow-sm p-6">
                <h2 className="font-bold mb-1">حالة الإعداد</h2>
                <p className="text-sm text-muted-foreground mb-4">المصدر الفعلي الذي يُستخدم عند الإرسال (DB يأخذ الأولوية على .env)</p>
                <div className="space-y-2">
                  <div className={`flex items-center gap-3 rounded-xl px-4 py-3 ${savedOtpForm.emailUser || savedOtpConfigured ? "bg-green-50 border border-green-200" : "bg-amber-50 border border-amber-200"}`}>
                    <div className={`w-2.5 h-2.5 rounded-full ${savedOtpForm.emailUser || savedOtpConfigured ? "bg-green-500" : "bg-amber-400"}`} />
                    <div>
                      <p className="text-sm font-medium">{savedOtpForm.emailUser || savedOtpConfigured ? "إعداد DB" : "لم يُضبط في DB"}</p>
                      <p className="text-xs text-muted-foreground">{savedOtpForm.emailUser ? savedOtpForm.emailUser : "سيُستخدم EMAIL_USER من متغيرات البيئة كـ fallback"}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border shadow-sm p-6">
                <h2 className="font-bold mb-1">اختبار الإرسال</h2>
                <p className="text-sm text-muted-foreground mb-4">أرسل رسالة تجريبية للتحقق من صحة الإعداد</p>
                <form onSubmit={handleTestOtp} className="flex gap-2">
                  <Input
                    type="email"
                    value={otpTestEmail}
                    onChange={e => setOtpTestEmail(e.target.value)}
                    placeholder="test@example.com"
                    dir="ltr"
                    className="flex-1"
                  />
                  <Button type="submit" variant="outline" disabled={otpTestLoading} className="gap-1.5 shrink-0">
                    {otpTestLoading ? "جاري الإرسال..." : "إرسال اختبار"}
                  </Button>
                </form>
              </div>
            </div>
          )}

          {activeTab === "subadmins" && isMainAdmin && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold flex items-center gap-2"><Shield className="w-6 h-6 text-primary" />مشرفون فرعيون</h1>
                  <p className="text-muted-foreground text-sm mt-1">إدارة حسابات المشرفين وتحديد صلاحياتهم</p>
                </div>
                <Button onClick={() => handleOpenSubadminDialog()} className="gap-2">
                  <Plus className="w-4 h-4" /> إضافة مشرف
                </Button>
              </div>

              {subadminsLoading ? (
                <div className="text-center py-12 text-muted-foreground">جاري التحميل...</div>
              ) : safeSubadmins.length === 0 ? (
                <div className="bg-white rounded-2xl border p-16 text-center">
                  <Shield className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-muted-foreground font-medium">لا يوجد مشرفون فرعيون</p>
                  <p className="text-sm text-muted-foreground mt-1">أضف مشرفاً فرعياً وحدد له الصلاحيات</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {(Array.isArray(safeSubadmins) ? safeSubadmins : []).map((sub) => (
                    <div key={sub.id} className={`bg-white rounded-2xl border shadow-sm p-5 transition-opacity ${!sub.isActive ? "opacity-60" : ""}`}>
                      <div className="flex items-center justify-between gap-4 mb-5">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${sub.isActive ? "bg-primary/10" : "bg-gray-100"}`}>
                            <Shield className={`w-5 h-5 ${sub.isActive ? "text-primary" : "text-gray-400"}`} />
                          </div>
                          <div>
                            <p className="font-semibold">{sub.fullName}</p>
                            <p className="text-xs text-muted-foreground">@{sub.username}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-medium ${sub.isActive ? "text-green-600" : "text-red-500"}`}>
                              {sub.isActive ? "مفعّل" : "موقوف"}
                            </span>
                            <Switch checked={sub.isActive} onCheckedChange={() => handleToggleSubadmin(sub.id)} />
                          </div>
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-destructive hover:text-destructive" onClick={() => handleDeleteSubadmin(sub.id)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="border-t pt-4">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-900">صلاحيات الوصول</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">فعّل الأقسام التي يحتاجها هذا الموظف فقط.</p>
                          </div>
                          <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                            {(Array.isArray(sub.permissions) ? sub.permissions : []).length} صلاحية
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                          {(Array.isArray(PERMISSIONS_LIST) ? PERMISSIONS_LIST : []).map(perm => {
                            const enabled = (sub.permissions || []).includes(perm.id);
                            return (
                              <div
                                key={perm.id}
                                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-all ${enabled ? "border-blue-200 bg-gradient-to-l from-blue-50 to-white shadow-sm" : "border-slate-200 bg-slate-50/70 hover:bg-white"}`}
                              >
                                <span className={`text-sm font-semibold leading-5 ${enabled ? "text-blue-900" : "text-slate-600"}`}>{perm.label}</span>
                                <Switch
                                  aria-label={`${perm.label} لـ ${sub.fullName}`}
                                  checked={enabled}
                                  onCheckedChange={async (nextChecked) => {
                                    const currentPerms = Array.isArray(sub.permissions) ? sub.permissions : [];
                                    const newPerms = nextChecked 
                                      ? [...currentPerms, perm.id] 
                                      : (Array.isArray(currentPerms) ? currentPerms : []).filter((p: string) => p !== perm.id);
                                    
                                    try {
                                      await apiFetchJson(`/api/subadmins/${sub.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ permissions: newPerms }) });
                                      fetchSubadmins();
                                    } catch {
                                      toast({ variant: "destructive", title: "خطأ في تحديث الصلاحية" });
                                    }
                                  }}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </main>
      </div>

      <Dialog open={createAdminOpen} onOpenChange={setCreateAdminOpen}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader><DialogTitle>إنشاء حساب أدمن جديد</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateAdmin} className="space-y-4 mt-2">
            {[{ label: "الاسم الكامل", key: "fullName", type: "text", ph: "أدخل الاسم" }, { label: "الهاتف", key: "phone", type: "text", ph: "أدخل رقم الهاتف" }, { label: "البريد الإلكتروني", key: "email", type: "email", ph: "example@email.com" }, { label: "اسم المستخدم", key: "username", type: "text", ph: "username" }, { label: "كلمة المرور", key: "password", type: "password", ph: "6 أحرف على الأقل" }].map(f => (
              <div key={f.key} className="space-y-1">
                <Label>{f.label}</Label>
                <Input type={f.type} value={(adminForm as any)[f.key]} onChange={e => setAdminForm(fm => ({ ...fm, [f.key]: e.target.value }))} required placeholder={f.ph} />
              </div>
            ))}
            <Button type="submit" className="w-full" disabled={adminFormLoading}>{adminFormLoading ? "جاري الإنشاء..." : "إنشاء الحساب"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={pkgDialogOpen} onOpenChange={setPkgDialogOpen}>
        <DialogContent className="max-w-lg" dir="rtl">
          <DialogHeader>
            <DialogTitle>{pkgEditTarget ? "تعديل الباقة" : "إضافة باقة جديدة"}</DialogTitle>
            <DialogDescription>{pkgEditTarget ? "عدّل تفاصيل الباقة ثم احفظ." : "أدخل تفاصيل الباقة الجديدة."}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePkg} className="space-y-4 mt-2">
            <div className="space-y-1.5"><Label>اسم الباقة</Label><Input value={pkgForm.name} onChange={e => setPkgForm(f => ({ ...f, name: e.target.value }))} required placeholder="الباقة الأساسية..." /></div>
            <div className="space-y-1.5"><Label>وصف الباقة</Label><Input value={pkgForm.description} onChange={e => setPkgForm(f => ({ ...f, description: e.target.value }))} required placeholder="وصف مختصر" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>السعر (جنيه)</Label><Input type="number" min={0} value={pkgForm.priceEgp} onChange={e => setPkgForm(f => ({ ...f, priceEgp: Number(e.target.value) }))} required /></div>
              <div className="space-y-1.5"><Label>السعر (ريال)</Label><Input type="number" min={0} value={pkgForm.priceSar} onChange={e => setPkgForm(f => ({ ...f, priceSar: Number(e.target.value) }))} required /></div>
            </div>
            <div className="space-y-1.5"><Label>المميزات (مفصولة بفاصلة)</Label><Input value={pkgForm.features} onChange={e => setPkgForm(f => ({ ...f, features: e.target.value }))} placeholder="ميزة 1, ميزة 2, ميزة 3" /></div>
            <div className="flex items-center gap-3"><Switch id="pkg-active" checked={pkgForm.isActive} onCheckedChange={v => setPkgForm(f => ({ ...f, isActive: v }))} /><Label htmlFor="pkg-active">{pkgForm.isActive ? "مفعّلة (تظهر للعملاء)" : "غير مفعّلة"}</Label></div>
            <Button type="submit" className="w-full" disabled={createPackage.isPending || updatePackage.isPending}>{createPackage.isPending || updatePackage.isPending ? "جاري الحفظ..." : pkgEditTarget ? "حفظ التعديلات" : "إضافة الباقة"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={pmDialogOpen} onOpenChange={setPmDialogOpen}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle>{pmEditTarget ? "تعديل طريقة الدفع" : "إضافة طريقة دفع جديدة"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSavePm} className="space-y-4 mt-2">
            <div className="space-y-1.5"><Label>اسم الطريقة</Label><Input value={pmForm.name} onChange={e => setPmForm(f => ({ ...f, name: e.target.value }))} required placeholder="فودافون كاش، إنستاباي..." /></div>
            <div className="space-y-1.5">
              <Label>التفاصيل والمعلومات</Label>
              <textarea value={pmForm.details} onChange={e => setPmForm(f => ({ ...f, details: e.target.value }))} required placeholder="رقم المحفظة، رقم الحساب، اسم المستلم..." rows={4} className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" />
            </div>
            <div className="space-y-1.5">
              <Label>العملة المدعومة</Label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { val: "EGP", label: "🇪🇬 مصري فقط" },
                  { val: "SAR", label: "🇸🇦 سعودي فقط" },
                  { val: "both", label: "🌍 الاثنين" },
                ].map(opt => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setPmForm(f => ({ ...f, currency: opt.val }))}
                    className={`border rounded-xl py-2.5 text-sm font-medium transition-all ${pmForm.currency === opt.val ? "bg-primary text-white border-primary shadow-sm" : "bg-muted/30 text-muted-foreground hover:border-primary/50"}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3"><Switch id="pm-active" checked={pmForm.isActive} onCheckedChange={v => setPmForm(f => ({ ...f, isActive: v }))} /><Label htmlFor="pm-active">{pmForm.isActive ? "مفعّلة" : "غير مفعّلة"}</Label></div>
            <Button type="submit" className="w-full" disabled={createPaymentMethod.isPending || updatePaymentMethod.isPending}>{createPaymentMethod.isPending || updatePaymentMethod.isPending ? "جاري الحفظ..." : pmEditTarget ? "حفظ التعديلات" : "إضافة طريقة الدفع"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={subadminDialogOpen} onOpenChange={setSubadminDialogOpen}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle>إضافة مشرف فرعي جديد</DialogTitle>
            <DialogDescription>أدخل بيانات الحساب — يمكنك تحديد الصلاحيات بعد الإنشاء مباشرةً</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveSubadmin} className="space-y-3 mt-2">
            <div className="space-y-1.5">
              <Label>الاسم الكامل <span className="text-red-500">*</span></Label>
              <Input value={subadminForm.fullName} onChange={e => setSubadminForm(f => ({ ...f, fullName: e.target.value }))} required placeholder="أدخل الاسم" />
            </div>
            <div className="space-y-1.5">
              <Label>رقم الهاتف <span className="text-muted-foreground text-xs">(اختياري)</span></Label>
              <Input value={subadminForm.phone} onChange={e => setSubadminForm(f => ({ ...f, phone: e.target.value }))} placeholder="+20 100 000 0000" dir="ltr" />
            </div>
            <div className="space-y-1.5">
              <Label>البريد الإلكتروني <span className="text-muted-foreground text-xs">(اختياري)</span></Label>
              <Input type="email" value={subadminForm.email} onChange={e => setSubadminForm(f => ({ ...f, email: e.target.value }))} placeholder="example@email.com" dir="ltr" />
            </div>
            <div className="space-y-1.5">
              <Label>اسم المستخدم <span className="text-red-500">*</span></Label>
              <Input value={subadminForm.username} onChange={e => setSubadminForm(f => ({ ...f, username: e.target.value }))} required placeholder="username" dir="ltr" disabled={!!subadminEditId} />
            </div>
            <div className="space-y-1.5">
              <Label>{subadminEditId ? "كلمة مرور جديدة (اتركها فارغة لعدم التغيير)" : <>كلمة المرور <span className="text-red-500">*</span></>}</Label>
              <Input type="password" value={subadminForm.password} onChange={e => setSubadminForm(f => ({ ...f, password: e.target.value }))} required={!subadminEditId} placeholder="6 أحرف على الأقل" dir="ltr" />
            </div>
            <Button type="submit" className="w-full mt-1" disabled={subadminFormLoading}>
              {subadminFormLoading ? "جاري الحفظ..." : subadminEditId ? "حفظ التعديلات" : "إنشاء الحساب"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle>إعدادات حسابي</DialogTitle>
            <DialogDescription>تعديل بيانات حسابك الشخصي</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProfile} className="space-y-3 mt-2">
            <div className="bg-muted/50 rounded-xl px-4 py-3 text-sm">
              <p className="text-muted-foreground text-xs mb-1">الاسم</p>
              <p className="font-semibold">{currentUser?.fullName}</p>
              <p className="text-muted-foreground text-xs mt-1.5 mb-1">اسم المستخدم</p>
              <p className="font-mono">{currentUser?.username}</p>
            </div>
            <div className="space-y-1.5">
              <Label>رقم الهاتف</Label>
              <Input value={profileForm.phone} onChange={e => setProfileForm(f => ({ ...f, phone: e.target.value }))} placeholder="+20 100 000 0000" dir="ltr" />
            </div>
            <div className="space-y-1.5">
              <Label>البريد الإلكتروني</Label>
              <Input type="email" value={profileForm.email} onChange={e => setProfileForm(f => ({ ...f, email: e.target.value }))} placeholder="example@email.com" dir="ltr" />
            </div>
            <div className="space-y-1.5">
              <Label>كلمة مرور جديدة <span className="text-muted-foreground text-xs">(اتركها فارغة لعدم التغيير)</span></Label>
              <Input type="password" value={profileForm.password} onChange={e => setProfileForm(f => ({ ...f, password: e.target.value }))} placeholder="6 أحرف على الأقل" dir="ltr" />
            </div>
            {profileForm.password && (
              <div className="space-y-1.5">
                <Label>تأكيد كلمة المرور</Label>
                <Input type="password" value={profileForm.confirm} onChange={e => setProfileForm(f => ({ ...f, confirm: e.target.value }))} placeholder="أعد كتابة كلمة المرور" dir="ltr" />
              </div>
            )}
            <Button type="submit" className="w-full" disabled={profileSaving}>
              {profileSaving ? "جاري الحفظ..." : "حفظ التعديلات"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={couponDialogOpen} onOpenChange={setCouponDialogOpen}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle>{couponEditId ? "تعديل كوبون" : "إنشاء كوبون خصم جديد"}</DialogTitle>
            <DialogDescription>{couponEditId ? "عدّل بيانات الكوبون ثم احفظ." : "أدخل تفاصيل الكوبون الجديد."}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCoupon} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label>كود الخصم</Label>
              <Input
                value={couponForm.code}
                onChange={e => setCouponForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
                required
                placeholder="SAVE20"
                dir="ltr"
                className="font-mono tracking-widest uppercase"
                disabled={!!couponEditId}
              />
              {!couponEditId && <p className="text-xs text-muted-foreground">الكود بالأحرف الكبيرة — سيُطبَّق تلقائياً</p>}
            </div>

            <div className="space-y-1.5">
              <Label>نوع الخصم</Label>
              <div className="grid grid-cols-2 gap-2">
                {[{ val: "percentage", label: "نسبة مئوية (%)" }, { val: "fixed", label: "مبلغ ثابت" }].map(opt => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setCouponForm(f => ({ ...f, discountType: opt.val }))}
                    className={`border rounded-xl py-2.5 text-sm font-medium transition-all ${couponForm.discountType === opt.val ? "bg-primary text-white border-primary shadow-sm" : "bg-muted/30 text-muted-foreground hover:border-primary/50"}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{couponForm.discountType === "percentage" ? "قيمة الخصم (%)" : "قيمة الخصم"}</Label>
                <Input type="number" min={0} max={couponForm.discountType === "percentage" ? 100 : undefined} value={couponForm.discountValue} onChange={e => setCouponForm(f => ({ ...f, discountValue: Number(e.target.value) }))} required />
              </div>
              <div className="space-y-1.5">
                <Label>الحد الأدنى للطلب</Label>
                <Input type="number" min={0} value={couponForm.minOrderAmount} onChange={e => setCouponForm(f => ({ ...f, minOrderAmount: e.target.value }))} placeholder="اختياري" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>الحد الأقصى للاستخدام</Label>
                <Input type="number" min={1} value={couponForm.maxUses} onChange={e => setCouponForm(f => ({ ...f, maxUses: e.target.value }))} placeholder="غير محدود" />
              </div>
              <div className="space-y-1.5">
                <Label>تاريخ انتهاء الصلاحية</Label>
                <Input type="date" value={couponForm.expiresAt} onChange={e => setCouponForm(f => ({ ...f, expiresAt: e.target.value }))} dir="ltr" />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Switch id="coupon-active" checked={couponForm.isActive} onCheckedChange={v => setCouponForm(f => ({ ...f, isActive: v }))} />
              <Label htmlFor="coupon-active">{couponForm.isActive ? "نشط (يمكن استخدامه)" : "موقوف"}</Label>
            </div>

            <Button type="submit" className="w-full">{couponEditId ? "حفظ التعديلات" : "إنشاء الكوبون"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <nav
        className="fixed bottom-0 right-0 left-0 z-30 border-t border-white/10 bg-[#111c33]/95 px-2 pt-2 shadow-[0_-12px_36px_rgba(15,23,42,0.2)] backdrop-blur md:hidden"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
        dir="rtl"
        aria-label="التنقل في لوحة الإدارة"
      >
        <div className="mx-auto flex max-w-xl items-stretch justify-around gap-1">
          {mobilePrimaryNav.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[10px] font-semibold transition-colors ${isActive ? "bg-blue-500/15 text-blue-200" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
              >
                <span className="relative">
                  <Icon className={`h-5 w-5 ${isActive ? "stroke-[2.5]" : ""}`} />
                  {item.id === "orders" && pendingReceipts > 0 && (
                    <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-extrabold text-slate-950">
                      {pendingReceipts > 9 ? "9+" : pendingReceipts}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate">{item.label}</span>
                {isActive && <span className="absolute bottom-0 h-0.5 w-7 rounded-full bg-amber-300" />}
              </button>
            );
          })}
          {(mobileMoreNav.length > 0 || canManageSystemStatus) && (
            <button
              type="button"
              aria-label="المزيد من أقسام الإدارة"
              aria-expanded={mobileMoreOpen}
              onClick={() => setMobileMoreOpen(true)}
              className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[10px] font-semibold transition-colors ${mobileMoreIsActive ? "bg-blue-500/15 text-blue-200" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
            >
              <MoreHorizontal className="h-5 w-5" />
              <span>المزيد</span>
              {mobileMoreIsActive && <span className="absolute bottom-0 h-0.5 w-7 rounded-full bg-amber-300" />}
            </button>
          )}
        </div>
      </nav>

      <Dialog open={mobileMoreOpen} onOpenChange={setMobileMoreOpen}>
        <DialogContent className="max-h-[80dvh] overflow-y-auto rounded-3xl p-5 sm:max-w-md" dir="rtl">
          <DialogHeader className="text-right">
            <DialogTitle>كل أقسام الإدارة</DialogTitle>
            <DialogDescription>اختر القسم الذي تريد فتحه.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            {mobileMoreNav.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMoreOpen(false);
                  }}
                  className={`flex min-h-24 flex-col items-start justify-between rounded-2xl border p-4 text-right transition-colors ${isActive ? "border-blue-300 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-slate-50"}`}
                >
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${isActive ? "bg-blue-100" : "bg-slate-100"}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="mt-3 text-sm font-bold">{item.label}</span>
                </button>
              );
            })}
            {canManageSystemStatus && (
              <Link
                href="/admin/system-status"
                onClick={() => setMobileMoreOpen(false)}
                className="flex min-h-24 flex-col items-start justify-between rounded-2xl border border-amber-200 bg-amber-50 p-4 text-right text-amber-900 transition-colors hover:bg-amber-100"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100">
                  <Shield className="h-5 w-5" />
                </span>
                <span className="mt-3 text-sm font-bold">حالة النظام والصيانة</span>
              </Link>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
