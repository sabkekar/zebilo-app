/**
 * Zabilo Loyalty Club — Phase 3 Pure, Unit-Testable Logic
 * Mirrors the exact server-authoritative rules in wordpress-plugin/zabilo-wp-bridge/includes/loyalty/*.php.
 */

export interface WheelPrizeSegment {
  id: number;
  index: number;
  label: string;
  colorHex: string;
  prizeType:
    | 'points'
    | 'bonus_points'
    | 'coupon_percent'
    | 'coupon_fixed'
    | 'free_shipping'
    | 'gift_product'
    | 'free_spin'
    | 'no_win';
  prizeValue: number;
  inStock: boolean;
  chancePercent: number;
}

export interface WheelViewModel {
  id: number;
  title: string;
  description: string;
  bgImageUrl?: string;
  spinCostPoints: number;
  minTierRank: number;
  minPointsRequired: number;
  perUserLimit: number;
  isVipOnly: boolean;
  eligible: boolean;
  ticketsRemaining: number;
  vipBoostPercent: number;
  vipBoostNote: string;
  prizes: WheelPrizeSegment[];
}

export interface ChainMissionStep {
  stepOrder: number;
  title: string;
  stepType: string;
  targetValue: number;
  stepPoints: number;
}

export interface ChainMissionItem {
  id: number;
  title: string;
  description: string;
  finalRewardType: string;
  finalRewardValue: number;
  currentStepOrder: number;
  stepProgress: number;
  isCompleted: boolean;
  completedSteps: number[];
  steps: ChainMissionStep[];
}

export interface CommunityChallengeItem {
  id: number;
  title: string;
  description: string;
  metricType: string;
  goalValue: number;
  currentValue: number;
  progressPercent: number;
  participantsCount: number;
  rewardType: string;
  rewardValue: number;
  isCompleted: boolean;
  myContribution: number;
  myClaimed: boolean;
}

export interface OccasionItem {
  id: number;
  title: string;
  description?: string;
  occasion_kind: string;
  reward_type: string;
  reward_value: number;
  claimed?: number | boolean;
}

export interface VipBenefitRow {
  tier_slug: string;
  exclusive_wheel_access: number | boolean;
  spin_weight_boost_percent: number;
  spin_boost_transparency_note: string;
  extra_earn_percent: number;
  special_discount_percent: number;
  early_campaign_hours: number;
  exclusive_occasions: number | boolean;
  loyal_reward_note: string;
  free_monthly_wheel_spins: number;
}

/**
 * Compute target CSS rotation degrees so the server-confirmed prize index stops directly under the top pointer.
 */
export function computeWheelTargetAngle(
  prizeIndex: number,
  segmentsCount: number,
  currentAngle = 0,
  extraTurns = 5
): number {
  const count = Math.max(2, Math.floor(segmentsCount));
  const slice = 360 / count;
  const safeIdx = ((Math.floor(prizeIndex) % count) + count) % count;
  const prizeCenter = safeIdx * slice + slice / 2;
  const desiredMod = (360 - prizeCenter + 360) % 360;
  const currentMod = ((currentAngle % 360) + 360) % 360;
  const delta = (desiredMod - currentMod + 360) % 360;
  return currentAngle + extraTurns * 360 + delta;
}

/**
 * Transparent VIP-weighted chance calculation matching lucky-wheel.php.
 */
export function computeWeightedChances(
  prizes: Array<{ id: number; prizeType: string; weight: number; stockRemaining: number }>,
  vipBoostPercent = 0
): Array<{ id: number; chancePercent: number }> {
  const boost = Math.max(0, vipBoostPercent);
  const adjusted = prizes.map((p) => {
    if (p.stockRemaining === 0) return { id: p.id, w: 0 };
    const isPts = p.prizeType === 'points' || p.prizeType === 'bonus_points';
    const w = Math.max(0, p.weight) * (isPts && boost > 0 ? 1 + boost / 100 : 1);
    return { id: p.id, w };
  });
  const total = adjusted.reduce((acc, item) => acc + item.w, 0);
  return adjusted.map((item) => ({
    id: item.id,
    chancePercent: total > 0 ? Math.round((item.w / total) * 1000) / 10 : 0,
  }));
}

export function validateBirthDate(
  year: number,
  month: number,
  day: number,
  calendarType: 'jalali' | 'gregorian'
): { valid: boolean; message?: string } {
  const y = Math.floor(year);
  const m = Math.floor(month);
  const d = Math.floor(day);
  if (calendarType === 'jalali') {
    const maxDay = m <= 6 ? 31 : 30;
    if (y < 1300 || y > 1404 || m < 1 || m > 12 || d < 1 || d > maxDay) {
      return { valid: false, message: 'تاریخ تولد شمسی نامعتبر است.' };
    }
    return { valid: true };
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    y < 1920 ||
    y > new Date().getUTCFullYear() - 5 ||
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return { valid: false, message: 'تاریخ تولد میلادی نامعتبر است.' };
  }
  return { valid: true };
}

export function canSpinWheel(wheel: {
  eligible: boolean;
  ticketsRemaining: number;
  spinCostPoints: number;
  pointsBalance: number;
}): { allowed: boolean; mode: 'ticket' | 'points' | 'blocked'; reason?: string } {
  if (!wheel.eligible) {
    return { allowed: false, mode: 'blocked', reason: 'سطح عضویت شما کافی نیست.' };
  }
  if (wheel.ticketsRemaining > 0) {
    return { allowed: true, mode: 'ticket' };
  }
  if (wheel.spinCostPoints > 0 && wheel.pointsBalance >= wheel.spinCostPoints) {
    return { allowed: true, mode: 'points' };
  }
  return { allowed: false, mode: 'blocked', reason: 'شانس چرخش باقی‌مانده‌ای ندارید.' };
}

export function evaluateChainProgress(
  steps: ChainMissionStep[],
  completedSteps: number[],
  currentStepOrder: number,
  stepProgress: number,
  eventType: string,
  delta = 1
): {
  nextStepOrder: number;
  nextStepProgress: number;
  nextCompletedSteps: number[];
  stepCompleted: boolean;
  chainCompleted: boolean;
} {
  const ordered = [...steps].sort((a, b) => a.stepOrder - b.stepOrder);
  const current = ordered.find((s) => s.stepOrder === currentStepOrder);
  if (!current || current.stepType !== eventType) {
    return {
      nextStepOrder: currentStepOrder,
      nextStepProgress: stepProgress,
      nextCompletedSteps: completedSteps,
      stepCompleted: false,
      chainCompleted: false,
    };
  }
  const val = stepProgress + Math.max(1, delta);
  if (val < current.targetValue) {
    return {
      nextStepOrder: currentStepOrder,
      nextStepProgress: val,
      nextCompletedSteps: completedSteps,
      stepCompleted: false,
      chainCompleted: false,
    };
  }
  const doneSet = Array.from(new Set([...completedSteps, current.stepOrder]));
  const nextStep = ordered.find((s) => s.stepOrder === current.stepOrder + 1);
  if (nextStep) {
    return {
      nextStepOrder: nextStep.stepOrder,
      nextStepProgress: 0,
      nextCompletedSteps: doneSet,
      stepCompleted: true,
      chainCompleted: false,
    };
  }
  return {
    nextStepOrder: current.stepOrder,
    nextStepProgress: current.targetValue,
    nextCompletedSteps: doneSet,
    stepCompleted: true,
    chainCompleted: true,
  };
}

export function checkReferralFraud(params: {
  referrerUserId: number;
  referredUserId: number;
  referrerPhone: string;
  referredPhone: string;
  existingPhones: string[];
  successfulCount: number;
  maxSuccessful: number;
}): { ok: boolean; code?: string } {
  if (params.referrerUserId === params.referredUserId) {
    return { ok: false, code: 'self_referral' };
  }
  const normA = params.referrerPhone.replace(/\D+/g, '');
  const normB = params.referredPhone.replace(/\D+/g, '');
  if (!normB) return { ok: false, code: 'invalid_phone' };
  if (normA && normA === normB) return { ok: false, code: 'duplicate_phone_self' };
  if (params.existingPhones.map((p) => p.replace(/\D+/g, '')).includes(normB)) {
    return { ok: false, code: 'duplicate_referral' };
  }
  if (params.successfulCount >= params.maxSuccessful) {
    return { ok: false, code: 'referral_cap_reached' };
  }
  return { ok: true };
}
