import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowRight, Shield } from "lucide-react";
import { useSettings } from "@/lib/use-settings";
import { DEFAULT_PRIVACY_SECTIONS, readLegalContent } from "@/lib/legal-content";

// Calculate the date once outside the component.
const lastUpdatedDate = new Date().toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });

export default function Privacy() {
  const { data: settings, isLoading } = useSettings();
  const legalContent = readLegalContent(settings?.privacyPolicy || "", DEFAULT_PRIVACY_SECTIONS);
  const { introduction, sections } = legalContent;

  return (
    // Added responsive padding
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-4xl">
      <div className="mb-8">
        <Button asChild variant="ghost" className="mb-4 gap-2">
          <Link href="/">
            <ArrowRight className="h-4 w-4" />
            العودة للرئيسية
          </Link>
        </Button>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Shield className="h-5 w-5 text-primary" />
          </div>
          <h1 className="text-3xl font-bold">سياسة الخصوصية</h1>
        </div>
        <p className="text-muted-foreground">
          آخر تحديث: {lastUpdatedDate}
        </p>
      </div>

      {isLoading ? (
        <div className="bg-card rounded-2xl border p-12 text-center text-muted-foreground">جاري التحميل...</div>
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {introduction.trim() && (
            <section aria-label="مقدمة عامة" className="rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-7">
              <p className="whitespace-pre-line break-words text-sm leading-7 text-foreground sm:text-base sm:leading-8">{introduction}</p>
            </section>
          )}
          {sections.map((section, i) => (
            <section key={`${section.title}-${i}`} className="rounded-2xl border border-slate-200 bg-card p-5 shadow-sm transition-shadow hover:shadow-md sm:p-7">
              <div className="mb-3 flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-sm font-bold text-primary">
                  {i + 1}
                </span>
                <h2 className="text-lg font-bold leading-7 text-foreground sm:text-xl">{section.title}</h2>
              </div>
              <p className="whitespace-pre-line break-words text-sm leading-7 text-muted-foreground sm:text-base sm:leading-8">{section.body}</p>
            </section>
          ))}
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6 text-center">
            <p className="text-muted-foreground mb-2">خصوصيتك تهمنا — نلتزم بحماية بياناتك دائماً</p>
            <p className="font-semibold text-foreground text-sm">
              آخر مراجعة: {new Date().toLocaleDateString("ar-EG", { year: "numeric", month: "long" })}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
