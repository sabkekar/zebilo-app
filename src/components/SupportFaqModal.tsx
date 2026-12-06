import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  Headphones,
  HelpCircle,
  MessageSquarePlus,
  PhoneCall,
  Send,
  X,
} from 'lucide-react';
import {
  toPersianDigits,
  type FaqItem,
  type SupportTicket,
} from '../lib/storeLogic';
import {
  createSupportTicket,
  getStoreFaqs,
  getSupportTickets,
} from '../lib/zabiloApi';

interface SupportFaqModalProps {
  open: boolean;
  supportPhone?: string;
  onClose: () => void;
}

function getTicketStatusLabel(status: SupportTicket['status']): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'answered':
      return { label: 'پاسخ داده‌شده', classes: 'bg-[#E9F5EC] text-[#0F7B33]' };
    case 'closed':
      return { label: 'بسته‌شده', classes: 'bg-slate-100 text-slate-600' };
    default:
      return { label: 'در انتظار پاسخ', classes: 'bg-amber-50 text-amber-700' };
  }
}

function formatDateFa(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export const SupportFaqModal: React.FC<SupportFaqModalProps> = ({
  open,
  supportPhone,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'faqs' | 'tickets'>('faqs');
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [ticketError, setTicketError] = useState('');
  const [ticketSuccess, setTicketSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setIsLoading(true);
    setTicketError('');
    setTicketSuccess('');
    Promise.all([
      getStoreFaqs().catch(() => []),
      getSupportTickets().catch(() => []),
    ])
      .then(([loadedFaqs, loadedTickets]) => {
        if (!active) return;
        setFaqs(loadedFaqs);
        if (loadedFaqs.length > 0) {
          setExpandedFaqId((prev) => prev ?? loadedFaqs[0].id);
        }
        setTickets(loadedTickets);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setTicketError('');
    setTicketSuccess('');
    setIsSubmitting(true);
    try {
      const res = await createSupportTicket({ subject, message });
      if (!res.ok || !res.ticket) {
        setTicketError(res.message || 'ثبت تیکت پشتیبانی ناموفق بود.');
        return;
      }
      setTickets((prev) => [res.ticket!, ...prev.filter((t) => t.id !== res.ticket!.id)]);
      setSubject('');
      setMessage('');
      setTicketSuccess(
        res.message || 'تیکت شما ثبت شد و به زودی توسط تیم پشتیبانی پاسخ داده می‌شود.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="پشتیبانی و سوالات متداول"
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
          <div className="flex items-center gap-2">
            <Headphones className="w-5 h-5 text-[#0F7B33]" />
            <h2 className="text-base font-extrabold text-slate-900">
              پشتیبانی و سوالات متداول
            </h2>
          </div>
          <button
            type="button"
            aria-label="بستن پنجره پشتیبانی"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="بخش‌های پشتیبانی"
          className="grid grid-cols-2 gap-2 bg-[#F4F9F5] p-1 rounded-2xl shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'faqs'}
            onClick={() => setActiveTab('faqs')}
            className={`h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'faqs'
                ? 'bg-[#0F7B33] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>سوالات متداول</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tickets'}
            onClick={() => setActiveTab('tickets')}
            className={`h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'tickets'
                ? 'bg-[#0F7B33] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>ارسال تیکت ({toPersianDigits(tickets.length)})</span>
          </button>
        </div>

        <div className="overflow-y-auto flex-1 space-y-3">
          {activeTab === 'faqs' ? (
            <>
              {supportPhone && supportPhone !== '02100000000' && (
                <a
                  href={`tel:${supportPhone}`}
                  className="rounded-2xl bg-[#EBF7EE] border border-[#CBE5D2] p-3.5 flex items-center justify-between gap-3 hover:bg-[#E1F3E6] transition"
                >
                  <div className="flex items-center gap-2.5">
                    <PhoneCall className="w-5 h-5 text-[#0F7B33] shrink-0" />
                    <div>
                      <p className="text-xs font-extrabold text-[#114222]">
                        تماس مستقیم با پشتیبانی
                      </p>
                      <p dir="ltr" className="text-xs font-bold text-[#0F7B33] tabular-nums">
                        {toPersianDigits(supportPhone)}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#0F7B33]">تماس</span>
                </a>
              )}

              {isLoading && faqs.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  در حال بارگذاری سوالات متداول...
                </p>
              ) : faqs.length === 0 ? (
                <div className="rounded-2xl bg-slate-50 p-5 text-center space-y-2">
                  <p className="text-xs font-bold text-slate-700">
                    هنوز سوالی ثبت نشده است.
                  </p>
                  <p className="text-[11px] text-slate-500">
                    می‌توانید از بخش «ارسال تیکت» پیام خود را مستقیم برای پشتیبانی بفرستید.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {faqs.map((item) => {
                    const expanded = expandedFaqId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border transition ${
                          expanded
                            ? 'border-[#0F7B33] bg-[#F6FBF7]'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          aria-expanded={expanded}
                          onClick={() =>
                            setExpandedFaqId(expanded ? null : item.id)
                          }
                          className="w-full p-3.5 flex items-center justify-between gap-2 text-right"
                        >
                          <span className="text-xs sm:text-sm font-bold text-slate-900 leading-5">
                            {item.question}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-[#0F7B33] shrink-0 transition-transform ${
                              expanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {expanded && (
                          <div className="px-3.5 pb-3.5 pt-0.5 text-xs text-slate-600 leading-6 border-t border-[#E3EDE6]/70">
                            {item.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('tickets')}
                className="w-full h-11 rounded-2xl bg-[#EFF7F1] border border-[#CBE5D2] text-[#0F7B33] text-xs font-bold hover:bg-[#E1F1E5] transition"
              >
                پاسخ سوالتان را پیدا نکردید؟ ارسال تیکت به پشتیبانی
              </button>
            </>
          ) : (
            <div className="space-y-4">
              <form
                onSubmit={handleSubmitTicket}
                className="rounded-2xl border border-[#DCECE0] bg-[#FAFDFB] p-3.5 space-y-3"
              >
                <p className="text-xs font-extrabold text-slate-900">
                  ثبت تیکت جدید برای پشتیبانی
                </p>

                <div>
                  <label htmlFor="ticket-subject" className="sr-only">
                    موضوع تیکت
                  </label>
                  <input
                    id="ticket-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => {
                      setSubject(e.target.value);
                      setTicketError('');
                      setTicketSuccess('');
                    }}
                    placeholder="موضوع (مثلاً پیگیری سفارش یا سوال درباره ارسال)"
                    className="w-full h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs sm:text-sm focus:outline-none focus:border-[#0F7B33]"
                  />
                </div>

                <div>
                  <label htmlFor="ticket-message" className="sr-only">
                    متن پیام تیکت
                  </label>
                  <textarea
                    id="ticket-message"
                    rows={3}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      setTicketError('');
                      setTicketSuccess('');
                    }}
                    placeholder="توضیحات کامل پیام یا مشکل خود را بنویسید..."
                    className="w-full rounded-xl bg-white border border-slate-200 p-3 text-xs sm:text-sm focus:outline-none focus:border-[#0F7B33]"
                  />
                </div>

                {ticketError && (
                  <p role="alert" className="text-xs text-rose-600 font-semibold">
                    {ticketError}
                  </p>
                )}

                {ticketSuccess && (
                  <p role="status" className="text-xs text-[#0F7B33] font-semibold">
                    {ticketSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-10 rounded-xl bg-[#0F7B33] text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#0A5F26] disabled:opacity-60 transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'در حال ارسال...' : 'ارسال تیکت پشتیبانی'}</span>
                </button>
              </form>

              <div className="space-y-2">
                <h3 className="text-xs font-extrabold text-slate-800">
                  تیکت‌های ارسالی شما ({toPersianDigits(tickets.length)})
                </h3>

                {tickets.length === 0 ? (
                  <p className="text-xs text-slate-500 rounded-2xl bg-slate-50 p-4 text-center">
                    هنوز تیکتی ثبت نکرده‌اید.
                  </p>
                ) : (
                  tickets.map((tkt) => {
                    const st = getTicketStatusLabel(tkt.status);
                    return (
                      <div
                        key={tkt.id}
                        className="rounded-2xl border border-slate-200 p-3.5 space-y-2 bg-white"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                              {tkt.subject}
                            </p>
                            {tkt.createdAt && (
                              <p className="text-[11px] text-slate-400">
                                {formatDateFa(tkt.createdAt)}
                              </p>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 ${st.classes}`}
                          >
                            {st.label}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 leading-5 whitespace-pre-line">
                          {tkt.message}
                        </p>

                        {tkt.adminReply && (
                          <div className="rounded-xl bg-[#EFF7F1] border border-[#D4EAD9] p-2.5 text-xs space-y-1">
                            <p className="font-bold text-[#0F7B33]">پاسخ پشتیبانی:</p>
                            <p className="text-[#114222] leading-5 whitespace-pre-line">
                              {tkt.adminReply}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
