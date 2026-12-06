import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Delete,
  Headphones,
  Pencil,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  extractOtpDigits,
  formatIranPhoneDisplay,
  isValidIranPhone,
  normalizeIranPhone,
  sanitizeIranMobileLocalInput,
  toEnglishDigits,
  toPersianDigits,
} from '../lib/storeLogic';
import { sendOtpCode, verifyOtpCode, type CustomerProfile } from '../lib/zabiloApi';
import { ZabiloLogo } from './ZabiloVisuals';

interface OnboardingAuthScreenProps {
  onAuthenticated: (user: CustomerProfile) => void;
}

export const OnboardingAuthScreen: React.FC<OnboardingAuthScreenProps> = ({
  onAuthenticated,
}) => {
  const [phase, setPhase] = useState<'splash' | 'auth' | 'otp'>('splash');
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [phoneInput, setPhoneInput] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpError, setOtpError] = useState('');
  const [otpNotice, setOtpNotice] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(120);
  const [helpOpen, setHelpOpen] = useState(false);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const verifyingLockRef = useRef(false);

  useEffect(() => {
    if (phase !== 'splash') return;
    const timer = window.setTimeout(() => setPhase('auth'), 900);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'otp' || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, secondsLeft]);

  const dispatchOtp = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setPhoneError(
        'دستگاه شما به اینترنت متصل نیست. لطفاً اینترنت خود را روشن کنید و دوباره تلاش کنید.'
      );
      return false;
    }
    setIsSendingOtp(true);
    setPhoneError('');
    setOtpError('');
    try {
      const res = await sendOtpCode(phoneInput);
      if (!res.ok) {
        setPhoneError(res.message || 'خطا در ارسال پیامک کد تایید.');
        return false;
      }
      setOtpNotice(
        res.message || 'کد تایید ۶ رقمی از طریق سامانه پیامکی برای شما ارسال شد.'
      );
      setOtpDigits(['', '', '', '', '', '']);
      setSecondsLeft(120);
      setPhase('otp');
      window.setTimeout(() => otpRefs.current[0]?.focus(), 80);
      return true;
    } catch {
      setPhoneError('ارتباط با زبیلو برقرار نشد. لطفاً اتصال اینترنت گوشی خود را بررسی کنید.');
      return false;
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleSubmitPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authTab === 'register' && fullName.trim().length < 2) {
      setPhoneError('لطفاً نام و نام خانوادگی خود را وارد کنید.');
      return;
    }
    if (!isValidIranPhone(phoneInput)) {
      setPhoneError('لطفاً شماره موبایل معتبر ۱۰ رقمی بدون صفر اول (مانند 9123456789) وارد کنید.');
      return;
    }
    try {
      (
        window as unknown as {
          ZabiloNativeSms?: { startListening?: () => void };
        }
      ).ZabiloNativeSms?.startListening?.();
    } catch {
      // Ignore outside native APK
    }
    await dispatchOtp();
  };

  const handleVerifyOtp = useCallback(
    async (overrideCode?: string) => {
      const code = overrideCode ?? otpDigits.join('');
      if (code.length < 6) {
        setOtpError('لطفاً هر ۶ رقم کد پیامک‌شده را وارد کنید.');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setOtpError(
          'دستگاه شما به اینترنت متصل نیست. لطفاً اینترنت خود را روشن کنید و دوباره تلاش کنید.'
        );
        return;
      }
      if (verifyingLockRef.current) return;
      verifyingLockRef.current = true;
      setOtpError('');
      setIsVerifyingOtp(true);
      try {
        const res = await verifyOtpCode(
          phoneInput,
          code,
          authTab === 'register' ? fullName.trim() : undefined
        );
        if (!res.ok) {
          setOtpError(res.message || 'کد تایید واردشده صحیح یا معتبر نیست.');
          return;
        }
        const resolvedName =
          res.customer?.name?.trim() || fullName.trim() || 'کاربر زبیلو';
        onAuthenticated({
          name: resolvedName,
          phone: res.customer?.phone || normalizeIranPhone(phoneInput),
          email: res.customer?.email || '',
          avatar: res.customer?.avatar || '',
          addresses: Array.isArray(res.customer?.addresses)
            ? res.customer.addresses
            : undefined,
        });
      } catch {
        setOtpError('ارتباط با زبیلو برقرار نشد. لطفاً اتصال اینترنت گوشی خود را بررسی کنید.');
      } finally {
        verifyingLockRef.current = false;
        setIsVerifyingOtp(false);
      }
    },
    [authTab, fullName, onAuthenticated, otpDigits, phoneInput]
  );

  const applyAutofilledOtp = useCallback(
    (rawCode: string) => {
      const extracted = extractOtpDigits(rawCode);
      if (extracted.length !== 6) return;
      setOtpError('');
      setOtpDigits(extracted.split(''));
      void handleVerifyOtp(extracted);
    },
    [handleVerifyOtp]
  );

  useEffect(() => {
    if (phase !== 'otp') return;
    let active = true;
    const abortController = new AbortController();

    const handleNativeOtpEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<{ code?: string } | string>;
      const raw =
        typeof customEv.detail === 'string'
          ? customEv.detail
          : customEv.detail?.code || '';
      if (active && raw) {
        applyAutofilledOtp(raw);
      }
    };
    window.addEventListener('zabilo-sms-otp', handleNativeOtpEvent);

    if (
      typeof window !== 'undefined' &&
      'OTPCredential' in window &&
      navigator.credentials?.get
    ) {
      const credOptions = {
        otp: { transport: ['sms'] },
        signal: abortController.signal,
      } as CredentialRequestOptions & {
        otp?: { transport: string[] };
      };
      navigator.credentials
        .get(credOptions)
        .then((cred) => {
          if (!active || !cred) return;
          const otpCred = cred as Credential & { code?: string };
          if (otpCred.code) {
            applyAutofilledOtp(otpCred.code);
          }
        })
        .catch(() => {
          // Ignore AbortError / unsupported WebOTP browser
        });
    }

    const nativeSmsBridge = (
      window as unknown as {
        ZabiloNativeSms?: {
          startListening?: () => void;
          stopListening?: () => void;
        };
      }
    ).ZabiloNativeSms;
    try {
      nativeSmsBridge?.startListening?.();
    } catch {
      // Ignore outside native APK
    }

    return () => {
      active = false;
      abortController.abort();
      window.removeEventListener('zabilo-sms-otp', handleNativeOtpEvent);
      try {
        nativeSmsBridge?.stopListening?.();
      } catch {
        // Ignore outside native APK
      }
    };
  }, [phase, applyAutofilledOtp]);

  const handleOtpInputChange = (idx: number, rawVal: string) => {
    const clean = toEnglishDigits(rawVal).replace(/\D/g, '');
    setOtpError('');
    if (clean.length > 1) {
      const extracted = extractOtpDigits(rawVal);
      const chars = extracted.split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((ch, i) => {
        next[i] = ch;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length, 5);
      otpRefs.current[focusIdx]?.focus();
      if (extracted.length === 6) {
        void handleVerifyOtp(extracted);
      }
      return;
    }
    const val = clean.slice(-1);
    const next = [...otpDigits];
    next[idx] = val;
    setOtpDigits(next);
    if (val && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
    if (next.every((d) => d !== '')) {
      void handleVerifyOtp(next.join(''));
    }
  };

  const handleKeypadDigit = (digit: string) => {
    setOtpError('');
    const nextIdx = otpDigits.findIndex((d) => d === '');
    if (nextIdx === -1) return;
    const copy = [...otpDigits];
    copy[nextIdx] = digit;
    setOtpDigits(copy);
    if (copy.every((d) => d !== '')) {
      void handleVerifyOtp(copy.join(''));
    }
  };

  const handleKeypadBackspace = () => {
    setOtpError('');
    const reversedIdx = [...otpDigits].reverse().findIndex((d) => d !== '');
    if (reversedIdx === -1) return;
    const targetIdx = otpDigits.length - 1 - reversedIdx;
    const copy = [...otpDigits];
    copy[targetIdx] = '';
    setOtpDigits(copy);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return toPersianDigits(`${m}:${s}`);
  };

  if (phase === 'splash') {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-between pt-[calc(var(--zabilo-safe-top)+24px)] pb-14 px-6 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-[#EFF7F1] pointer-events-none" />
        <div className="absolute -bottom-24 -left-16 w-80 h-80 rounded-full bg-[#EFF7F1] pointer-events-none" />
        <div />
        <div className="relative z-10 flex flex-col items-center">
          <ZabiloLogo />
          <button
            type="button"
            onClick={() => setPhase('auth')}
            className="mt-8 px-6 py-3 rounded-2xl bg-[#0F7B33] text-white text-sm font-semibold shadow-sm hover:bg-[#0A5F26] transition"
          >
            ورود به فروشگاه
          </button>
        </div>
        <div className="relative z-10 flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#0F7B33]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#D8E9DD]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#D8E9DD]" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6FAF7] flex items-center justify-center pt-[calc(var(--zabilo-safe-top)+16px)] pb-6 px-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-sm border border-[#E5EFE8] overflow-hidden">
        {/* Top utility bar */}
        <div className="flex items-center justify-between px-5 pt-5 pb-2">
          {phase === 'otp' ? (
            <button
              type="button"
              onClick={() => {
                setOtpError('');
                setPhase('auth');
              }}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F7B33] hover:text-[#0A5F26] min-h-[44px]"
            >
              <ArrowRight className="w-4 h-4" />
              <Pencil className="w-3.5 h-3.5" />
              <span>ویرایش شماره</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setHelpOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F7B33] hover:text-[#0A5F26] min-h-[44px]"
            >
              <Headphones className="w-4 h-4" />
              <span>راهنمای ورود</span>
            </button>
          )}
          <span />
        </div>

        {helpOpen && phase === 'auth' && (
          <div className="mx-5 mb-3 rounded-2xl bg-[#EFF7F1] p-3 text-xs text-[#18522B] leading-6">
            شماره موبایل خود را بدون صفر اول (مانند 9123456789) وارد کنید. کد تایید ۶ رقمی از طریق سامانه پیامکی فراز اس‌ام‌اس برای شما ارسال می‌شود.
          </div>
        )}

        <div className="px-6 pb-8 pt-2">
          <div className="mb-6">
            <ZabiloLogo compact />
          </div>

          {phase === 'auth' ? (
            <>
              {/* Tabs */}
              <div className="grid grid-cols-2 border-b border-slate-200 mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setPhoneError('');
                  }}
                  className={`py-3 text-sm font-bold border-b-2 transition ${
                    authTab === 'login'
                      ? 'border-[#0F7B33] text-[#0F7B33]'
                      : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
                >
                  ورود
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setPhoneError('');
                  }}
                  className={`py-3 text-sm font-bold border-b-2 transition ${
                    authTab === 'register'
                      ? 'border-[#0F7B33] text-[#0F7B33]'
                      : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
                >
                  ثبت‌نام
                </button>
              </div>

              <div className="text-center mb-5">
                <h1 className="text-lg font-extrabold text-slate-900">
                  {authTab === 'login'
                    ? 'ورود با شماره موبایل'
                    : 'ساخت حساب کاربری زبیلو'}
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  کد تایید از طریق پیامک برای شما ارسال خواهد شد.
                </p>
              </div>

              <form onSubmit={handleSubmitPhone} className="space-y-4">
                {authTab === 'register' && (
                  <div>
                    <label htmlFor="zabilo-name" className="sr-only">
                      نام و نام خانوادگی
                    </label>
                    <div className="flex items-center rounded-2xl border border-slate-200 bg-white px-2.5 py-2 focus-within:border-[#0F7B33] focus-within:ring-2 focus-within:ring-[#0F7B33]/15">
                      <span className="w-10 h-10 rounded-xl bg-[#E9F5EC] text-[#0F7B33] flex items-center justify-center shrink-0">
                        <User className="w-4 h-4" />
                      </span>
                      <input
                        id="zabilo-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          setPhoneError('');
                        }}
                        placeholder="نام و نام خانوادگی"
                        className="flex-1 min-w-0 px-3 py-2 text-right text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="zabilo-phone" className="sr-only">
                    شماره موبایل
                  </label>
                  <div
                    dir="ltr"
                    className="flex items-center rounded-2xl border border-slate-200 bg-white px-2.5 py-2 focus-within:border-[#0F7B33] focus-within:ring-2 focus-within:ring-[#0F7B33]/15"
                  >
                    <span className="px-2.5 text-sm font-semibold text-slate-600 border-r border-slate-200 shrink-0">
                      +98
                    </span>
                    <input
                      id="zabilo-phone"
                      type="tel"
                      inputMode="numeric"
                      dir="ltr"
                      autoComplete="tel-national"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(sanitizeIranMobileLocalInput(e.target.value));
                        setPhoneError('');
                      }}
                      placeholder="9123456789"
                      className="flex-1 min-w-0 px-3 py-2 text-center text-sm font-medium text-slate-900 focus:outline-none tabular-nums"
                    />
                    <span className="w-10 h-10 rounded-xl bg-[#E9F5EC] text-[#0F7B33] flex items-center justify-center shrink-0">
                      <Phone className="w-4 h-4" />
                    </span>
                  </div>
                  {phoneError && (
                    <p
                      role="alert"
                      className="text-xs text-red-600 mt-2 text-center leading-5"
                    >
                      {phoneError}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSendingOtp}
                  className="w-full h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold shadow-sm hover:bg-[#0A5F26] disabled:opacity-60 active:scale-[0.99] transition"
                >
                  {isSendingOtp ? 'در حال ارسال پیامک...' : 'دریافت کد تایید پیامکی'}
                </button>
              </form>

              <div className="flex items-center justify-center gap-2 text-xs text-slate-500 mt-5">
                <ShieldCheck className="w-4 h-4 text-[#0F7B33] shrink-0" />
                <span>احراز هویت امن از طریق سامانه پیامکی</span>
              </div>
            </>
          ) : (
            <>
              <div className="text-center mb-5">
                <h1 className="text-lg font-extrabold text-slate-900">
                  کد تایید پیامکی را وارد کنید
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  کد ۶ رقمی ارسال‌شده به شماره
                </p>
                <button
                  type="button"
                  onClick={() => setPhase('auth')}
                  className="inline-flex items-center gap-1.5 mt-1 text-sm font-bold text-slate-700 hover:text-[#0F7B33]"
                >
                  <span dir="ltr" className="tabular-nums">
                    {formatIranPhoneDisplay(phoneInput)}
                  </span>
                  <Pencil className="w-3.5 h-3.5 text-[#0F7B33]" />
                </button>
              </div>

              {/* 6-digit OTP boxes */}
              <div dir="ltr" className="grid grid-cols-6 gap-2 mb-4">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    maxLength={6}
                    aria-label={`رقم ${toPersianDigits(idx + 1)} کد تایید`}
                    value={digit}
                    onChange={(e) => handleOtpInputChange(idx, e.target.value)}
                    onPaste={(e) => {
                      const pasted = e.clipboardData?.getData('text') || '';
                      const extracted = extractOtpDigits(pasted);
                      if (extracted.length > 1) {
                        e.preventDefault();
                        applyAutofilledOtp(extracted);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !digit && idx > 0) {
                        otpRefs.current[idx - 1]?.focus();
                      }
                    }}
                    className={`h-12 text-center text-lg font-bold rounded-xl border bg-white focus:outline-none tabular-nums ${
                      digit
                        ? 'border-[#0F7B33] text-slate-900 bg-[#F5FBF6]'
                        : 'border-slate-200 text-slate-900 focus:border-[#0F7B33]'
                    }`}
                  />
                ))}
              </div>

              {otpError && (
                <p role="alert" className="text-xs text-red-600 text-center mb-3 leading-5">
                  {otpError}
                </p>
              )}

              <div className="text-center text-xs text-slate-500 mb-4 tabular-nums">
                {secondsLeft > 0 ? (
                  <span>
                    ارسال دوباره کد تا{' '}
                    <strong className="text-[#0F7B33]">{formatTimer(secondsLeft)}</strong>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={isSendingOtp}
                    onClick={() => void dispatchOtp()}
                    className="font-bold text-[#0F7B33] hover:underline disabled:opacity-50"
                  >
                    {isSendingOtp ? 'در حال ارسال مجدد...' : 'ارسال مجدد کد تایید'}
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={isVerifyingOtp}
                onClick={() => void handleVerifyOtp()}
                className="w-full h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold shadow-sm hover:bg-[#0A5F26] disabled:opacity-60 transition mb-4"
              >
                {isVerifyingOtp ? 'در حال بررسی کد...' : 'تایید و ورود به زبیلو'}
              </button>

              {otpNotice && (
                <div className="rounded-2xl bg-[#F3F8F4] p-3.5 flex items-center justify-between gap-3 mb-4">
                  <div className="text-xs leading-5">
                    <p className="font-bold text-[#0F7B33]">پیامک تایید ارسال شد</p>
                    <p className="text-slate-600">{otpNotice}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      در صورت پشتیبانی گوشی، کد پیامکی به‌صورت خودکار خوانده می‌شود.
                    </p>
                  </div>
                  <ShieldCheck className="w-7 h-7 text-[#0F7B33] shrink-0" />
                </div>
              )}

              {/* Touch Keypad */}
              <div dir="ltr" className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleKeypadDigit(num)}
                    className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-base font-bold text-slate-900 tabular-nums transition"
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setOtpDigits(['', '', '', '', '', ''])}
                  className="h-11 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-500"
                >
                  پاک کردن
                </button>
                <button
                  type="button"
                  onClick={() => handleKeypadDigit('0')}
                  className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-base font-bold text-slate-900 tabular-nums transition"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handleKeypadBackspace}
                  aria-label="حذف رقم آخر"
                  className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
