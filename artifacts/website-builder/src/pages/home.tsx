import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useListPackages, useListTestimonials } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, ChevronDown, ChevronUp, Star, MonitorSmartphone, Code, Zap, HeadphonesIcon, Phone, Mail, MapPin } from "lucide-react";
import { FaFacebookF, FaInstagram, FaTwitter, FaWhatsapp } from "react-icons/fa";
import { motion, useReducedMotion } from "framer-motion";
import { ErrorBoundary } from "@/components/error-boundary";
import { useSettings } from "@/lib/use-settings";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

function ReadMoreText({
  text,
  className = "",
  maxLength = 150,
  lines = 3,
}: {
  text: string;
  className?: string;
  maxLength?: number;
  lines?: 2 | 3;
}) {
  const content = text.trim();
  const expandable = content.length > maxLength;
  const lineClampClass = lines === 2 ? "line-clamp-2" : "line-clamp-3";

  if (!content) return null;

  return (
    <div>
      <p className={`${className} ${expandable ? lineClampClass : ""}`}>{content}</p>
      {expandable && (
        <Dialog>
          <DialogTrigger asChild>
            <button
              type="button"
              className="mt-2 inline-flex min-h-9 items-center rounded-lg px-1 text-sm font-bold text-primary transition-colors hover:text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            >
              اقرأ المزيد
              <ChevronDown className="me-1 h-4 w-4" />
            </button>
          </DialogTrigger>
          <DialogContent
            dir="rtl"
            className="max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl p-5 sm:max-w-xl sm:p-6"
          >
            <DialogHeader className="pr-10 text-right">
              <DialogTitle>النص الكامل</DialogTitle>
              <DialogDescription className="max-h-[65dvh] overflow-y-auto whitespace-normal rounded-xl bg-muted/40 p-4 text-right text-base leading-7 text-foreground">
                {content}
              </DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function PackageFeatures({ features }: { features: string }) {
  const [expanded, setExpanded] = useState(false);
  const items = features.split("\n").map((feature) => feature.trim()).filter(Boolean);
  return (
    <div>
      <ul className="space-y-3 sm:space-y-4">
        {items.map((feature, index) => (
          <li
            key={`${feature}-${index}`}
            className={`items-start gap-2.5 sm:gap-3 ${index >= 4 && !expanded ? "hidden sm:flex" : "flex"}`}
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <ReadMoreText text={feature} className="text-sm leading-6 text-muted-foreground sm:text-base" maxLength={105} lines={2} />
          </li>
        ))}
      </ul>
      {items.length > 4 && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
          className="mt-4 inline-flex min-h-10 items-center rounded-lg px-1 text-sm font-bold text-primary transition-colors hover:text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:hidden"
        >
          {expanded ? "عرض مزايا أقل" : `عرض كل المزايا (${items.length})`}
          {expanded ? <ChevronUp className="me-1 h-4 w-4" /> : <ChevronDown className="me-1 h-4 w-4" />}
        </button>
      )}
    </div>
  );
}

function HomeContent() {
  const {
    data: packages,
    isLoading: isLoadingPackages,
    error: packagesError,
  } = useListPackages();
  const {
    data: testimonials,
    isLoading: isLoadingTestimonials,
    error: testimonialsError,
  } = useListTestimonials();
  const { data: settings, error: settingsError } = useSettings();
  const prefersReducedMotion = useReducedMotion();

  const activePackages = Array.isArray(packages) ? packages.filter((p) => p?.isActive) : [];
  const activeTestimonials = Array.isArray(testimonials)
    ? testimonials.filter((t) => t?.isActive)
    : [];
  const homeDataErrors = [packagesError, testimonialsError, settingsError]
    .filter(Boolean)
    .map((error) => (error instanceof Error ? error.message : "Unknown data loading error"));

  return (
    <div className="flex flex-col w-full overflow-hidden">
      {homeDataErrors.length > 0 && (
        <section className="container mx-auto px-4 pt-6">
          <div className="rounded-lg border border-red-500 bg-red-50 p-4 text-red-700">
            <h2 className="mb-2 text-lg font-bold">Home data error</h2>
            <pre className="whitespace-pre-wrap break-words text-sm">
              {homeDataErrors.join("\n\n")}
            </pre>
          </div>
        </section>
      )}

      <section className="relative overflow-hidden bg-white py-10 sm:py-14 lg:py-20">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_25%_50%,rgba(36,99,235,0.10),transparent_55%),radial-gradient(ellipse_at_80%_10%,rgba(245,158,10,0.10),transparent_35%)]" />
        <div className="container relative mx-auto px-4">
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.3 }}
              className="relative z-10 text-center lg:text-right"
            >
              <Badge className="mb-5 border border-primary/10 bg-primary/5 px-4 py-1.5 text-sm font-semibold text-primary hover:bg-primary/5">
                بوابتك للنجاح الرقمي
              </Badge>
              <h1 className="text-[clamp(2rem,10vw,2.375rem)] font-extrabold leading-[1.2] tracking-tight text-foreground sm:text-4xl sm:leading-tight md:text-5xl lg:text-6xl">
                ابنِ موقعك الإلكتروني
                <span className="mt-2 block text-primary">باحترافية وسهولة</span>
              </h1>
              <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground sm:mt-5 sm:text-lg sm:leading-8 lg:mx-0">
                نصمم ونطور مواقع إلكترونية عصرية ومتوافقة مع جميع الأجهزة لتعزيز حضورك الرقمي ومساعدة أعمالك على النمو.
              </p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:mt-8 sm:flex-row lg:justify-start">
                <Button
                  asChild
                  size="lg"
                  className="h-12 w-full rounded-xl border-primary bg-primary px-7 text-base font-bold text-primary-foreground shadow-sm hover:border-primary/90 hover:bg-primary/90 sm:w-auto"
                >
                  <Link href="/order">ابدأ بناء موقعك</Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-12 w-full rounded-xl border-primary/30 bg-white px-7 text-base font-semibold text-primary hover:bg-primary/5 sm:w-auto"
                >
                  <Link href="/testimonials">تصفح أعمالنا</Link>
                </Button>
              </div>
            </motion.div>

            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.3, delay: prefersReducedMotion ? 0 : 0.05 }}
              className="relative mx-auto hidden w-full max-w-[34rem] md:block"
            >
              <div aria-hidden="true" className="absolute inset-8 rounded-full bg-primary/10 blur-3xl" />
              <img
                src="/arkan-dashboard-mockup.jpeg"
                alt="واجهة أركان ويب على شاشة كمبيوتر وهاتف"
                width={1152}
                height={768}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="relative z-10 mx-auto block h-auto w-full rounded-3xl object-contain drop-shadow-[0_24px_40px_rgba(30,64,175,0.14)]"
              />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="bg-slate-50 py-12 sm:py-16 lg:py-20">
        <div className="container px-4 mx-auto">
          <div className="mx-auto mb-10 max-w-3xl text-center sm:mb-14">
            <h2 className="mb-3 text-2xl font-bold sm:mb-4 sm:text-3xl">لماذا تختار منصتنا؟</h2>
            <p className="text-base leading-7 text-muted-foreground sm:text-lg">نضمن لك تجربة فريدة ومتميزة من خلال مجموعة من المزايا الحصرية التي تلبي كافة احتياجاتك.</p>
          </div>
          
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4 lg:gap-7">
            {[
              { icon: MonitorSmartphone, title: "تصميم متجاوب", desc: "مواقع تعمل بكفاءة على جميع الشاشات والأجهزة المحمولة." },
              { icon: Code, title: "كود نظيف وآمن", desc: "استخدام أحدث التقنيات البرمجية لضمان أمان وسرعة الموقع." },
              { icon: Zap, title: "أداء فائق السرعة", desc: "تحسين سرعة التحميل لتقديم تجربة مستخدم ممتازة." },
              { icon: HeadphonesIcon, title: "دعم فني متواصل", desc: "فريق دعم متخصص للإجابة على استفساراتك وحل المشكلات." }
            ].map((feature, i) => (
              <motion.div 
                key={i}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.3, delay: prefersReducedMotion ? 0 : i * 0.05 }}
              >
                <Card className="h-full border-none shadow-sm">
                  <CardHeader>
                    <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4 text-primary">
                      <feature.icon className="w-6 h-6" />
                    </div>
                    <CardTitle className="text-xl">{feature.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-muted-foreground">{feature.desc}</p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Packages Section */}
      <section className="relative bg-white py-12 sm:py-16 lg:py-20">
        <div className="container px-4 mx-auto relative z-10">
          <div className="mx-auto mb-10 max-w-3xl text-center sm:mb-14">
            <h2 className="mb-3 text-2xl font-bold sm:mb-4 sm:text-3xl">باقات تناسب جميع الاحتياجات</h2>
            <p className="text-base leading-7 text-muted-foreground sm:text-lg">اختر الباقة المناسبة لطبيعة عملك وميزانيتك.</p>
          </div>

          {isLoadingPackages ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 lg:gap-7">
              {[1, 2, 3].map(i => (
                <Card key={i} className="animate-pulse motion-reduce:animate-none">
                  <CardHeader className="h-32 bg-muted rounded-t-xl" />
                  <CardContent className="space-y-4 pt-6">
                    <div className="h-4 bg-muted rounded w-3/4" />
                    <div className="h-4 bg-muted rounded w-full" />
                    <div className="h-4 bg-muted rounded w-5/6" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : activePackages.length === 0 ? (
            <Card className="mx-auto max-w-xl border-dashed bg-slate-50 text-center shadow-none hover:translate-y-0 hover:shadow-none">
              <CardContent className="px-6 py-10">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <MonitorSmartphone className="h-7 w-7" />
                </div>
                <CardTitle className="mb-2 text-xl">الباقات قريباً</CardTitle>
                <CardDescription className="text-base">
                  نعمل على تجهيز باقات خدماتنا. تواصل معنا لمعرفة المزيد.
                </CardDescription>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 lg:gap-7">
              {activePackages.map((pkg, i) => (
                <motion.div
                  key={pkg.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.3, delay: prefersReducedMotion ? 0 : i * 0.05 }}
                >
                  <Card className="relative flex h-full flex-col border-border">
                    <CardHeader className="border-b pb-6 text-center sm:pb-8">
                      <CardTitle className="mb-2 text-xl sm:text-2xl">{pkg.name}</CardTitle>
                      <CardDescription className="w-full text-sm leading-6 sm:text-base">
                        <ReadMoreText text={pkg.description ?? ""} className="text-muted-foreground" maxLength={90} lines={2} />
                      </CardDescription>
                      <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:mt-6">
                        <span className="text-2xl font-bold sm:text-3xl">{pkg.priceEgp} <span className="text-base font-normal text-muted-foreground sm:text-lg">جنيه 🇪🇬</span></span>
                        <span className="text-lg font-semibold text-muted-foreground sm:text-xl">{pkg.priceSar} <span className="text-sm font-normal sm:text-base">ريال 🇸🇦</span></span>
                      </div>
                    </CardHeader>
                    <CardContent className="flex-1 pt-5 sm:pt-7">
                      <PackageFeatures features={pkg.features ?? ""} />
                    </CardContent>
                    <CardFooter className="mt-auto border-t pt-5 sm:pt-6">
                      <Button asChild className="h-11 w-full rounded-xl text-sm font-bold sm:h-12 sm:text-base">
                        <Link href="/order">
                          اطلب الباقة
                        </Link>
                      </Button>
                    </CardFooter>
                  </Card>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Testimonials Snippet */}
      <section className="bg-slate-50 py-12 sm:py-16 lg:py-20">
        <div className="container px-4 mx-auto">
          <div className="mb-8 flex items-start justify-between gap-3 sm:mb-12 sm:items-end">
            <div>
              <h2 className="mb-2 text-2xl font-bold sm:mb-4 sm:text-3xl">ماذا يقول عملاؤنا؟</h2>
              <p className="text-sm leading-6 text-muted-foreground sm:text-lg">نفخر بثقة عملائنا في خدماتنا.</p>
            </div>
            <Button asChild variant="ghost" className="hidden gap-2 sm:flex">
              <Link href="/testimonials">
                عرض المزيد
              </Link>
            </Button>
          </div>

          {isLoadingTestimonials ? (
             <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
               {[1, 2, 3].map(i => (
                  <Card key={i} className="h-48 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
               ))}
             </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
               {activeTestimonials.slice(0, 3).map((testimonial, i) => (
                 <motion.div
                   key={testimonial.id}
                   initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                   whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                   viewport={{ once: true }}
                   transition={{ duration: prefersReducedMotion ? 0 : 0.3, delay: prefersReducedMotion ? 0 : i * 0.05 }}
                 >
                 <Card className="h-full border-none bg-white">
                  <CardContent className="p-4 sm:p-6">
                    <div className="mb-4 flex gap-1 text-[#F59F0A]">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={`w-5 h-5 ${i < (testimonial.rating ?? 0) ? 'fill-current' : 'text-muted'}`} />
                      ))}
                    </div>
                    <ReadMoreText
                      text={`"${testimonial.comment ?? ""}"`}
                      className="mb-6 text-base leading-7 text-foreground sm:text-lg sm:leading-relaxed"
                      maxLength={125}
                    />
                    <div className="flex items-center gap-3 mt-auto">
                      <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-xl shrink-0">
                        {(testimonial.clientName ?? "?").charAt(0)}
                      </div>
                      <div>
                        <h4 className="font-bold text-base">{testimonial.clientName ?? "Unknown client"}</h4>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                </motion.div>
              ))}
              {activeTestimonials.length === 0 && (
                <Card className="col-span-full border-dashed bg-white text-center shadow-none hover:translate-y-0 hover:shadow-none">
                  <CardContent className="py-8 text-muted-foreground">ستظهر آراء العملاء هنا قريباً.</CardContent>
                </Card>
              )}
            </div>
          )}
          
          <div className="mt-6 flex justify-center sm:hidden">
             <Button asChild variant="outline" className="h-11 w-full rounded-xl">
               <Link href="/testimonials">
                عرض المزيد
               </Link>
             </Button>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      {(settings?.phone1 || settings?.phone2 || settings?.email || settings?.whatsapp || settings?.address) && (
        <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 to-white py-14 sm:py-16 lg:py-20">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_at_top,rgba(36,99,235,0.12),transparent_70%)]" />
          <div className="container relative mx-auto px-4">
            <div className="mx-auto mb-8 max-w-2xl text-center sm:mb-12">
              <span className="mb-3 inline-flex rounded-full border border-primary/15 bg-white px-3 py-1 text-xs font-bold text-primary shadow-sm">
                نحن هنا لمساعدتك
              </span>
              <h2 className="mb-3 text-2xl font-extrabold sm:text-3xl">تواصل معنا</h2>
              <div aria-hidden="true" className="mx-auto mb-3 h-1 w-12 rounded-full bg-primary" />
              <p className="text-sm leading-6 text-muted-foreground sm:text-lg sm:leading-7">اختر الطريقة الأنسب لك، وفريقنا جاهز للرد على استفساراتك.</p>
            </div>

            <div className="mx-auto grid max-w-6xl grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {settings?.phone1 && (
                <motion.a
                  href={`tel:${settings.phone1}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.3 }}
                  className="group flex min-h-36 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 text-center shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg sm:min-h-40 sm:gap-4 sm:p-5"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-4 ring-primary/5 transition-colors group-hover:bg-primary group-hover:text-primary-foreground sm:h-12 sm:w-12">
                    <Phone className="h-5 w-5 sm:h-6 sm:w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1 text-xs font-medium text-muted-foreground">هاتف</p>
                    <p className="break-words text-sm font-bold text-foreground sm:text-base" dir="ltr">{settings.phone1}</p>
                    {settings.phone2 && <p className="mt-0.5 break-words text-xs font-semibold text-muted-foreground sm:text-sm" dir="ltr">{settings.phone2}</p>}
                  </div>
                </motion.a>
              )}

              {settings?.whatsapp && (
                <motion.a
                  href={`https://wa.me/${settings.whatsapp.replace(/[^0-9]/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.3, delay: prefersReducedMotion ? 0 : 0.05 }}
                  className="group flex min-h-36 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 text-center shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-[#25D366]/40 hover:shadow-lg sm:min-h-40 sm:gap-4 sm:p-5"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#25D366]/10 text-[#25D366] ring-4 ring-[#25D366]/5 transition-colors group-hover:bg-[#25D366]/15 sm:h-12 sm:w-12">
                    <FaWhatsapp aria-hidden="true" className="h-5 w-5 sm:h-6 sm:w-6" />
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-medium text-muted-foreground">واتساب</p>
                    <p className="break-words text-sm font-bold text-foreground sm:text-base" dir="ltr">{settings.whatsapp}</p>
                  </div>
                </motion.a>
              )}

              {settings?.email && (
                <motion.a
                  href={`mailto:${settings.email}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.3, delay: prefersReducedMotion ? 0 : 0.1 }}
                  className="group flex min-h-36 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 text-center shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg sm:min-h-40 sm:gap-4 sm:p-5"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-4 ring-primary/5 transition-colors group-hover:bg-primary group-hover:text-primary-foreground sm:h-12 sm:w-12">
                    <Mail className="h-5 w-5 sm:h-6 sm:w-6" />
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-medium text-muted-foreground">البريد الإلكتروني</p>
                    <p className="text-xs font-bold leading-4 text-foreground sm:text-sm" dir="ltr">
                      {settings.email.split(/([.@])/).map((part, index) => (
                        <span key={index}>
                          {part}
                          {(part === "." || part === "@") && <wbr />}
                        </span>
                      ))}
                    </p>
                  </div>
                </motion.a>
              )}

              {settings?.address && (
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.3, delay: prefersReducedMotion ? 0 : 0.15 }}
                  className="flex min-h-36 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 text-center shadow-sm sm:min-h-40 sm:gap-4 sm:p-5"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-4 ring-primary/5 sm:h-12 sm:w-12">
                    <MapPin className="h-5 w-5 sm:h-6 sm:w-6" />
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-medium text-muted-foreground">العنوان</p>
                    <p className="text-xs font-bold leading-relaxed text-foreground sm:text-sm">{settings.address}</p>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Social Links */}
            {(settings?.facebookUrl || settings?.instagramUrl || settings?.twitterUrl) && (
              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:mt-9 sm:flex-row sm:gap-4">
                <p className="text-sm font-semibold text-muted-foreground">تابعنا على منصات التواصل</p>
                <div className="flex items-center gap-2">
                  {settings.facebookUrl && (
                    <a href={settings.facebookUrl} target="_blank" rel="noopener noreferrer"
                      aria-label="فيسبوك"
                      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-[#1877f2] shadow-sm transition-all hover:-translate-y-1 hover:shadow-md">
                      <FaFacebookF aria-hidden="true" className="h-5 w-5" />
                    </a>
                  )}
                  {settings.instagramUrl && (
                    <a href={settings.instagramUrl} target="_blank" rel="noopener noreferrer"
                      aria-label="إنستغرام"
                      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-[#E1306C] shadow-sm transition-all hover:-translate-y-1 hover:shadow-md">
                      <FaInstagram aria-hidden="true" className="h-5 w-5" />
                    </a>
                  )}
                  {settings.twitterUrl && (
                    <a href={settings.twitterUrl} target="_blank" rel="noopener noreferrer"
                      aria-label="تويتر"
                      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-foreground shadow-sm transition-all hover:-translate-y-1 hover:shadow-md">
                      <FaTwitter aria-hidden="true" className="h-5 w-5" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* CTA Section */}
      <section className="relative overflow-hidden py-12 sm:py-16 lg:py-20">
        <div className="absolute inset-0 bg-primary" />
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10 mix-blend-overlay" />
        <div className="container relative z-10 mx-auto px-4 text-center">
          <h2 className="mb-4 text-2xl font-bold text-primary-foreground sm:mb-6 sm:text-3xl md:text-5xl">جاهز لإطلاق موقعك؟</h2>
          <p className="mx-auto mb-7 max-w-2xl text-base leading-7 text-primary-foreground/80 sm:mb-10 sm:text-xl sm:leading-8">
            انضم إلى المئات من أصحاب الأعمال الذين حققوا نجاحاً باهراً من خلال مواقعهم الإلكترونية الاحترافية.
          </p>
          <Button asChild size="lg" className="h-12 w-full rounded-xl border-[#F59F0A] bg-[#F59F0A] px-6 text-base font-bold text-slate-950 shadow-lg hover:border-[#e89100] hover:bg-[#e89100] sm:h-14 sm:w-auto sm:px-10">
            <Link href="/order">
              ابدأ الآن بطلب موقعك
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}

export default function Home() {
  return (
    <ErrorBoundary title="Home runtime error">
      <HomeContent />
    </ErrorBoundary>
  );
}
