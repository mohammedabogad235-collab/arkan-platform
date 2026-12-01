import { ReactNode, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/lib/auth";
import { Link, useLocation } from "wouter";
import { Download, MessageCircle, Menu, LayoutDashboard, User as UserIcon, LogOut, Phone, Mail, MapPin } from "lucide-react";
import { FaFacebookF, FaInstagram, FaTwitter, FaWhatsapp } from "react-icons/fa";
import { Button } from "@/components/ui/button";
import { useLogout, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useSettings } from "@/lib/use-settings";
import { apiFetch } from "@/lib/api-fetch";

const APP_DOWNLOAD_URL = "https://drive.google.com/drive/folders/1OrsQuXQyYC6ZFPxcvhPQ0p-Rh-TemxjO?usp=drive_link";

export function Layout({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [location, setLocation] = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [open, setOpen] = useState(false);
  
  const logout = useLogout();
  const queryClient = useQueryClient();
  const { data: settings } = useSettings();

  const role = user?.role;
  const isMainAdmin = role === "admin";
  const isSubadmin = role === "subadmin";
  const isAdminLike = isMainAdmin || isSubadmin;
  const isClient = role === "client" || role === "user";
  const isAdminPage = location.startsWith("/admin");

  const [unreadChatCount, setUnreadChatCount] = useState(0);
  
  useEffect(() => {
    if (isClient && isAuthenticated) {
      const fetchUnread = async () => {
        try {
          const res = await apiFetch("/api/messages/unread-count");
          if (res.ok) {
            const data = await res.json();
            setUnreadChatCount(data.unreadCount || 0);
          }
        } catch {}
      };
      fetchUnread();
      const interval = setInterval(fetchUnread, 5000);
      return () => clearInterval(interval);
    }
    return undefined;
  }, [isClient, isAuthenticated]);

  const showFloatingChatBubble = isAuthenticated && isClient && !isAdminPage && location !== "/chat";

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    setOpen(false); 
    setMobileMenuOpen(false);
  }, [location]);

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        queryClient.setQueryData(getGetMeQueryKey(), null);
        setLocation("/");
      },
    });
  };

  if (isAdminLike && isAdminPage) {
    return (
      <div className="min-h-screen flex flex-col bg-muted/30" dir="rtl">
        <header className="sticky top-0 z-50 w-full border-b bg-[#0f172a] shadow-sm">
          <div className="container mx-auto px-4 h-14 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-primary-foreground shadow shadow-primary/30">
                <LayoutDashboard className="w-4 h-4" />
              </div>
              <div className="flex flex-col leading-tight">
                <span className="font-extrabold text-base text-white tracking-wide">أركان</span>
                <span className="text-[10px] text-white/40 font-medium">لوحة تحكم الإدارة</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {isMainAdmin && (
                <Button asChild variant="outline" size="sm" className="border-white/20 bg-transparent text-white/70 hover:bg-white/10 hover:text-white">
                  <Link href="/">موقع العملاء</Link>
                </Button>
              )}
              <div className="flex items-center gap-2 text-sm text-white/50 border border-white/10 rounded-full px-3 py-1">
                <UserIcon className="w-3.5 h-3.5" />
                <span>{user?.fullName}</span>
              </div>
              <Button variant="ghost" size="icon" onClick={handleLogout} title="تسجيل الخروج" className="text-white/50 hover:text-white hover:bg-white/10">
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </header>

        <main className="flex-1 flex flex-col">
          {children}
        </main>
      </div>
    );
  }

  const NavLinks = () => (
    <>
      {isAuthenticated && isClient ? (
        <>
          <Link href="/account" className="text-sm font-medium text-foreground hover:text-primary transition-colors">مساحة العميل</Link>
          <Link href="/my-orders" className="text-sm font-medium text-foreground hover:text-primary transition-colors">طلباتي</Link>
          <Link href="/chat" className="text-sm font-medium text-foreground hover:text-primary transition-colors">الدعم الفني</Link>
        </>
      ) : (
        <>
          <Link href="/" className="text-sm font-medium text-foreground hover:text-primary transition-colors">الرئيسية</Link>
          <Link href="/testimonials" className="text-sm font-medium text-foreground hover:text-primary transition-colors">آراء العملاء</Link>
        </>
      )}
      {isAdminLike && (
        <Link href="/admin" className="text-sm font-medium text-primary hover:text-primary/80 transition-colors">لوحة التحكم</Link>
      )}
    </>
  );

  const hasSocial = settings && (settings.facebookUrl || settings.instagramUrl || settings.twitterUrl);

  return (
    <div className="min-h-screen flex flex-col bg-background" dir="rtl">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-primary-foreground font-bold text-base">A</div>
              <span className="font-bold text-lg hidden sm:inline-block">Arkan</span>
            </Link>
            
            <nav className="hidden lg:flex items-center gap-6 ms-6">
              <NavLinks />
            </nav>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-4 lg:flex">
              <Link href="/certificate/verify" className="text-sm font-medium text-foreground transition-colors hover:text-primary">
                التحقق من الشهادات
              </Link>
              <a href={APP_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary">
                <Download aria-hidden="true" className="h-4 w-4" />
                تحميل التطبيق
              </a>
            </div>
            {isAuthenticated ? (
              <div className="flex items-center gap-4">
                {isClient && (
                  <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
                    <Link href="/order">طلب موقع جديد</Link>
                  </Button>
                )}
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <UserIcon className="w-4 h-4" />
                  <span className="hidden sm:inline-block">{user?.fullName}</span>
                </div>
                <Button variant="ghost" size="icon" onClick={handleLogout} title="تسجيل الخروج">
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Button asChild variant="ghost" size="sm">
                  <Link href="/login">تسجيل الدخول</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/register">حساب جديد</Link>
                </Button>
              </div>
            )}

            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild className="lg:hidden">
                <Button variant="ghost" size="icon">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="flex flex-col gap-6 pt-12">
                <SheetTitle className="sr-only">قائمة التنقل</SheetTitle>
                <SheetDescription className="sr-only">روابط الموقع والإجراءات المتاحة.</SheetDescription>
                <NavLinks />
                <Link href="/certificate/verify" onClick={() => setOpen(false)} className="text-sm font-medium text-foreground hover:text-primary">
                  التحقق من الشهادات
                </Link>
                <a href={APP_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
                  <Download aria-hidden="true" className="h-4 w-4" />
                  تحميل التطبيق
                </a>
                {isAuthenticated && isClient && (
                  <Button asChild variant="outline" className="w-full">
                    <Link href="/order" onClick={() => setOpen(false)}>طلب موقع جديد</Link>
                  </Button>
                )}
                {!isAuthenticated && (
                  <div className="mt-auto flex flex-col gap-2 border-t pt-5">
                    <Button asChild variant="ghost" className="w-full">
                      <Link href="/login" onClick={() => setOpen(false)}>تسجيل الدخول</Link>
                    </Button>
                    <Button asChild className="w-full">
                      <Link href="/register" onClick={() => setOpen(false)}>حساب جديد</Link>
                    </Button>
                  </div>
                )}
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col min-h-0">
        {children}
      </main>

      {showFloatingChatBubble && (
        createPortal(
          <Link
            href="/chat"
            aria-label="المحادثة والدعم"
            className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom))] right-[calc(1.5rem+env(safe-area-inset-right))] z-[999] flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-xl transition-all duration-200 hover:scale-105 hover:shadow-primary/50 max-sm:bottom-[calc(1rem+env(safe-area-inset-bottom))] max-sm:right-[calc(1rem+env(safe-area-inset-right))]"
          >
            <MessageCircle className="h-6 w-6" />
            {unreadChatCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-red-500 text-[11px] font-bold text-white shadow-sm animate-pulse">
                {unreadChatCount}
              </span>
            )}
          </Link>,
          document.body,
        )
      )}

      <footer className="mt-auto border-t bg-white">
        <div className="container mx-auto px-4 py-12 sm:py-14">
          <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:gap-10 lg:grid-cols-3">
            <section aria-labelledby="footer-about-title" className="col-span-2 min-w-0 lg:col-span-1">
              <div className="mb-4 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground">A</div>
                <h2 id="footer-about-title" className="text-lg font-bold text-foreground">أركان ويب</h2>
              </div>
              <p className="max-w-sm text-sm leading-7 text-muted-foreground">
                نصمم ونطور مواقع إلكترونية تساعد أصحاب الأعمال على تقديم خدماتهم والوصول إلى عملائهم بسهولة.
              </p>
            </section>

            <nav aria-label="روابط سريعة" className="min-w-0">
              <h2 className="mb-4 text-base font-bold text-foreground">روابط سريعة</h2>
              <div className="grid gap-3 text-sm">
                <Link href="/" className="text-muted-foreground transition-colors hover:text-primary">الرئيسية</Link>
                <Link href="/testimonials" className="text-muted-foreground transition-colors hover:text-primary">آراء العملاء</Link>
                <Link href="/certificate/verify" className="text-muted-foreground transition-colors hover:text-primary">التحقق من الشهادات</Link>
                <a href={APP_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-primary">
                  <Download aria-hidden="true" className="h-4 w-4" />
                  تحميل التطبيق
                </a>
                <Link href="/terms" className="text-muted-foreground transition-colors hover:text-primary">الشروط والأحكام</Link>
                <Link href="/privacy" className="text-muted-foreground transition-colors hover:text-primary">سياسة الخصوصية</Link>
              </div>
            </nav>

            <section aria-labelledby="footer-contact-title" className="min-w-0">
              <h2 id="footer-contact-title" className="mb-4 text-base font-bold text-foreground">تواصل معنا</h2>
              <div className="grid gap-3 text-sm">
                {settings?.phone1 && (
                  <a href={`tel:${settings.phone1}`} className="inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-primary">
                    <Phone aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span dir="ltr">{settings.phone1}</span>
                  </a>
                )}
                {settings?.phone2 && (
                  <a href={`tel:${settings.phone2}`} className="inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-primary">
                    <Phone aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span dir="ltr">{settings.phone2}</span>
                  </a>
                )}
                {settings?.email && (
                  <a href={`mailto:${settings.email}`} className="inline-flex items-center gap-2 break-all text-muted-foreground transition-colors hover:text-primary">
                    <Mail aria-hidden="true" className="h-4 w-4 shrink-0" />
                    {settings.email}
                  </a>
                )}
                {settings?.whatsapp && (
                  <a href={`https://wa.me/${settings.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-primary">
                    <FaWhatsapp aria-hidden="true" className="h-4 w-4 shrink-0 text-[#25D366]" />
                    <span dir="ltr">{settings.whatsapp}</span>
                  </a>
                )}
                {settings?.address && (
                  <p className="inline-flex items-start gap-2 leading-6 text-muted-foreground">
                    <MapPin aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-primary" />
                    {settings.address}
                  </p>
                )}
              </div>
              {hasSocial && (
                <div className="mt-5 flex items-center gap-3">
                  {settings.facebookUrl && (
                    <a href={settings.facebookUrl} target="_blank" rel="noopener noreferrer" aria-label="فيسبوك" className="flex h-10 w-10 items-center justify-center rounded-xl border bg-white text-[#1877F2] transition-all hover:-translate-y-1 hover:bg-[#1877F2]/5 hover:shadow-sm">
                      <FaFacebookF aria-hidden="true" className="h-5 w-5" />
                    </a>
                  )}
                  {settings.instagramUrl && (
                    <a href={settings.instagramUrl} target="_blank" rel="noopener noreferrer" aria-label="إنستغرام" className="flex h-10 w-10 items-center justify-center rounded-xl border bg-white text-[#E1306C] transition-all hover:-translate-y-1 hover:bg-[#E1306C]/5 hover:shadow-sm">
                      <FaInstagram aria-hidden="true" className="h-5 w-5" />
                    </a>
                  )}
                  {settings.twitterUrl && (
                    <a href={settings.twitterUrl} target="_blank" rel="noopener noreferrer" aria-label="تويتر" className="flex h-10 w-10 items-center justify-center rounded-xl border bg-white text-foreground transition-all hover:-translate-y-1 hover:bg-foreground/5 hover:shadow-sm">
                      <FaTwitter aria-hidden="true" className="h-5 w-5" />
                    </a>
                  )}
                </div>
              )}
            </section>
          </div>

          <div className="mt-10 flex flex-col gap-3 border-t pt-5 text-center text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:text-right">
            <p>أركان ويب &copy; {new Date().getFullYear()} - جميع الحقوق محفوظة</p>
            <div className="flex justify-center gap-4">
              <Link href="/terms" className="transition-colors hover:text-primary">الشروط والأحكام</Link>
              <Link href="/privacy" className="transition-colors hover:text-primary">الخصوصية</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default Layout;