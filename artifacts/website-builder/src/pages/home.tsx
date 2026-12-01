import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useListPackages, useListTestimonials } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Star, MonitorSmartphone, Code, Zap, HeadphonesIcon, Phone, Mail, MapPin } from "lucide-react";
import { FaFacebookF, FaInstagram, FaTwitter, FaWhatsapp } from "react-icons/fa";
import { motion, useReducedMotion } from "framer-motion";
import { ErrorBoundary } from "@/components/error-boundary";
import { useSettings } from "@/lib/use-settings";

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

      <section className="relative overflow-hidden bg-white py-14 sm:py-16 lg:py-20">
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
              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl md:text-5xl lg:text-6xl">
                ابنِ موقعك الإلكتروني
                <span className="mt-2 block text-primary">باحترافية وسهولة</span>
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-muted-foreground lg:mx-0">
                نصمم ونطور مواقع إلكترونية عصرية ومتوافقة مع جميع الأجهزة لتعزيز حضورك الرقمي ومساعدة أعمالك على النمو.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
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
      <section className="bg-slate-50 py-20">
        <div className="container px-4 mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-3xl font-bold mb-4">لماذا تختار منصتنا؟</h2>
            <p className="text-muted-foreground text-lg">نضمن لك تجربة فريدة ومتميزة من خلال مجموعة من المزايا الحصرية التي تلبي كافة احتياجاتك.</p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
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
      <section className="relative bg-white py-20">
        <div className="container px-4 mx-auto relative z-10">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-3xl font-bold mb-4">باقات تناسب جميع الاحتياجات</h2>
            <p className="text-muted-foreground text-lg">اختر الباقة المناسبة لطبيعة عملك وميزانيتك.</p>
          </div>

          {isLoadingPackages ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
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
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {activePackages.map((pkg, i) => (
                <motion.div
                  key={pkg.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.3, delay: prefersReducedMotion ? 0 : i * 0.05 }}
                >
                  <Card className="relative flex h-full flex-col border-border">
                    <CardHeader className="text-center pb-8 border-b">
                      <CardTitle className="text-2xl mb-2">{pkg.name}</CardTitle>
                      <CardDescription className="text-base h-12">{pkg.description}</CardDescription>
                      <div className="mt-6 flex flex-col items-center justify-center gap-2">
                        <span className="text-3xl font-bold">{pkg.priceEgp} <span className="text-lg text-muted-foreground font-normal">جنيه 🇪🇬</span></span>
                        <span className="text-xl font-semibold text-muted-foreground">{pkg.priceSar} <span className="text-base font-normal">ريال 🇸🇦</span></span>
                      </div>
                    </CardHeader>
                    <CardContent className="flex-1 pt-8">
                      <ul className="space-y-4">
                        {(pkg.features ?? "").split("\n").filter(Boolean).map((feature, idx) => (
                          <li key={idx} className="flex items-start gap-3">
                            <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
                            <span className="text-muted-foreground">{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                    <CardFooter className="pt-6 border-t mt-auto">
                      <Button asChild className="h-12 w-full text-base">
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
      <section className="bg-slate-50 py-20">
        <div className="container px-4 mx-auto">
          <div className="flex justify-between items-end mb-12">
            <div>
              <h2 className="text-3xl font-bold mb-4">ماذا يقول عملاؤنا؟</h2>
              <p className="text-muted-foreground text-lg">نفخر بثقة عملائنا في خدماتنا.</p>
            </div>
            <Button asChild variant="ghost" className="hidden gap-2 sm:flex">
              <Link href="/testimonials">
                عرض المزيد
              </Link>
            </Button>
          </div>

          {isLoadingTestimonials ? (
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
               {[1, 2, 3].map(i => (
                  <Card key={i} className="h-48 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
               ))}
             </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
               {activeTestimonials.slice(0, 3).map((testimonial, i) => (
                 <motion.div
                   key={testimonial.id}
                   initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                   whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                   viewport={{ once: true }}
                   transition={{ duration: prefersReducedMotion ? 0 : 0.3, delay: prefersReducedMotion ? 0 : i * 0.05 }}
                 >
                 <Card className="h-full border-none bg-white">
                  <CardContent className="p-6">
                    <div className="mb-4 flex gap-1 text-[#F59F0A]">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={`w-5 h-5 ${i < (testimonial.rating ?? 0) ? 'fill-current' : 'text-muted'}`} />
                      ))}
                    </div>
                    <p className="text-foreground text-lg mb-6 leading-relaxed line-clamp-3">"{testimonial.comment ?? ""}"</p>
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
          
          <div className="mt-8 flex justify-center sm:hidden">
             <Button asChild variant="outline" className="w-full">
               <Link href="/testimonials">
                عرض المزيد
               </Link>
             </Button>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      {(settings?.phone1 || settings?.phone2 || settings?.email || settings?.whatsapp || settings?.address) && (
        <section className="bg-white py-20">
          <div className="container px-4 mx-auto">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-3xl font-bold mb-4">تواصل معنا</h2>
              <p className="text-muted-foreground text-lg">نحن هنا للإجابة على استفساراتك في أي وقت.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-5xl mx-auto">
              {settings?.phone1 && (
                <motion.a
                  href={`tel:${settings.phone1}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.3 }}
                  className="flex flex-col items-center gap-3 p-6 bg-background rounded-2xl border shadow-sm hover:shadow-md transition-shadow text-center group"
                >
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <Phone className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">هاتف</p>
                    <p className="font-semibold" dir="ltr">{settings.phone1}</p>
                    {settings.phone2 && <p className="font-semibold text-sm text-muted-foreground mt-0.5" dir="ltr">{settings.phone2}</p>}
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
                  className="flex flex-col items-center gap-3 rounded-2xl border bg-white p-6 text-center shadow-sm transition-shadow hover:shadow-md group"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#25D366]/10 text-[#25D366] transition-colors group-hover:bg-[#25D366]/15">
                    <FaWhatsapp aria-hidden="true" className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">واتساب</p>
                    <p className="font-semibold" dir="ltr">{settings.whatsapp}</p>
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
                  className="flex flex-col items-center gap-3 p-6 bg-background rounded-2xl border shadow-sm hover:shadow-md transition-shadow text-center group"
                >
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <Mail className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">البريد الإلكتروني</p>
                    <p className="font-semibold text-sm break-all">{settings.email}</p>
                  </div>
                </motion.a>
              )}

              {settings?.address && (
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.3, delay: prefersReducedMotion ? 0 : 0.15 }}
                  className="flex flex-col items-center gap-3 p-6 bg-background rounded-2xl border shadow-sm text-center"
                >
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                    <MapPin className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">العنوان</p>
                    <p className="font-semibold text-sm leading-relaxed">{settings.address}</p>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Social Links */}
            {(settings?.facebookUrl || settings?.instagramUrl || settings?.twitterUrl) && (
              <div className="flex justify-center gap-4 mt-10">
                {settings.facebookUrl && (
                  <a href={settings.facebookUrl} target="_blank" rel="noopener noreferrer"
                    aria-label="فيسبوك"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border bg-white text-[#1877f2] shadow-sm transition-all hover:-translate-y-1 hover:shadow-md">
                    <FaFacebookF aria-hidden="true" className="h-5 w-5" />
                  </a>
                )}
                {settings.instagramUrl && (
                  <a href={settings.instagramUrl} target="_blank" rel="noopener noreferrer"
                    aria-label="إنستغرام"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border bg-white text-[#E1306C] shadow-sm transition-all hover:-translate-y-1 hover:shadow-md">
                    <FaInstagram aria-hidden="true" className="h-5 w-5" />
                  </a>
                )}
                {settings.twitterUrl && (
                  <a href={settings.twitterUrl} target="_blank" rel="noopener noreferrer"
                    aria-label="تويتر"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border bg-white text-foreground shadow-sm transition-all hover:-translate-y-1 hover:shadow-md">
                    <FaTwitter aria-hidden="true" className="h-5 w-5" />
                  </a>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* CTA Section */}
      <section className="relative overflow-hidden py-20">
        <div className="absolute inset-0 bg-primary" />
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10 mix-blend-overlay" />
        <div className="container px-4 mx-auto relative z-10 text-center">
          <h2 className="text-3xl md:text-5xl font-bold text-primary-foreground mb-6">جاهز لإطلاق موقعك؟</h2>
          <p className="text-primary-foreground/80 text-xl mb-10 max-w-2xl mx-auto">
            انضم إلى المئات من أصحاب الأعمال الذين حققوا نجاحاً باهراً من خلال مواقعهم الإلكترونية الاحترافية.
          </p>
          <Button asChild size="lg" className="h-14 rounded-xl border-[#F59F0A] bg-[#F59F0A] px-10 text-base font-bold text-slate-950 shadow-lg hover:border-[#e89100] hover:bg-[#e89100]">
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
