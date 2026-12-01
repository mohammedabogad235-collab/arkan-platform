import { useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useLocation } from "wouter";
import { motion, useReducedMotion } from "framer-motion";
import { ShieldAlert, Smartphone, Globe, DownloadCloud, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCountdown, type CountdownParts } from "@/hooks/use-countdown";
import { useSystemStatus } from "@/lib/use-system-status";

const DEFAULT_PUBLIC_WEBSITE_URL = "https://arkan-platform.onrender.com";

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function CountdownBoxes({ countdown }: { countdown: CountdownParts | null }) {
  if (!countdown) return null;

  return (
    <div className="mt-7 grid w-full grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
      {[
        { label: "أيام", value: countdown.days },
        { label: "ساعات", value: countdown.hours },
        { label: "دقائق", value: countdown.minutes },
        { label: "ثواني", value: countdown.seconds },
      ].map((item) => (
        <div
          key={item.label}
          className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-4 text-center"
        >
          <div className="text-3xl font-extrabold tracking-tight text-blue-700 sm:text-4xl">
            {pad2(item.value)}
          </div>
          <div className="mt-1 text-xs font-semibold text-slate-600 sm:text-sm">{item.label}</div>
        </div>
      ))}
    </div>
  );
}

function normalizeVersion(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (!v) return null;
  return v;
}

function compareVersions(aRaw: string, bRaw: string): number {
  // returns: -1 if a<b, 0 if a==b, 1 if a>b
  const aParts = aRaw.split(".").map((p) => Number((p.match(/\d+/)?.[0] ?? "0")));
  const bParts = bRaw.split(".").map((p) => Number((p.match(/\d+/)?.[0] ?? "0")));
  const max = Math.max(aParts.length, bParts.length);
  for (let i = 0; i < max; i += 1) {
    const ai = aParts[i] ?? 0;
    const bi = bParts[i] ?? 0;
    if (ai > bi) return 1;
    if (ai < bi) return -1;
  }
  return 0;
}

export function SystemGuard({ children }: PropsWithChildren) {
  const [location] = useLocation();
  const { data: status } = useSystemStatus();
  const prefersReducedMotion = useReducedMotion();
  const platform = Capacitor.getPlatform();
  const isWeb = platform === "web";
  const [currentAppVersion, setCurrentAppVersion] = useState<string | null>(null);
  const lastCountdownMsRef = useRef<number | null>(null);
  const reloadedRef = useRef(false);

  const requiredAppVersion = useMemo(() => {
    const v = normalizeVersion(status?.requiredAppVersion);
    return v ?? "0.0.0";
  }, [status?.requiredAppVersion]);

  useEffect(() => {
    if (isWeb) return;

    let cancelled = false;
    (async () => {
      try {
        const info = await CapacitorApp.getInfo();
        const v = normalizeVersion(info?.version);
        if (!cancelled) setCurrentAppVersion(v);
      } catch {
        if (!cancelled) setCurrentAppVersion(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isWeb]);

  const webBlocked = isWeb && !!status?.webMaintenanceMode;
  const appBlocked = !isWeb && !!status?.appMaintenanceMode;
  const forceUpdateBlocked = useMemo(() => {
    if (isWeb) return false;
    if (!status?.appUpdateRequired) return false;

    // if required version is not set properly, treat as no-block (0.0.0)
    const required = requiredAppVersion;
    if (!required || required === "0.0.0") return false;

    // حسب المطلوب: لا نحجب إلا إذا كانت نسخة الجهاز أقل من النسخة المطلوبة
    // إذا لم نتمكن من قراءة نسخة الجهاز، لا نُظهر الحجب لتجنب تعليق المستخدمين للأبد.
    if (!currentAppVersion) return false;

    return compareVersions(currentAppVersion, required) < 0;
  }, [currentAppVersion, isWeb, requiredAppVersion, status?.appUpdateRequired]);

  const blocked = webBlocked || appBlocked || forceUpdateBlocked;
  const endTimeIso = webBlocked ? status?.webMaintenanceEndTime : status?.appMaintenanceEndTime;
  const countdown = useCountdown(endTimeIso);

  // ✅ Auto-refresh when countdown hits 00:00:00 (so the app can re-check the latest status)
  useEffect(() => {
    if (!blocked) {
      lastCountdownMsRef.current = null;
      reloadedRef.current = false;
      return;
    }

    const ms = countdown?.totalMs;
    if (typeof ms !== "number") return;

    const prev = lastCountdownMsRef.current;
    lastCountdownMsRef.current = ms;

    if (reloadedRef.current) return;
    // useCountdown() يَعمل clamping للزمن إلى >= 0، لذلك "وصوله للصفر" يعني ms === 0
    if (typeof prev === "number" && prev > 0 && ms === 0) {
      reloadedRef.current = true;
      window.location.reload();
    }
  }, [blocked, countdown?.totalMs]);

  // ✅ Kill Switch Bypass: لوحة التحكم يجب ألا تُحجب أبداً
  if (location.startsWith("/admin")) return <>{children}</>;

  if (!status) return <>{children}</>;

  if (!blocked) return <>{children}</>;
  const canShowDownload = !forceUpdateBlocked || !countdown || countdown.isExpired;

  const title = webBlocked
    ? "صيانة مؤقتة"
    : forceUpdateBlocked
      ? "تحديث إجباري"
      : "التطبيق تحت الصيانة";

  const message = webBlocked
    ? status.webMaintenanceMessage || "نقوم الآن بأعمال صيانة لتحسين تجربتك. نرجو العودة قريباً."
    : status.appStatusMessage || (forceUpdateBlocked ? "يوجد تحديث جديد للتطبيق يجب تثبيته للمتابعة." : "التطبيق تحت الصيانة حالياً.");

  return (
    <div
      className="fixed inset-0 isolate z-[9999] flex min-h-dvh items-start justify-center overflow-x-hidden overflow-y-auto overscroll-contain bg-slate-50 px-4 py-6 sm:px-6"
      dir="rtl"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(36,99,235,0.09),transparent_52%),linear-gradient(180deg,_#f8fbff,_#f1f5f9)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-40 [background-image:radial-gradient(rgba(100,116,139,0.2)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_65%)]"
      />

      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.35 }}
        className="relative my-auto w-full min-w-0 max-w-xl"
      >
        <Card className="overflow-hidden rounded-[1.75rem] border-slate-200/90 bg-white text-slate-900 shadow-[0_24px_80px_rgba(15,23,42,0.12)]">
          <div className="h-1.5 bg-gradient-to-l from-amber-400 via-blue-500 to-blue-700" />
          <CardContent className="p-5 sm:p-8">
            <div className="flex flex-col items-center text-center">
              <div className="relative flex h-16 w-16 items-center justify-center rounded-[1.35rem] border border-blue-100 bg-blue-50 shadow-sm">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[1.35rem] bg-gradient-to-br from-blue-100/70 to-amber-100/60"
                />
                <ShieldAlert className="relative h-7 w-7 text-blue-700" />
              </div>
              <div className="mt-5 inline-flex max-w-full items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-800 sm:text-sm">
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                <Sparkles className="h-4 w-4 shrink-0 text-amber-600" />
                <span>{forceUpdateBlocked ? "تحديث جديد من أركان" : "نعمل على تحسين تجربتك"}</span>
              </div>
              <div className="mt-4 max-w-md">
                <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-3xl">
                  {title}
                </h1>
                <p className="mt-3 break-words text-sm leading-7 text-slate-600 sm:text-base">
                  {message}
                </p>
              </div>
            </div>

            <CountdownBoxes countdown={countdown} />

            {webBlocked && status.webShowAppAlternative && (
              <div className="mt-6 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 sm:p-5">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Smartphone className="h-4 w-4 text-blue-700" />
                  <span>تابع طلبك من التطبيق</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  يمكنك استخدام تطبيق أركان أثناء صيانة الموقع، أو تحميله إذا لم يكن مثبتًا لديك.
                </p>
                <div className="mt-4">
                  <Button asChild className="h-11 w-full rounded-xl px-5 sm:w-auto">
                    <a href={status.appUpdateLink} target="_blank" rel="noopener noreferrer">
                      <DownloadCloud className="ms-2 h-5 w-5" />
                      تحميل تطبيق الأندرويد
                    </a>
                  </Button>
                </div>
              </div>
            )}

            {!isWeb && (appBlocked || forceUpdateBlocked) && status.appShowWebAlternative && (
              <div className="mt-6">
                <Button
                  asChild
                  variant="outline"
                  className="h-11 w-full rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-50 sm:w-auto"
                >
                  <a href={DEFAULT_PUBLIC_WEBSITE_URL} target="_blank" rel="noopener noreferrer">
                    <Globe className="ms-2 h-5 w-5 text-blue-700" />
                    افتح موقع أركان
                  </a>
                </Button>
              </div>
            )}

            {!isWeb && forceUpdateBlocked && canShowDownload && (
              <div className="mt-4">
                <Button asChild className="h-12 w-full rounded-xl">
                  <a href={status.appUpdateLink} target="_blank" rel="noopener noreferrer">
                    <DownloadCloud className="ms-2 h-5 w-5" />
                    تحميل التحديث
                  </a>
                </Button>
              </div>
            )}

            {!isWeb && forceUpdateBlocked && !canShowDownload && (
              <div className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-center text-sm font-medium text-slate-600">
                جاري تجهيز التحديث... يرجى الانتظار.
              </div>
            )}
            {(webBlocked || appBlocked) && (
              <Button
                type="button"
                variant="outline"
                onClick={() => window.location.reload()}
                className="mt-6 h-11 w-full rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-50 sm:w-auto"
              >
                <RefreshCw className="ms-2 h-4 w-4 text-blue-700" />
                أعد التحقق
              </Button>
            )}

            <p className="mt-6 text-center text-xs leading-5 text-slate-500">
              نعتذر عن الإزعاج، ونقدّر انتظارك حتى تعود الخدمة.
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
