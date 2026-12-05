import React, { useEffect, useState } from 'react';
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
  formatIranPhoneDisplay,
  isValidIranPhone,
  normalizeIranPhone,
  toEnglishDigits,
  toPersianDigits,
} from '../lib/storeLogic';
import { sendOtpCode, verifyOtpCode } from '../lib/zabiloApi';
import { ZabiloLogo } from './ZabiloVisuals';

interface OnboardingAuthScreenProps {
  onAuthenticated: (user: { name: string; phone: string }) => void;
}

export const OnboardingAuthScreen: React.FC<OnboardingAuthScreenProps> = ({
  onAuthenticated,
}) => {
  const [phase, setPhase] = useState<'splash' | 'auth' | 'otp'>('splash');
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [phoneInput, setPhoneInput] = useState('09121234567');
  const [fullName, setFullName] = useState('احمد رضایی');
  const [phoneError, setPhoneError] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['1', '2', '3', '4', '5', '6']);
  const [otpError, setOtpError] = useState('');
  const [otpNotice, setOtpNotice] = useState('');
  const [isDemoOtp, setIsDemoOtp] = useState(true);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(105);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    if (phase !== 'splash') return;
    const timer = window.setTimeout(() => setPhase('auth'), 1300);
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
    setIsSendingOtp(true);
    setPhoneError('');
    setOtpError('');
    try {
      const res = await sendOtpCode(phoneInput);
      if (!res.ok) {
        setPhoneError(res.message || 'خطا در ارسال کد تایید.');
        setIsSendingOtp(false);
        return false;
      }
      const demoMode = Boolean(res.demo);
      setIsDemoOtp(demoMode);
      setOtpNotice(res.message);
      setOtpDigits(
        demoMode ? ['1', '2', '3', '4', '5', '6'] : ['', '', '', '', '', '']
      );
      setSecondsLeft(105);
      setPhase('otp');
      return true;
    } catch {
      setIsDemoOtp(true);
      setOtpDigits(['1', '2', '3', '4', '5', '6']);
      setSecondsLeft(105);
      setPhase('otp');
      return true;
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleSubmitPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidIranPhone(phoneInput)) {
      setPhoneError('لطفاً یک شماره موبایل معتبر ۱۱ رقمی (مانند ۰۹۱۲۱۲۳۴۵۶۷) وارد کنید.');
      return;
    }
    await dispatchOtp();
  };

  const handleVerifyOtp = async () => {
    const code = otpDigits.join('');
    if (code.length < 6) {
      setOtpError('لطفاً هر ۶ رقم کد تایید را وارد کنید.');
      return;
    }
    setOtpError('');
    setIsVerifyingOtp(true);
    try {
      const res = await verifyOtpCode(phoneInput, code);
      if (!res.ok) {
        setOtpError(res.message || 'کد تایید واردشده صحیح یا معتبر نیست.');
        return;
      }
      const resolvedName =
        res.customer?.name?.trim() ||
        (authTab === 'register' && fullName.trim() ? fullName.trim() : 'احمد رضایی');
      onAuthenticated({
        name: resolvedName,
        phone: res.customer?.phone || normalizeIranPhone(phoneInput),
      });
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleKeypadDigit = (digit: string) => {
    setOtpError('');
    const nextIdx = otpDigits.findIndex((d) => d === '');
    if (nextIdx === -1) return;
    const copy = [...otpDigits];
    copy[nextIdx] = digit;
    setOtpDigits(copy);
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
      <div className="min-h-screen bg-white flex flex-col items-center justify-between py-14 px-6 relative overflow-hidden">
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
          <span className="w-2.5 h-2.5 rounded-full bg-[#D8E9DD]" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6FAF7] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-sm border border-[#E5EFE8] overflow-hidden">
        {/* Top utility bar */}
        <div className="flex items-center justify-between px-5 pt-5 pb-2">
          {phase === 'otp' ? (
            <button
              type="button"
              onClick={() => setPhase('auth')}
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
              <span>نیاز به راهنما دارید؟</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onAuthenticated({ name: 'احمد رضایی', phone: '09121234567' })
            }
            className="text-xs font-medium text-slate-500 hover:text-[#0F7B33] min-h-[44px] px-2"
          >
            ورود مهمان
          </button>
        </div>

        {helpOpen && (
          <div className="mx-5 mb-3 rounded-2xl bg-[#EFF7F1] p-3 text-xs text-[#18522B] leading-6">
            برای ورود آزمایشی، شماره پیش‌فرض ۰۹۱۲۱۲۳۴۵۶۷ و کد ۶ رقمی ۱۲۳۴۵۶ آماده است. همچنین می‌توانید با هر شماره موبایل ایران وارد شوید.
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
                  onClick={() => setAuthTab('login')}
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
                  onClick={() => setAuthTab('register')}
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
                    ? 'ورود یا ثبت‌نام با موبایل'
                    : 'ساخت حساب کاربری زبیلو'}
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  برای ادامه، شماره موبایل خود را وارد کنید.
                </p>
              </div>

              <form onSubmit={handleSubmitPhone} className="space-y-4">
                {authTab === 'register' && (
                  <div>
                    <label htmlFor="zabilo-name" className="sr-only">
                      نام و نام خانوادگی
                    </label>
                    <input
                      id="zabilo-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="نام و نام خانوادگی (مثلاً احمد رضایی)"
                      className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 focus:outline-none focus:border-[#0F7B33]"
                    />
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
                    <span className="w-10 h-10 rounded-xl bg-[#E9F5EC] text-[#0F7B33] flex items-center justify-center shrink-0">
                      <Phone className="w-4 h-4" />
                    </span>
                    <input
                      id="zabilo-phone"
                      type="tel"
                      inputMode="tel"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        setPhoneError('');
                      }}
                      placeholder="0912 123 4567"
                      className="flex-1 px-3 py-2 text-center text-sm font-medium text-slate-900 focus:outline-none tabular-nums"
                    />
                    <span className="px-2.5 text-sm font-semibold text-slate-600 border-l border-slate-200">
                      +98
                    </span>
                  </div>
                  {phoneError && (
                    <p className="text-xs text-red-600 mt-1.5 text-center">{phoneError}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSendingOtp}
                  className="w-full h-12 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold shadow-sm hover:bg-[#0A5F26] disabled:opacity-60 active:scale-[0.99] transition"
                >
                  {isSendingOtp ? 'در حال ارسال کد تایید...' : 'ادامه'}
                </button>
              </form>

              <div className="flex items-center justify-center gap-2 text-xs text-slate-500 mt-4">
                <ShieldCheck className="w-4 h-4 text-[#0F7B33] shrink-0" />
                <span>شماره موبایل شما محفوظ و محرمانه خواهد ماند.</span>
              </div>

              <div className="flex items-center gap-3 my-5">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-xs text-slate-400">یا با حساب کاربری</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onAuthenticated({ name: 'احمد رضایی', phone: '09121234567' })
                  }
                  className="w-full h-11 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center gap-2.5 text-sm font-medium text-slate-800 transition"
                >
                  <User className="w-4 h-4 text-[#0F7B33]" />
                  <span>ادامه با حساب کاربری</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAuthenticated({ name: 'احمد رضایی', phone: '09121234567' })
                  }
                  className="w-full h-11 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center gap-2.5 text-sm font-medium text-slate-800 transition"
                >
                  <span className="w-5 h-5 rounded-full bg-slate-100 text-[#0F7B33] font-bold text-xs flex items-center justify-center">
                    G
                  </span>
                  <span>ادامه با گوگل</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="text-center mb-5">
                <h1 className="text-lg font-extrabold text-slate-900">
                  کد تایید را وارد کنید
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  کد ۶ رقمی ارسال شده به شماره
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
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    aria-label={`رقم ${toPersianDigits(idx + 1)} کد تایید`}
                    value={digit}
                    onChange={(e) => {
                      const val = toEnglishDigits(e.target.value).replace(/\D/g, '').slice(-1);
                      const next = [...otpDigits];
                      next[idx] = val;
                      setOtpDigits(next);
                      setOtpError('');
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
                <p className="text-xs text-red-600 text-center mb-3">{otpError}</p>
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

              <div className="rounded-2xl bg-[#F3F8F4] p-3.5 flex items-center justify-between gap-3 mb-4">
                <div className="text-xs leading-5">
                  <p className="font-bold text-[#0F7B33]">
                    {isDemoOtp ? 'کد آزمایشی آماده است' : 'پیامک تایید ارسال شد'}
                  </p>
                  <p className="text-slate-600">
                    {otpNotice ||
                      (isDemoOtp
                        ? 'حالت آزمایشی فعال است. کد ۱۲۳۴۵۶ برای ورود آماده است.'
                        : 'کد ۶ رقمی ارسال‌شده به شماره موبایل خود را وارد کنید.')}
                  </p>
                </div>
                <ShieldCheck className="w-8 h-8 text-[#0F7B33] shrink-0" />
              </div>

              {/* Touch Keypad matching screenshot */}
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
