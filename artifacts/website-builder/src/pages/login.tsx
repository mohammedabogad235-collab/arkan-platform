import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMemo, useState, useEffect } from "react";
import * as z from "zod";
import { useLogin, getGetMeQueryKey } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Eye, EyeOff, Fingerprint, LockKeyhole } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { getApiErrorData, getApiErrorStatus } from "@/lib/api-error";
import { apiFetchJson } from "@/lib/api-fetch";
import { useSettings } from "@/lib/use-settings";
import { Capacitor } from "@capacitor/core";

async function loadBiometricAuthModule(): Promise<any> {
  try {
    const dynamicImport = new Function("return import('@capacitor-community/biometric-auth')") as () => Promise<any>;
    return await dynamicImport();
  } catch {
    return null;
  }
}

const loginSchema = z.object({
  identifier: z.string().min(3, { message: "أدخل رقم الهاتف أو البريد أو اسم المستخدم" }),
  password: z.string().min(6, { message: "كلمة المرور يجب أن تكون 6 أحرف على الأقل" }),
  rememberMe: z.boolean().optional().default(false),
});

export default function Login() {
  const login = useLogin();
  const [, setLocation] = useLocation();
  const { isAuthenticated, isLoading, user } = useAuth();

  // توجيه تلقائي لو المستخدم مسجل دخول بالفعل
  useEffect(() => {
    if (!isLoading && isAuthenticated && user) {
      if (user.role === "admin" || user.role === "subadmin") {
        setLocation("/admin");
      } else {
        setLocation("/account");
      }
    }
  }, [isAuthenticated, isLoading, user, setLocation]);

  const { toast } = useToast();
  const { data: siteSettings } = useSettings();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [pendingMfaEmail, setPendingMfaEmail] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaRememberMe, setMfaRememberMe] = useState(false);
  const [mfaSubmitting, setMfaSubmitting] = useState(false);
  const [accountLocked, setAccountLocked] = useState(false);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const whatsappNumber = (siteSettings?.whatsapp ?? "").replace(/\D/g, "");
  const whatsappUrl = whatsappNumber.length >= 8 ? `https://wa.me/${whatsappNumber}` : null;

  const isNative = useMemo(() => Capacitor.getPlatform() !== "web", []);

  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: "",
      password: "",
      rememberMe: false,
    },
  });

  useEffect(() => {
    try {
      localStorage.removeItem("biometric_login_v1");
    } catch (error) {
      console.warn("Could not remove legacy biometric credentials", error);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!isNative) {
      setBiometricAvailable(false);
      return;
    }

    (async () => {
      try {
        const mod = await loadBiometricAuthModule();
        const plugin = mod?.BiometricAuth;
        if (!plugin?.checkBiometry) {
          if (!cancelled) setBiometricAvailable(false);
          return;
        }

        const result = await plugin.checkBiometry();
        if (!cancelled) setBiometricAvailable(Boolean(result?.isAvailable ?? result));
      } catch {
        if (!cancelled) setBiometricAvailable(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isNative]);

  function onSubmit(values: z.infer<typeof loginSchema>) {
    const loginPayload = { identifier: values.identifier, password: values.password, rememberMe: Boolean(values.rememberMe) };
    setAccountLocked(false);
    setRemainingAttempts(null);

    login.mutate(
      { data: loginPayload },
      {
        onSuccess: (data) => {
          if (
            "mfaRequired" in data &&
            data.mfaRequired === true &&
            "email" in data &&
            typeof data.email === "string"
          ) {
            setPendingMfaEmail(data.email);
            setMfaRememberMe(Boolean(loginPayload.rememberMe));
            setMfaCode("");
            form.reset();
            return;
          }

          queryClient.setQueryData(getGetMeQueryKey(), data.user);
          toast({
            title: "تم تسجيل الدخول بنجاح",
            description: `أهلاً بك ${data.user.fullName}`,
          });

          // التوجيه الصحيح للأدمن والمشرف الفرعي إلى لوحة التحكم
          if (data.user.role === "admin" || data.user.role === "subadmin") {
            setLocation("/admin");
          } else {
            setLocation("/account");
          }
        },
        onError: (error) => {
          const errData = getApiErrorData(error);
          const status = getApiErrorStatus(error);

          if (errData?.accountLocked) {
            setAccountLocked(true);
            setRemainingAttempts(0);
            toast({
              variant: "destructive",
              title: "الحساب مقفل",
              description: errData.error || "يرجى التواصل مع الإدارة لتفعيل حسابك",
            });
            return;
          }

          if (errData?.pendingVerification && errData?.email) {
            toast({ title: "حساب غير مؤكد", description: "يجب تأكيد بريدك أولاً" });
            setLocation(`/verify-email?email=${encodeURIComponent(errData.email)}`);
            return;
          }

          if (status === 401) {
            if (typeof errData?.remainingAttempts === "number") {
              setRemainingAttempts(errData.remainingAttempts);
            }
            toast({
              variant: "destructive",
              title: "بيانات الدخول غير صحيحة",
              description: typeof errData?.remainingAttempts === "number"
                ? `بيانات الدخول غير صحيحة. باقي لك ${errData.remainingAttempts} محاولات قبل قفل الحساب.`
                : errData?.error || "تحقق من كلمة المرور وحاول مجدداً",
            });
            return;
          }

          toast({
            variant: "destructive",
            title: "فشل تسجيل الدخول",
            description: errData?.error || "يرجى التحقق من بيانات الدخول",
          });
        },
      }
    );
  }

  async function verifyAdminOtp() {
    if (!pendingMfaEmail || !/^\d{6}$/.test(mfaCode)) return;
    setMfaSubmitting(true);
    try {
      const result = await apiFetchJson<{
        user: import("@workspace/api-client-react").User;
        message: string;
      }>("/api/auth/verify-admin-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: pendingMfaEmail,
          otp: mfaCode,
          rememberMe: mfaRememberMe,
        }),
      });
      queryClient.setQueryData(getGetMeQueryKey(), result.user);
      toast({ title: "تم تسجيل الدخول بنجاح", description: `أهلاً بك ${result.user.fullName}` });
      setLocation("/admin");
    } catch (error) {
      const errData = getApiErrorData(error);
      if (errData?.accountLocked) {
        setPendingMfaEmail(null);
        setAccountLocked(true);
        setRemainingAttempts(0);
      }
      toast({
        variant: "destructive",
        title: errData?.accountLocked ? "الحساب مقفل" : "تعذر التحقق من الرمز",
        description: errData?.error || "تأكد من الرمز وحاول مجدداً",
      });
    } finally {
      setMfaSubmitting(false);
    }
  }

  const handleBiometricLogin = async () => {
    if (!biometricAvailable || biometricLoading || login.isPending) return;

    setBiometricLoading(true);
    try {
      const mod = await loadBiometricAuthModule();
      if (!mod?.BiometricAuth?.authenticate) {
        toast({
          variant: "destructive",
          title: "البصمة غير متاحة",
          description: "استخدم تسجيل الدخول اليدوي في هذه الجلسة.",
        });
        return;
      }

      await mod.BiometricAuth.authenticate({
        reason: "تسجيل الدخول باستخدام البصمة / Face ID",
        cancelTitle: "إلغاء",
      });

      const authenticatedUser = await apiFetchJson<any>("/api/auth/me");
      queryClient.setQueryData(getGetMeQueryKey(), authenticatedUser);
      toast({ title: "تم تأكيد الهوية بالبصمة" });
      if (authenticatedUser.role === "admin" || authenticatedUser.role === "subadmin") {
        setLocation("/admin");
      } else {
        setLocation("/account");
      }
    } catch (error) {
      const errData = getApiErrorData(error);
      toast({
        variant: "destructive",
        title: "تعذر تسجيل الدخول بالبصمة",
        description: errData?.error || "لا توجد جلسة محفوظة. سجّل الدخول مع اختيار «تذكرني» أولاً.",
      });
    } finally {
      setBiometricLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-4 bg-muted/30">
      <Card className="w-full max-w-md shadow-xl border-none">
        <CardHeader className="space-y-2 text-center">
          <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold text-2xl mx-auto mb-2">م</div>
          <CardTitle className="text-2xl">{pendingMfaEmail ? "التحقق بخطوتين" : "تسجيل الدخول"}</CardTitle>
          <CardDescription>
            {pendingMfaEmail
              ? `أدخل الرمز المرسل إلى ${pendingMfaEmail}`
              : "أدخل بيانات حسابك للمتابعة"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pendingMfaEmail ? (
            <div className="space-y-4">
              <Input
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={6}
                value={mfaCode}
                onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                aria-label="رمز التحقق"
                className="h-12 text-center text-2xl tracking-[0.4em]"
                dir="ltr"
              />
              <Button
                type="button"
                className="h-12 w-full text-lg"
                disabled={mfaSubmitting || !/^\d{6}$/.test(mfaCode)}
                onClick={() => void verifyAdminOtp()}
              >
                {mfaSubmitting ? "جارٍ التحقق..." : "تأكيد الرمز"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                disabled={mfaSubmitting}
                onClick={() => {
                  setPendingMfaEmail(null);
                  setMfaCode("");
                }}
              >
                العودة لتسجيل الدخول
              </Button>
            </div>
          ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="identifier"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>رقم الهاتف أو البريد أو اسم المستخدم</FormLabel>
                    <FormControl>
                      <Input placeholder="رقم الجوال أو البريد أو username" {...field} className="h-12 text-lg" dir="ltr" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>كلمة المرور</FormLabel>
                    <FormControl>
                      <div className="relative" dir="ltr">
                        <Input
                          type={showPassword ? "text" : "password"}
                          placeholder="أدخل كلمة المرور"
                          {...field}
                          className="h-12 text-lg pe-12"
                          dir="ltr"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                          aria-pressed={showPassword}
                          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-e-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                        >
                          {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                        </button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="rememberMe"
                render={({ field }) => (
                  <FormItem className="-mt-2 flex flex-row items-center justify-between rounded-xl border bg-background/40 p-4">
                    <div className="space-y-1 leading-none">
                      <FormLabel className="text-sm">تذكرني</FormLabel>
                      <p className="text-xs text-muted-foreground">الاحتفاظ بتسجيل الدخول لمدة 30 يوماً على هذا الجهاز.</p>
                    </div>
                    <FormControl>
                      <Checkbox
                        checked={Boolean(field.value)}
                        onCheckedChange={(value) => field.onChange(value === true)}
                        aria-label="تذكرني"
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              {accountLocked && (
                <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
                  <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium">تم قفل حسابك بعد تكرار محاولات الدخول الخاطئة. يرجى التواصل مع الإدارة لتفعيل حسابك.</p>
                    {whatsappUrl && (
                      <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex rounded-lg bg-green-600 px-3 py-2 text-sm font-bold text-white hover:bg-green-700">
                        التواصل مع الإدارة عبر واتساب
                      </a>
                    )}
                  </div>
                </div>
              )}

              {remainingAttempts !== null && remainingAttempts > 0 && !accountLocked && (
                <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                  <p className="text-sm font-medium">باقي لك {remainingAttempts} محاولات قبل قفل الحساب.</p>
                </div>
              )}

              <div className="flex items-center gap-3">
                <Button type="submit" className="flex-1 h-12 text-lg" disabled={login.isPending || biometricLoading}>
                  {login.isPending ? "جاري تسجيل الدخول..." : "تسجيل الدخول"}
                </Button>

                {biometricAvailable && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={handleBiometricLogin}
                    disabled={login.isPending || biometricLoading}
                    className="h-12 w-12"
                    title="Login with Biometrics"
                  >
                    <Fingerprint className="h-5 w-5" />
                  </Button>
                )}
              </div>
            </form>
          </Form>
          )}
        </CardContent>
        {!pendingMfaEmail && <CardFooter className="flex flex-col items-center gap-3 border-t pt-6">
          <Link href="/forgot-password" className="text-sm text-muted-foreground hover:text-primary transition-colors">
            نسيت كلمة المرور؟
          </Link>
          <p className="text-sm text-muted-foreground">
            ليس لديك حساب؟{" "}
            <Link href="/register" className="text-primary font-semibold hover:underline">
              سجل الآن
            </Link>
          </p>
        </CardFooter>}
      </Card>
    </div>
  );
}
