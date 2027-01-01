import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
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
import {
  sendOtpCode,
  updateUserProfile,
  verifyOtpCode,
  type CustomerProfile,
} from '../lib/zabiloApi';

interface OnboardingAuthScreenProps {
  onAuthenticated: (user: CustomerProfile) => void;
}

export const OnboardingAuthScreen: React.FC<OnboardingAuthScreenProps> = ({
  onAuthenticated,
}) => {
  const [phase, setPhase] = useState<'auth' | 'otp' | 'complete-profile'>('auth');
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpError, setOtpError] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(120);
  const [helpOpen, setHelpOpen] = useState(false);
  const [verifiedCustomer, setVerifiedCustomer] = useState<CustomerProfile | null>(null);
  const [fullName, setFullName] = useState('');
  const [profileError, setProfileError] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const verifyingLockRef = useRef(false);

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
        const res = await verifyOtpCode(phoneInput, code);
        if (!res.ok) {
          setOtpError(res.message || 'کد تایید واردشده صحیح یا معتبر نیست.');
          return;
        }

        const resolvedName = (res.customer?.name || '').trim();
        const customerPayload: CustomerProfile = {
          name: resolvedName || 'کاربر زبیلو',
          phone: res.customer?.phone || normalizeIranPhone(phoneInput),
          email: res.customer?.email || '',
          avatar: res.customer?.avatar || '',
          walletBalance:
            typeof res.customer?.walletBalance === 'number'
              ? res.customer.walletBalance
              : undefined,
          addresses: Array.isArray(res.customer?.addresses)
            ? res.customer.addresses
            : undefined,
        };

        const needsNameCompletion =
          res.isNewUser === true ||
          resolvedName === '' ||
          resolvedName === 'کاربر زبیلو';

        if (needsNameCompletion) {
          setVerifiedCustomer(customerPayload);
          setFullName('');
          setProfileError('');
          setPhase('complete-profile');
          window.setTimeout(() => nameInputRef.current?.focus(), 80);
          return;
        }

        onAuthenticated(customerPayload);
      } catch {
        setOtpError('ارتباط با زبیلو برقرار نشد. لطفاً اتصال اینترنت گوشی خود را بررسی کنید.');
      } finally {
        verifyingLockRef.current = false;
        setIsVerifyingOtp(false);
      }
    },
    [onAuthenticated, otpDigits, phoneInput]
  );

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.replace(/\s+/g, ' ').trim();
    if (cleanName.length < 2) {
      setProfileError('لطفاً نام و نام خانوادگی خود را به‌صورت کامل وارد کنید.');
      return;
    }
    if (cleanName.length > 80) {
      setProfileError('نام و نام خانوادگی نباید بیش از ۸۰ کاراکتر باشد.');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setProfileError(
        'دستگاه شما به اینترنت متصل نیست. لطفاً اینترنت خود را روشن کنید و دوباره تلاش کنید.'
      );
      return;
    }
    if (!verifiedCustomer) return;

    setIsSavingProfile(true);
    setProfileError('');
    try {
      const saveRes = await updateUserProfile({
        name: cleanName,
        email: verifiedCustomer.email || '',
        avatar: verifiedCustomer.avatar || '',
      });
      if (!saveRes.ok) {
        setProfileError(
          saveRes.message || 'ذخیره اطلاعات ثبت‌نام ناموفق بود. لطفاً دوباره تلاش کنید.'
        );
        return;
      }

      onAuthenticated({
        name: saveRes.customer?.name?.trim() || cleanName,
        phone: saveRes.customer?.phone || verifiedCustomer.phone,
        email: saveRes.customer?.email ?? verifiedCustomer.email ?? '',
        avatar: saveRes.customer?.avatar ?? verifiedCustomer.avatar ?? '',
        walletBalance:
          typeof saveRes.customer?.walletBalance === 'number'
            ? saveRes.customer.walletBalance
            : verifiedCustomer.walletBalance,
        addresses: Array.isArray(saveRes.customer?.addresses)
          ? saveRes.customer.addresses
          : verifiedCustomer.addresses,
      });
    } catch {
      setProfileError('ارتباط با زبیلو برقرار نشد. لطفاً دوباره تلاش کنید.');
    } finally {
      setIsSavingProfile(false);
    }
  };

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

  return (
    <div className="min-h-screen bg-[#F6FAF7] flex items-center justify-center pt-[calc(var(--zabilo-safe-top)+16px)] pb-6 px-4 sm:px-6">
      <div className="w-full max-w-md lg:max-w-4xl bg-white rounded-3xl shadow-sm border border-[#E5EFE8] overflow-hidden lg:grid lg:grid-cols-12 lg:items-stretch">
        {/* Desktop Brand Showcase Panel */}
        <div className="hidden lg:flex lg:col-span-6 relative flex-col justify-between p-8 text-white overflow-hidden bg-[#0F7B33]">
          <img
            src="/src/assets/images/hero_veggie_basket_1796286039427.jpg"
            alt="خرید تازه روزمره از فروشگاه اینترنتی زبیلو"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#082B13]/92 via-[#0A3D1C]/78 to-[#0F7B33]/65" />

          <div className="relative z-10 space-y-2">
            <span className="text-3xl font-black tracking-tight text-white">زبیلو</span>
            <p className="text-sm text-emerald-100 font-semibold">
              فروشگاه اینترنتی اقلام روزمره منزل
            </p>
          </div>

          <div className="relative z-10 space-y-4">
            <h2 className="text-2xl font-extrabold leading-snug text-white">
              خرید آسان، تازه و سریع؛ یکپارچه در وب‌سایت و اپلیکیشن
            </h2>
            <ul className="space-y-2.5 text-sm text-emerald-50/95">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#86EFAC] shrink-0" />
                <span>ارسال سریع با بسته‌بندی بهداشتی درب منزل</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#86EFAC] shrink-0" />
                <span>پیگیری لحظه‌ای سفارش، کیف پول و آدرس‌های ذخیره</span>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#86EFAC] shrink-0" />
                <span>ورود سریع و امن با کد تایید پیامکی</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Auth Form Column */}
        <div className="lg:col-span-6 flex flex-col justify-between">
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
          ) : phase === 'complete-profile' ? (
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F7B33] min-h-[44px]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>شماره تایید شد</span>
            </div>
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
            شماره موبایل خود را بدون صفر اول (مانند 9123456789) وارد کنید. کد تایید ۶ رقمی برایتان پیامک می‌شود؛ اگر عضو جدید باشید در مرحله بعد نام و نام خانوادگی را وارد می‌کنید.
          </div>
        )}

        <div className="px-6 pb-8 pt-2">
          <div className="mb-6 text-center">
            <div className="text-2xl font-black tracking-tight text-[#0F7B33]">زبیلو</div>
            <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
              خرید آسان، تازه و سریع
            </p>
          </div>

          {phase === 'auth' ? (
            <>
              <div className="text-center mb-6">
                <h1 className="text-lg font-extrabold text-slate-900">
                  ورود یا ثبت‌نام
                </h1>
                <p className="text-xs text-slate-500 mt-1.5 leading-5">
                  شماره موبایل خود را وارد کنید؛ کد تایید از طریق پیامک برای شما ارسال خواهد شد.
                </p>
              </div>

              <form onSubmit={handleSubmitPhone} className="space-y-4">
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
                  {isSendingOtp ? 'در حال ارسال پیامک...' : 'ادامه و دریافت کد تایید'}
                </button>
              </form>

              <div className="flex items-center justify-center gap-2 text-xs text-slate-500 mt-5">
                <ShieldCheck className="w-4 h-4 text-[#0F7B33] shrink-0" />
                <span>احراز هویت امن از طریق سامانه پیامکی</span>
              </div>
            </>
          ) : phase === 'otp' ? (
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
                {isVerifyingOtp ? 'در حال بررسی کد...' : 'تایید و ادامه'}
              </button>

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
          ) : (
            <>
              <div className="text-center mb-6">
                <h1 className="text-lg font-extrabold text-slate-900">
                  تکمیل ثبت‌نام
                </h1>
                <p className="text-xs text-slate-500 mt-1.5 leading-5">
                  شماره{' '}
                  <span dir="ltr" className="font-bold text-slate-700 tabular-nums">
                    {formatIranPhoneDisplay(phoneInput)}
                  </span>{' '}
                  هنوز عضو زبیلو نیست. لطفاً نام و نام خانوادگی خود را وارد کنید.
                </p>
              </div>

              <form onSubmit={handleCompleteProfile} className="space-y-4">
                <div>
                  <label htmlFor="zabilo-complete-name" className="sr-only">
                    نام و نام خانوادگی
                  </label>
                  <div className="flex items-center rounded-2xl border border-slate-200 bg-white px-2.5 py-2 focus-within:border-[#0F7B33] focus-within:ring-2 focus-within:ring-[#0F7B33]/15">
                    <span className="w-10 h-10 rounded-xl bg-[#E9F5EC] text-[#0F7B33] flex items-center justify-center shrink-0">
                      <User className="w-4 h-4" />
                    </span>
                    <input
                      ref={nameInputRef}
                      id="zabilo-complete-name"
                      type="text"
                      maxLength={80}
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        setProfileError('');
                      }}
                      placeholder="نام و نام خانوادگی"
                      className="flex-1 min-w-0 px-3 py-2 text-right text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                  {profileError && (
                    <p
                      role="alert"
                      className="text-xs text-red-600 mt-2 text-center leading-5"
                    >
                      {profileError}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="w-full h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold shadow-sm hover:bg-[#0A5F26] disabled:opacity-60 active:scale-[0.99] transition"
                >
                  {isSavingProfile ? 'در حال ثبت اطلاعات...' : 'تکمیل ثبت‌نام و ورود به زبیلو'}
                </button>
              </form>
            </>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};
