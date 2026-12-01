import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ErrorBoundary } from "@/components/error-boundary";
import { AuthProvider, ProtectedRoute, useAuth } from "@/lib/auth";
import { Layout } from "@/components/layout";
import { usePushNotifications } from "@/hooks/use-push-notifications";
import { apiFetchJson } from "@/lib/api-fetch";
import { lazy, Suspense, useCallback, useEffect, type ComponentType } from "react";
import { SystemGuard } from "@/components/system-guard";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

function isDynamicImportError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return /Failed to fetch dynamically imported module|Loading chunk|ChunkLoadError/i.test(error.message);
}

const lazyPage = <T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
) => lazy(async () => {
  try {
    const page = await loader();
    sessionStorage.removeItem("arkan-chunk-reload");
    return page;
  } catch (error) {
    if (isDynamicImportError(error)) {
      const reloadKey = "arkan-chunk-reload";
      if (sessionStorage.getItem(reloadKey) !== "1") {
        sessionStorage.setItem(reloadKey, "1");
        window.location.reload();
      } else {
        sessionStorage.removeItem(reloadKey);
      }
    }
    throw error;
  }
});

const Home = lazyPage(() => import("@/pages/home"));
const Login = lazyPage(() => import("@/pages/login"));
const Register = lazyPage(() => import("@/pages/register"));
const VerifyEmail = lazyPage(() => import("@/pages/verify-email"));
const Order = lazyPage(() => import("@/pages/order"));
const Account = lazyPage(() => import("@/pages/account"));
const MyOrders = lazyPage(() => import("@/pages/my-orders"));
const Testimonials = lazyPage(() => import("@/pages/testimonials"));
const Admin = lazyPage(() => import("@/pages/admin"));
const AdminLogin = lazyPage(() => import("@/pages/admin-login"));
const Terms = lazyPage(() => import("@/pages/terms"));
const Privacy = lazyPage(() => import("@/pages/privacy"));
const ForgotPassword = lazyPage(() => import("@/pages/forgot-password"));
const Chat = lazyPage(() => import("@/pages/chat"));
const AdminSystemStatus = lazyPage(() => import("@/pages/admin-system-status"));
const CertificateVerify = lazyPage(() => import("@/pages/certificate-verify"));
const NotFound = lazyPage(() => import("@/pages/not-found"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

const ADMIN_STANDALONE_PATHS = ["/admin/login"];
const SEO_SITE_ORIGIN = "https://arkan-platform.onrender.com";
const PAGE_SEO: Record<string, { title: string; description: string; indexable: boolean }> = {
  "/": {
    title: "أركان ويب | تصميم وتطوير مواقع إلكترونية احترافية",
    description:
      "أركان ويب لتصميم وتطوير مواقع إلكترونية احترافية ومتوافقة مع الجوال، من المواقع التعريفية إلى المتاجر الإلكترونية. ابدأ مشروعك معنا.",
    indexable: true,
  },
  "/login": {
    title: "تسجيل الدخول | أركان ويب",
    description: "سجّل الدخول إلى حسابك في منصة أركان ويب.",
    indexable: false,
  },
  "/forgot-password": {
    title: "استعادة كلمة المرور | أركان ويب",
    description: "استعد الوصول إلى حسابك في منصة أركان ويب.",
    indexable: false,
  },
  "/register": {
    title: "إنشاء حساب جديد | أركان ويب",
    description: "أنشئ حسابك وابدأ طلب خدمات تصميم المواقع من أركان ويب.",
    indexable: false,
  },
  "/verify-email": {
    title: "تأكيد البريد الإلكتروني | أركان ويب",
    description: "أكمل تأكيد بريدك الإلكتروني لحساب أركان ويب.",
    indexable: false,
  },
  "/testimonials": {
    title: "آراء العملاء وتجاربهم | أركان ويب",
    description:
      "تعرّف على تجارب عملاء أركان ويب وآرائهم في خدمات تصميم وتطوير المواقع الإلكترونية.",
    indexable: true,
  },
  "/privacy": {
    title: "سياسة الخصوصية | أركان ويب",
    description: "اطّلع على سياسة الخصوصية وكيفية تعامل أركان ويب مع بياناتك.",
    indexable: true,
  },
  "/terms": {
    title: "الشروط والأحكام | أركان ويب",
    description: "الشروط والأحكام المنظمة لاستخدام منصة وخدمات أركان ويب.",
    indexable: true,
  },
  "/certificate/verify": {
    title: "التحقق من الشهادات | أركان ويب",
    description: "تحقق من صحة الشهادات الصادرة عن أركان ويب باستخدام رقم الشهادة أو رمز QR.",
    indexable: true,
  },
  "/admin/login": {
    title: "دخول الإدارة | أركان ويب",
    description: "تسجيل دخول مسؤولي منصة أركان ويب.",
    indexable: false,
  },
  "/admin/system-status": {
    title: "حالة النظام | أركان ويب",
    description: "حالة خدمات ونظام منصة أركان ويب.",
    indexable: false,
  },
  "/order": {
    title: "طلب تصميم موقع | أركان ويب",
    description: "ابدأ طلب تصميم وتطوير موقعك الإلكتروني مع أركان ويب.",
    indexable: false,
  },
  "/account": {
    title: "حسابي | أركان ويب",
    description: "إدارة حسابك وملخص طلباتك في أركان ويب.",
    indexable: false,
  },
  "/my-orders": {
    title: "طلباتي | أركان ويب",
    description: "تابع طلبات تصميم المواقع الخاصة بك في أركان ويب.",
    indexable: false,
  },
  "/chat": {
    title: "المحادثة مع الدعم | أركان ويب",
    description: "تواصل مع فريق دعم أركان ويب.",
    indexable: false,
  },
  "/admin": {
    title: "لوحة التحكم | أركان ويب",
    description: "لوحة إدارة منصة أركان ويب.",
    indexable: false,
  },
};
const NOT_FOUND_SEO = {
  title: "الصفحة غير موجودة | أركان ويب",
  description: "عذراً، الصفحة التي تبحث عنها غير موجودة أو تم نقلها.",
  indexable: false,
};

function setMetaContent(selector: string, attribute: "name" | "property", key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = content;
}

function PushNotificationsBridge() {
  const { isAuthenticated } = useAuth();

  const registerToken = useCallback(
    async (token: string) => {
      // لا نرسل أي شيء للباك إند قبل تسجيل الدخول
      if (!isAuthenticated) return;

      try {
        await apiFetchJson("/api/profile/fcm-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
      } catch (err) {
        // لا نكسر الواجهة لو فشل التسجيل لأي سبب
        // eslint-disable-next-line no-console
        console.error("[Push] failed to save token:", err);
      }
    },
    [isAuthenticated],
  );

  usePushNotifications(registerToken);
  return null;
}

function HomeOrAccount() {
  const { user, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  const destination =
    user?.role === "admin" || user?.role === "subadmin"
      ? "/admin"
      : user?.role === "client" || user?.role === "user"
        ? "/account"
        : null;

  useEffect(() => {
    if (!isLoading && destination) setLocation(destination);
  }, [destination, isLoading, setLocation]);

  if (isLoading || destination) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center" role="status">
        <span className="rounded-full border border-blue-100 bg-white px-5 py-3 text-sm font-semibold text-slate-600 shadow-sm">
          جاري فتح مساحة حسابك...
        </span>
      </div>
    );
  }

  return <Home />;
}

function Router() {
  const [location] = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const path = location.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/";
  const seo = PAGE_SEO[path] ?? NOT_FOUND_SEO;

  useEffect(() => {
    const title = seo.title;
    const description = seo.description;
    const canonicalUrl = `${SEO_SITE_ORIGIN}${path === "/" ? "/" : path}`;
    const robots = seo.indexable ? "index,follow,max-image-preview:large" : "noindex,follow";

    document.title = title;
    setMetaContent('meta[name="description"]', "name", "description", description);
    setMetaContent('meta[name="robots"]', "name", "robots", robots);
    setMetaContent('meta[property="og:title"]', "property", "og:title", title);
    setMetaContent('meta[property="og:description"]', "property", "og:description", description);
    setMetaContent('meta[property="og:url"]', "property", "og:url", canonicalUrl);
    setMetaContent('meta[property="og:image"]', "property", "og:image", `${SEO_SITE_ORIGIN}/opengraph.jpg`);
    setMetaContent('meta[name="twitter:title"]', "name", "twitter:title", title);
    setMetaContent('meta[name="twitter:description"]', "name", "twitter:description", description);
    setMetaContent('meta[name="twitter:image"]', "name", "twitter:image", `${SEO_SITE_ORIGIN}/opengraph.jpg`);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;
  }, [path, seo]);

  const isStandalone = ADMIN_STANDALONE_PATHS.some((p) => location === p || location.startsWith(p + "?"));

  const routes = (
    <Switch>
      <Route path="/" component={HomeOrAccount} />
      <Route path="/login" component={Login} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/register" component={Register} />
      <Route path="/verify-email" component={VerifyEmail} />
      <Route path="/testimonials" component={Testimonials} />
      <Route path="/terms" component={Terms} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/admin/login" component={AdminLogin} />
      <Route path="/admin/system-status">
        <ProtectedRoute adminOnly>
          <AdminSystemStatus />
        </ProtectedRoute>
      </Route>

      <Route path="/order">
        <ProtectedRoute>
          <Order />
        </ProtectedRoute>
      </Route>

      <Route path="/account">
        <ProtectedRoute clientOnly>
          <Account />
        </ProtectedRoute>
      </Route>

      <Route path="/my-orders">
        <ProtectedRoute>
          <MyOrders />
        </ProtectedRoute>
      </Route>

      <Route path="/chat">
        <ProtectedRoute>
          <Chat />
        </ProtectedRoute>
      </Route>

      <Route path="/certificate/verify" component={CertificateVerify} />

      <Route path="/admin">
        <ProtectedRoute adminOnly>
          <Admin />
        </ProtectedRoute>
      </Route>

      <Route component={NotFound} />
    </Switch>
  );

  const page = isStandalone ? routes : <Layout>{routes}</Layout>;

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location}
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12, filter: "blur(4px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8, filter: "blur(3px)" }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="min-w-0 flex-1"
      >
        <Suspense fallback={<div className="min-h-[60vh] animate-pulse bg-muted/30" aria-label="جاري تحميل الصفحة" />}>
          {page}
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <PushNotificationsBridge />
        <TooltipProvider>
          <WouterRouter>
            <ErrorBoundary title="Router runtime error">
              <SystemGuard>
                <Router />
              </SystemGuard>
            </ErrorBoundary>
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
