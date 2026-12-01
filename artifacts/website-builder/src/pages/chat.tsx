import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth";
import { apiFetch } from "@/lib/api-fetch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, MessageSquare, Trash2, Edit2, Ban } from "lucide-react";
import { format } from "date-fns";
import { ar } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";

export default function ChatPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [messagesError, setMessagesError] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const safeMessages = Array.isArray(messages) ? messages : [];

  const fetchMessages = async () => {
    try {
      const res = await apiFetch("/api/messages");
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "تعذر تحميل المحادثة");
      }
      const data = await res.json();
      setMessages(Array.isArray(data) ? data : []);
      setMessagesError("");
    } catch (error) {
      console.error(error);
      setMessagesError(error instanceof Error ? error.message : "تعذر تحميل المحادثة");
    } finally {
      setLoadingMessages(false);
    }
  };

  useEffect(() => {
    fetchMessages();
    const interval = setInterval(fetchMessages, 4000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [safeMessages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || loading) return;

    setLoading(true);
    try {
      const res = await apiFetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newMessage.trim() }),
      });

      if (res.ok) {
        setNewMessage("");
        fetchMessages();
      } else {
        const data = await res.json().catch(() => ({}));
        toast({ variant: "destructive", title: "خطأ", description: data.error || "تعذر إرسال الرسالة" });
      }
    } catch (err) {
      toast({ variant: "destructive", title: "خطأ", description: "حدث خطأ في الاتصال، حاول مرة أخرى" });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذه الرسالة؟")) return;
    try {
      const res = await apiFetch(`/api/messages/${id}`, { method: "DELETE" });
      if (res.ok) {
        toast({ title: "تم الحذف بنجاح" });
        fetchMessages();
      } else {
        const data = await res.json().catch(() => ({}));
        toast({ variant: "destructive", title: "خطأ", description: data.error || "ليس لديك صلاحية لحذف هذه الرسالة" });
      }
    } catch (err) {
      toast({ variant: "destructive", title: "خطأ", description: "تعذر الحذف" });
    }
  };

  const submitEdit = async (id: number) => {
    if (!editContent.trim()) return;
    try {
      const res = await apiFetch(`/api/messages/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: editContent.trim() }),
      });
      if (res.ok) {
        setEditingMsgId(null);
        setEditContent("");
        fetchMessages();
        toast({ title: "تم التعديل بنجاح" });
      } else {
        const data = await res.json().catch(() => ({}));
        toast({ variant: "destructive", title: "خطأ", description: data.error || "ليس لديك صلاحية لتعديل هذه الرسالة" });
      }
    } catch (err) {
      toast({ variant: "destructive", title: "خطأ", description: "تعذر التعديل" });
    }
  };

  return (
    <div className="min-h-full flex-1 bg-slate-50 px-3 py-5 sm:px-6 sm:py-8" dir="rtl">
      <div className="mx-auto flex w-full max-w-5xl flex-col">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-l from-slate-950 via-[#10234a] to-blue-800 px-5 py-5 text-white shadow-lg shadow-blue-950/10 sm:px-7">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-amber-300">
              <MessageSquare className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-wide text-blue-200">مساحة العميل · الدعم</p>
              <h1 className="mt-1 text-xl font-extrabold sm:text-2xl">محادثة الدعم الفني</h1>
              <p className="mt-1 text-xs leading-5 text-blue-100/75 sm:text-sm">
                اكتب استفسارك وسيتابعه فريق أركان معك هنا.
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-blue-50">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            الرسائل تتحدّث تلقائياً
          </div>
        </header>

        <Card className="flex h-[min(72dvh,44rem)] min-h-[26rem] flex-col overflow-hidden rounded-[1.75rem] border-slate-200 shadow-xl shadow-slate-200/60">
          <CardHeader className="flex shrink-0 flex-row items-center gap-3 border-b bg-white px-4 py-4 sm:px-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-base sm:text-lg">الدعم الخاص بحسابك</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">تواصل بخصوص طلباتك أو أي استفسار عن الخدمة</p>
            </div>
          </CardHeader>

          <CardContent className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[linear-gradient(180deg,_#f8fbff,_#f1f5f9)] p-3 sm:p-6">
          {messagesError ? (
            <div role="alert" className="mx-auto my-auto flex max-w-sm flex-col items-center rounded-2xl border border-red-200 bg-white p-5 text-center shadow-sm">
              <Ban className="h-8 w-8 text-red-500" />
              <p className="mt-3 text-sm font-semibold text-slate-800">{messagesError}</p>
              <Button type="button" variant="outline" className="mt-4 rounded-xl border-red-200 text-red-700 hover:bg-red-50" onClick={() => fetchMessages()}>
                إعادة المحاولة
              </Button>
            </div>
          ) : loadingMessages ? (
            <div className="space-y-4 py-4" aria-label="جاري تحميل المحادثة">
              <div className="ms-auto h-16 w-2/3 animate-pulse rounded-2xl bg-slate-200" />
              <div className="me-auto h-16 w-1/2 animate-pulse rounded-2xl bg-white" />
            </div>
          ) : safeMessages.length === 0 ? (
            <div className="flex min-h-full items-center justify-center py-8 text-center">
              <div className="max-w-sm">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-blue-100 bg-white text-blue-600 shadow-sm">
                  <MessageSquare className="h-7 w-7" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-slate-900">ابدأ محادثتك مع فريق أركان</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  اكتب رقم طلبك أو اشرح سؤالك بوضوح، وسنرد عليك في هذه المحادثة.
                </p>
              </div>
            </div>
          ) : (
            (Array.isArray(safeMessages) ? safeMessages : []).map((msg) => {
              const isMe = msg.senderId === user?.id;
              const isAdminOrSubadmin = user?.role === "admin" || user?.role === "subadmin";
              
              // السماح بالحذف أو التعديل إذا كانت رسالته أو إذا كان المستخدم أدمن/مشرف
              const canModify = isMe || isAdminOrSubadmin;

              const msgSenderIsAdmin = msg.senderRole === "admin" || msg.senderRole === "subadmin";
              const showEditedTag = msg.isEdited && !msgSenderIsAdmin;

              return (
                <div key={msg.id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                  
                  {msg.isDeleted ? (
                    <div className={`flex max-w-[85%] items-center gap-2 rounded-2xl px-4 py-3 text-sm italic shadow-sm ${isMe ? "rounded-bl-md bg-slate-200 text-slate-600" : "rounded-br-md border border-slate-200 bg-white text-slate-500"}`}>
                      <Ban className="w-4 h-4 opacity-50" />
                      تم حذف هذه الرسالة
                    </div>
                  ) : (
                    <div className={`flex min-w-0 max-w-full items-end gap-2 ${isMe ? "flex-row-reverse" : ""}`}>
                      
                      {canModify && !msg.isDeleted && editingMsgId !== msg.id && (
                        <div className="flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
                          {!msgSenderIsAdmin && (
                            <button type="button" onClick={() => { setEditingMsgId(msg.id); setEditContent(msg.content); }} className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50" title="تعديل" aria-label="تعديل الرسالة">
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button type="button" onClick={() => handleDelete(msg.id)} className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300" title="حذف" aria-label="حذف الرسالة">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      <div className={`min-w-0 max-w-[85%] break-words rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm [overflow-wrap:anywhere] ${isMe ? "rounded-bl-md bg-gradient-to-br from-blue-600 to-blue-700 text-white" : "rounded-br-md border border-slate-200 bg-white text-slate-800"}`}>
                        {editingMsgId === msg.id ? (
                          <div className="flex w-[min(250px,calc(100vw-8rem))] flex-col gap-2">
                            <Input value={editContent} onChange={e => setEditContent(e.target.value)} className="h-9 bg-white text-black" />
                            <div className="flex gap-2 justify-end">
                              <Button size="sm" variant="ghost" onClick={() => setEditingMsgId(null)} className="h-7 text-xs text-white hover:text-gray-200">إلغاء</Button>
                              <Button size="sm" onClick={() => submitEdit(msg.id)} className="h-7 text-xs">حفظ</Button>
                            </div>
                          </div>
                        ) : (
                          <p className="whitespace-pre-line">{msg.content}</p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="mt-1 flex items-center gap-2 px-1">
                    <span className="text-[10px] text-muted-foreground">
                      {msg.createdAt ? format(new Date(msg.createdAt), "hh:mm a - dd MMM", { locale: ar }) : ""}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">{isMe ? "أنت" : isAdminOrSubadmin ? "فريق أركان" : "العميل"}</span>
                    {showEditedTag && !msg.isDeleted && (
                      <span className="text-[10px] text-muted-foreground/70 italic">(تم التعديل)</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </CardContent>

        <div className="shrink-0 border-t bg-white p-3 sm:p-4">
          <form onSubmit={handleSend} className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 focus-within:border-blue-300 focus-within:ring-2 focus-within:ring-blue-100">
            <Input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="اكتب رسالتك لفريق الدعم..."
              aria-label="رسالتك لفريق الدعم"
              className="h-11 min-w-0 flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0"
            />
            <Button type="submit" disabled={loading || !newMessage.trim()} className="h-11 shrink-0 gap-2 rounded-xl px-3 sm:px-5">
              <Send className="h-4 w-4 rtl:-scale-x-100" />
              <span className="hidden min-[360px]:inline">{loading ? "جارٍ الإرسال" : "إرسال"}</span>
            </Button>
          </form>
        </div>
        </Card>
      </div>
    </div>
  );
}
