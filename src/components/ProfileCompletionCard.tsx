import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  Gift,
  Lock,
  MapPin,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {
  GENDER_OPTIONS,
  HOUSEHOLD_SIZE_OPTIONS,
  JALALI_BIRTH_MONTH_LABELS,
  PROFILE_COMPLETION_LABELS,
  PROFILE_INTEREST_OPTIONS,
  computeProfileCompletion,
  getJalaliMonthMaxDays,
  isValidCoordinatePair,
  toPersianDigits,
  type DeliveryAddress,
  type ExtendedProfileData,
  type ProfileBirthdayValue,
  type ProfileCompletionFieldKey,
  type ProfileGender,
  type ProfileHouseholdSize,
  type ProfileInterestSlug,
} from '../lib/storeLogic';
import { getExtendedCustomerProfile, saveExtendedCustomerProfile } from '../lib/zabiloApi';

interface ProfileCompletionCardProps {
  userName: string;
  userEmail?: string;
  addresses: DeliveryAddress[];
  rewardConfigEnabled?: boolean;
  rewardConfigPoints?: number;
  onOpenAddresses: () => void;
  onRewardAwarded?: (points: number) => void;
  onProfileSynced?: (payload: { name?: string; email?: string }) => void;
}

const CURRENT_APPROX_JALALI_YEAR = 1405;
const JALALI_BIRTH_YEARS: number[] = (() => {
  const arr: number[] = [];
  for (let y = CURRENT_APPROX_JALALI_YEAR - 10; y >= 1310; y--) {
    arr.push(y);
  }
  return arr;
})();

export const ProfileCompletionCard: React.FC<ProfileCompletionCardProps> = ({
  userName,
  userEmail = '',
  addresses,
  rewardConfigEnabled = false,
  rewardConfigPoints = 50,
  onOpenAddresses,
  onRewardAwarded,
  onProfileSynced,
}) => {
  const [profile, setProfile] = useState<ExtendedProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Editable draft fields (all optional except name at signup)
  const [nameDraft, setNameDraft] = useState(userName);
  const [emailDraft, setEmailDraft] = useState(userEmail);
  const [genderDraft, setGenderDraft] = useState<ProfileGender>('');
  const [householdDraft, setHouseholdDraft] = useState<ProfileHouseholdSize>('');
  const [interestsDraft, setInterestsDraft] = useState<ProfileInterestSlug[]>([]);
  const [birthYear, setBirthYear] = useState<number>(0);
  const [birthMonth, setBirthMonth] = useState<number>(0);
  const [birthDay, setBirthDay] = useState<number>(0);

  const hasLocalMappedAddress = useMemo(
    () => (addresses || []).some((a) => isValidCoordinatePair(a.lat, a.lng)),
    [addresses]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await getExtendedCustomerProfile();
        if (!active) return;
        if (res.ok) {
          setProfile(res);
          if (res.rewardAwarded && (res.awardedPoints || 0) > 0) {
            setSuccessMsg(
              `تبریک! ${toPersianDigits(res.awardedPoints || 0)} امتیاز تکمیل پروفایل به باشگاه مشتریان شما اضافه شد.`
            );
            onRewardAwarded?.(res.awardedPoints || 0);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addresses.length]);

  const effectiveBirthday: ProfileBirthdayValue | null = profile?.birthday || null;
  const effectiveCompletion = useMemo(
    () =>
      computeProfileCompletion({
        name: userName || profile?.name || '',
        email: userEmail || profile?.email || '',
        birthday: effectiveBirthday,
        hasMappedAddress: hasLocalMappedAddress || Boolean(profile?.hasMappedAddress),
        gender: profile?.gender || '',
        householdSize: profile?.householdSize || '',
        interests: profile?.interests || [],
      }),
    [userName, userEmail, effectiveBirthday, hasLocalMappedAddress, profile]
  );

  const maxDayForDraft = useMemo(() => {
    if (!birthMonth) return 31;
    return getJalaliMonthMaxDays(birthYear || 1370, birthMonth);
  }, [birthYear, birthMonth]);

  useEffect(() => {
    if (birthDay > maxDayForDraft) {
      setBirthDay(maxDayForDraft);
    }
  }, [birthDay, maxDayForDraft]);

  const rewardEnabled = Boolean(profile ? profile.rewardEnabled : rewardConfigEnabled);
  const rewardPoints = Number(profile ? profile.rewardPoints : rewardConfigPoints) || 0;
  const rewardClaimed = Boolean(profile?.rewardClaimed);

  const openModal = () => {
    setNameDraft(userName || profile?.name || '');
    setEmailDraft(userEmail || profile?.email || '');
    setGenderDraft(profile?.gender || '');
    setHouseholdDraft(profile?.householdSize || '');
    setInterestsDraft(profile?.interests ? [...profile.interests] : []);
    if (profile?.birthday) {
      setBirthYear(profile.birthday.year);
      setBirthMonth(profile.birthday.month);
      setBirthDay(profile.birthday.day);
    } else {
      setBirthYear(0);
      setBirthMonth(0);
      setBirthDay(0);
    }
    setErrorMsg('');
    setSuccessMsg('');
    setModalOpen(true);
  };

  const toggleInterest = (slug: ProfileInterestSlug) => {
    setInterestsDraft((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const hasAnyBirthPart = birthYear > 0 || birthMonth > 0 || birthDay > 0;
    if (hasAnyBirthPart && (!birthYear || !birthMonth || !birthDay)) {
      setErrorMsg('برای ثبت تاریخ تولد شمسی، هر سه گزینه روز، ماه و سال را انتخاب کنید یا همه را خالی بگذارید.');
      return;
    }

    const cleanEmail = emailDraft.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('فرمت ایمیل واردشده صحیح نیست.');
      return;
    }

    const birthdayPayload: ProfileBirthdayValue | null = hasAnyBirthPart
      ? { year: birthYear, month: birthMonth, day: birthDay, calendarType: 'jalali' }
      : null;

    setSaving(true);
    try {
      const res = await saveExtendedCustomerProfile({
        name: nameDraft.trim() || undefined,
        email: cleanEmail || undefined,
        gender: genderDraft,
        householdSize: householdDraft,
        interests: interestsDraft,
        birthday: profile?.birthdayLocked ? undefined : birthdayPayload,
      });

      if (!res.ok) {
        setErrorMsg(res.message || 'ذخیره اطلاعات انجام نشد. لطفاً دوباره تلاش کنید.');
        return;
      }

      setProfile(res);
      if (res.name || res.email) {
        onProfileSynced?.({ name: res.name, email: res.email });
      }
      if (res.rewardAwarded && (res.awardedPoints || 0) > 0) {
        setSuccessMsg(
          `پروفایل شما کامل شد! ${toPersianDigits(res.awardedPoints || 0)} امتیاز هدیه به باشگاه مشتریان شما اضافه شد.`
        );
        onRewardAwarded?.(res.awardedPoints || 0);
      } else if (res.birthdayWarning) {
        setSuccessMsg(`اطلاعات ذخیره شد. (${res.birthdayWarning})`);
      } else {
        setSuccessMsg('اطلاعات پروفایل با موفقیت ذخیره شد.');
      }
      if (!res.rewardAwarded && !res.birthdayWarning) {
        setModalOpen(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleChipClick = (field: ProfileCompletionFieldKey) => {
    if (field === 'address') {
      onOpenAddresses();
      return;
    }
    openModal();
  };

  if (loading && effectiveCompletion.percent === 0) {
    return null;
  }

  const isComplete = effectiveCompletion.percent >= 100;

  return (
    <>
      <section className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3 overflow-hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                isComplete ? 'bg-[#E9F5EC] text-[#0F7B33]' : 'bg-[#EFF7F1] text-[#0F7B33]'
              }`}
            >
              {isComplete ? <CheckCircle2 className="w-5 h-5" /> : <UserCheck className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900">
                {isComplete ? 'پروفایل شما کامل است' : 'تکمیل پروفایل کاربری'}
              </h2>
              <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                {isComplete
                  ? rewardClaimed
                    ? 'امتیاز هدیه تکمیل پروفایل برای شما ثبت شده است.'
                    : 'همه اطلاعات اختیاری شما تکمیل شده است.'
                  : 'همه موارد زیر اختیاری است و برای ارسال پیشنهادهای بهتر استفاده می‌شود.'}
              </p>
            </div>
          </div>

          <span className="text-sm font-black text-[#0F7B33] tabular-nums shrink-0">
            {toPersianDigits(effectiveCompletion.percent)}٪
          </span>
        </div>

        {/* Progress Bar */}
        <div
          className="h-2.5 rounded-full bg-slate-100 overflow-hidden"
          role="progressbar"
          aria-valuenow={effectiveCompletion.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="درصد تکمیل پروفایل"
        >
          <div
            className="h-full rounded-full bg-[#0F7B33] transition-all duration-300"
            style={{ width: `${effectiveCompletion.percent}%` }}
          />
        </div>

        {rewardEnabled && rewardPoints > 0 && !rewardClaimed && !isComplete && (
          <div className="flex items-center gap-2 rounded-2xl bg-[#EFF7F1] border border-[#0F7B33]/15 px-3 py-2 text-xs text-[#0A5F26]">
            <Gift className="w-4 h-4 shrink-0" />
            <span className="font-semibold">
              با رسیدن به ۱۰۰٪، <strong>{toPersianDigits(rewardPoints)} امتیاز</strong> باشگاه مشتریان هدیه می‌گیرید (یک‌بار).
            </span>
          </div>
        )}

        {successMsg && !modalOpen && (
          <div className="flex items-center gap-2 rounded-2xl bg-[#E9F5EC] px-3 py-2 text-xs font-bold text-[#0A5F26]">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {!isComplete && effectiveCompletion.missingFields.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {effectiveCompletion.missingFields.slice(0, 4).map((field) => (
              <button
                key={field}
                type="button"
                onClick={() => handleChipClick(field)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#0F7B33]/40 hover:text-[#0F7B33] transition"
              >
                {field === 'address' && <MapPin className="w-3 h-3" />}
                <span>{PROFILE_COMPLETION_LABELS[field]}</span>
              </button>
            ))}
            {effectiveCompletion.missingFields.length > 4 && (
              <span className="inline-flex items-center px-2 py-1 text-[11px] font-medium text-slate-400">
                +{toPersianDigits(effectiveCompletion.missingFields.length - 4)} مورد دیگر
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={openModal}
          className="w-full h-10 rounded-2xl border border-[#0F7B33]/25 bg-[#F4F9F5] text-[#0F7B33] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#E9F5EC] transition"
        >
          <span>{isComplete ? 'مشاهده یا ویرایش اطلاعات تکمیلی' : 'تکمیل پروفایل'}</span>
          <ChevronLeft className="w-4 h-4" />
        </button>
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="تکمیل اطلاعات پروفایل"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">تکمیل پروفایل</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  همه فیلدها اختیاری هستند؛ هر موردی را مایل بودید تکمیل کنید.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="بستن"
                className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-5 space-y-5">
              {/* Name */}
              <div className="space-y-1.5">
                <label htmlFor="pc-name" className="block text-xs font-bold text-slate-700">
                  نام و نام خانوادگی
                </label>
                <input
                  id="pc-name"
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="مثلاً علی رضایی"
                  className="w-full h-11 rounded-2xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:outline-none focus:border-[#0F7B33]"
                />
              </div>

              {/* Jalali Birthday */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">تاریخ تولد شمسی (اختیاری)</span>
                  {profile?.birthdayLocked && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                      <Lock className="w-3 h-3" />
                      ثبت شده
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    aria-label="روز تولد"
                    disabled={Boolean(profile?.birthdayLocked)}
                    value={birthDay}
                    onChange={(e) => setBirthDay(Number(e.target.value) || 0)}
                    className="h-11 rounded-2xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-[#0F7B33]"
                  >
                    <option value={0}>روز</option>
                    {Array.from({ length: maxDayForDraft }, (_, idx) => idx + 1).map((d) => (
                      <option key={d} value={d}>
                        {toPersianDigits(d)}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="ماه تولد"
                    disabled={Boolean(profile?.birthdayLocked)}
                    value={birthMonth}
                    onChange={(e) => setBirthMonth(Number(e.target.value) || 0)}
                    className="h-11 rounded-2xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-[#0F7B33]"
                  >
                    <option value={0}>ماه</option>
                    {JALALI_BIRTH_MONTH_LABELS.map((label, idx) => (
                      <option key={label} value={idx + 1}>
                        {label}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="سال تولد"
                    disabled={Boolean(profile?.birthdayLocked)}
                    value={birthYear}
                    onChange={(e) => setBirthYear(Number(e.target.value) || 0)}
                    className="h-11 rounded-2xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-[#0F7B33]"
                  >
                    <option value={0}>سال</option>
                    {JALALI_BIRTH_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {toPersianDigits(y)}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-[11px] text-slate-400">
                  برای دریافت هدیه و تخفیف ویژه روز تولدتان استفاده می‌شود.
                </p>
              </div>

              {/* Optional Gender */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-slate-700">جنسیت (اختیاری)</span>
                <div className="grid grid-cols-3 gap-2">
                  {GENDER_OPTIONS.map((opt) => {
                    const active = genderDraft === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setGenderDraft(active ? '' : opt.value)}
                        className={`h-10 rounded-2xl border text-[11px] font-bold transition px-2 ${
                          active
                            ? 'border-[#0F7B33] bg-[#EFF7F1] text-[#0F7B33]'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-[#0F7B33]/35'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label htmlFor="pc-email" className="block text-xs font-bold text-slate-700">
                  ایمیل (اختیاری)
                </label>
                <input
                  id="pc-email"
                  type="email"
                  dir="ltr"
                  value={emailDraft}
                  onChange={(e) => setEmailDraft(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full h-11 rounded-2xl border border-slate-200 px-3.5 text-sm text-left text-slate-900 focus:outline-none focus:border-[#0F7B33]"
                />
              </div>

              {/* Household Size */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-slate-700">
                  تعداد نفرات خانوار (اختیاری)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {HOUSEHOLD_SIZE_OPTIONS.map((opt) => {
                    const active = householdDraft === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setHouseholdDraft(active ? '' : opt.value)}
                        className={`h-10 rounded-2xl border text-xs font-bold transition ${
                          active
                            ? 'border-[#0F7B33] bg-[#EFF7F1] text-[#0F7B33]'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-[#0F7B33]/35'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Shopping Interests */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-slate-700">
                  علاقه‌مندی‌های خرید (اختیاری — چندانتخابی)
                </span>
                <div className="flex flex-wrap gap-2">
                  {PROFILE_INTEREST_OPTIONS.map((opt) => {
                    const active = interestsDraft.includes(opt.slug);
                    return (
                      <button
                        key={opt.slug}
                        type="button"
                        onClick={() => toggleInterest(opt.slug)}
                        className={`inline-flex items-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-semibold transition ${
                          active
                            ? 'border-[#0F7B33] bg-[#EFF7F1] text-[#0F7B33]'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-[#0F7B33]/35'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mapped Address Shortcut */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin
                    className={`w-4 h-4 shrink-0 ${
                      hasLocalMappedAddress || profile?.hasMappedAddress
                        ? 'text-[#0F7B33]'
                        : 'text-slate-400'
                    }`}
                  />
                  <span className="text-xs font-bold text-slate-800 truncate">
                    {hasLocalMappedAddress || profile?.hasMappedAddress
                      ? 'آدرس روی نقشه ثبت شده است'
                      : 'آدرس روی نقشه ثبت نشده است'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    onOpenAddresses();
                  }}
                  className="text-xs font-bold text-[#0F7B33] shrink-0 hover:underline"
                >
                  {hasLocalMappedAddress || profile?.hasMappedAddress ? 'مدیریت' : 'ثبت آدرس'}
                </button>
              </div>

              {errorMsg && (
                <p role="alert" className="text-xs text-red-700 bg-rose-50 rounded-2xl px-3.5 py-2.5">
                  {errorMsg}
                </p>
              )}

              {successMsg && (
                <div className="flex items-center gap-2 text-xs font-bold text-[#0A5F26] bg-[#E9F5EC] rounded-2xl px-3.5 py-2.5">
                  <Award className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-11 rounded-2xl bg-[#0F7B33] text-white text-sm font-bold hover:bg-[#0A5F26] disabled:opacity-60 transition"
                >
                  {saving ? 'در حال ذخیره...' : 'ذخیره اطلاعات تکمیلی'}
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 h-11 rounded-2xl bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200 transition"
                >
                  بستن
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
