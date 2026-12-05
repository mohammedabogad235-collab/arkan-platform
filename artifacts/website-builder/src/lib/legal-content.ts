export type LegalSection = {
  title: string;
  body: string;
};

export type LegalContent = {
  introduction: string;
  sections: LegalSection[];
};

const LEGAL_CONTENT_FORMAT = "arkan-legal-sections-v1";

export const DEFAULT_TERMS_SECTIONS: LegalSection[] = [
  {
    title: "1. قبول الشروط",
    body: "باستخدامك للمنصة وخدماتها، فإنك توافق على الالتزام بهذه الشروط والأحكام. إذا كنت لا توافق على أي من هذه الشروط، فيرجى عدم استخدام خدماتنا. نحتفظ بالحق في تعديل هذه الشروط في أي وقت، وسيتم إخطارك بأي تغييرات جوهرية.",
  },
  {
    title: "2. الخدمات المقدمة",
    body: "تقدم المنصة خدمات تصميم وتطوير المواقع الإلكترونية وتشمل: تصميم المواقع المخصصة، المتاجر الإلكترونية، المواقع التعريفية، المنصات التعليمية والمدونات، والاستشارات التقنية.",
  },
  {
    title: "3. سياسة الدفع",
    body: "يتم الدفع على مرحلتين: دفعة مقدمة (50%) قبل البدء في العمل لضمان الجدية، ودفعة التسليم (50%) عند تسليم الموقع النهائي وقبوله. لا تُسترد الدفعة المقدمة في حالة إلغاء العميل للمشروع بعد البدء.",
  },
  {
    title: "4. مدة التنفيذ",
    body: "تختلف مدة تنفيذ المشاريع حسب حجم وتعقيد الطلب. يتم تحديد المدة الزمنية بوضوح في اتفاقية العمل. قد تتأثر المدة بمدى التزام العميل بتقديم المحتوى والبيانات في الوقت المحدد.",
  },
  {
    title: "5. حقوق الملكية الفكرية",
    body: "بعد إتمام الدفع الكامل، تنتقل ملكية الموقع بالكامل إلى العميل. يحتفظ الفريق بحق عرض المشروع في معرض الأعمال ما لم يطلب العميل خلاف ذلك.",
  },
  {
    title: "6. حسابات المستخدمين",
    body: "أنت مسؤول عن الحفاظ على سرية بيانات تسجيل دخولك. يُحظر مشاركة بيانات الدخول مع أشخاص آخرين. في حالة الاشتباه بأي وصول غير مصرح، يجب إخطارنا فوراً.",
  },
  {
    title: "7. التواصل والدعم",
    body: "نلتزم بالرد على جميع الاستفسارات خلال 24 ساعة في أيام العمل. يُقدم الدعم الفني للمواقع المُسلَّمة لمدة شهر من تاريخ التسليم بشكل مجاني.",
  },
  {
    title: "8. تعديل الشروط",
    body: "نحتفظ بالحق في تعديل هذه الشروط في أي وقت. سيتم إشعار المستخدمين بأي تغييرات جوهرية. استمرار استخدام الخدمة بعد نشر التعديلات يعني قبولك لها.",
  },
];

export const DEFAULT_PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: "1. التزامنا بحماية خصوصيتك",
    body: "نأخذ خصوصية مستخدمينا على محمل الجد. توضح هذه السياسة كيفية جمع بياناتك الشخصية واستخدامها وحمايتها. باستخدامك لخدماتنا، فإنك توافق على ممارسات جمع البيانات المبينة هنا.",
  },
  {
    title: "2. البيانات التي نجمعها",
    body: "نجمع بيانات الحساب (الاسم، البريد الإلكتروني، رقم الهاتف، اسم المستخدم وكلمة المرور المشفرة)، وبيانات الطلبات (تفاصيل المشاريع، الباقة المختارة، تفضيلات الدفع)، والبيانات التقنية الضرورية (سجلات الدخول، نوع المتصفح).",
  },
  {
    title: "3. كيف نستخدم بياناتك",
    body: "نستخدم البيانات لإنشاء وإدارة حسابك، ومعالجة طلباتك والتواصل بشأنها، وتقديم الدعم الفني، وإرسال إشعارات عن حالة مشاريعك، وتحسين خدماتنا وتجربة المستخدم.",
  },
  {
    title: "4. حماية بياناتك",
    body: "نتخذ تدابير أمنية صارمة تشمل: تشفير كلمات المرور، استخدام جلسات آمنة (HTTPS)، والتحكم في وصول المدراء المعتمدين فقط إلى بيانات المستخدمين.",
  },
  {
    title: "5. مشاركة البيانات مع الأطراف الثالثة",
    body: "لا نبيع أو نشارك بياناتك الشخصية مع أطراف ثالثة لأغراض تجارية. قد نشارك بياناتك فقط بموافقتك الصريحة، أو للامتثال للقانون، أو لحماية حقوقنا القانونية.",
  },
  {
    title: "6. حقوقك كمستخدم",
    body: "يحق لك الاطلاع على بياناتك المحفوظة، وطلب تصحيح أي بيانات غير دقيقة، وطلب حذف حسابك وبياناتك، والاعتراض على استخدام بياناتك لأغراض معينة.",
  },
  {
    title: "7. ملفات تعريف الارتباط",
    body: "نستخدم ملفات تعريف الارتباط الضرورية فقط للحفاظ على جلسة تسجيل دخولك. لا نستخدمها للتتبع الإعلاني أو مشاركتها مع أطراف ثالثة.",
  },
  {
    title: "8. التواصل معنا",
    body: "إذا كان لديك أسئلة أو مخاوف بشأن سياسة الخصوصية، تواصل معنا مباشرة من خلال المنصة وسنرد عليك في أقرب وقت.",
  },
];

function isLegalSection(section: unknown): section is LegalSection {
  if (typeof section !== "object" || section === null) return false;
  const candidate = section as Record<string, unknown>;
  return typeof candidate.title === "string" && typeof candidate.body === "string";
}

function readStoredLegalContent(content: string): LegalContent | null {
  try {
    const stored: unknown = JSON.parse(content);
    if (typeof stored !== "object" || stored === null || Array.isArray(stored)) return null;

    const record = stored as Record<string, unknown>;
    if (record.format !== LEGAL_CONTENT_FORMAT || !Array.isArray(record.sections)) return null;

    const sections = record.sections.filter(isLegalSection);
    if (sections.length === 0) return null;

    return {
      introduction: typeof record.introduction === "string" ? record.introduction : "",
      sections,
    };
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

function readLegacyLegalSections(content: string): LegalSection[] {
  const numberedSections = content.split(/(?=^\s*\d+[.)]\s+)/m).filter((section) => section.trim());
  if (numberedSections.length > 1) {
    return numberedSections.map((section, index) => {
      const [firstLine, ...bodyLines] = section.trim().split(/\r?\n/);
      return {
        title: bodyLines.length > 0 ? firstLine.trim() : `القسم ${index + 1}`,
        body: bodyLines.length > 0 ? bodyLines.join("\n").trim() : section.trim(),
      };
    });
  }

  const paragraphs = content.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
  if (paragraphs.length > 1) {
    return paragraphs.map((body, index) => ({ title: `القسم ${index + 1}`, body }));
  }

  return [{ title: "المحتوى الحالي", body: content }];
}

export function serializeLegalSections(sections: LegalSection[], introduction = ""): string {
  return JSON.stringify({
    format: LEGAL_CONTENT_FORMAT,
    introduction,
    sections: sections.map(({ title, body }) => ({ title, body })),
  });
}

export function readLegalContent(value: string, defaults: LegalSection[]): LegalContent {
  const content = value.trim();
  if (!content || content.includes("(النص الافتراضي)")) {
    return {
      introduction: "",
      sections: defaults.map((section) => ({ ...section })),
    };
  }

  const stored = readStoredLegalContent(content);
  if (stored) return stored;

  return {
    introduction: "",
    sections: readLegacyLegalSections(content),
  };
}

export function readLegalSections(value: string, defaults: LegalSection[]): LegalSection[] {
  return readLegalContent(value, defaults).sections;
}
