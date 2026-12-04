import { useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useCreateTestimonial, useListOrders } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { apiFetchJson } from "@/lib/api-fetch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  MessageCircle,
  Plus,
  Send,
  ShoppingBag,
  Sparkles,
  Star,
} from "lucide-react";
import { format } from "date-fns";
import { ar } from "date-fns/locale";

type AccountTestimonial = {
  id: number;
  clientName: string;
  comment: string;
  rating: number;
  isActive: boolean;
  createdAt: string;
};

function orderStatus(status: string) {
  if (status === "completed") return { label: "مكتمل", style: "border-emerald-200 bg-emerald-50 text-emerald-700" };
  if (status === "in_progress" || status === "started" || status === "processing") {
    return { label: "جاري التنفيذ", style: "border-blue-200 bg-blue-50 text-blue-700" };
  }
  if (status === "cancelled") return { label: "ملغي", style: "border-red-200 bg-red-50 text-red-700" };
  if (status === "payment_required") return { label: "بانتظار الدفع", style: "border-amber-200 bg-amber-50 text-amber-700" };
  return { label: "قيد المراجعة", style: "border-slate-200 bg-slate-100 text-slate-700" };
}

export default function AccountDashboard() {
  const { user } = useAuth();
  const { data, isLoading, error } = useListOrders();
  const [review, setReview] = useState("");
  const [rating, setRating] = useState(5);
  const createTestimonial = useCreateTestimonial();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const myTestimonialsQueryKey = ["my-testimonials", user?.id] as const;
  const {
    data: myTestimonialsData,
    isLoading: isLoadingMyTestimonials,
    error: myTestimonialsError,
  } = useQuery({
    queryKey: myTestimonialsQueryKey,
    queryFn: () => apiFetchJson<{ testimonials: AccountTestimonial[] }>("/api/testimonials/mine"),
    enabled: Boolean(user?.id),
  });
  const myTestimonials = myTestimonialsData?.testimonials ?? [];
  const orders = Array.isArray(data) ? data : [];
  const recentOrders = useMemo(
    () => [...orders].sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()).slice(0, 3),
    [orders],
  );
  const inProgressCount = orders.filter((order) => ["in_progress", "started", "processing"].includes(order.status)).length;
  const completedCount = orders.filter((order) => order.status === "completed").length;

  const handleReviewSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const comment = review.trim();
    if (!comment) return;

    createTestimonial.mutate(
      { data: { clientName: user?.fullName ?? "", rating, comment, isActive: false } },
      {
        onSuccess: (testimonial) => {
          queryClient.setQueryData<{ testimonials: AccountTestimonial[] }>(
            myTestimonialsQueryKey,
            (current) => ({ testimonials: [...(current?.testimonials ?? []), testimonial] }),
          );
          setReview("");
        },
        onError: () => {
          toast({ variant: "destructive", title: "تعذر إرسال رأيك", description: "حاول مرة أخرى بعد قليل." });
        },
      },
    );
  };

  return (
    <div className="min-h-full bg-slate-50 px-4 py-6 sm:px-6 sm:py-10" dir="rtl">
      <div className="mx-auto max-w-6xl space-y-6 sm:space-y-8">
        <section className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-[#10234a] to-blue-800 px-5 py-8 text-white shadow-xl shadow-blue-950/10 sm:px-9 sm:py-10">
          <div className="pointer-events-none absolute -left-16 -top-24 -z-10 h-64 w-64 rounded-full bg-amber-300/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-32 right-1/3 -z-10 h-72 w-72 rounded-full bg-cyan-300/15 blur-3xl" />
          <div className="flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-blue-100">
                <Sparkles className="h-4 w-4 text-amber-300" />
                مساحة أركان الخاصة بك
              </div>
              <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
                أهلاً {user?.fullName?.trim().split(/\s+/)[0] || "بك"}، نورت أركان
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-blue-100/80 sm:text-base">
                تابع مشاريعك ومدفوعاتك، وتواصل مع فريقنا من مكان واحد. نحن هنا لنحوّل فكرتك إلى تجربة رقمية مميزة.
              </p>
            </div>
            <Button asChild className="h-12 shrink-0 rounded-xl px-5 font-bold">
              <Link href="/order">
                <Plus className="ms-2 h-4 w-4" />
                اطلب موقعاً جديداً
              </Link>
            </Button>
          </div>
        </section>

        {error && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            تعذر تحميل طلباتك الآن. حاول تحديث الصفحة، أو تواصل مع الدعم إذا استمرت المشكلة.
          </div>
        )}

        <section aria-label="ملخص طلباتي" className="grid gap-4 sm:grid-cols-3">
          {[
            { label: "إجمالي الطلبات", value: isLoading ? "—" : orders.length, icon: ShoppingBag, accent: "bg-blue-50 text-blue-700" },
            { label: "قيد التنفيذ", value: isLoading ? "—" : inProgressCount, icon: Clock3, accent: "bg-amber-50 text-amber-700" },
            { label: "مشاريع مكتملة", value: isLoading ? "—" : completedCount, icon: CheckCircle2, accent: "bg-emerald-50 text-emerald-700" },
          ].map((item) => (
            <Card key={item.label} className="rounded-2xl border-slate-200/80 shadow-sm">
              <CardContent className="flex items-center gap-4 p-5 sm:p-6">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${item.accent}`}>
                  <item.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">{item.label}</p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900">{item.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,0.8fr)]">
          <Card className="overflow-hidden rounded-2xl border-slate-200/80 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-5 sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">آخر تحديثات مشاريعك</h2>
                <p className="mt-1 text-sm text-muted-foreground">تابع حالة الطلبات التي تعمل عليها مع فريقنا.</p>
              </div>
              <Button asChild variant="ghost" size="sm" className="text-primary">
                <Link href="/my-orders">كل الطلبات <ArrowLeft className="me-1 h-4 w-4" /></Link>
              </Button>
            </div>
            <CardContent className="p-4 sm:p-6">
              {isLoading ? (
                <div className="space-y-3" aria-label="جاري تحميل الطلبات">
                  {[1, 2].map((item) => <div key={item} className="h-20 animate-pulse rounded-xl bg-slate-100" />)}
                </div>
              ) : recentOrders.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-9 text-center">
                  <ShoppingBag className="mx-auto h-9 w-9 text-slate-400" />
                  <h3 className="mt-3 font-bold text-slate-800">لسه ما عندكش طلبات</h3>
                  <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
                    ابدأ بمشاركة فكرتك، وسيساعدك فريق أركان في اختيار الحل المناسب.
                  </p>
                  <Button asChild className="mt-4 rounded-xl"><Link href="/order">ابدأ طلبك الأول</Link></Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {recentOrders.map((order) => {
                    const status = orderStatus(order.status);
                    return (
                      <article key={order.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="max-w-full truncate font-bold text-slate-900">{order.siteName}</h3>
                            <Badge variant="outline" className={status.style}>{status.label}</Badge>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1"><BadgeCheck className="h-3.5 w-3.5" />طلب #{String(order.id).padStart(5, "0")}</span>
                            <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{format(new Date(order.updatedAt || order.createdAt), "dd MMM yyyy", { locale: ar })}</span>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-primary">{order.siteType}</span>
                      </article>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card className="rounded-2xl border-slate-200/80 shadow-sm">
              <CardContent className="p-5 sm:p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-slate-900">محتاج مساعدة؟</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  فريق الدعم جاهز للإجابة عن أسئلتك ومتابعة أي تفاصيل تخص مشروعك.
                </p>
                <Button asChild variant="outline" className="mt-4 w-full rounded-xl border-primary/20 text-primary hover:bg-primary/5">
                  <Link href="/chat">ابدأ محادثة مع الدعم <ArrowLeft className="me-2 h-4 w-4" /></Link>
                </Button>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border-primary/15 bg-gradient-to-br from-primary/5 to-white shadow-sm">
              <CardContent className="p-5 sm:p-6">
                <h2 className="font-bold text-slate-900">جاهز لفكرتك التالية؟</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">ابدأ طلباً جديداً وسنساعدك في كل خطوة.</p>
                <Button asChild variant="link" className="mt-2 h-auto px-0 text-primary">
                  <Link href="/order">إنشاء طلب جديد <ArrowLeft className="me-2 h-4 w-4" /></Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </section>

        <section aria-labelledby="account-review-title">
          <Card className="overflow-hidden rounded-[1.75rem] border-slate-200 shadow-sm">
            <div className="relative isolate overflow-hidden bg-gradient-to-l from-slate-950 via-[#10234a] to-blue-800 px-5 py-6 text-white sm:px-7">
              <div className="pointer-events-none absolute -left-10 -top-20 -z-10 h-48 w-48 rounded-full bg-amber-300/15 blur-3xl" />
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-amber-300">
                  <Star className="h-6 w-6 fill-current" />
                </div>
                <div>
                  <h2 id="account-review-title" className="text-xl font-extrabold">تقييماتك وآراؤك</h2>
                  <p className="mt-1 text-sm text-blue-100/80">شارك تجربتك، وتابع حالة تقييماتك من مكان واحد.</p>
                </div>
              </div>
            </div>

            <CardContent className="p-0">
              <div className="grid lg:grid-cols-2">
                <div className="space-y-4 p-5 sm:p-7">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-slate-900">تقييماتك السابقة</h3>
                      <p className="mt-1 text-sm text-muted-foreground">كل تقييم يظهر بعد مراجعته.</p>
                    </div>
                    {myTestimonials.length > 0 && (
                      <Badge variant="outline" className="rounded-full border-blue-200 bg-blue-50 px-3 text-blue-800">
                        {myTestimonials.length} تقييم
                      </Badge>
                    )}
                  </div>

                  {isLoadingMyTestimonials ? (
                    <div className="space-y-3" aria-label="جارٍ تحميل تقييماتك">
                      <div className="h-24 animate-pulse rounded-2xl bg-slate-100" />
                      <div className="h-24 animate-pulse rounded-2xl bg-slate-100" />
                    </div>
                  ) : myTestimonialsError ? (
                    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                      تعذر تحميل تقييماتك السابقة. حدّث الصفحة أو تواصل مع الدعم.
                    </div>
                  ) : myTestimonials.length > 0 ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                      {myTestimonials.map((testimonial) => (
                        <article key={testimonial.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex gap-0.5" aria-label={`تقييم ${testimonial.rating} من 5`}>
                              {[1, 2, 3, 4, 5].map((value) => (
                                <Star key={value} className={`h-4 w-4 ${value <= testimonial.rating ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
                              ))}
                            </div>
                            <Badge variant="outline" className={`rounded-full px-2.5 text-xs ${testimonial.isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-amber-200 bg-amber-50 text-amber-700"}`}
                            >
                              {testimonial.isActive ? "منشور" : "قيد المراجعة"}
                            </Badge>
                          </div>
                          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-800">{testimonial.comment}</p>
                          <p className="mt-3 border-t border-slate-200 pt-2 text-xs text-muted-foreground">
                            الاسم من حسابك: <span className="font-semibold text-slate-700">{testimonial.clientName}</span>
                          </p>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="flex min-h-36 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-7 text-center">
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                        <Star className="h-5 w-5" />
                      </div>
                      <p className="mt-3 font-semibold text-slate-800">لسه ما أرسلتش تقييم</p>
                      <p className="mt-1 text-sm text-muted-foreground">يسعدنا نعرف رأيك في تجربتك مع أركان.</p>
                    </div>
                  )}
                </div>

                <div className="border-t bg-gradient-to-bl from-blue-50/70 via-white to-amber-50/50 p-5 sm:p-7 lg:border-r lg:border-t-0">
                  <form onSubmit={handleReviewSubmit} className="space-y-5">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">شاركنا رأيك</h3>
                      <p className="mt-1 text-sm text-muted-foreground">تقييمك يساعدنا على تحسين خدماتنا.</p>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 shadow-sm">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-800">
                        {user?.fullName?.trim().charAt(0) || "؟"}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">سيُسجل التقييم باسم حسابك</p>
                        <p className="truncate font-semibold text-slate-900">{user?.fullName}</p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-slate-800">كم تقيّم تجربتك؟</p>
                      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="اختر تقييمًا من نجمة إلى خمس نجوم">
                        {[1, 2, 3, 4, 5].map((value) => (
                          <button
                            key={value}
                            type="button"
                            aria-label={`${value} من 5`}
                            aria-pressed={rating === value}
                            onClick={() => setRating(value)}
                            className={`flex h-11 w-11 items-center justify-center rounded-xl border transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                              value <= rating
                                ? "border-amber-300 bg-amber-50 text-amber-500 shadow-sm"
                                : "border-slate-200 bg-white text-slate-300 hover:border-amber-200 hover:text-amber-400"
                            }`}
                          >
                            <Star className={`h-5 w-5 ${value <= rating ? "fill-current" : ""}`} />
                          </button>
                        ))}
                        <span className="me-1 text-sm font-medium text-slate-600">
                          {["", "ضعيف", "مقبول", "جيد", "جيد جدًا", "ممتاز"][rating]}
                        </span>
                      </div>
                    </div>

                    <Textarea
                      value={review}
                      onChange={(event) => setReview(event.target.value)}
                      placeholder="احكِ لنا عن تجربتك..."
                      rows={4}
                      maxLength={2000}
                      required
                      className="min-h-32 resize-y rounded-xl border-slate-200 bg-white shadow-sm focus-visible:ring-primary"
                    />

                    <div className="space-y-3">
                      <p className="text-xs leading-5 text-muted-foreground">سيظهر رأيك للزوار بعد مراجعته من فريقنا.</p>
                      <Button type="submit" className="h-12 w-full rounded-xl bg-slate-950 font-semibold text-white shadow-sm hover:bg-blue-950" disabled={createTestimonial.isPending || !review.trim()}>
                        <Send className="ms-2 h-4 w-4" />
                        {createTestimonial.isPending ? "جارٍ الإرسال..." : "إرسال التقييم"}
                      </Button>
                    </div>
                  </form>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
