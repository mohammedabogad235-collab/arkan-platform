import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { apiFetchJson } from "@/lib/api-fetch";

export function useReceiptUpload() {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  const uploadFile = async (file: File): Promise<{ url: string } | null> => {
    setIsUploading(true);
    setError(null);

    try {
      if (!(file instanceof File) || !file.size) {
        throw new Error("يرجى اختيار ملف صالح.");
      }
      if (file.size > 10 * 1024 * 1024) {
        throw new Error("حجم الملف أكبر من 10 ميجابايت.");
      }
      if (!/\.(jpe?g|png|webp|pdf)$/i.test(file.name)) {
        throw new Error("الأنواع المدعومة: JPG وPNG وWEBP وPDF.");
      }

      const body = new FormData();
      body.append("file", file);
      const result = await apiFetchJson<{ url: string }>("/api/storage/upload", {
        method: "POST",
        body,
      });
      if (!result.url) {
        throw new Error("تعذر إنشاء رابط آمن للإيصال.");
      }
      return { url: result.url };
    } catch (uploadError) {
      const message = uploadError instanceof Error
        ? uploadError.message
        : "حدث خطأ أثناء رفع الإيصال.";
      setError(message);
      toast({
        variant: "destructive",
        title: "تعذر رفع الإيصال",
        description: message,
      });
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  return { uploadFile, isUploading, error };
}
