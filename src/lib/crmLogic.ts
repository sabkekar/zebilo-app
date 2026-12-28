/**
 * Zabilo Phase 3 — Pure, Deterministic Smart CRM Logic
 * Zero external AI, zero side effects, fully unit-testable with node:test.
 * Mirrors the exact server-side rules in wordpress-plugin/zabilo-wp-bridge/includes/crm/*.php.
 */

export type RfmSegmentSlug =
  | 'champions'
  | 'loyal_customers'
  | 'potential_loyalists'
  | 'new_customers'
  | 'promising'
  | 'at_risk'
  | 'cant_lose_them'
  | 'hibernating'
  | 'lost_customers';

export type ChurnRiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type ActivityStatus = 'new' | 'active' | 'cooling' | 'inactive' | 'churn_risk';

export type CrmNotifType =
  | 'welcome'
  | 'offer'
  | 'winback'
  | 'new_product'
  | 'campaign'
  | 'tier_upgrade'
  | 'points_expiry'
  | 'reward'
  | 'order'
  | 'security';

export const ESSENTIAL_CRM_NOTIF_TYPES: ReadonlyArray<CrmNotifType> = ['order', 'security'];

export interface CrmProfileMetrics {
  successful_orders: number;
  total_orders?: number;
  total_spent: number;
  avg_order_value?: number;
  days_since_last_order: number;
  avg_order_interval_days?: number;
  orders_30d?: number;
  orders_90d?: number;
  orders_180d?: number;
  tier_slug?: string;
  points_balance?: number;
  favorite_category_ids?: number[];
  discount_usage_count?: number;
  missed_campaigns_count?: number;
  rfm_segment?: RfmSegmentSlug;
  churn_risk_level?: ChurnRiskLevel;
  activity_status?: ActivityStatus;
}

export interface CrmSegmentRule {
  field:
    | 'successful_orders'
    | 'total_orders'
    | 'total_spent'
    | 'avg_order_value'
    | 'days_since_last_order'
    | 'orders_30d'
    | 'orders_90d'
    | 'orders_180d'
    | 'avg_order_interval_days'
    | 'tier_slug'
    | 'points_balance'
    | 'favorite_category_id'
    | 'discount_usage_count'
    | 'activity_status'
    | 'rfm_segment'
    | 'churn_risk_level';
  op: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'contains';
  value: string | number | Array<string | number>;
}

export interface CrmChurnThresholds {
  churnCoolingDays?: number;
  churnInactiveDays?: number;
  churnCriticalDays?: number;
  churnIntervalMultiplier?: number;
  churnRegularMinOrders?: number;
  churnMissedCampaigns?: number;
}

export interface CrmRecommendedProduct {
  id: number;
  name: string;
  price: number;
  regularPrice: number;
  image: string;
  inStock: boolean;
  categoryIds: number[];
  reason: string;
}

export interface CrmNotificationItem {
  id: number;
  type: CrmNotifType;
  title: string;
  body: string;
  imageUrl?: string;
  targetUrl?: string;
  priority: number;
  isEssential: boolean;
  isRead: boolean;
  expiresAt?: string | null;
  createdAt: string;
}

export interface CrmWinbackOffer {
  campaignId: number;
  campaignName: string;
  rewardType: string;
  rewardValue: number;
  couponCode: string | null;
  pointsAwarded: number;
  expiresAt: string | null;
}

export function scoreRfmRecency(
  daysSinceLast: number,
  thresholds: [number, number, number, number] = [14, 30, 60, 120]
): 1 | 2 | 3 | 4 | 5 {
  const d = Math.max(0, Math.floor(daysSinceLast));
  if (d <= thresholds[0]) return 5;
  if (d <= thresholds[1]) return 4;
  if (d <= thresholds[2]) return 3;
  if (d <= thresholds[3]) return 2;
  return 1;
}

export function scoreRfmDescending(
  value: number,
  thresholds: [number, number, number, number]
): 1 | 2 | 3 | 4 | 5 {
  const v = Number(value) || 0;
  if (v >= thresholds[0]) return 5;
  if (v >= thresholds[1]) return 4;
  if (v >= thresholds[2]) return 3;
  if (v >= thresholds[3]) return 2;
  return 1;
}

export function classifyRfmSegment(
  r: number,
  f: number,
  m: number,
  successfulOrders: number
): RfmSegmentSlug {
  if (successfulOrders <= 0) return 'new_customers';
  if (r >= 4 && f >= 4 && m >= 4) return 'champions';
  if (r >= 3 && f >= 4) return 'loyal_customers';
  if (r >= 4 && f >= 2 && f <= 3) return 'potential_loyalists';
  if (r >= 4 && f === 1) return 'new_customers';
  if (r === 3 && f >= 1 && f <= 2) return 'promising';
  if (r <= 2 && f >= 4 && m >= 4) return 'cant_lose_them';
  if (r <= 2 && f >= 3) return 'at_risk';
  if (r === 2 && f <= 2) return 'hibernating';
  return 'lost_customers';
}

export function evaluateChurnRisk(
  metrics: Pick<
    CrmProfileMetrics,
    'successful_orders' | 'days_since_last_order' | 'avg_order_interval_days' | 'missed_campaigns_count'
  >,
  thresholds: CrmChurnThresholds = {}
): {
  activityStatus: ActivityStatus;
  riskLevel: ChurnRiskLevel;
  riskScore: number;
  reason: string;
  recommendedAction: string;
} {
  const succ = Math.max(0, Math.floor(metrics.successful_orders || 0));
  const days = Math.max(0, Math.floor(metrics.days_since_last_order || 0));
  const avgInterval = Math.max(0, Number(metrics.avg_order_interval_days || 0));
  const missed = Math.max(0, Math.floor(metrics.missed_campaigns_count || 0));

  const cooling = Math.max(7, thresholds.churnCoolingDays ?? 30);
  const inactive = Math.max(cooling + 1, thresholds.churnInactiveDays ?? 60);
  const critical = Math.max(inactive + 1, thresholds.churnCriticalDays ?? 120);
  const mult = Math.max(1.2, thresholds.churnIntervalMultiplier ?? 2.0);
  const regMin = Math.max(2, thresholds.churnRegularMinOrders ?? 3);
  const missedMin = Math.max(1, thresholds.churnMissedCampaigns ?? 2);

  if (succ === 0) {
    return {
      activityStatus: 'new',
      riskLevel: 'low',
      riskScore: 10,
      reason: 'هنوز خرید موفقی ثبت نشده است',
      recommendedAction: 'ارسال اعلان خوشامدگویی و پیشنهاد اولین خرید',
    };
  }

  let score = 0;
  const reasons: string[] = [];

  if (days >= critical) {
    score += 60;
    reasons.push(`بیش از ${days} روز از آخرین خرید گذشته است`);
  } else if (days >= inactive) {
    score += 40;
    reasons.push(`${days} روز عدم خرید (فاز غیرفعال)`);
  } else if (days >= cooling) {
    score += 20;
    reasons.push(`${days} روز از آخرین خرید گذشته است`);
  }

  if (succ >= regMin && avgInterval > 0 && days > avgInterval * mult) {
    score += 25;
    reasons.push(`فاصله فعلی بیش از ${mult} برابر میانگین عادی خرید است`);
  }

  if (succ >= regMin && days >= inactive) {
    score += 15;
    reasons.push('مشتری قبلاً خرید منظم داشته ولی متوقف شده است');
  }

  if (missed >= missedMin) {
    score += 10;
    reasons.push(`عدم مشارکت در ${missed} کمپین اخیر`);
  }

  score = Math.min(100, score);
  if (score >= 70) {
    return {
      activityStatus: 'churn_risk',
      riskLevel: 'critical',
      riskScore: score,
      reason: reasons.join('؛ '),
      recommendedAction: 'ارسال کد تخفیف ویژه بازگشت و افزودن به کمپین Win-Back',
    };
  }
  if (score >= 45) {
    return {
      activityStatus: 'churn_risk',
      riskLevel: 'high',
      riskScore: score,
      reason: reasons.join('؛ '),
      recommendedAction: 'ارسال پیشنهاد شخصی‌سازی‌شده بر اساس دسته‌های موردعلاقه',
    };
  }
  if (score >= 25) {
    return {
      activityStatus: 'inactive',
      riskLevel: 'medium',
      riskScore: score,
      reason: reasons.join('؛ '),
      recommendedAction: 'ارسال یادآوری محصولات پرتکرار یا امتیاز تشویقی محدود',
    };
  }
  return {
    activityStatus: days <= cooling ? 'active' : 'cooling',
    riskLevel: 'low',
    riskScore: score,
    reason: reasons.length > 0 ? reasons.join('؛ ') : 'خرید منظم و فعالیت سالم',
    recommendedAction: 'حفظ تعامل با مأموریت‌ها و پیشنهاد محصولات مکمل',
  };
}

export function matchSegmentRule(profile: CrmProfileMetrics, rule: CrmSegmentRule): boolean {
  if (rule.field === 'favorite_category_id') {
    const cats = Array.isArray(profile.favorite_category_ids) ? profile.favorite_category_ids : [];
    return cats.includes(Number(rule.value));
  }
  const actual = profile[rule.field as keyof CrmProfileMetrics];
  if (rule.op === 'in') {
    const list = Array.isArray(rule.value)
      ? rule.value.map(String)
      : String(rule.value)
          .split(/[\s,،;|]+/)
          .filter(Boolean);
    return list.includes(String(actual ?? ''));
  }
  if (rule.op === 'contains') {
    return String(rule.value) !== '' && String(actual ?? '').includes(String(rule.value));
  }
  if (rule.op === 'eq') return String(actual ?? '') === String(rule.value);
  if (rule.op === 'neq') return String(actual ?? '') !== String(rule.value);

  const numA = Number(actual ?? 0);
  const numT = Number(rule.value);
  if (rule.op === 'gt') return numA > numT;
  if (rule.op === 'gte') return numA >= numT;
  if (rule.op === 'lt') return numA < numT;
  if (rule.op === 'lte') return numA <= numT;
  return false;
}

export function matchesSegment(
  profile: CrmProfileMetrics,
  rulesLogic: 'AND' | 'OR',
  rules: CrmSegmentRule[]
): boolean {
  if (!Array.isArray(rules) || rules.length === 0) return false;
  return rulesLogic === 'OR'
    ? rules.some((rule) => matchSegmentRule(profile, rule))
    : rules.every((rule) => matchSegmentRule(profile, rule));
}

export function isEssentialNotification(type: CrmNotifType, explicitFlag = false): boolean {
  return explicitFlag || ESSENTIAL_CRM_NOTIF_TYPES.includes(type);
}

export function filterNotificationsByOptIn<
  T extends { type: CrmNotifType; isEssential?: boolean }
>(items: T[], marketingOptIn: boolean): T[] {
  return items.filter((item) => {
    if (isEssentialNotification(item.type, Boolean(item.isEssential))) {
      return true;
    }
    return marketingOptIn;
  });
}
