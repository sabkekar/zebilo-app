import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Gift,
  MessageSquare,
  Phone,
  Share2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { SEED_REFERRAL_CONFIG } from '../data/seedCatalog';
import {
  buildInviteMessage,
  formatIranPhoneDisplay,
  formatToman,
  sanitizeIranMobileLocalInput,
  toPersianDigits,
  validateReferralPhone,
  type ReferralEntry,
  type WalletSummary,
} from '../lib/storeLogic';
import { createReferralInvite, getWalletSummary } from '../lib/zabiloApi';

interface InviteWalletModalProps {
  open: boolean;
  initialTab: 'invite' | 'wallet';
  ownPhone?: string;
  walletBalance: number;
  onWalletBalanceSync: (balance: number) => void;
  onClose: () => void;
}

function getReferralStatusMeta(ref: ReferralEntry): {
  label: string;
  classes: string;
} {
  if (ref.status === 'rewarded') {
    return {
      label: `خرید انجام شد · +${formatToman(ref.rewardAmount)}`,
      classes: 'bg-[#E9F5EC] text-[#0F7B33]',
    };
  }
  if (ref.status === 'registered') {
    return {
      label: 'ثبت‌نام کرده · در انتظار اولین خرید',
      classes: 'bg-sky-50 text-sky-700',
    };
  }
  return {
    label: 'دعوت شده · در انتظار ثبت‌نام',
    classes: 'bg-amber-50 text-amber-700',
  };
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

export const InviteWalletModal: React.FC<InviteWalletModalProps> = ({
  open,
  initialTab,
  ownPhone,
  walletBalance,
  onWalletBalanceSync,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'invite' | 'wallet'>(initialTab);
  const [summary, setSummary] = useState<WalletSummary>({
    balance: walletBalance,
    transactions: [],
    referralConfig: SEED_REFERRAL_CONFIG,
    referrals: [],
  });
  const [friendPhoneInput, setFriendPhoneInput] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [readyInvite, setReadyInvite] = useState<{
    phone: string;
    message: string;
    copied: boolean;
  } | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setInviteError('');
    setReadyInvite(null);
    getWalletSummary()
      .then((data) => {
        if (!active) return;
        setSummary(data);
        onWalletBalanceSync(data.balance);
      })
      .catch(() => {
        // Keep existing cached summary
      });
    return () => {
      active = false;
    };
  }, [open, onWalletBalanceSync]);

  if (!open) return null;

  const copyTextSafe = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Clipboard blocked in headless/restricted contexts
    }
    return false;
  };

  const shareTextSafe = async (title: string, text: string) => {
    try {
      const nativeBridge = (
        window as unknown as {
          ZabiloNativeSms?: { shareText?: (t: string, b: string) => void };
        }
      ).ZabiloNativeSms;
      if (nativeBridge?.shareText) {
        nativeBridge.shareText(title, text);
        return;
      }
      if (navigator.share) {
        await navigator.share({ title, text });
        return;
      }
      await copyTextSafe(text);
    } catch {
      // Ignore cancel
    }
  };

  const handleSubmitInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError('');
    const check = validateReferralPhone(friendPhoneInput, ownPhone);
    if (!check.ok) {
      setInviteError(check.message);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createReferralInvite(friendPhoneInput);
      if (!res.ok || !res.referral) {
        setInviteError(res.message || 'امکان ثبت شماره دوست وجود نداشت.');
        return;
      }

      const nextCfg = res.referralConfig || summary.referralConfig;
      const msg =
        res.inviteMessage ||
        buildInviteMessage(nextCfg.inviteTemplate, nextCfg.downloadUrl);
      const copied = await copyTextSafe(msg);

      setSummary((prev) => ({
        ...prev,
        referralConfig: nextCfg,
        referrals: [
          res.referral!,
          ...prev.referrals.filter((r) => r.friendPhone !== res.referral!.friendPhone),
        ],
      }));
      setFriendPhoneInput('');
      setReadyInvite({
        phone: res.referral.friendPhone,
        message: msg,
        copied,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="دعوت از دوستان و کیف پول زبیلو"
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
          <div className="flex items-center gap-2">
            {activeTab === 'invite' ? (
              <Gift className="w-5 h-5 text-[#0F7B33]" />
            ) : (
              <Wallet className="w-5 h-5 text-[#0F7B33]" />
            )}
            <h2 className="text-base font-extrabold text-slate-900">
              {activeTab === 'invite' ? 'دعوت از دوستان و کسب جایزه' : 'کیف پول زبیلو'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="بستن پنجره دعوت و کیف پول"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="دعوت از دوستان و کیف پول"
          className="grid grid-cols-2 gap-2 bg-[#F4F9F5] p-1 rounded-2xl shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'invite'}
            onClick={() => setActiveTab('invite')}
            className={`h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'invite'
                ? 'bg-[#0F7B33] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>دعوت از دوستان</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'wallet'}
            onClick={() => setActiveTab('wallet')}
            className={`h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'wallet'
                ? 'bg-[#0F7B33] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>کیف پول ({formatToman(summary.balance)})</span>
          </button>
        </div>

        <div className="overflow-y-auto flex-1 space-y-4">
          {activeTab === 'invite' ? (
            <>
              <div className="rounded-2xl bg-gradient-to-l from-[#E9F6EC] to-[#F4FBF6] border border-[#CBE5D2] p-4 space-y-1.5">
                <p className="text-sm font-extrabold text-[#114222]">
                  {summary.referralConfig.rewardAmount > 0
                    ? `با دعوت هر دوست ${formatToman(summary.referralConfig.rewardAmount)} پاداش بگیرید!`
                    : 'دوستان خود را به زبیلو دعوت کنید!'}
                </p>
                <p className="text-xs text-[#2D623F] leading-5">
                  شماره موبایل دوست خود را ثبت کنید و پیام دعوت را برایش بفرستید. پس از ثبت‌نام و تکمیل اولین خرید او، جایزه به‌طور خودکار به کیف پول شما واریز می‌شود.
                </p>
              </div>

              <form onSubmit={handleSubmitInvite} className="space-y-3">
                <label
                  htmlFor="referral-friend-phone"
                  className="block text-xs font-bold text-slate-700"
                >
                  شماره موبایل دوست خود را وارد کنید:
                </label>
                <div
                  dir="ltr"
                  className="flex items-center rounded-2xl border border-slate-200 bg-white px-2.5 py-1.5 focus-within:border-[#0F7B33] focus-within:ring-2 focus-within:ring-[#0F7B33]/15"
                >
                  <span className="px-2.5 text-sm font-semibold text-slate-600 border-r border-slate-200 shrink-0">
                    +98
                  </span>
                  <input
                    id="referral-friend-phone"
                    type="tel"
                    inputMode="numeric"
                    dir="ltr"
                    value={friendPhoneInput}
                    onChange={(e) => {
                      setFriendPhoneInput(sanitizeIranMobileLocalInput(e.target.value));
                      setInviteError('');
                    }}
                    placeholder="9123456789"
                    className="flex-1 min-w-0 px-3 py-2 text-center text-sm font-medium text-slate-900 focus:outline-none tabular-nums"
                  />
                  <span className="w-9 h-9 rounded-xl bg-[#E9F5EC] text-[#0F7B33] flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </span>
                </div>

                {inviteError && (
                  <p role="alert" className="text-xs text-rose-600 font-semibold">
                    {inviteError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 rounded-2xl bg-[#0F7B33] text-white text-xs sm:text-sm font-bold hover:bg-[#0A5F26] disabled:opacity-60 transition flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {isSubmitting ? 'در حال ثبت...' : 'ارسال دعوتنامه و کپی متن'}
                  </span>
                </button>
              </form>

              {readyInvite && (
                <div className="rounded-2xl border border-[#0F7B33] bg-[#F5FBF6] p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#0F7B33] flex items-center gap-1.5">
                      <Check className="w-4 h-4" />
                      <span>
                        شماره ثبت شد{readyInvite.copied ? ' و متن دعوت کپی گردید' : ''}
                      </span>
                    </p>
                  </div>

                  <p className="text-xs text-slate-700 bg-white rounded-xl border border-[#DCECE0] p-2.5 leading-5 whitespace-pre-line">
                    {readyInvite.message}
                  </p>

                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={`sms:${readyInvite.phone}?body=${encodeURIComponent(readyInvite.message)}`}
                      className="h-9 rounded-xl bg-[#0F7B33] text-white text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>ارسال پیامک</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void shareTextSafe('دعوت به زبیلو', readyInvite.message)}
                      className="h-9 rounded-xl bg-white border border-[#CBE5D2] text-[#0F7B33] text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>اشتراک‌گذاری</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextSafe(readyInvite.message);
                        if (ok) {
                          setReadyInvite((prev) => (prev ? { ...prev, copied: true } : prev));
                        }
                      }}
                      className="h-9 rounded-xl bg-white border border-slate-200 text-slate-700 text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{readyInvite.copied ? 'کپی شد' : 'کپی متن'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-extrabold text-slate-800">
                  لیست دوستان دعوت‌شده ({toPersianDigits(summary.referrals.length)})
                </h3>

                {summary.referrals.length === 0 ? (
                  <p className="text-xs text-slate-500 rounded-2xl bg-slate-50 p-4 text-center">
                    هنوز دوستی را دعوت نکرده‌اید.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {summary.referrals.map((ref) => {
                      const st = getReferralStatusMeta(ref);
                      return (
                        <div
                          key={ref.id}
                          className="rounded-2xl border border-slate-200 p-3 flex items-center justify-between gap-2 bg-white"
                        >
                          <div>
                            <p dir="ltr" className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums text-right">
                              {formatIranPhoneDisplay(ref.friendPhone)}
                            </p>
                            {ref.createdAt && (
                              <p className="text-[10px] text-slate-400">
                                {formatDateFa(ref.createdAt)}
                              </p>
                            )}
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${st.classes}`}
                          >
                            {st.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="rounded-3xl bg-gradient-to-l from-[#0F7B33] to-[#179440] text-white p-5 space-y-2 shadow-sm">
                <p className="text-xs text-white/85 font-medium">موجودی فعلی کیف پول شما</p>
                <p className="text-2xl font-black tabular-nums">
                  {formatToman(summary.balance)}
                </p>
                <p className="text-[11px] text-white/85 leading-5">
                  موجودی کیف پول در مرحله تسویه حساب به‌عنوان روش پرداخت قابل استفاده است.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-extrabold text-slate-800">
                  تراکنش‌های کیف پول ({toPersianDigits(summary.transactions.length)})
                </h3>

                {summary.transactions.length === 0 ? (
                  <div className="rounded-2xl bg-slate-50 p-5 text-center space-y-1.5">
                    <Wallet className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-xs font-bold text-slate-700">
                      هنوز تراکنشی در کیف پول ثبت نشده است
                    </p>
                    <p className="text-[11px] text-slate-500">
                      با دعوت دوستان یا دریافت پاداش‌های زبیلو، موجودی کیف پول شما افزایش می‌یابد.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {summary.transactions.map((tx) => {
                      const isCredit = tx.type === 'credit';
                      return (
                        <div
                          key={tx.id}
                          className="rounded-2xl border border-slate-200 p-3 flex items-center justify-between gap-3 bg-white"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                isCredit
                                  ? 'bg-[#E9F5EC] text-[#0F7B33]'
                                  : 'bg-rose-50 text-rose-600'
                              }`}
                            >
                              {isCredit ? (
                                <ArrowDownLeft className="w-4 h-4" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 leading-5">
                                {tx.reason}
                              </p>
                              {tx.createdAt && (
                                <p className="text-[10px] text-slate-400">
                                  {formatDateFa(tx.createdAt)}
                                </p>
                              )}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-extrabold tabular-nums shrink-0 ${
                              isCredit ? 'text-[#0F7B33]' : 'text-rose-600'
                            }`}
                          >
                            {isCredit ? '+' : '-'} {formatToman(tx.amount)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
