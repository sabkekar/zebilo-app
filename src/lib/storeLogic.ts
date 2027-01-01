export type CategoryId =
  | 'dairy'
  | 'fruits'
  | 'protein'
  | 'beverages'
  | 'bread'
  | 'snacks'
  | 'personal'
  | 'cleaning'
  | 'canned'
  | 'baby'
  | 'nuts'
  | 'pets';

export interface AppCategory {
  id: string;
  slug: string;
  name: string;
  productCount: number;
  wpCategoryId?: number;
  parentId?: number;
  visualKey: CategoryId;
  image?: string;
}

export interface ProductSpec {
  brand: string;
  productType: string;
  weight: string;
  origin: string;
  expiry: string;
  storage: string;
}

export interface ProductAttributeSpec {
  name: string;
  value: string;
}

export interface AppProduct {
  id: number;
  wpProductId?: number;
  sku?: string;
  name: string;
  subtitle: string;
  categoryId: string;
  categoryName: string;
  categoryIds?: string[];
  categoryNames?: string[];
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  rating: number;
  reviewCount: number;
  salesCount: number;
  inStock: boolean;
  stockQuantity: number;
  image?: string;
  thumbnail?: string;
  images?: string[];
  visualKey: string;
  description: string;
  specs: ProductSpec;
  attributeSpecs?: ProductAttributeSpec[];
  isRecommended?: boolean;
  isRecent?: boolean;
  isFrequent?: boolean;
}

export interface CartItem {
  product: AppProduct;
  quantity: number;
}

export interface CouponInfo {
  code: string;
  type: 'fixed' | 'percent' | 'free_shipping';
  amount: number;
  maxDiscount?: number;
  minSpend?: number;
  description: string;
}

export interface DeliveryAddress {
  id: string;
  label: string;
  addressLine: string;
  city: string;
  postalCode?: string;
  isDefault?: boolean;
  lat?: number;
  lng?: number;
}

export type ShippingMethodId = 'express' | 'standard' | 'cold_chain';

export interface DeliverySlot {
  id: string;
  dayLabel: string;
  timeLabel: string;
  startHour?: number;
  endHour?: number;
  maxOrders?: number;
  bookedOrders?: number;
  remainingCapacity?: number | null;
  deliveryDate?: string;
  deliveryDateJalali?: string;
  deliveryDateLabel?: string;
  isExpress?: boolean;
  isSameDay?: boolean;
  allowedShippingMethods?: ShippingMethodId[];
  extraFee?: number;
}

export type BannerLinkType = 'category' | 'product' | 'url';

export interface AppPromoBanner {
  id: string;
  title: string;
  highlight: string;
  subtitle: string;
  ctaText?: string;
  imageUrl?: string;
  linkType?: BannerLinkType;
  targetCategoryId?: string;
  targetProductId?: number;
  targetUrl?: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  sortOrder?: number;
}

export type SupportTicketStatus = 'open' | 'answered' | 'closed';

export interface SupportTicket {
  id: string;
  phone: string;
  customerName: string;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminReply?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface WalletTransaction {
  id: string;
  type: 'credit' | 'debit';
  amount: number;
  reason: string;
  source: 'referral' | 'admin' | 'order' | 'signup' | 'refund' | 'cashback';
  orderId?: number;
  createdAt: string;
}

export type ReferralStatus = 'invited' | 'registered' | 'rewarded';

export interface ReferralEntry {
  id: string;
  friendPhone: string;
  status: ReferralStatus;
  rewardAmount: number;
  createdAt: string;
  updatedAt?: string;
}

export interface ReferralConfig {
  rewardAmount: number;
  signupGiftAmount?: number;
  downloadUrl: string;
  inviteTemplate: string;
}

export interface WalletSummary {
  balance: number;
  transactions: WalletTransaction[];
  referralConfig: ReferralConfig;
  referrals: ReferralEntry[];
}

export interface DeliveryRuleConfig {
  freeShippingThreshold: number;
  standardDeliveryFee: number;
  expressDeliveryFee: number;
  expressEnabled: boolean;
  coldChainCategories: string[];
  scheduledOnlyCategories: string[];
  sameDayCutoffHour?: number;
  serverHourTehran?: number;
  serverMinuteTehran?: number;
  serverDateTehran?: string;
  serverDateJalali?: string;
  slots: DeliverySlot[];
}

export interface AppUpdateConfig {
  latestVersion: string;
  minSupportedVersion: string;
  forceUpdate: boolean;
  title?: string;
  releaseNotes?: string;
  storeUrl?: string;
  apkUrl?: string;
  updatedAt?: string;
}

export type OnlineGatewayProvider = 'aqayepardakht' | 'zarinpal' | 'behpardakht';

export interface RemotePaymentGatewayOption {
  id: OnlineGatewayProvider;
  enabled: boolean;
  title: string;
  sandbox?: boolean;
}

export interface RemotePaymentConfig {
  onlineEnabled: boolean;
  provider: string;
  title: string;
  sandbox?: boolean;
  gateways?: RemotePaymentGatewayOption[];
}

export function getOnlineGatewayTitle(provider: OnlineGatewayProvider | string | undefined): string {
  switch (provider) {
    case 'zarinpal':
      return 'درگاه پرداخت آنلاین زرین‌پال';
    case 'behpardakht':
      return 'درگاه پرداخت آنلاین به‌پرداخت ملت';
    case 'aqayepardakht':
    default:
      return 'درگاه پرداخت آنلاین آقای پرداخت';
  }
}

export function resolveAvailableOnlineGateways(
  payment?: RemotePaymentConfig
): RemotePaymentGatewayOption[] {
  if (payment?.gateways && Array.isArray(payment.gateways) && payment.gateways.length > 0) {
    const seen = new Set<OnlineGatewayProvider>();
    const out: RemotePaymentGatewayOption[] = [];
    for (const gw of payment.gateways) {
      if (
        !gw ||
        (gw.id !== 'aqayepardakht' && gw.id !== 'zarinpal' && gw.id !== 'behpardakht')
      ) {
        continue;
      }
      if (seen.has(gw.id)) continue;
      seen.add(gw.id);
      out.push({
        id: gw.id,
        enabled: Boolean(gw.enabled),
        title: String(gw.title || '').trim() || getOnlineGatewayTitle(gw.id),
        sandbox: Boolean(gw.sandbox),
      });
    }
    if (out.length > 0) return out;
  }

  const fallbackProvider: OnlineGatewayProvider =
    payment?.provider === 'zarinpal'
      ? 'zarinpal'
      : payment?.provider === 'behpardakht'
        ? 'behpardakht'
        : 'aqayepardakht';

  return [
    {
      id: fallbackProvider,
      enabled: payment ? Boolean(payment.onlineEnabled) : true,
      title: String(payment?.title || '').trim() || getOnlineGatewayTitle(payment?.provider),
      sandbox: Boolean(payment?.sandbox),
    },
  ];
}

export type SubstitutionPolicy = 'replace_similar' | 'call_first' | 'refund_wallet';

export interface PromoBundleItem {
  productId: number;
  wpProductId?: number;
  nameHint?: string;
  categoryId?: string;
  quantity: number;
}

export interface PromoBundle {
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  discountPercent: number;
  visualKey?: string;
  enabled?: boolean;
  autoReplace?: boolean;
  items: PromoBundleItem[];
}

export interface PersonalBundleConfig {
  enabled: boolean;
  discountPercent: number;
}

export interface CashbackConfig {
  enabled: boolean;
  percent: number;
  minOrderAmount: number;
  maxPerOrder: number;
  expiryDays: number;
}

export interface ZabiloRemoteConfig {
  banners: AppPromoBanner[];
  delivery: DeliveryRuleConfig;
  expressBannerTitle?: string;
  expressBannerSubtitle?: string;
  supportPhone?: string;
  otpEnabled?: boolean;
  pluginDetected?: boolean;
  payment?: RemotePaymentConfig;
  appUpdate?: AppUpdateConfig;
  bundles?: PromoBundle[];
  bundleProducts?: AppProduct[];
  personalBundle?: PersonalBundleConfig;
  staticCatalogUrl?: string;
  cashback?: CashbackConfig;
  loyalty?: LoyaltyConfig;
  aiAssistant?: AiAssistantConfig;
  updatedAt?: string;
}

export interface LoyaltyConfig {
  enabled: boolean;
  canEarn: boolean;
  canRedeem: boolean;
  clubTitle: string;
  clubDescription: string;
  earnAmountStepToman: number;
  earnPointsPerStep: number;
  minOrderAmountToman: number;
  maxPointsPerOrder: number;
  includedCategoryIds: number[];
  excludedCategoryIds: number[];
  includedProductIds: number[];
  excludedProductIds: number[];
  pointsExpiryDays: number;
  redeemPointsStep: number;
  redeemTomanPerStep: number;
  minRedeemPoints: number;
  maxRedeemPointsPerOrder: number;
  maxRedeemPercentOfOrder: number;
  maxRedeemTomanPerOrder: number;
  tiersEnabled?: boolean;
  tierEvaluationMetric?: 'qualifying_spent' | 'lifetime_earned' | 'qualifying_orders';
  tierValidityDays?: number;
  campaignsEnabled?: boolean;
  campaignStackingMode?: 'best_only' | 'stack_all' | 'stack_marked';
  missionsEnabled?: boolean;
  rewardsEnabled?: boolean;
  profileCompletionEnabled?: boolean;
  profileCompletionPoints?: number;
}

export type LoyaltyTxType =
  | 'earn'
  | 'redeem'
  | 'revoke'
  | 'restore'
  | 'expire'
  | 'adjust'
  | 'mission'
  | 'campaign'
  | 'reward'
  | 'tier_bonus';

export interface LoyaltyTransaction {
  id: string;
  userId?: number;
  type: LoyaltyTxType;
  points: number;
  balanceAfter: number;
  discountToman?: number;
  reason: string;
  source: string;
  orderId?: number | null;
  refundId?: number | null;
  referenceType?: string | null;
  referenceId?: number | null;
  expiresAt?: string | null;
  createdAt: string;
}

export interface LoyaltyTier {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon: string;
  colorHex: string;
  rankOrder: number;
  minPoints: number;
  minSpent: number;
  minOrders: number;
  earnBonusPercent: number;
  exclusiveDiscountPercent: number;
  minOrderForBenefits: number;
  occasionBonusPoints: number;
  renewalBonusPoints: number;
  hasExclusiveCampaigns: boolean;
  specialOffersNote: string;
  validityDays: number;
  isActive: boolean;
}

export interface LoyaltyTierInfo {
  ok?: boolean;
  enabled: boolean;
  evaluationMetric: 'qualifying_spent' | 'lifetime_earned' | 'qualifying_orders';
  currentValue: number;
  currentTier: LoyaltyTier | null;
  nextTier: LoyaltyTier | null;
  nextThreshold: number;
  remainingToNext: number;
  progressPercent: number;
  assignedAt: string | null;
  expiresAt: string | null;
  tiers: LoyaltyTier[];
  message?: string;
}

export interface LoyaltyMission {
  id: number;
  slug: string;
  title: string;
  description: string;
  icon: string;
  imageUrl: string;
  category: 'once' | 'daily' | 'weekly' | 'monthly' | 'seasonal' | 'exclusive';
  missionType: string;
  targetValue: number;
  rewardPoints: number;
  maxCompletions: number;
  eligibleTiers: string[];
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  periodKey: string;
  progressValue: number;
  progressPercent: number;
  completionsCount: number;
  isCompleted: boolean;
  rewardPaid: boolean;
  completedAt: string | null;
}

export interface LoyaltyReward {
  id: number;
  title: string;
  description: string;
  imageUrl: string;
  rewardType: 'coupon_fixed' | 'coupon_percent' | 'free_shipping' | 'gift_product' | 'bonus_points' | 'vip_offer';
  pointsCost: number;
  valueAmount: number;
  valuePercent: number;
  giftProductId: number | null;
  stockTotal: number;
  stockRemaining: number;
  isUnlimitedStock: boolean;
  inStock: boolean;
  perUserLimit: number;
  minTierRank: number;
  minOrderAmount: number;
  couponExpiryDays: number;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  canAfford?: boolean;
  tierEligible?: boolean;
}

export interface LoyaltyRewardRedemption {
  id: number;
  redemptionUid: string;
  rewardId: number;
  pointsSpent: number;
  rewardType: string;
  rewardTitle: string;
  couponCode: string | null;
  status: string;
  expiresAt: string | null;
  createdAt: string;
}

export interface LoyaltyCampaign {
  id: number;
  name: string;
  description: string;
  campaignType: string;
  bonusMultiplier: number;
  bonusFixedPoints: number;
  productIds: number[];
  categoryIds: number[];
  eligibleTiers: string[];
  minOrderAmount: number;
  maxBonusPoints: number;
  inactivityDays: number;
  usageLimit: number;
  usageCount: number;
  priority: number;
  isStackable: boolean;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

export interface LoyaltyBenefitsSummary {
  ok: boolean;
  tiersEnabled: boolean;
  tierSlug: string;
  tierName: string;
  earnBonusPercent: number;
  exclusiveDiscountPercent: number;
  minOrderForBenefits: number;
  hasExclusiveCampaigns: boolean;
  specialOffersNote: string;
  expiresAt: string | null;
  activeCampaignsCount: number;
  message?: string;
}

export interface LoyaltyAccountSummary {
  userId: number;
  pointsBalance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  qualifyingSpent: number;
  qualifyingOrders: number;
  tierId?: number | null;
  tierSlug: string;
  tierAssignedAt?: string | null;
  tierExpiresAt?: string | null;
  lastOrderAt?: string | null;
  updatedAt: string;
}

export interface LoyaltySummaryResponse {
  ok: boolean;
  account: LoyaltyAccountSummary;
  estimatedDiscountToman: number;
  walletBalanceSeparate: number;
  transactions: LoyaltyTransaction[];
  config: LoyaltyConfig;
  tier?: LoyaltyTierInfo | null;
  activeCampaigns?: LoyaltyCampaign[];
  missionsSummary?: {
    enabled: boolean;
    total: number;
    completed: number;
  };
  rewardsPreview?: LoyaltyReward[];
  message?: string;
}

export interface LoyaltyRedemptionEvaluation {
  ok: boolean;
  points: number;
  discountToman: number;
  minPoints: number;
  maxPointsAllowed: number;
  maxDiscountToman: number;
  pointsBalance?: number;
  message?: string;
}

export interface AiAssistantConfig {
  enabled: boolean;
  dailyLimit?: number;
}

export interface AiAssistantSuggestedItem {
  product: AppProduct;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  reason?: string;
  cheaperAlternative?: AppProduct | null;
}

export interface AiAssistantPlanResponse {
  ok: boolean;
  reply?: string;
  budgetToman?: number;
  totalPrice?: number;
  overBudget?: boolean;
  items?: AiAssistantSuggestedItem[];
  dailyLimit?: number;
  usedToday?: number;
  remainingDailyQuota?: number;
  model?: string;
  code?: string;
  message?: string;
}

export interface AiAssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  budgetToman?: number;
  totalPrice?: number;
  overBudget?: boolean;
  items?: AiAssistantSuggestedItem[];
  isError?: boolean;
  createdAt?: number;
}

export type PaymentMethodId = 'online' | 'wallet';

export type OrderStatus =
  | 'pending'
  | 'on_hold'
  | 'processing'
  | 'shipping'
  | 'completed'
  | 'cancelled';

export interface OrderItemSummary {
  productId: number;
  wpProductId?: number;
  name: string;
  quantity: number;
  unitPrice: number;
  image?: string;
  visualKey: string;
}

export interface AppOrder {
  id: string;
  orderNumber: string;
  wpOrderId?: number;
  wpSynced: boolean;
  syncError?: string;
  createdAtLabel: string;
  createdAtIso: string;
  status: OrderStatus;
  deliveryWindowLabel: string;
  deliverySlotId?: string;
  deliveryDate?: string;
  deliveryDateJalali?: string;
  deliveryDateLabel?: string;
  deliveryCode?: string;
  shippingMethod?: ShippingMethodId;
  paymentMethod: PaymentMethodId;
  paymentMethodTitle: string;
  gatewayProvider?: string;
  gatewayTransId?: string;
  gatewayTrackingNumber?: string;
  gatewayCardNumber?: string;
  gatewayBank?: string;
  paymentUrl?: string;
  addressLabel: string;
  addressLine: string;
  deliveryLat?: number;
  deliveryLng?: number;
  deliveryMapUrl?: string;
  customerName: string;
  customerPhone: string;
  customerNote?: string;
  isOtherRecipient?: boolean;
  recipientName?: string;
  recipientPhone?: string;
  couponCode?: string;
  substitutionPolicy?: SubstitutionPolicy;
  subtotal: number;
  shippingFee: number;
  discountAmount: number;
  bundleDiscountAmount?: number;
  walletUsed?: number;
  cashbackEarned?: number;
  loyaltyEarnedPoints?: number;
  loyaltyRedeemedPoints?: number;
  loyaltyRedeemedDiscount?: number;
  courierName?: string;
  courierPhone?: string;
  totalAmount: number;
  items: OrderItemSummary[];
}

export interface WordPressConfigStatus {
  siteUrl: string;
  consumerKeyMasked: string;
  hasSecret: boolean;
  mode: 'live' | 'demo';
  connectedByDefault?: boolean;
  pluginDetected?: boolean;
  lastSyncAt?: string;
  lastError?: string;
}

export const FREE_SHIPPING_THRESHOLD = 500_000;
export const STANDARD_DELIVERY_FEE = 29_000;

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
}

export function formatToman(amount: number): string {
  const safe = Math.max(0, Math.round(amount));
  return `${toPersianDigits(safe.toLocaleString('en-US'))} تومان`;
}

export function formatNumericFa(amount: number): string {
  const safe = Math.max(0, Math.round(amount));
  return toPersianDigits(safe.toLocaleString('en-US'));
}

export function sanitizeIranMobileLocalInput(raw: string): string {
  let digits = toEnglishDigits(raw).replace(/\D/g, '');
  if (digits.startsWith('0098')) {
    digits = digits.slice(4);
  } else if (digits.startsWith('98') && digits.length >= 12) {
    digits = digits.slice(2);
  }
  digits = digits.replace(/^0+/, '');
  return digits.slice(0, 10);
}

export function normalizeIranPhone(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/\D/g, '');
  if (digits.startsWith('98') && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith('9') && digits.length === 10) {
    return `0${digits}`;
  }
  return digits;
}

export function isValidIranPhone(raw: string): boolean {
  const normalized = normalizeIranPhone(raw);
  return /^09\d{9}$/.test(normalized);
}

export function formatIranPhoneDisplay(raw: string): string {
  const normalized = normalizeIranPhone(raw);
  if (normalized.length === 11) {
    return toPersianDigits(
      `${normalized.slice(0, 4)} ${normalized.slice(4, 7)} ${normalized.slice(7)}`
    );
  }
  return toPersianDigits(normalized);
}

export function sanitizeSafeTelPhone(raw?: string | null): string | undefined {
  const rawStr = String(raw || '').trim();
  if (!rawStr) return undefined;
  const eng = toEnglishDigits(rawStr);
  const cleaned = eng.replace(/(?!^\+)[^\d]/g, '');
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (!digitsOnly || digitsOnly.length < 7 || digitsOnly === '02100000000') {
    return undefined;
  }
  return cleaned;
}

export function extractOtpDigits(raw: string): string {
  const normalized = toEnglishDigits(String(raw || ''));
  const tokenMatch = normalized.match(/(?:^|\D)(\d{6})(?:\D|$)/);
  if (tokenMatch?.[1]) {
    return tokenMatch[1];
  }
  return normalized.replace(/\D/g, '').slice(0, 6);
}

export const AVATAR_PRESET_IDS = [
  'preset:emerald',
  'preset:basket',
  'preset:farmer',
  'preset:chef',
  'preset:olive',
  'preset:leaf',
] as const;

export type AvatarPresetId = (typeof AVATAR_PRESET_IDS)[number];

export function sanitizeAvatarValue(raw?: string | null): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if ((AVATAR_PRESET_IDS as readonly string[]).includes(val)) {
    return val;
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val) && val.length <= 180_000) {
    return val;
  }
  if (/^https?:\/\//i.test(val)) {
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      return '';
    }
  }
  return '';
}

export function isValidCoordinatePair(lat?: unknown, lng?: unknown): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat === 0 && lng === 0) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

export function buildCourierMapUrl(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export interface CourierTrackingLocation {
  lat: number;
  lng: number;
  heading?: number | null;
  speed?: number | null;
  accuracy?: number | null;
  updatedAt: string;
  ageSeconds: number;
  stale: boolean;
}

export interface OrderTrackingSnapshot {
  ok: boolean;
  orderId?: number;
  orderNumber?: string;
  status?: string;
  active: boolean;
  courier?: { name: string; phone?: string | null } | null;
  destination?: { lat: number; lng: number } | null;
  location?: CourierTrackingLocation | null;
  pollIntervalMs?: number;
  message?: string;
}

export function calculateDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Math.round(2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h))));
}

export function formatDistanceLabelFa(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '';
  if (meters < 100) return 'کمتر از ۱۰۰ متر';
  if (meters < 1000) return `حدود ${toPersianDigits(Math.round(meters / 50) * 50)} متر`;
  const km = (meters / 1000).toFixed(1).replace(/\.0$/, '');
  return `حدود ${toPersianDigits(km)} کیلومتر`;
}

export function formatTrackingAgeLabelFa(ageSeconds: number): string {
  const sec = Math.max(0, Math.round(ageSeconds || 0));
  if (sec < 20) return 'همین الان';
  if (sec < 60) return `${toPersianDigits(sec)} ثانیه پیش`;
  const mins = Math.round(sec / 60);
  if (mins < 60) return `${toPersianDigits(mins)} دقیقه پیش`;
  const hrs = Math.round(mins / 60);
  return `${toPersianDigits(hrs)} ساعت پیش`;
}

/**
 * Estimates courier ETA in minutes from straight-line distance (meters)
 * and optional live GPS speed (m/s) without relying on paid routing APIs.
 */
export function estimateCourierEtaMinutes(
  distanceMeters: number,
  speedMetersPerSec?: number | null
): number | null {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) return null;
  if (distanceMeters < 120) return 1;

  const ROAD_WINDING_FACTOR = 1.3;
  const roadMeters = distanceMeters * ROAD_WINDING_FACTOR;

  // Conservative urban courier average (~27 km/h = 7.5 m/s)
  const BASE_SPEED_MPS = 7.5;
  let effectiveSpeedMps = BASE_SPEED_MPS;

  // Blend smoothly with plausible live GPS speed (m/s) so red lights or GPS spikes don't distort ETA
  if (
    typeof speedMetersPerSec === 'number' &&
    Number.isFinite(speedMetersPerSec) &&
    speedMetersPerSec >= 2 &&
    speedMetersPerSec <= 25
  ) {
    const clampedLive = Math.min(14, Math.max(4, speedMetersPerSec));
    effectiveSpeedMps = BASE_SPEED_MPS * 0.55 + clampedLive * 0.45;
  }

  const minutes = Math.round(roadMeters / effectiveSpeedMps / 60) + 1;
  return Math.max(1, minutes);
}

export function formatCourierEtaLabelFa(
  minutes: number | null | undefined,
  distanceMeters?: number | null
): string {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) return '';
  if (
    typeof distanceMeters === 'number' &&
    Number.isFinite(distanceMeters) &&
    distanceMeters >= 0 &&
    distanceMeters < 120
  ) {
    return 'نزدیک شما (کمتر از ۱ دقیقه)';
  }
  const rounded = Math.max(1, Math.round(minutes));
  if (rounded === 1) return 'حدود ۱ دقیقه';
  if (rounded < 60) return `حدود ${toPersianDigits(rounded)} دقیقه`;
  const hours = Math.floor(rounded / 60);
  const remMins = rounded % 60;
  if (remMins === 0) return `حدود ${toPersianDigits(hours)} ساعت`;
  return `حدود ${toPersianDigits(hours)} ساعت و ${toPersianDigits(remMins)} دقیقه`;
}

export interface CartSummary {
  subtotal: number;
  itemCount: number;
  totalUnits: number;
  shippingFee: number;
  discountAmount: number;
  couponDiscountAmount?: number;
  bundleDiscountAmount?: number;
  appliedBundleTitles?: string[];
  totalPayable: number;
  remainingForFreeShipping: number;
  freeShippingProgress: number;
}

export function calculateCartSummary(
  items: CartItem[],
  coupon: CouponInfo | null = null,
  extraSlotFee = 0,
  options?: {
    freeShippingThreshold?: number;
    standardDeliveryFee?: number;
    bundles?: PromoBundle[];
  }
): CartSummary {
  const freeThreshold = options?.freeShippingThreshold ?? FREE_SHIPPING_THRESHOLD;
  const baseShippingFee = options?.standardDeliveryFee ?? STANDARD_DELIVERY_FEE;
  const validItems = items.filter((item) => item.quantity > 0);
  const subtotal = validItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const itemCount = validItems.length;
  const totalUnits = validItems.reduce((sum, item) => sum + item.quantity, 0);

  if (subtotal === 0) {
    return {
      subtotal: 0,
      itemCount: 0,
      totalUnits: 0,
      shippingFee: 0,
      discountAmount: 0,
      couponDiscountAmount: 0,
      bundleDiscountAmount: 0,
      appliedBundleTitles: [],
      totalPayable: 0,
      remainingForFreeShipping: freeThreshold,
      freeShippingProgress: 0,
    };
  }

  const bundleEval =
    options?.bundles && options.bundles.length > 0
      ? evaluateCartBundleDiscount(validItems, options.bundles)
      : { discountAmount: 0, appliedTitles: [], appliedBundleIds: [] };

  const meetsFreeShipping =
    subtotal >= freeThreshold || coupon?.type === 'free_shipping';
  const shippingFee = meetsFreeShipping ? 0 : baseShippingFee + extraSlotFee;

  let couponDiscountAmount = 0;
  if (coupon && (!coupon.minSpend || subtotal >= coupon.minSpend)) {
    if (coupon.type === 'fixed') {
      couponDiscountAmount = Math.min(subtotal, coupon.amount);
    } else if (coupon.type === 'percent') {
      const pct = Math.round((subtotal * coupon.amount) / 100);
      couponDiscountAmount = coupon.maxDiscount ? Math.min(pct, coupon.maxDiscount) : pct;
    }
  }

  const bundleDiscountAmount = Math.min(
    Math.max(0, subtotal - couponDiscountAmount),
    bundleEval.discountAmount
  );
  const discountAmount = Math.min(subtotal, couponDiscountAmount + bundleDiscountAmount);
  const totalPayable = Math.max(0, subtotal + shippingFee - discountAmount);
  const remainingForFreeShipping = Math.max(0, freeThreshold - subtotal);
  const freeShippingProgress = Math.min(
    100,
    Math.round((subtotal / freeThreshold) * 100)
  );

  return {
    subtotal,
    itemCount,
    totalUnits,
    shippingFee,
    discountAmount,
    couponDiscountAmount,
    bundleDiscountAmount,
    appliedBundleTitles: bundleEval.appliedTitles,
    totalPayable,
    remainingForFreeShipping,
    freeShippingProgress,
  };
}

const JALALI_MONTH_NAMES = [
  '',
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export function gregorianToJalali(
  gy: number,
  gm: number,
  gd: number
): { year: number; month: number; day: number } {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    (gdm[gm - 1] ?? 0);
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let jm: number;
  let jd: number;
  if (days < 186) {
    jm = 1 + Math.floor(days / 31);
    jd = 1 + (days % 31);
  } else {
    jm = 7 + Math.floor((days - 186) / 30);
    jd = 1 + ((days - 186) % 30);
  }
  return { year: jy, month: jm, day: jd };
}

export function formatJalaliSlash(jy: number, jm: number, jd: number): string {
  return `${String(jy).padStart(4, '0')}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
}

export function formatJalaliDateLabel(jy: number, jm: number, jd: number): string {
  const monthName = JALALI_MONTH_NAMES[jm] || '';
  return `${toPersianDigits(jd)} ${monthName} ${toPersianDigits(jy)}`.trim();
}

export interface TehranClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  ymd: string;
  jalaliYmd: string;
  jalaliLabel: string;
}

export function getTehranClockParts(now = new Date(), dayOffset = 0): TehranClockParts {
  const target = new Date(now.getTime() + dayOffset * 86_400_000);
  let year = 0;
  let month = 0;
  let day = 0;
  let hour = 0;
  let minute = 0;

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(target);

    const lookup = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
    year = Number.isFinite(lookup.year) ? lookup.year : 0;
    month = Number.isFinite(lookup.month) ? lookup.month : 0;
    day = Number.isFinite(lookup.day) ? lookup.day : 0;
    hour = Number.isFinite(lookup.hour) ? lookup.hour % 24 : 0;
    minute = Number.isFinite(lookup.minute) ? lookup.minute : 0;
  } catch {
    year = 0;
  }

  if (!year || !month || !day) {
    // Fixed UTC+03:30 fallback
    const tehranFallback = new Date(target.getTime() + 210 * 60_000);
    year = tehranFallback.getUTCFullYear();
    month = tehranFallback.getUTCMonth() + 1;
    day = tehranFallback.getUTCDate();
    hour = tehranFallback.getUTCHours();
    minute = tehranFallback.getUTCMinutes();
  }

  const jalali = gregorianToJalali(year, month, day);
  return {
    year,
    month,
    day,
    hour,
    minute,
    ymd: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    jalaliYmd: formatJalaliSlash(jalali.year, jalali.month, jalali.day),
    jalaliLabel: formatJalaliDateLabel(jalali.year, jalali.month, jalali.day),
  };
}

export interface ManagedDeliveryEvaluation {
  hasColdChainItems: boolean;
  hasScheduledOnlyItems: boolean;
  recommendedShippingMethod: ShippingMethodId;
  ruleNotice: string;
  methods: Array<{
    id: ShippingMethodId;
    title: string;
    subtitle: string;
    available: boolean;
    disabledReason?: string;
    extraFee: number;
  }>;
  slots: Array<
    DeliverySlot & {
      available: boolean;
      disabledReason?: string;
    }
  >;
}

export function computeAvailableDeliverySlots(
  items: CartItem[],
  selectedShippingMethod: ShippingMethodId,
  rules: DeliveryRuleConfig,
  currentHour = rules.serverHourTehran ?? getTehranClockParts().hour
): ManagedDeliveryEvaluation {
  const coldSet = new Set(
    (rules.coldChainCategories || []).map((c) => (c || '').toLowerCase())
  );
  const scheduledSet = new Set(
    (rules.scheduledOnlyCategories || []).map((c) => (c || '').toLowerCase())
  );

  const hasColdChainItems = items.some((item) => {
    const cat = (item.product?.categoryId || '').toLowerCase();
    const catName = (item.product?.categoryName || '').toLowerCase();
    const storage = (item.product?.specs?.storage || '').toLowerCase();
    const attrCold = (item.product?.attributeSpecs || []).some((attr) => {
      const text = `${attr?.name || ''} ${attr?.value || ''}`.toLowerCase();
      return text.includes('یخچال') || text.includes('فریز');
    });
    return (
      coldSet.has(cat) ||
      catName.includes('لبنیات') ||
      catName.includes('پروتئین') ||
      catName.includes('گوشت') ||
      storage.includes('یخچال') ||
      attrCold
    );
  });

  const hasScheduledOnlyItems = items.some((item) => {
    const cat = (item.product?.categoryId || '').toLowerCase();
    return scheduledSet.has(cat);
  });

  const expressAvailable = rules.expressEnabled && !hasScheduledOnlyItems;
  const recommendedShippingMethod: ShippingMethodId = hasScheduledOnlyItems
    ? 'standard'
    : expressAvailable
      ? 'express'
      : 'standard';

  const ruleNotice = hasScheduledOnlyItems
    ? 'به دلیل وجود اقلام زمان‌بندی‌شده/عمده در سبد، ارسال با ناوگان عادی در بازه انتخابی انجام می‌شود.'
    : hasColdChainItems
      ? 'سفارش شما شامل کالای یخچالی است؛ هنگام ارسال در بسته‌بندی خنک و همراه با سایر اقلام تحویل داده می‌شود.'
      : 'تمام اقلام سبد شما آماده ارسال سریع و عادی هستند.';

  const methods: ManagedDeliveryEvaluation['methods'] = [
    {
      id: 'express',
      title: 'ارسال سریع',
      subtitle: 'تحویل فوری تا ۲ ساعت',
      available: expressAvailable,
      disabledReason: !rules.expressEnabled
        ? 'ارسال سریع در حال حاضر از پنل فروشگاه غیرفعال است'
        : hasScheduledOnlyItems
          ? 'برای اقلام نیازمند زمان‌بندی در سبد فعال نیست'
          : undefined,
      extraFee: rules.expressDeliveryFee,
    },
    {
      id: 'standard',
      title: 'ارسال عادی',
      subtitle: 'انتخاب بازه ساعتی امروز یا فردا',
      available: true,
      extraFee: 0,
    },
  ];

  const effectiveMethod: ShippingMethodId =
    selectedShippingMethod === 'cold_chain'
      ? 'standard'
      : selectedShippingMethod === 'express' && !expressAvailable
        ? recommendedShippingMethod
        : selectedShippingMethod;

  const todayTehran = getTehranClockParts(undefined, 0);
  const tomorrowTehran = getTehranClockParts(undefined, 1);
  const cutoff = rules.sameDayCutoffHour ?? 20;

  const slots: ManagedDeliveryEvaluation['slots'] = rules.slots.map((rawSlot) => {
    const isSameDay = rawSlot.isSameDay !== false;
    const dateInfo = isSameDay ? todayTehran : tomorrowTehran;
    const maxOrders = typeof rawSlot.maxOrders === 'number' ? rawSlot.maxOrders : 0;
    const bookedOrders = typeof rawSlot.bookedOrders === 'number' ? rawSlot.bookedOrders : 0;
    const remainingCapacity =
      rawSlot.remainingCapacity !== undefined
        ? rawSlot.remainingCapacity
        : maxOrders > 0
          ? Math.max(0, maxOrders - bookedOrders)
          : null;

    let inferredStartHour = rawSlot.startHour;
    let inferredEndHour = rawSlot.endHour;
    if (
      (typeof inferredStartHour !== 'number' || typeof inferredEndHour !== 'number') &&
      rawSlot.timeLabel
    ) {
      const m = toEnglishDigits(rawSlot.timeLabel).match(
        /(\d{1,2})\s*:\s*\d{2}\s*[-–تا]+\s*(\d{1,2})\s*:\s*\d{2}/
      );
      if (m) {
        const s = Number(m[1]);
        const e = Number(m[2]);
        if (typeof inferredStartHour !== 'number' && !rawSlot.isExpress && s >= 0 && s <= 23) {
          inferredStartHour = s;
        }
        if (typeof inferredEndHour !== 'number' && e >= 1 && e <= 24) {
          inferredEndHour = e;
        }
      }
    }

    const slot: DeliverySlot = {
      ...rawSlot,
      ...(typeof inferredStartHour === 'number' ? { startHour: inferredStartHour } : {}),
      ...(typeof inferredEndHour === 'number' ? { endHour: inferredEndHour } : {}),
      deliveryDate: rawSlot.deliveryDate || dateInfo.ymd,
      deliveryDateJalali: rawSlot.deliveryDateJalali || dateInfo.jalaliYmd,
      deliveryDateLabel: rawSlot.deliveryDateLabel || dateInfo.jalaliLabel,
      remainingCapacity,
    };

    const allowedMethods = slot.allowedShippingMethods;
    if (
      allowedMethods &&
      allowedMethods.length > 0 &&
      !allowedMethods.includes(effectiveMethod)
    ) {
      return {
        ...slot,
        available: false,
        disabledReason: 'مختص روش ارسال دیگر',
      };
    }

    if (effectiveMethod === 'express' && !slot.isExpress && slot.isSameDay === false) {
      return {
        ...slot,
        available: false,
        disabledReason: 'برای پیک سریع تنها بازه فوری فعال است',
      };
    }

    if (effectiveMethod === 'standard' && slot.isExpress) {
      return {
        ...slot,
        available: false,
        disabledReason: 'برای این زمان باید پیک سریع را انتخاب کنید',
      };
    }

    if (slot.isSameDay && currentHour >= cutoff) {
      return {
        ...slot,
        available: false,
        disabledReason: 'مهلت ارسال امروز به پایان رسیده است',
      };
    }

    if (
      slot.isSameDay &&
      !slot.isExpress &&
      typeof slot.startHour === 'number' &&
      slot.startHour > 0 &&
      currentHour >= slot.startHour
    ) {
      return {
        ...slot,
        available: false,
        disabledReason: 'زمان شروع این بازه گذشته است',
      };
    }

    if (
      slot.isSameDay &&
      slot.isExpress &&
      typeof slot.endHour === 'number' &&
      slot.endHour > 0 &&
      currentHour >= slot.endHour
    ) {
      return {
        ...slot,
        available: false,
        disabledReason: 'بازه ارسال سریع برای امروز به پایان رسیده است',
      };
    }

    if (maxOrders > 0 && bookedOrders >= maxOrders) {
      return {
        ...slot,
        available: false,
        disabledReason: 'ظرفیت این بازه تکمیل شده است',
      };
    }

    return {
      ...slot,
      available: true,
    };
  });

  return {
    hasColdChainItems,
    hasScheduledOnlyItems,
    recommendedShippingMethod,
    ruleNotice,
    methods,
    slots,
  };
}

export interface WooProductRaw {
  id: number;
  name: string;
  slug?: string;
  sku?: string;
  price?: string | number;
  regular_price?: string | number;
  sale_price?: string | number;
  short_description?: string;
  description?: string;
  stock_status?: string;
  stock_quantity?: number | null;
  average_rating?: string | number;
  rating_count?: number;
  review_count?: number;
  total_sales?: number;
  weight?: string;
  weight_unit?: string;
  images?: Array<{ src: string; alt?: string; thumbnail?: string }>;
  thumbnail?: string;
  categories?: Array<{ id: number; name: string; slug?: string }>;
  attributes?: Array<{
    name?: string;
    options?: string[];
    visible?: boolean;
  }>;
}

export function sanitizeSafeAssetUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed;
  }
  return undefined;
}

export type ResolvedBannerAction =
  | { kind: 'product'; productId: number }
  | { kind: 'category'; categoryId: string }
  | { kind: 'url'; url: string }
  | { kind: 'search' };

export function resolveBannerAction(banner: AppPromoBanner): ResolvedBannerAction {
  const linkType = banner.linkType;
  if (linkType === 'product' && typeof banner.targetProductId === 'number' && banner.targetProductId > 0) {
    return { kind: 'product', productId: banner.targetProductId };
  }
  if (linkType === 'url') {
    const safeUrl = sanitizeSafeAssetUrl(banner.targetUrl);
    if (safeUrl) {
      return { kind: 'url', url: safeUrl };
    }
  }
  if (linkType === 'category' && banner.targetCategoryId?.trim()) {
    return { kind: 'category', categoryId: banner.targetCategoryId.trim() };
  }
  if (typeof banner.targetProductId === 'number' && banner.targetProductId > 0) {
    return { kind: 'product', productId: banner.targetProductId };
  }
  const fallbackUrl = sanitizeSafeAssetUrl(banner.targetUrl);
  if (fallbackUrl) {
    return { kind: 'url', url: fallbackUrl };
  }
  if (banner.targetCategoryId?.trim()) {
    return { kind: 'category', categoryId: banner.targetCategoryId.trim() };
  }
  return { kind: 'search' };
}

export function buildInviteMessage(template: string, downloadUrl: string): string {
  const cleanUrl = sanitizeSafeAssetUrl(downloadUrl) || 'https://zebilo.ir';
  const cleanTemplate = (template || '').trim();
  if (!cleanTemplate) {
    return `سلام! برای خرید آنلاین محصولات تازه با ارسال سریع، اپلیکیشن زبیلو را نصب کن:\n${cleanUrl}`;
  }
  if (cleanTemplate.includes('{link}')) {
    return cleanTemplate.replace(/\{link\}/g, cleanUrl);
  }
  return `${cleanTemplate}\n${cleanUrl}`;
}

export function validateReferralPhone(
  friendPhoneRaw: string,
  ownPhoneRaw?: string
): { ok: true; phone: string } | { ok: false; message: string } {
  const normalizedFriend = normalizeIranPhone(friendPhoneRaw);
  if (!isValidIranPhone(normalizedFriend)) {
    return {
      ok: false,
      message: 'لطفاً شماره موبایل معتبر ۱۱ رقمی دوست خود را (مانند ۰۹۱۲۳۴۵۶۷۸۹) وارد کنید.',
    };
  }
  const normalizedOwn = ownPhoneRaw ? normalizeIranPhone(ownPhoneRaw) : '';
  if (normalizedOwn && normalizedFriend === normalizedOwn) {
    return {
      ok: false,
      message: 'امکان ثبت شماره موبایل خودتان به عنوان دوست دعوت‌شده وجود ندارد.',
    };
  }
  return { ok: true, phone: normalizedFriend };
}

export function canPayWithWallet(walletBalance: number, totalPayable: number): boolean {
  return walletBalance > 0 && walletBalance >= Math.max(0, totalPayable);
}

export interface WalletPaymentSplit {
  walletUsed: number;
  remainingPayable: number;
  coveredByWalletFull: boolean;
}

export function computeWalletSplit(
  walletBalance: number,
  totalPayable: number,
  useWallet: boolean
): WalletPaymentSplit {
  const safePayable = Math.max(0, Math.round(Number(totalPayable) || 0));
  const safeWallet = Math.max(0, Math.round(Number(walletBalance) || 0));
  if (!useWallet || safeWallet <= 0 || safePayable <= 0) {
    return {
      walletUsed: 0,
      remainingPayable: safePayable,
      coveredByWalletFull: false,
    };
  }
  const walletUsed = Math.min(safeWallet, safePayable);
  const remainingPayable = Math.max(0, safePayable - walletUsed);
  return {
    walletUsed,
    remainingPayable,
    coveredByWalletFull: remainingPayable === 0,
  };
}

export function stripHtml(html: string | undefined): string {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatWeightUnitFa(unit?: string): string {
  switch ((unit || '').trim().toLowerCase()) {
    case 'kg':
      return 'کیلوگرم';
    case 'g':
      return 'گرم';
    case 'lbs':
      return 'پوند';
    case 'oz':
      return 'اونس';
    default:
      return (unit || '').trim();
  }
}

function buildDynamicAttributeSpecs(
  rawAttributes:
    | Array<{
        name?: string;
        options?: string[];
        terms?: Array<{ name?: string }>;
        visible?: boolean;
      }>
    | undefined,
  weight?: string,
  weightUnit?: string
): ProductAttributeSpec[] {
  const result: ProductAttributeSpec[] = [];
  const seenNames = new Set<string>();

  if (Array.isArray(rawAttributes)) {
    for (const attr of rawAttributes) {
      if (attr?.visible === false) continue;
      const cleanName = stripHtml(attr?.name);
      if (!cleanName) continue;

      const rawValues = Array.isArray(attr?.options)
        ? attr.options
        : Array.isArray(attr?.terms)
          ? attr.terms.map((t) => t?.name ?? '')
          : [];
      const cleanValues = Array.from(
        new Set(
          rawValues
            .map((v) => stripHtml(String(v || '')))
            .filter(Boolean)
        )
      );
      if (cleanValues.length === 0) continue;

      const normalizedKey = cleanName.toLowerCase();
      if (seenNames.has(normalizedKey)) continue;
      seenNames.add(normalizedKey);

      result.push({
        name: cleanName,
        value: cleanValues.join('، '),
      });
    }
  }

  const cleanWeight = typeof weight === 'string' ? weight.trim() : '';
  if (
    cleanWeight &&
    cleanWeight !== '0' &&
    !result.some((item) => item.name.includes('وزن'))
  ) {
    const unitLabel = formatWeightUnitFa(weightUnit);
    result.push({
      name: 'وزن',
      value: unitLabel ? `${cleanWeight} ${unitLabel}` : cleanWeight,
    });
  }

  return result;
}

function toSafeRating(raw: string | number | undefined): number {
  const parsed = Number.parseFloat(String(raw ?? '0'));
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.round(parsed * 10) / 10;
}

function toSafeCount(raw: number | string | undefined): number {
  const parsed = Number(raw ?? 0);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.round(parsed);
}

export function getProductDisplaySpecs(product: AppProduct): ProductAttributeSpec[] {
  if (Array.isArray(product.attributeSpecs)) {
    return product.attributeSpecs.filter(
      (item) => item.name.trim().length > 0 && item.value.trim().length > 0
    );
  }
  const legacyPairs: Array<[string, string | undefined]> = [
    ['برند', product.specs?.brand],
    ['نوع محصول', product.specs?.productType],
    ['وزن / حجم', product.specs?.weight],
    ['کشور تولید کننده', product.specs?.origin],
    ['تاریخ انقضا', product.specs?.expiry],
    ['شرایط نگهداری', product.specs?.storage],
  ];
  return legacyPairs
    .map(([name, val]) => ({ name, value: (val || '').trim() }))
    .filter((item) => item.value.length > 0);
}

export function mapWooProductToAppProduct(wc: WooProductRaw): AppProduct {
  const sale = Number(wc.sale_price || wc.price || 0);
  const regular = Number(wc.regular_price || sale);
  const price = sale > 0 ? sale : regular;
  const hasDiscount = regular > price && price > 0;
  const discountPercent = hasDiscount
    ? Math.round(((regular - price) / regular) * 100)
    : undefined;

  const allCats = Array.isArray(wc.categories) ? wc.categories : [];
  const primaryCat = pickPrimaryCategory(allCats);
  const { categoryIds, categoryNames } = extractProductCategoryFields(allCats);
  const attributeSpecs = buildDynamicAttributeSpecs(
    wc.attributes,
    wc.weight,
    wc.weight_unit
  );
  const findAttrValue = (keyword: string) =>
    attributeSpecs.find((a) => a.name.includes(keyword))?.value || '';

  const subtitleValue =
    findAttrValue('وزن') ||
    findAttrValue('حجم') ||
    findAttrValue('تعداد') ||
    '';

  const gallery = (wc.images || [])
    .map((img) => sanitizeSafeAssetUrl(img?.src))
    .filter((src): src is string => Boolean(src));

  const cleanSku = typeof wc.sku === 'string' ? wc.sku.trim() : '';

  return {
    id: wc.id,
    wpProductId: wc.id,
    sku: cleanSku || undefined,
    name: wc.name,
    subtitle: subtitleValue,
    categoryId: primaryCat?.slug || String(primaryCat?.id || 'dairy'),
    categoryName: primaryCat?.name || 'فروشگاه',
    categoryIds,
    categoryNames,
    price,
    originalPrice: hasDiscount ? regular : undefined,
    discountPercent,
    rating: toSafeRating(wc.average_rating),
    reviewCount: toSafeCount(wc.rating_count ?? wc.review_count ?? 0),
    salesCount: toSafeCount(wc.total_sales ?? 0),
    inStock: wc.stock_status !== 'outofstock',
    stockQuantity:
      typeof wc.stock_quantity === 'number' && Number.isFinite(wc.stock_quantity)
        ? Math.max(0, wc.stock_quantity)
        : 0,
    image: gallery[0],
    thumbnail:
      sanitizeSafeAssetUrl(wc.thumbnail) ||
      sanitizeSafeAssetUrl(wc.images?.[0]?.thumbnail) ||
      gallery[0],
    images: gallery,
    visualKey: primaryCat?.slug || 'dairy',
    description:
      stripHtml(wc.description) ||
      stripHtml(wc.short_description) ||
      '',
    specs: {
      brand: findAttrValue('برند'),
      productType: findAttrValue('نوع'),
      weight: findAttrValue('وزن') || findAttrValue('حجم'),
      origin: findAttrValue('کشور') || findAttrValue('مبدا'),
      expiry: findAttrValue('انقضا'),
      storage: findAttrValue('نگهداری'),
    },
    attributeSpecs,
    isRecommended: true,
  };
}

export interface WooStoreProductRaw {
  id: number;
  name: string;
  slug?: string;
  sku?: string;
  short_description?: string;
  description?: string;
  is_in_stock?: boolean;
  average_rating?: string | number;
  review_count?: number;
  prices?: {
    price?: string;
    regular_price?: string;
    sale_price?: string;
    currency_minor_unit?: number;
  };
  images?: Array<{ src?: string; alt?: string; thumbnail?: string }>;
  categories?: Array<{ id: number; name: string; slug?: string }>;
  attributes?: Array<{
    name?: string;
    taxonomy?: string | null;
    terms?: Array<{ name?: string }>;
  }>;
}

export function mapWooStoreProductToAppProduct(wc: WooStoreProductRaw): AppProduct {
  const minorUnit = wc.prices?.currency_minor_unit ?? 0;
  const divisor = minorUnit > 0 ? Math.pow(10, minorUnit) : 1;
  const rawSale = Number(wc.prices?.sale_price || wc.prices?.price || 0) / divisor;
  const rawRegular = Number(wc.prices?.regular_price || rawSale) / divisor;
  const price = rawSale > 0 ? Math.round(rawSale) : Math.round(rawRegular);
  const regular = Math.round(rawRegular);
  const hasDiscount = regular > price && price > 0;
  const discountPercent = hasDiscount
    ? Math.round(((regular - price) / regular) * 100)
    : undefined;

  const allCats = Array.isArray(wc.categories) ? wc.categories : [];
  const primaryCat = pickPrimaryCategory(allCats);
  const { categoryIds, categoryNames } = extractProductCategoryFields(allCats);
  const attributeSpecs = buildDynamicAttributeSpecs(wc.attributes);
  const findAttrValue = (keyword: string) =>
    attributeSpecs.find((a) => a.name.includes(keyword))?.value || '';

  const subtitleValue =
    findAttrValue('وزن') ||
    findAttrValue('حجم') ||
    findAttrValue('تعداد') ||
    '';

  const gallery = (wc.images || [])
    .map((img) => sanitizeSafeAssetUrl(img?.src))
    .filter((src): src is string => Boolean(src));

  const cleanSku = typeof wc.sku === 'string' ? wc.sku.trim() : '';

  return {
    id: wc.id,
    wpProductId: wc.id,
    sku: cleanSku || undefined,
    name: wc.name,
    subtitle: subtitleValue,
    categoryId: primaryCat?.slug || String(primaryCat?.id || 'store'),
    categoryName: primaryCat?.name || 'فروشگاه',
    categoryIds,
    categoryNames,
    price,
    originalPrice: hasDiscount ? regular : undefined,
    discountPercent,
    rating: toSafeRating(wc.average_rating),
    reviewCount: toSafeCount(wc.review_count ?? 0),
    salesCount: 0,
    inStock: wc.is_in_stock !== false,
    stockQuantity: 0,
    image: gallery[0],
    thumbnail: sanitizeSafeAssetUrl(wc.images?.[0]?.thumbnail) || gallery[0],
    images: gallery,
    visualKey: primaryCat?.slug || 'store',
    description:
      stripHtml(wc.description) ||
      stripHtml(wc.short_description) ||
      '',
    specs: {
      brand: findAttrValue('برند'),
      productType: findAttrValue('نوع'),
      weight: findAttrValue('وزن') || findAttrValue('حجم'),
      origin: findAttrValue('کشور') || findAttrValue('مبدا'),
      expiry: findAttrValue('انقضا'),
      storage: findAttrValue('نگهداری'),
    },
    attributeSpecs,
    isRecommended: true,
  };
}

export interface WooCategoryRaw {
  id: number;
  name: string;
  slug: string;
  count?: number;
  parent?: number;
  image?: { src: string } | null;
}

export function inferCategoryVisualKey(
  slug: string,
  name: string,
  idx = 0
): CategoryId {
  const hay = `${slug} ${name}`.toLowerCase();
  if (/(dairy|milk|cheese|yogurt|لبنی|شیر|پنیر|ماست|کره)/.test(hay)) return 'dairy';
  if (/(fruit|veg|produce|میوه|سبزی|صیفی)/.test(hay)) return 'fruits';
  if (/(meat|protein|egg|chicken|fish|گوشت|مرغ|پروتئین|تخم|ماهی)/.test(hay))
    return 'protein';
  if (/(drink|beverage|juice|tea|coffee|نوشیدنی|آبمیوه|چای|قهوه)/.test(hay))
    return 'beverages';
  if (/(bread|grain|rice|bakery|نان|غلات|برنج|ماکارونی)/.test(hay)) return 'bread';
  if (/(snack|sweet|chocolate|cake|تنقلات|شیرینی|شکلات|بیسکویت)/.test(hay))
    return 'snacks';
  if (/(personal|cosmetic|hygiene|بهداشتی|آرایشی|شامپو)/.test(hay))
    return 'personal';
  if (/(clean|detergent|wash|شوینده|نظافت|پاک)/.test(hay)) return 'cleaning';
  if (/(can|oil|paste|کنسرو|روغن|رب|چاشنی)/.test(hay)) return 'canned';
  if (/(baby|kid|infant|کودک|نوزاد|پوشک)/.test(hay)) return 'baby';
  if (/(nut|dried|آجیل|خشکبار|پسته|بادام)/.test(hay)) return 'nuts';
  if (/(pet|animal|حیوان|گربه|سگ)/.test(hay)) return 'pets';

  const fallbackOrder: CategoryId[] = [
    'dairy',
    'fruits',
    'protein',
    'beverages',
    'bread',
    'snacks',
    'personal',
    'cleaning',
    'canned',
    'baby',
    'nuts',
    'pets',
  ];
  return fallbackOrder[idx % fallbackOrder.length];
}

export function safeDecodeSlug(raw: string | undefined | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (!trimmed.includes('%')) return trimmed.toLowerCase();
  try {
    return decodeURIComponent(trimmed).trim().toLowerCase();
  } catch {
    return trimmed.toLowerCase();
  }
}

function isGenericProductCategory(cat: { slug?: string; name?: string }): boolean {
  const decoded = safeDecodeSlug(cat.slug);
  const name = String(cat.name || '').trim();
  return (
    decoded === 'all-products' ||
    decoded === 'uncategorized' ||
    decoded === 'دسته-بندی-نشده' ||
    name === 'همه محصولات' ||
    name === 'دسته‌بندی نشده' ||
    name === 'دسته بندی نشده'
  );
}

function pickPrimaryCategory<T extends { id: number; name: string; slug?: string }>(
  cats: T[] | undefined
): T | undefined {
  if (!Array.isArray(cats) || cats.length === 0) return undefined;
  return cats.find((c) => !isGenericProductCategory(c)) || cats[0];
}

function extractProductCategoryFields(
  cats: Array<{ id: number; name: string; slug?: string }> | undefined
): { categoryIds: string[]; categoryNames: string[] } {
  const idSet = new Set<string>();
  const nameSet = new Set<string>();
  for (const c of cats || []) {
    if (!c) continue;
    const rawSlug = String(c.slug || '').trim();
    const decoded = safeDecodeSlug(rawSlug);
    if (rawSlug) idSet.add(rawSlug);
    if (decoded) idSet.add(decoded);
    if (Number.isFinite(c.id) && c.id > 0) idSet.add(String(c.id));
    const cleanName = String(c.name || '').trim();
    if (cleanName) nameSet.add(cleanName);
  }
  return {
    categoryIds: Array.from(idSet),
    categoryNames: Array.from(nameSet),
  };
}

export function productMatchesCategory(
  product: AppProduct,
  categoryOrId:
    | { id?: string; slug?: string; wpCategoryId?: number; name?: string }
    | string
    | undefined
): boolean {
  if (!categoryOrId) return true;
  const target =
    typeof categoryOrId === 'string' ? { id: categoryOrId } : categoryOrId;
  const targetTokens = new Set<string>();
  for (const raw of [
    target.id,
    target.slug,
    target.wpCategoryId !== undefined ? String(target.wpCategoryId) : '',
  ]) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    targetTokens.add(clean.toLowerCase());
    const decoded = safeDecodeSlug(clean);
    if (decoded) targetTokens.add(decoded);
  }
  const targetName = String(target.name || '').trim().toLowerCase();

  const prodTokens = [
    product.categoryId,
    ...(Array.isArray(product.categoryIds) ? product.categoryIds : []),
  ];
  for (const pt of prodTokens) {
    const clean = String(pt || '').trim();
    if (!clean) continue;
    if (targetTokens.has(clean.toLowerCase())) return true;
    const decoded = safeDecodeSlug(clean);
    if (decoded && targetTokens.has(decoded)) return true;
  }

  if (targetName) {
    const prodNames = [
      product.categoryName,
      ...(Array.isArray(product.categoryNames) ? product.categoryNames : []),
    ];
    for (const pn of prodNames) {
      if (String(pn || '').trim().toLowerCase() === targetName) return true;
    }
  }
  return false;
}

export function mergeCatalogProducts(
  existing: AppProduct[],
  incoming: AppProduct[]
): AppProduct[] {
  if (!Array.isArray(incoming) || incoming.length === 0) return existing;
  const incomingMap = new Map<number, AppProduct>();
  for (const p of incoming) {
    if (p && Number.isFinite(p.id)) {
      incomingMap.set(p.id, p);
    }
  }
  const seen = new Set<number>();
  const merged = existing.map((prev) => {
    seen.add(prev.id);
    return incomingMap.get(prev.id) || prev;
  });
  for (const p of incoming) {
    if (p && Number.isFinite(p.id) && !seen.has(p.id)) {
      seen.add(p.id);
      merged.push(p);
    }
  }
  return merged;
}

export function isValidWooCategory(wc: WooCategoryRaw): boolean {
  if (typeof wc.count === 'number' && wc.count <= 0) {
    return false;
  }
  let decodedSlug = (wc.slug || '').toLowerCase();
  try {
    decodedSlug = decodeURIComponent(decodedSlug);
  } catch {
    // Keep original slug if malformed percent-encoding
  }
  const cleanName = (wc.name || '').trim();
  const isUncat =
    decodedSlug === 'uncategorized' ||
    decodedSlug === 'دسته-بندی-نشده' ||
    cleanName === 'دسته‌بندی نشده' ||
    cleanName === 'دسته بندی نشده' ||
    cleanName === 'دسته-بندی-نشده';
  return !isUncat;
}

export function mapWooCategoryToAppCategory(wc: WooCategoryRaw, idx = 0): AppCategory {
  return {
    id: wc.slug || String(wc.id),
    slug: wc.slug,
    name: wc.name,
    productCount: wc.count ?? 0,
    wpCategoryId: wc.id,
    ...(typeof wc.parent === 'number' && wc.parent > 0 ? { parentId: wc.parent } : {}),
    visualKey: inferCategoryVisualKey(wc.slug || '', wc.name || '', idx),
    image: sanitizeSafeAssetUrl(wc.image?.src),
  };
}

function resolveCategoryByRef(
  categories: AppCategory[],
  catOrId: AppCategory | string | undefined
): AppCategory | undefined {
  if (!catOrId) return undefined;
  if (typeof catOrId !== 'string') return catOrId;
  return categories.find(
    (c) =>
      c.id === catOrId ||
      c.slug === catOrId ||
      (c.wpCategoryId !== undefined && String(c.wpCategoryId) === catOrId)
  );
}

/**
 * Copies parentId values from a reference category list (e.g. WC Store API)
 * onto categories returned by an older bridge/cache snapshot that omitted `parent`.
 */
export function mergeCategoryParentIds(
  categories: AppCategory[],
  reference: AppCategory[]
): AppCategory[] {
  if (!Array.isArray(categories) || categories.length === 0 || !Array.isArray(reference) || reference.length === 0) {
    return categories;
  }
  const byWpId = new Map<number, number>();
  const bySlug = new Map<string, number>();
  for (const ref of reference) {
    if (typeof ref.parentId === 'number' && ref.parentId > 0) {
      if (typeof ref.wpCategoryId === 'number' && ref.wpCategoryId > 0) {
        byWpId.set(ref.wpCategoryId, ref.parentId);
      }
      const slugKey = safeDecodeSlug(ref.slug || ref.id);
      if (slugKey) bySlug.set(slugKey, ref.parentId);
    }
  }
  if (byWpId.size === 0 && bySlug.size === 0) {
    return categories;
  }
  return categories.map((cat) => {
    if (typeof cat.parentId === 'number' && cat.parentId > 0) {
      return cat;
    }
    const fromWp =
      typeof cat.wpCategoryId === 'number' && cat.wpCategoryId > 0
        ? byWpId.get(cat.wpCategoryId)
        : undefined;
    const fromSlug = bySlug.get(safeDecodeSlug(cat.slug || cat.id));
    const resolvedParent = fromWp ?? fromSlug;
    return typeof resolvedParent === 'number' && resolvedParent > 0
      ? { ...cat, parentId: resolvedParent }
      : cat;
  });
}

/**
 * Returns strictly top-level parent categories (no subcategories).
 * Falls back to all non-empty categories only if zero top-level categories exist.
 */
export function getRootCategories(categories: AppCategory[]): AppCategory[] {
  const nonEmpty = categories.filter((c) =>
    typeof c.productCount === 'number' ? c.productCount > 0 : true
  );
  const roots = nonEmpty.filter((c) => !c.parentId || c.parentId <= 0);
  return roots.length > 0 ? roots : nonEmpty;
}

/** Returns direct non-empty child subcategories for a given parent category. */
export function getChildCategories(
  categories: AppCategory[],
  parentOrId: AppCategory | string | undefined
): AppCategory[] {
  const parent = resolveCategoryByRef(categories, parentOrId);
  if (!parent || typeof parent.wpCategoryId !== 'number' || parent.wpCategoryId <= 0) {
    return [];
  }
  return categories.filter(
    (c) =>
      c.parentId === parent.wpCategoryId &&
      (typeof c.productCount === 'number' ? c.productCount > 0 : true)
  );
}

/** Returns [root, ..., current] breadcrumb trail with cycle protection. */
export function getCategoryAncestorTrail(
  categories: AppCategory[],
  activeOrId: AppCategory | string | undefined
): AppCategory[] {
  const current = resolveCategoryByRef(categories, activeOrId);
  if (!current) return [];
  const byWpId = new Map<number, AppCategory>();
  for (const c of categories) {
    if (typeof c.wpCategoryId === 'number' && c.wpCategoryId > 0) {
      byWpId.set(c.wpCategoryId, c);
    }
  }
  const trail: AppCategory[] = [];
  const seen = new Set<string>();
  let node: AppCategory | undefined = current;
  while (node && !seen.has(node.id)) {
    seen.add(node.id);
    trail.unshift(node);
    node = node.parentId ? byWpId.get(node.parentId) : undefined;
  }
  return trail;
}

/** Returns the active category plus all of its descendant subcategories (BFS, cycle-safe). */
export function getCategoryTreeFilterTargets(
  categories: AppCategory[],
  activeOrId: AppCategory | string | undefined
): AppCategory[] {
  const root = resolveCategoryByRef(categories, activeOrId);
  if (!root) return [];
  const childrenByParent = new Map<number, AppCategory[]>();
  for (const c of categories) {
    if (typeof c.parentId === 'number' && c.parentId > 0) {
      const list = childrenByParent.get(c.parentId);
      if (list) list.push(c);
      else childrenByParent.set(c.parentId, [c]);
    }
  }
  const out: AppCategory[] = [];
  const seen = new Set<string>();
  const queue: AppCategory[] = [root];
  while (queue.length > 0) {
    const node = queue.shift()!;
    if (seen.has(node.id)) continue;
    seen.add(node.id);
    out.push(node);
    if (typeof node.wpCategoryId === 'number' && node.wpCategoryId > 0) {
      const kids = childrenByParent.get(node.wpCategoryId);
      if (kids) {
        for (const kid of kids) {
          if (!seen.has(kid.id)) queue.push(kid);
        }
      }
    }
  }
  return out;
}

export interface WooOrderCreateInput {
  customerName: string;
  customerPhone: string;
  address: DeliveryAddress;
  deliverySlot: DeliverySlot;
  shippingMethod?: ShippingMethodId;
  paymentMethod: PaymentMethodId;
  customerNote?: string;
  isOtherRecipient?: boolean;
  recipientName?: string;
  recipientPhone?: string;
  couponCode?: string;
  substitutionPolicy?: SubstitutionPolicy;
  items: CartItem[];
  shippingFee: number;
  discountAmount: number;
}

export function applyCartQuantityDelta(
  items: CartItem[],
  product: AppProduct,
  delta: number
): CartItem[] {
  const idx = items.findIndex((x) => x.product.id === product.id);
  if (idx === -1) {
    if (delta <= 0 || !product.inStock) return items;
    return [...items, { product, quantity: delta }];
  }
  if (delta > 0 && !product.inStock) {
    return items;
  }
  const nextQty = items[idx].quantity + delta;
  if (nextQty <= 0) {
    return items.filter((x) => x.product.id !== product.id);
  }
  const copy = [...items];
  copy[idx] = { ...copy[idx], quantity: nextQty };
  return copy;
}

export function applyCartQuantitySet(
  items: CartItem[],
  product: AppProduct,
  qty: number
): CartItem[] {
  if (qty <= 0) {
    return items.filter((x) => x.product.id !== product.id);
  }
  const idx = items.findIndex((x) => x.product.id === product.id);
  if (idx === -1) {
    if (!product.inStock) return items;
    return [...items, { product, quantity: qty }];
  }
  if (!product.inStock && qty > items[idx].quantity) {
    return items;
  }
  const copy = [...items];
  copy[idx] = { ...copy[idx], quantity: qty };
  return copy;
}

export function getPaymentMethodTitle(method: PaymentMethodId): string {
  switch (method) {
    case 'online':
      return 'پرداخت آنلاین';
    case 'wallet':
      return 'کیف پول زبیلو';
  }
}

export function buildWooOrderPayload(input: WooOrderCreateInput) {
  const [firstName, ...rest] = input.customerName.trim().split(/\s+/);
  const lastName = rest.join(' ') || 'کاربر زبیلو';
  const paymentTitle = getPaymentMethodTitle(input.paymentMethod);
  const isPaidOrder = input.paymentMethod === 'wallet';

  return {
    payment_method: input.paymentMethod === 'wallet' ? 'wallet' : 'online',
    payment_method_title: paymentTitle,
    set_paid: isPaidOrder,
    status: isPaidOrder ? 'processing' : 'pending',
    billing: {
      first_name: firstName || 'مشتری',
      last_name: lastName,
      address_1: input.address.addressLine,
      city: input.address.city,
      postcode: input.address.postalCode || '4691700000',
      country: 'IR',
      phone: normalizeIranPhone(input.customerPhone),
    },
    shipping: {
      first_name: firstName || 'مشتری',
      last_name: lastName,
      address_1: input.address.addressLine,
      city: input.address.city,
      postcode: input.address.postalCode || '4691700000',
      country: 'IR',
    },
    line_items: input.items.map((item) => ({
      product_id: item.product.wpProductId ?? item.product.id,
      name: item.product.name,
      quantity: item.quantity,
      total: String(item.product.price * item.quantity),
    })),
    shipping_lines:
      input.shippingFee > 0
        ? [
            {
              method_id:
                input.shippingMethod === 'express' || input.deliverySlot.isExpress
                  ? 'express_zabilo'
                  : input.shippingMethod === 'cold_chain'
                    ? 'cold_chain_zabilo'
                    : 'flat_rate',
              method_title: `${input.deliverySlot.dayLabel} (${input.deliverySlot.timeLabel})`,
              total: String(input.shippingFee),
            },
          ]
        : [],
    coupon_lines: input.couponCode ? [{ code: input.couponCode }] : [],
    customer_note: input.customerNote || '',
    meta_data: [
      { key: '_zabilo_app_source', value: 'zabilo-android-pwa' },
      { key: '_zabilo_slot_id', value: input.deliverySlot.id },
      ...(input.deliverySlot.deliveryDate
        ? [{ key: '_zabilo_delivery_date', value: input.deliverySlot.deliveryDate }]
        : []),
      ...(input.deliverySlot.deliveryDateJalali
        ? [{ key: '_zabilo_delivery_date_jalali', value: input.deliverySlot.deliveryDateJalali }]
        : []),
      ...(input.deliverySlot.deliveryDateLabel
        ? [{ key: '_zabilo_delivery_date_jalali_label', value: input.deliverySlot.deliveryDateLabel }]
        : []),
      {
        key: '_zabilo_delivery_window',
        value: input.deliverySlot.deliveryDateLabel
          ? `${input.deliverySlot.dayLabel} · ${input.deliverySlot.deliveryDateLabel} (${input.deliverySlot.timeLabel})`
          : `${input.deliverySlot.dayLabel} - ${input.deliverySlot.timeLabel}`,
      },
      {
        key: '_zabilo_shipping_method',
        value: input.shippingMethod || 'standard',
      },
      { key: '_zabilo_payment_channel', value: input.paymentMethod },
      ...(input.substitutionPolicy
        ? [{ key: '_zabilo_substitution_policy', value: input.substitutionPolicy }]
        : []),
      ...(input.isOtherRecipient && input.recipientName && input.recipientPhone
        ? [
            { key: '_zabilo_is_other_recipient', value: '1' },
            { key: '_zabilo_recipient_name', value: input.recipientName.trim() },
            { key: '_zabilo_recipient_phone', value: normalizeIranPhone(input.recipientPhone) },
          ]
        : []),
      ...(isValidCoordinatePair(input.address.lat, input.address.lng)
        ? [
            {
              key: '_zabilo_delivery_lat',
              value: Number(input.address.lat).toFixed(6),
            },
            {
              key: '_zabilo_delivery_lng',
              value: Number(input.address.lng).toFixed(6),
            },
            {
              key: '_zabilo_map_url',
              value: buildCourierMapUrl(
                Number(input.address.lat),
                Number(input.address.lng)
              ),
            },
          ]
        : []),
    ],
  };
}

export interface WooOrderRaw {
  id: number;
  number?: string;
  status: string;
  date_created?: string;
  total: string;
  shipping_total?: string;
  discount_total?: string;
  payment_method?: string;
  payment_method_title?: string;
  customer_note?: string;
  billing?: {
    first_name?: string;
    last_name?: string;
    address_1?: string;
    city?: string;
    phone?: string;
  };
  line_items?: Array<{
    product_id: number;
    name: string;
    quantity: number;
    total: string;
    price?: number;
    image?: { src?: string };
  }>;
  meta_data?: Array<{ key: string; value: string }>;
}

export function mapWooStatusToAppStatus(status: string): OrderStatus {
  switch (status) {
    case 'pending':
      return 'pending';
    case 'on-hold':
      return 'on_hold';
    case 'out-for-delivery':
      return 'shipping';
    case 'completed':
      return 'completed';
    case 'cancelled':
    case 'refunded':
    case 'failed':
      return 'cancelled';
    default:
      return 'processing';
  }
}

export function mapWooOrderToAppOrder(wc: WooOrderRaw): AppOrder {
  const totalAmount = Number(wc.total || 0);
  const shippingFee = Number(wc.shipping_total || 0);
  const discountAmount = Number(wc.discount_total || 0);
  const walletUsedMeta = Number(
    wc.meta_data?.find((m) => m.key === '_zabilo_wallet_used')?.value || 0
  );
  const walletUsed =
    Number.isFinite(walletUsedMeta) && walletUsedMeta > 0 ? Math.round(walletUsedMeta) : 0;
  const subtotal = Math.max(0, totalAmount - shippingFee + discountAmount + walletUsed);
  const windowMeta = wc.meta_data?.find((m) => m.key === '_zabilo_delivery_window')?.value;
  const slotIdMeta = wc.meta_data?.find((m) => m.key === '_zabilo_slot_id')?.value;
  const deliveryDateMeta = wc.meta_data?.find((m) => m.key === '_zabilo_delivery_date')?.value;
  const deliveryJalaliMeta = wc.meta_data?.find(
    (m) => m.key === '_zabilo_delivery_date_jalali'
  )?.value;
  const deliveryJalaliLabelMeta = wc.meta_data?.find(
    (m) => m.key === '_zabilo_delivery_date_jalali_label'
  )?.value;
  const deliveryCodeRaw = wc.meta_data
    ?.find((m) => m.key === '_zabilo_delivery_code')
    ?.value?.trim();
  const deliveryCodeMeta =
    deliveryCodeRaw && /^\d{4}$/.test(deliveryCodeRaw) ? deliveryCodeRaw : undefined;
  const rawChannelMeta = wc.meta_data?.find((m) => m.key === '_zabilo_payment_channel')?.value;
  const channelMeta: PaymentMethodId =
    rawChannelMeta === 'wallet' || wc.payment_method === 'wallet' ? 'wallet' : 'online';
  const gatewayProviderMeta = wc.meta_data?.find(
    (m) => m.key === '_zabilo_gateway_provider'
  )?.value;
  const gatewayTransIdMeta =
    wc.meta_data?.find((m) => m.key === '_zabilo_ap_transid')?.value ||
    wc.meta_data?.find((m) => m.key === '_zabilo_zp_authority')?.value ||
    wc.meta_data?.find((m) => m.key === '_zabilo_bp_ref_id')?.value;
  const gatewayTrackingMeta =
    wc.meta_data?.find((m) => m.key === '_zabilo_ap_tracking_number')?.value ||
    wc.meta_data?.find((m) => m.key === '_zabilo_zp_ref_id')?.value ||
    wc.meta_data?.find((m) => m.key === '_zabilo_bp_sale_reference_id')?.value;
  const gatewayCardMeta =
    wc.meta_data?.find((m) => m.key === '_zabilo_ap_cardnumber')?.value ||
    wc.meta_data?.find((m) => m.key === '_zabilo_zp_card_pan')?.value ||
    wc.meta_data?.find((m) => m.key === '_zabilo_bp_card_pan')?.value;
  const gatewayBankMeta = wc.meta_data?.find((m) => m.key === '_zabilo_ap_bank')?.value;
  const paymentUrlMeta = sanitizeSafeAssetUrl(
    wc.meta_data?.find((m) => m.key === '_zabilo_payment_url')?.value
  );
  const latMeta = Number(wc.meta_data?.find((m) => m.key === '_zabilo_delivery_lat')?.value);
  const lngMeta = Number(wc.meta_data?.find((m) => m.key === '_zabilo_delivery_lng')?.value);
  const mapUrlMeta = wc.meta_data?.find((m) => m.key === '_zabilo_map_url')?.value;
  const hasCoords = isValidCoordinatePair(latMeta, lngMeta);
  const rawSubstitution = wc.meta_data?.find(
    (m) => m.key === '_zabilo_substitution_policy'
  )?.value;
  const substitutionPolicy: SubstitutionPolicy | undefined =
    rawSubstitution === 'replace_similar' ||
    rawSubstitution === 'call_first' ||
    rawSubstitution === 'refund_wallet'
      ? rawSubstitution
      : undefined;
  const rawIsOtherRecipient = wc.meta_data?.find(
    (m) => m.key === '_zabilo_is_other_recipient'
  )?.value;
  const recipientNameMeta = wc.meta_data
    ?.find((m) => m.key === '_zabilo_recipient_name')
    ?.value?.trim();
  const recipientPhoneMeta = normalizeIranPhone(
    wc.meta_data?.find((m) => m.key === '_zabilo_recipient_phone')?.value || ''
  );
  const isOtherRecipient =
    (rawIsOtherRecipient === '1' || rawIsOtherRecipient === 'true') &&
    Boolean(recipientNameMeta || recipientPhoneMeta);
  const cashbackRaw = Number(
    wc.meta_data?.find((m) => m.key === '_zabilo_cashback_amount')?.value || 0
  );
  const cashbackEarned =
    Number.isFinite(cashbackRaw) && cashbackRaw > 0 ? Math.round(cashbackRaw) : undefined;
  const loyaltyEarnedRaw = Number(
    wc.meta_data?.find((m) => m.key === '_zabilo_loyalty_earned_points')?.value || 0
  );
  const loyaltyEarnedPoints =
    Number.isFinite(loyaltyEarnedRaw) && loyaltyEarnedRaw > 0
      ? Math.round(loyaltyEarnedRaw)
      : undefined;
  const loyaltyRedeemedRaw = Number(
    wc.meta_data?.find((m) => m.key === '_zabilo_loyalty_redeemed_points')?.value || 0
  );
  const loyaltyRedeemedPoints =
    Number.isFinite(loyaltyRedeemedRaw) && loyaltyRedeemedRaw > 0
      ? Math.round(loyaltyRedeemedRaw)
      : undefined;
  const loyaltyRedeemedDiscountRaw = Number(
    wc.meta_data?.find((m) => m.key === '_zabilo_loyalty_redeemed_discount')?.value || 0
  );
  const loyaltyRedeemedDiscount =
    Number.isFinite(loyaltyRedeemedDiscountRaw) && loyaltyRedeemedDiscountRaw > 0
      ? Math.round(loyaltyRedeemedDiscountRaw)
      : undefined;
  const bundleDiscountRaw = Number(
    wc.meta_data?.find((m) => m.key === '_zabilo_bundle_discount')?.value || 0
  );
  const bundleDiscountAmount =
    Number.isFinite(bundleDiscountRaw) && bundleDiscountRaw > 0
      ? Math.round(bundleDiscountRaw)
      : undefined;
  const courierNameRaw = wc.meta_data
    ?.find((m) => m.key === '_zabilo_assigned_courier_name')
    ?.value?.trim();
  const courierPhoneRaw =
    wc.meta_data?.find((m) => m.key === '_zabilo_courier_phone')?.value ||
    wc.meta_data?.find((m) => m.key === '_zabilo_assigned_courier_phone')?.value;
  const courierPhone = sanitizeSafeTelPhone(courierPhoneRaw);

  const dateObj = wc.date_created ? new Date(wc.date_created) : new Date();
  let createdAtLabel = 'امروز';
  try {
    createdAtLabel = new Intl.DateTimeFormat('fa-IR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(dateObj);
  } catch {
    createdAtLabel = 'هم‌اکنون';
  }

  return {
    id: `wc-${wc.id}`,
    orderNumber: wc.number || String(wc.id),
    wpOrderId: wc.id,
    wpSynced: true,
    createdAtLabel,
    createdAtIso: dateObj.toISOString(),
    status: mapWooStatusToAppStatus(wc.status),
    deliveryWindowLabel: windowMeta || 'ارسال هماهنگ‌شده',
    ...(slotIdMeta ? { deliverySlotId: slotIdMeta } : {}),
    ...(deliveryDateMeta ? { deliveryDate: deliveryDateMeta } : {}),
    ...(deliveryJalaliMeta ? { deliveryDateJalali: deliveryJalaliMeta } : {}),
    ...(deliveryJalaliLabelMeta ? { deliveryDateLabel: deliveryJalaliLabelMeta } : {}),
    ...(deliveryCodeMeta ? { deliveryCode: deliveryCodeMeta } : {}),
    paymentMethod: channelMeta,
    paymentMethodTitle:
      wc.payment_method_title ||
      (rawChannelMeta === 'cod' || wc.payment_method === 'cod'
        ? 'پرداخت درب منزل (قدیمی)'
        : 'پرداخت آنلاین'),
    ...(gatewayProviderMeta ? { gatewayProvider: gatewayProviderMeta } : {}),
    ...(gatewayTransIdMeta ? { gatewayTransId: gatewayTransIdMeta } : {}),
    ...(gatewayTrackingMeta ? { gatewayTrackingNumber: gatewayTrackingMeta } : {}),
    ...(gatewayCardMeta ? { gatewayCardNumber: gatewayCardMeta } : {}),
    ...(gatewayBankMeta ? { gatewayBank: gatewayBankMeta } : {}),
    ...(paymentUrlMeta ? { paymentUrl: paymentUrlMeta } : {}),
    addressLabel: 'آدرس ثبت‌شده',
    addressLine: [wc.billing?.city, wc.billing?.address_1].filter(Boolean).join('، ') || 'نامشخص',
    deliveryLat: hasCoords ? latMeta : undefined,
    deliveryLng: hasCoords ? lngMeta : undefined,
    deliveryMapUrl: sanitizeSafeAssetUrl(
      mapUrlMeta || (hasCoords ? buildCourierMapUrl(latMeta, lngMeta) : undefined)
    ),
    customerName:
      [wc.billing?.first_name, wc.billing?.last_name].filter(Boolean).join(' ') || 'کاربر زبیلو',
    customerPhone: wc.billing?.phone || '',
    customerNote: wc.customer_note,
    ...(isOtherRecipient
      ? {
          isOtherRecipient: true,
          ...(recipientNameMeta ? { recipientName: recipientNameMeta } : {}),
          ...(recipientPhoneMeta ? { recipientPhone: recipientPhoneMeta } : {}),
        }
      : {}),
    ...(substitutionPolicy ? { substitutionPolicy } : {}),
    subtotal,
    shippingFee,
    discountAmount,
    ...(bundleDiscountAmount ? { bundleDiscountAmount } : {}),
    ...(walletUsed > 0 ? { walletUsed } : {}),
    ...(cashbackEarned ? { cashbackEarned } : {}),
    ...(loyaltyEarnedPoints ? { loyaltyEarnedPoints } : {}),
    ...(loyaltyRedeemedPoints ? { loyaltyRedeemedPoints } : {}),
    ...(loyaltyRedeemedDiscount ? { loyaltyRedeemedDiscount } : {}),
    ...(courierNameRaw ? { courierName: courierNameRaw } : {}),
    ...(courierPhone ? { courierPhone } : {}),
    totalAmount,
    items: (wc.line_items || []).map((li) => ({
      productId: li.product_id,
      wpProductId: li.product_id,
      name: li.name,
      quantity: li.quantity,
      unitPrice: li.price ?? Math.round(Number(li.total || 0) / Math.max(1, li.quantity)),
      image: li.image?.src,
      visualKey: 'dairy',
    })),
  };
}

export type PushLinkType =
  | 'general'
  | 'product'
  | 'category'
  | 'order'
  | 'wallet'
  | 'post'
  | 'url';

export interface PushNotificationData {
  notification_id?: string | number;
  title?: string;
  body?: string;
  type?: PushLinkType | string;
  target_id?: string;
  url?: string;
  image?: string;
}

export interface PushNotificationItem {
  id: number;
  title: string;
  body: string;
  image?: string;
  data: PushNotificationData;
  created_at: string;
  read?: boolean;
  source?: 'push' | 'crm';
  crmId?: number;
}

export type ResolvedPushDestination =
  | { kind: 'product'; productId: number }
  | { kind: 'category'; categoryId: string }
  | { kind: 'order'; orderId: string }
  | { kind: 'wallet' }
  | { kind: 'url'; url: string }
  | { kind: 'home' };

export function extractPushNotificationPayload(raw: unknown): PushNotificationData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const nestedData =
    obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : null;
  const src: Record<string, unknown> = nestedData ? { ...obj, ...nestedData } : obj;

  const title = typeof src.title === 'string' ? src.title.trim() : '';
  const body = typeof src.body === 'string' ? src.body.trim() : '';
  const type = typeof src.type === 'string' ? src.type.trim().toLowerCase() : 'general';
  const targetId =
    typeof src.target_id === 'string'
      ? src.target_id.trim()
      : typeof src.target_id === 'number'
        ? String(src.target_id)
        : '';
  const url = typeof src.url === 'string' ? src.url.trim() : '';
  const image = sanitizeSafeAssetUrl(typeof src.image === 'string' ? src.image : undefined);
  const notificationIdRaw = src.notification_id ?? src.id;
  const notificationId =
    typeof notificationIdRaw === 'number' && notificationIdRaw > 0
      ? String(notificationIdRaw)
      : typeof notificationIdRaw === 'string' && /^\d+$/.test(notificationIdRaw.trim())
        ? notificationIdRaw.trim()
        : undefined;

  if (!title && !body && !targetId && !url && !notificationId && type === 'general') {
    return null;
  }

  return {
    ...(notificationId ? { notification_id: notificationId } : {}),
    ...(title ? { title } : {}),
    ...(body ? { body } : {}),
    type: type || 'general',
    ...(targetId ? { target_id: targetId } : {}),
    ...(url ? { url } : {}),
    ...(image ? { image } : {}),
  };
}

export function resolvePushDestination(
  data: PushNotificationData | null | undefined
): ResolvedPushDestination {
  if (!data) return { kind: 'home' };
  const type = String(data.type || 'general').trim().toLowerCase();
  const targetId = String(data.target_id || '').trim();
  const safeUrl = sanitizeSafeAssetUrl(data.url);

  if (type === 'product') {
    let productId = Number(targetId);
    if ((!Number.isFinite(productId) || productId <= 0) && safeUrl) {
      const match = safeUrl.match(/[?&]p=(\d+)/i);
      if (match) productId = Number(match[1]);
    }
    if (Number.isFinite(productId) && productId > 0) {
      return { kind: 'product', productId };
    }
    if (safeUrl) return { kind: 'url', url: safeUrl };
    return { kind: 'home' };
  }

  if (type === 'category') {
    if (targetId) return { kind: 'category', categoryId: targetId };
    if (safeUrl) return { kind: 'url', url: safeUrl };
    return { kind: 'home' };
  }

  if (type === 'order') {
    if (targetId) return { kind: 'order', orderId: targetId };
    return { kind: 'order', orderId: '' };
  }

  if (type === 'wallet') {
    return { kind: 'wallet' };
  }

  if (type === 'post' || type === 'url') {
    if (safeUrl) return { kind: 'url', url: safeUrl };
    return { kind: 'home' };
  }

  if (safeUrl) return { kind: 'url', url: safeUrl };
  return { kind: 'home' };
}

export function mergePushNotifications(
  incoming: PushNotificationItem[],
  existing: PushNotificationItem[],
  readIds: number[] = []
): PushNotificationItem[] {
  const readSet = new Set(readIds.filter((n) => Number.isFinite(n) && n > 0));
  const map = new Map<number, PushNotificationItem>();

  for (const item of [...existing, ...incoming]) {
    if (!item || !Number.isFinite(Number(item.id)) || Number(item.id) <= 0) continue;
    const id = Number(item.id);
    const prev = map.get(id);
    const cleanImg = sanitizeSafeAssetUrl(item.image || item.data?.image);
    const merged: PushNotificationItem = {
      id,
      title: String(item.title || item.data?.title || 'اعلان جدید زبیلو'),
      body: String(item.body || item.data?.body || ''),
      ...(cleanImg ? { image: cleanImg } : {}),
      data: item.data || {},
      created_at: item.created_at || prev?.created_at || new Date().toISOString(),
      read: Boolean(prev?.read || item.read || readSet.has(id)),
    };
    map.set(id, merged);
  }

  return Array.from(map.values())
    .sort((a, b) => b.id - a.id)
    .slice(0, 50);
}

export const APP_VERSION = '2.9.9';
export const APP_VERSION_CODE = 20909;
export const DEFAULT_MYKET_PACKAGE_NAME = 'ir.zabilo.shop';
export const DEFAULT_MYKET_WEB_URL = `https://myket.ir/app/${DEFAULT_MYKET_PACKAGE_NAME}`;
export const DEFAULT_MYKET_INTENT_URI = `myket://details?id=${DEFAULT_MYKET_PACKAGE_NAME}`;

export interface AppUpdateEvaluation {
  status: 'up_to_date' | 'optional' | 'required';
  hasUpdate: boolean;
  forceUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  minSupportedVersion: string;
  title: string;
  releaseNotes: string;
  storeUrl: string;
  apkUrl?: string;
}

export function sanitizeSafeUpdateUrl(rawUrl: string | undefined | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function sanitizeSafeMyketStoreUrl(rawUrl: string | undefined | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === 'myket:' && host === 'details') {
      const id = (parsed.searchParams.get('id') || '').trim();
      if (/^[a-zA-Z0-9._-]+$/.test(id) && id.includes('.')) {
        return `myket://details?id=${id}`;
      }
      return undefined;
    }
    if (parsed.protocol === 'https:' && (host === 'myket.ir' || host === 'www.myket.ir')) {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function buildMyketStoreLinks(
  rawStoreUrl?: string | null,
  fallbackPackage = DEFAULT_MYKET_PACKAGE_NAME
): { packageName: string; intentUri: string; webUrl: string } {
  const safeFallback = /^[a-zA-Z0-9._-]+$/.test(fallbackPackage)
    ? fallbackPackage
    : DEFAULT_MYKET_PACKAGE_NAME;
  const sanitized = sanitizeSafeMyketStoreUrl(rawStoreUrl);
  let packageName = safeFallback;
  let webUrl = `https://myket.ir/app/${safeFallback}`;

  if (sanitized) {
    try {
      const parsed = new URL(sanitized);
      if (parsed.protocol === 'myket:') {
        const id = (parsed.searchParams.get('id') || '').trim();
        if (id && /^[a-zA-Z0-9._-]+$/.test(id)) {
          packageName = id;
          webUrl = `https://myket.ir/app/${id}`;
        }
      } else if (parsed.protocol === 'https:') {
        webUrl = parsed.toString();
        const appMatch = parsed.pathname.match(/^\/app\/([a-zA-Z0-9._-]+)\/?$/);
        if (appMatch?.[1]) {
          packageName = appMatch[1];
        }
      }
    } catch {
      // Keep defaults
    }
  }

  return {
    packageName,
    intentUri: `myket://details?id=${packageName}`,
    webUrl,
  };
}

export function parseSemVerParts(rawVersion: string | undefined | null): [number, number, number] {
  const clean = toEnglishDigits(String(rawVersion || ''))
    .trim()
    .replace(/^v/i, '')
    .split(/[-+]/)[0];
  if (!clean) return [0, 0, 0];
  const segments = clean.split('.').map((part) => {
    const digits = part.replace(/\D+/g, '');
    return digits ? Math.max(0, Number.parseInt(digits, 10) || 0) : 0;
  });
  return [segments[0] || 0, segments[1] || 0, segments[2] || 0];
}

export function compareSemVer(a: string, b: string): -1 | 0 | 1 {
  const [aMaj, aMin, aPatch] = parseSemVerParts(a);
  const [bMaj, bMin, bPatch] = parseSemVerParts(b);
  if (aMaj !== bMaj) return aMaj > bMaj ? 1 : -1;
  if (aMin !== bMin) return aMin > bMin ? 1 : -1;
  if (aPatch !== bPatch) return aPatch > bPatch ? 1 : -1;
  return 0;
}

export function normalizeSemVerString(raw: string | undefined | null, fallback = APP_VERSION): string {
  const [maj, min, pat] = parseSemVerParts(raw);
  if (maj === 0 && min === 0 && pat === 0) return fallback;
  return `${maj}.${min}.${pat}`;
}

export function evaluateAppUpdate(
  currentVersion: string,
  config: Partial<AppUpdateConfig> | null | undefined,
  options?: { swUpdateAvailable?: boolean; dismissedVersion?: string }
): AppUpdateEvaluation {
  const current = normalizeSemVerString(currentVersion, APP_VERSION);
  const latest = normalizeSemVerString(config?.latestVersion, current);
  const minSupported = normalizeSemVerString(config?.minSupportedVersion, '1.0.0');
  const storeUrl = buildMyketStoreLinks(config?.storeUrl).webUrl;
  const apkUrl = sanitizeSafeUpdateUrl(config?.apkUrl);

  const belowMinimum = compareSemVer(current, minSupported) < 0;
  const newerVersionAvailable = compareSemVer(latest, current) > 0;
  const swReady = Boolean(options?.swUpdateAvailable);

  const forceUpdate = belowMinimum || (newerVersionAvailable && Boolean(config?.forceUpdate));
  const hasUpdate = forceUpdate || newerVersionAvailable || swReady;

  const status: AppUpdateEvaluation['status'] = forceUpdate
    ? 'required'
    : hasUpdate
      ? 'optional'
      : 'up_to_date';

  const title =
    (typeof config?.title === 'string' && config.title.trim()) ||
    (forceUpdate
      ? 'بروزرسانی اجباری نسخه جدید زبیلو'
      : `نسخه جدید زبیلو (${toPersianDigits(latest)}) آماده است`);

  const releaseNotes =
    (typeof config?.releaseNotes === 'string' && config.releaseNotes.trim()) ||
    'بهبود سرعت اپلیکیشن، رفع خطاها و ارتقای پایداری در ثبت سفارش‌ها';

  return {
    status,
    hasUpdate,
    forceUpdate,
    currentVersion: current,
    latestVersion: newerVersionAvailable ? latest : current,
    minSupportedVersion: minSupported,
    title,
    releaseNotes,
    storeUrl,
    ...(apkUrl ? { apkUrl } : {}),
  };
}

export type ActiveAppRoute =
  | 'home'
  | 'categories'
  | 'search'
  | 'quick-buy'
  | 'cart'
  | 'checkout'
  | 'orders'
  | 'profile'
  | 'loyalty'
  | 'product-detail'
  | 'ai-assistant';

export function pushNavigationStack(
  stack: ActiveAppRoute[],
  nextRoute: ActiveAppRoute
): ActiveAppRoute[] {
  if (nextRoute === 'home') {
    return ['home'];
  }
  const cleanStack: ActiveAppRoute[] = stack.length > 0 ? stack : ['home'];
  if (cleanStack[cleanStack.length - 1] === nextRoute) {
    return cleanStack;
  }
  return [...cleanStack.slice(-19), nextRoute];
}

export function popNavigationStack(stack: ActiveAppRoute[]): {
  nextRoute: ActiveAppRoute;
  nextStack: ActiveAppRoute[];
  atRoot: boolean;
} {
  if (stack.length <= 1) {
    const current = stack[0] || 'home';
    if (current !== 'home') {
      return { nextRoute: 'home', nextStack: ['home'], atRoot: false };
    }
    return { nextRoute: 'home', nextStack: ['home'], atRoot: true };
  }
  const nextStack = stack.slice(0, -1);
  const nextRoute = nextStack[nextStack.length - 1] || 'home';
  return { nextRoute, nextStack, atRoot: false };
}

export function shouldTriggerHorizontalSwipeBack(params: {
  deltaX: number;
  deltaY: number;
  elapsedMs: number;
}): boolean {
  const absX = Math.abs(params.deltaX);
  const absY = Math.abs(params.deltaY);
  if (params.elapsedMs < 0 || params.elapsedMs > 700) {
    return false;
  }
  if (absX < 70) {
    return false;
  }
  return absX >= absY * 1.45;
}

export interface ProductReview {
  id: number | string;
  productId: number;
  reviewerName: string;
  rating: number;
  comment: string;
  verified?: boolean;
  createdAtIso: string;
  createdAtLabel: string;
}

export type StarRatingBucket = 1 | 2 | 3 | 4 | 5;

export interface ProductReviewSummary {
  averageRating: number;
  reviewCount: number;
  breakdown: Record<StarRatingBucket, number>;
}

export interface WooStoreReviewRaw {
  id: number;
  product_id?: number;
  reviewer?: string;
  review?: string;
  rating?: number;
  verified?: boolean;
  date_created?: string;
  date_created_gmt?: string;
}

export function formatPersianDateLabel(rawIso: string | undefined): string {
  const dateObj = rawIso ? new Date(rawIso) : new Date();
  if (Number.isNaN(dateObj.getTime())) return 'امروز';
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(dateObj);
  } catch {
    return 'امروز';
  }
}

export function mapWooStoreReviewToProductReview(
  raw: WooStoreReviewRaw,
  fallbackProductId = 0
): ProductReview {
  const parsedRating = Math.round(Number(raw.rating ?? 5));
  const safeRating = Math.min(5, Math.max(1, Number.isFinite(parsedRating) ? parsedRating : 5));
  const rawIso = raw.date_created_gmt
    ? (raw.date_created_gmt.endsWith('Z') ? raw.date_created_gmt : `${raw.date_created_gmt}Z`)
    : raw.date_created || new Date().toISOString();
  const parsedDate = new Date(rawIso);
  const createdAtIso = Number.isNaN(parsedDate.getTime())
    ? new Date().toISOString()
    : parsedDate.toISOString();

  return {
    id: raw.id,
    productId: Number(raw.product_id || fallbackProductId || 0),
    reviewerName: stripHtml(raw.reviewer) || 'کاربر زبیلو',
    rating: safeRating,
    comment: stripHtml(raw.review),
    verified: Boolean(raw.verified),
    createdAtIso,
    createdAtLabel: formatPersianDateLabel(createdAtIso),
  };
}

export function computeProductReviewSummary(
  reviews: ProductReview[],
  fallbackRating = 0,
  fallbackCount = 0
): ProductReviewSummary {
  const breakdown: Record<StarRatingBucket, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  if (!Array.isArray(reviews) || reviews.length === 0) {
    const safeAvg =
      Number.isFinite(fallbackRating) && fallbackRating > 0
        ? Math.round(fallbackRating * 10) / 10
        : 0;
    const safeCnt =
      Number.isFinite(fallbackCount) && fallbackCount > 0 ? Math.round(fallbackCount) : 0;
    return {
      averageRating: safeAvg,
      reviewCount: safeCnt,
      breakdown,
    };
  }

  let totalScore = 0;
  let validCount = 0;
  for (const r of reviews) {
    const star = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 0))) as StarRatingBucket;
    if (star >= 1 && star <= 5) {
      breakdown[star] += 1;
      totalScore += star;
      validCount += 1;
    }
  }

  const averageRating =
    validCount > 0 ? Math.round((totalScore / validCount) * 10) / 10 : 0;

  return {
    averageRating,
    reviewCount: validCount,
    breakdown,
  };
}

export function validateProductReviewInput(params: {
  rating: number;
  comment: string;
}): { ok: true; rating: number; comment: string } | { ok: false; message: string } {
  const rating = Math.round(Number(params.rating));
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return { ok: false, message: 'لطفاً امتیاز خود را بین ۱ تا ۵ ستاره انتخاب کنید.' };
  }
  const comment = String(params.comment || '').replace(/\s+/g, ' ').trim();
  if (comment.length < 3) {
    return { ok: false, message: 'لطفاً متن نظر خود را با حداقل ۳ حرف بنویسید.' };
  }
  if (comment.length > 1000) {
    return { ok: false, message: 'متن نظر نباید بیشتر از ۱۰۰۰ حرف باشد.' };
  }
  return { ok: true, rating, comment };
}

export function mergeProductReviews(
  existing: ProductReview[],
  incoming: ProductReview[]
): ProductReview[] {
  const byId = new Map<string, ProductReview>();
  for (const r of [...incoming, ...existing]) {
    if (!r || r.id === undefined || r.id === null) continue;
    const key = String(r.id);
    if (!byId.has(key)) {
      byId.set(key, r);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
  );
}

export interface ReorderCartPlan {
  addableItems: Array<{ product: AppProduct; quantity: number }>;
  unavailableNames: string[];
  addedUnits: number;
}

export function buildReorderCartPlan(
  order: AppOrder | null | undefined,
  products: AppProduct[]
): ReorderCartPlan {
  if (!order || !Array.isArray(order.items) || order.items.length === 0) {
    return { addableItems: [], unavailableNames: [], addedUnits: 0 };
  }

  const byId = new Map<number, AppProduct>();
  const byName = new Map<string, AppProduct>();
  for (const p of products) {
    byId.set(p.id, p);
    if (typeof p.wpProductId === 'number' && p.wpProductId > 0) {
      byId.set(p.wpProductId, p);
    }
    const normName = (p.name || '').trim().toLowerCase();
    if (normName && !byName.has(normName)) {
      byName.set(normName, p);
    }
  }

  const mergedByProductId = new Map<number, { product: AppProduct; quantity: number }>();
  const unavailableSet = new Set<string>();

  for (const item of order.items) {
    const cleanName = (item.name || '').trim();
    const matched =
      byId.get(item.productId) ||
      (cleanName ? byName.get(cleanName.toLowerCase()) : undefined);

    if (!matched || !matched.inStock || matched.price <= 0) {
      if (cleanName) unavailableSet.add(cleanName);
      continue;
    }

    const qty = Math.max(1, Math.min(99, Math.round(Number(item.quantity) || 1)));
    const existing = mergedByProductId.get(matched.id);
    if (existing) {
      existing.quantity = Math.min(99, existing.quantity + qty);
    } else {
      mergedByProductId.set(matched.id, { product: matched, quantity: qty });
    }
  }

  const addableItems = Array.from(mergedByProductId.values());
  const addedUnits = addableItems.reduce((sum, entry) => sum + entry.quantity, 0);

  return {
    addableItems,
    unavailableNames: Array.from(unavailableSet),
    addedUnits,
  };
}

export function deriveFrequentProductIdsFromOrders(
  orders: AppOrder[],
  products: AppProduct[],
  limit = 8
): number[] {
  if (!Array.isArray(orders) || orders.length === 0 || products.length === 0) {
    return [];
  }

  const byId = new Map<number, AppProduct>();
  const byName = new Map<string, AppProduct>();
  for (const p of products) {
    byId.set(p.id, p);
    if (typeof p.wpProductId === 'number' && p.wpProductId > 0) {
      byId.set(p.wpProductId, p);
    }
    const norm = (p.name || '').trim().toLowerCase();
    if (norm && !byName.has(norm)) {
      byName.set(norm, p);
    }
  }

  const scores = new Map<number, { product: AppProduct; score: number }>();
  const nonCancelled = orders.filter((o) => o.status !== 'cancelled');

  nonCancelled.forEach((order, idx) => {
    const recencyWeight = Math.max(1, 10 - idx);
    for (const item of order.items || []) {
      const matched =
        byId.get(item.productId) ||
        ((item.name || '').trim() ? byName.get(item.name.trim().toLowerCase()) : undefined);
      if (!matched) continue;
      const qty = Math.max(1, Math.min(20, Math.round(Number(item.quantity) || 1)));
      const itemScore = 10 + qty * 2 + recencyWeight + (matched.inStock ? 25 : 0);
      const prev = scores.get(matched.id);
      if (prev) {
        prev.score += itemScore;
      } else {
        scores.set(matched.id, { product: matched, score: itemScore });
      }
    }
  });

  return Array.from(scores.values())
    .sort((a, b) => {
      if (a.product.inStock !== b.product.inStock) {
        return a.product.inStock ? -1 : 1;
      }
      return b.score - a.score;
    })
    .slice(0, Math.max(1, limit))
    .map((entry) => entry.product.id);
}

export function getCartComplementSuggestions(params: {
  products: AppProduct[];
  cartQuantities: Record<number, number>;
  orders?: AppOrder[];
  remainingForFreeShipping?: number;
  limit?: number;
}): AppProduct[] {
  const {
    products,
    cartQuantities,
    orders = [],
    remainingForFreeShipping = 0,
    limit = 6,
  } = params;

  const historyIds = new Set(deriveFrequentProductIdsFromOrders(orders, products, 20));
  const cartCategoryIds = new Set<string>();
  for (const p of products) {
    if ((cartQuantities[p.id] || 0) > 0 && p.categoryId) {
      cartCategoryIds.add(p.categoryId);
    }
  }

  const candidates = products.filter(
    (p) => p.inStock && p.price > 0 && !(cartQuantities[p.id] > 0)
  );

  return candidates
    .map((p) => {
      let score = 0;
      if (historyIds.has(p.id)) score += 35;
      if (p.discountPercent && p.discountPercent > 0) score += 12;
      if (p.salesCount && p.salesCount > 0) score += Math.min(15, p.salesCount);
      if (p.categoryId && !cartCategoryIds.has(p.categoryId)) {
        // Slight diversity boost for forgotten grocery essentials outside current cart category
        score += 4;
      }
      if (remainingForFreeShipping > 0) {
        if (
          p.price >= Math.floor(remainingForFreeShipping * 0.35) &&
          p.price <= Math.ceil(remainingForFreeShipping * 1.65)
        ) {
          score += 32;
        } else if (p.price <= remainingForFreeShipping * 2.5) {
          score += 14;
        }
      }
      return { product: p, score };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.product.price - b.product.price;
    })
    .slice(0, Math.max(1, limit))
    .map((entry) => entry.product);
}

export function normalizeSearchText(raw: string | undefined | null): string {
  return toEnglishDigits(String(raw || ''))
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B\u200D\u200E\u200F\uFEFF]/g, '')
    .replace(/[يى]/g, 'ی')
    .replace(/[كڪ]/g, 'ک')
    .replace(/[ةۀە]/g, 'ه')
    .replace(/[أإٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/\u200c+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const PERSIAN_BOUND_SUFFIXES = new Set(['ای', 'ها', 'های', 'تر', 'ترین']);

function foldSearchText(raw: string | undefined | null): string {
  return normalizeSearchText(raw)
    .replace(/آ/g, 'ا')
    .replace(/[-–—_()\[\]{}«»"'،,:;؛/\\|•·+*!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSearchTokens(foldedQuery: string): string[] {
  const rawTokens = foldedQuery.split(' ').filter(Boolean);
  if (rawTokens.length <= 1) return rawTokens;
  const merged: string[] = [];
  for (const tok of rawTokens) {
    // Glue standalone Persian suffixes like "ای" in "خامه ای" onto the preceding word ("خامهای")
    if (merged.length > 0 && PERSIAN_BOUND_SUFFIXES.has(tok)) {
      merged[merged.length - 1] = `${merged[merged.length - 1]}${tok}`;
    } else {
      merged.push(tok);
    }
  }
  return merged;
}

function getProductSearchFields(product: AppProduct): string[] {
  return [
    product.name,
    product.subtitle,
    product.categoryName,
    ...(Array.isArray(product.categoryNames) ? product.categoryNames : []),
    product.specs?.brand,
    ...(product.attributeSpecs || []).map((a) => `${a.name} ${a.value}`),
  ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function textContainsToken(foldedHaystack: string, compactHaystack: string, token: string): boolean {
  if (!token) return true;
  if (foldedHaystack.includes(token)) return true;
  const compactTok = token.replace(/\s+/g, '');
  if (compactTok.length >= 2 && compactHaystack.includes(compactTok)) return true;
  // Also allow matching Persian "خامهای" against "خامه" if the suffix is optional/separated
  for (const suf of PERSIAN_BOUND_SUFFIXES) {
    if (compactTok.length > suf.length + 1 && compactTok.endsWith(suf)) {
      const stem = compactTok.slice(0, -suf.length);
      if (stem.length >= 2 && foldedHaystack.includes(stem)) {
        return true;
      }
    }
  }
  return false;
}

function scoreProductAgainstQuery(
  product: AppProduct,
  foldedQ: string,
  compactQ: string,
  tokens: string[]
): { matched: boolean; score: number } {
  const foldedName = foldSearchText(product.name);
  const compactName = foldedName.replace(/\s+/g, '');
  const fields = getProductSearchFields(product);
  const foldedCombined = foldSearchText(fields.join(' '));
  const compactCombined = foldedCombined.replace(/\s+/g, '');

  const phraseInName = foldedName.includes(foldedQ);
  const compactInName = compactQ.length >= 2 && compactName.includes(compactQ);
  const phraseInCombined = phraseInName || foldedCombined.includes(foldedQ);
  const compactInCombined =
    compactInName || (compactQ.length >= 2 && compactCombined.includes(compactQ));

  let allTokensInName = false;
  let allTokensInCombined = false;
  if (!phraseInCombined && !compactInCombined) {
    if (tokens.length < 2) return { matched: false, score: 0 };
    allTokensInCombined = tokens.every((tok) =>
      textContainsToken(foldedCombined, compactCombined, tok)
    );
    if (!allTokensInCombined) return { matched: false, score: 0 };
    allTokensInName = tokens.every((tok) => textContainsToken(foldedName, compactName, tok));
  } else {
    allTokensInName = phraseInName || compactInName;
  }

  let score = 0;
  if (product.inStock) score += 100;
  if (foldedName === foldedQ || (compactQ.length >= 2 && compactName === compactQ)) {
    score += 80;
  } else if (foldedName.startsWith(foldedQ) || (compactQ.length >= 2 && compactName.startsWith(compactQ))) {
    score += 55;
  } else if (phraseInName) {
    score += 42;
  } else if (compactInName) {
    score += 35;
  } else if (allTokensInName) {
    score += 28;
    // Bonus when tokens appear in the same relative order inside the product title
    let lastPos = -1;
    let inOrder = true;
    for (const tok of tokens) {
      const pos = compactName.indexOf(tok.replace(/\s+/g, ''), Math.max(0, lastPos));
      if (pos < 0) {
        inOrder = false;
        break;
      }
      lastPos = pos;
    }
    if (inOrder) score += 8;
  } else if (phraseInCombined || compactInCombined) {
    score += 18;
  } else if (allTokensInCombined) {
    score += 12;
  }

  if (product.discountPercent && product.discountPercent > 0) score += 5;
  if (product.salesCount && product.salesCount > 0) score += Math.min(12, Math.floor(product.salesCount / 5));

  return { matched: true, score };
}

export function productMatchesSearchQuery(product: AppProduct, rawQuery: string): boolean {
  const foldedQ = foldSearchText(rawQuery);
  if (!foldedQ) return true;
  const compactQ = foldedQ.replace(/\s+/g, '');
  const tokens = buildSearchTokens(foldedQ);
  return scoreProductAgainstQuery(product, foldedQ, compactQ, tokens).matched;
}

export function sortProductsInStockFirst<T extends { inStock: boolean }>(products: T[]): T[] {
  if (!Array.isArray(products) || products.length <= 1) {
    return Array.isArray(products) ? products.slice() : [];
  }
  const inStock: T[] = [];
  const outOfStock: T[] = [];
  for (const p of products) {
    if (p && p.inStock) {
      inStock.push(p);
    } else {
      outOfStock.push(p);
    }
  }
  return outOfStock.length === 0 ? inStock : [...inStock, ...outOfStock];
}

export function searchCatalogProducts(
  products: AppProduct[],
  rawQuery: string,
  options?: { inStockOnly?: boolean; limit?: number }
): AppProduct[] {
  const foldedQ = foldSearchText(rawQuery);
  if (!foldedQ || !Array.isArray(products) || products.length === 0) return [];

  const compactQ = foldedQ.replace(/\s+/g, '');
  const tokens = buildSearchTokens(foldedQ);
  const inStockOnly = Boolean(options?.inStockOnly);
  const limit = options?.limit;

  const scored: Array<{ product: AppProduct; score: number }> = [];
  for (const p of products) {
    if (inStockOnly && !p.inStock) continue;
    const res = scoreProductAgainstQuery(p, foldedQ, compactQ, tokens);
    if (!res.matched) continue;
    scored.push({ product: p, score: res.score });
  }

  scored.sort((a, b) => b.score - a.score);
  const list = sortProductsInStockFirst(scored.map((entry) => entry.product));
  return typeof limit === 'number' && limit > 0 ? list.slice(0, limit) : list;
}

export function recordRecentSearchQuery(
  existing: string[],
  rawQuery: string,
  limit = 8
): string[] {
  const clean = String(rawQuery || '').replace(/\s+/g, ' ').trim();
  if (clean.length < 2 || clean.length > 60) return existing;
  const normNew = normalizeSearchText(clean);
  if (!normNew) return existing;

  const filtered = (Array.isArray(existing) ? existing : []).filter(
    (item) => normalizeSearchText(item) !== normNew
  );
  return [clean, ...filtered].slice(0, Math.max(1, limit));
}

export function removeRecentSearchQuery(existing: string[], target: string): string[] {
  const normTarget = normalizeSearchText(target);
  return (Array.isArray(existing) ? existing : []).filter(
    (item) => normalizeSearchText(item) !== normTarget
  );
}

export function parseRecentSearchList(rawJson: string | null | undefined, limit = 8): string[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const entry of parsed) {
      if (typeof entry !== 'string') continue;
      const clean = entry.replace(/\s+/g, ' ').trim();
      if (clean.length < 2 || clean.length > 60) continue;
      const norm = normalizeSearchText(clean);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      out.push(clean);
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function getRelatedInStockProducts(
  product: AppProduct | null | undefined,
  products: AppProduct[],
  limit = 6
): AppProduct[] {
  if (!product || !Array.isArray(products) || products.length === 0) return [];

  const targetCategory = {
    id: product.categoryId,
    name: product.categoryName,
  };

  const candidates = products.filter(
    (p) => p.id !== product.id && p.inStock && p.price > 0
  );
  if (candidates.length === 0) return [];

  const sameCategory: AppProduct[] = [];
  const otherCategory: AppProduct[] = [];

  for (const p of candidates) {
    if (productMatchesCategory(p, targetCategory)) {
      sameCategory.push(p);
    } else {
      otherCategory.push(p);
    }
  }

  const rank = (list: AppProduct[]) =>
    [...list].sort((a, b) => {
      const aScore = (a.discountPercent || 0) * 2 + Math.min(20, a.salesCount || 0);
      const bScore = (b.discountPercent || 0) * 2 + Math.min(20, b.salesCount || 0);
      if (bScore !== aScore) return bScore - aScore;
      return a.price - b.price;
    });

  const rankedSame = rank(sameCategory);
  if (rankedSame.length >= limit) {
    return rankedSame.slice(0, limit);
  }
  if (rankedSame.length > 0) {
    return rankedSame;
  }
  return rank(otherCategory).slice(0, limit);
}

export interface CheckoutPreferences {
  shippingMethod?: ShippingMethodId;
  useWallet?: boolean;
  preferredAddressId?: string;
  substitutionPolicy?: SubstitutionPolicy;
}

export function parseCheckoutPreferences(
  rawJson: string | null | undefined
): CheckoutPreferences {
  if (!rawJson) return {};
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: CheckoutPreferences = {};
    if (
      parsed.shippingMethod === 'express' ||
      parsed.shippingMethod === 'standard' ||
      parsed.shippingMethod === 'cold_chain'
    ) {
      out.shippingMethod = parsed.shippingMethod;
    }
    if (typeof parsed.useWallet === 'boolean') {
      out.useWallet = parsed.useWallet;
    }
    if (typeof parsed.preferredAddressId === 'string' && parsed.preferredAddressId.trim()) {
      out.preferredAddressId = parsed.preferredAddressId.trim();
    }
    if (
      parsed.substitutionPolicy === 'replace_similar' ||
      parsed.substitutionPolicy === 'call_first' ||
      parsed.substitutionPolicy === 'refund_wallet'
    ) {
      out.substitutionPolicy = parsed.substitutionPolicy;
    }
    return out;
  } catch {
    return {};
  }
}

export const ORDER_NOTE_PRESETS = [
  'لطفاً هنگام رسیدن تماس بگیرید',
  'تحویل به نگهبانی / سرایدار',
  'زنگ واحد را نزنید، پیام بدهید',
  'تحویل درب منزل',
] as const;

export function appendQuickOrderNote(currentNote: string, preset: string): string {
  const cleanPreset = String(preset || '').trim();
  const cleanCurrent = String(currentNote || '').trim();
  if (!cleanPreset) return cleanCurrent;
  if (!cleanCurrent) return cleanPreset;

  const segments = cleanCurrent
    .split('·')
    .map((s) => s.trim())
    .filter(Boolean);
  const normPreset = normalizeSearchText(cleanPreset);
  if (segments.some((seg) => normalizeSearchText(seg) === normPreset)) {
    return cleanCurrent;
  }
  return `${cleanCurrent} · ${cleanPreset}`;
}

export interface SavedShoppingListItem {
  productId: number;
  wpProductId?: number;
  name: string;
  quantity: number;
  price?: number;
}

export interface SavedShoppingList {
  id: string;
  name: string;
  createdAtIso: string;
  items: SavedShoppingListItem[];
}

export function parseSavedShoppingLists(
  rawJson: string | null | undefined,
  limit = 12
): SavedShoppingList[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: SavedShoppingList[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      const name = typeof obj.name === 'string' ? obj.name.trim() : '';
      if (!id || !name || !Array.isArray(obj.items)) continue;
      const cleanItems: SavedShoppingListItem[] = [];
      for (const rawItem of obj.items) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const it = rawItem as Record<string, unknown>;
        const pid = Number(it.productId);
        const itemName = typeof it.name === 'string' ? it.name.trim() : '';
        const qty = Math.max(1, Math.min(99, Math.round(Number(it.quantity) || 1)));
        if (!Number.isFinite(pid) || pid <= 0 || !itemName) continue;
        cleanItems.push({
          productId: pid,
          ...(typeof it.wpProductId === 'number' && it.wpProductId > 0
            ? { wpProductId: it.wpProductId }
            : {}),
          name: itemName,
          quantity: qty,
          ...(typeof it.price === 'number' && it.price > 0 ? { price: it.price } : {}),
        });
      }
      if (cleanItems.length === 0) continue;
      out.push({
        id,
        name: name.slice(0, 48),
        createdAtIso:
          typeof obj.createdAtIso === 'string' && obj.createdAtIso.trim()
            ? obj.createdAtIso
            : new Date().toISOString(),
        items: cleanItems,
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function createSavedShoppingList(
  existing: SavedShoppingList[],
  name: string,
  cartItems: CartItem[],
  limit = 12
): { ok: true; lists: SavedShoppingList[]; created: SavedShoppingList } | { ok: false; message: string } {
  const cleanName = String(name || '').replace(/\s+/g, ' ').trim();
  if (cleanName.length < 2) {
    return { ok: false, message: 'لطفاً یک نام حداقل ۲ حرفی برای سبد ذخیره وارد کنید.' };
  }
  const validItems = cartItems.filter((c) => c && c.quantity > 0 && c.product?.id);
  if (validItems.length === 0) {
    return { ok: false, message: 'سبد خرید برای ذخیره خالی است.' };
  }

  const created: SavedShoppingList = {
    id: `list-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: cleanName.slice(0, 48),
    createdAtIso: new Date().toISOString(),
    items: validItems.map((entry) => ({
      productId: entry.product.id,
      ...(typeof entry.product.wpProductId === 'number' && entry.product.wpProductId > 0
        ? { wpProductId: entry.product.wpProductId }
        : {}),
      name: entry.product.name,
      quantity: Math.max(1, Math.min(99, Math.round(entry.quantity))),
      ...(entry.product.price > 0 ? { price: entry.product.price } : {}),
    })),
  };

  const normNew = normalizeSearchText(cleanName);
  const filtered = (Array.isArray(existing) ? existing : []).filter(
    (entry) => normalizeSearchText(entry.name) !== normNew
  );
  return {
    ok: true,
    created,
    lists: [created, ...filtered].slice(0, Math.max(1, limit)),
  };
}

export function deleteSavedShoppingList(
  existing: SavedShoppingList[],
  listId: string
): SavedShoppingList[] {
  return (Array.isArray(existing) ? existing : []).filter((entry) => entry.id !== listId);
}

export function buildSavedListCartPlan(
  list: SavedShoppingList | null | undefined,
  products: AppProduct[]
): ReorderCartPlan {
  if (!list || !Array.isArray(list.items) || list.items.length === 0) {
    return { addableItems: [], unavailableNames: [], addedUnits: 0 };
  }

  const byId = new Map<number, AppProduct>();
  const byName = new Map<string, AppProduct>();
  for (const p of products) {
    byId.set(p.id, p);
    if (typeof p.wpProductId === 'number' && p.wpProductId > 0) {
      byId.set(p.wpProductId, p);
    }
    const normName = normalizeSearchText(p.name);
    if (normName && !byName.has(normName)) {
      byName.set(normName, p);
    }
  }

  const merged = new Map<number, { product: AppProduct; quantity: number }>();
  const unavailableSet = new Set<string>();

  for (const item of list.items) {
    const cleanName = (item.name || '').trim();
    const matched =
      byId.get(item.productId) ||
      (item.wpProductId ? byId.get(item.wpProductId) : undefined) ||
      (cleanName ? byName.get(normalizeSearchText(cleanName)) : undefined);

    if (!matched || !matched.inStock || matched.price <= 0) {
      if (cleanName) unavailableSet.add(cleanName);
      continue;
    }

    const qty = Math.max(1, Math.min(99, Math.round(Number(item.quantity) || 1)));
    const existing = merged.get(matched.id);
    if (existing) {
      existing.quantity = Math.min(99, existing.quantity + qty);
    } else {
      merged.set(matched.id, { product: matched, quantity: qty });
    }
  }

  const addableItems = Array.from(merged.values());
  const addedUnits = addableItems.reduce((sum, entry) => sum + entry.quantity, 0);

  return {
    addableItems,
    unavailableNames: Array.from(unavailableSet),
    addedUnits,
  };
}

export interface FavoritesBulkAddPlan {
  addableProducts: AppProduct[];
  skippedOutOfStockNames: string[];
  alreadyInCartCount: number;
}

export function buildFavoritesBulkAddPlan(
  favoriteProducts: AppProduct[],
  cartQuantities: Record<number, number>
): FavoritesBulkAddPlan {
  const addableProducts: AppProduct[] = [];
  const skippedOutOfStockNames: string[] = [];
  let alreadyInCartCount = 0;

  for (const prod of favoriteProducts) {
    if (!prod.inStock || prod.price <= 0) {
      skippedOutOfStockNames.push(prod.name);
      continue;
    }
    if ((cartQuantities[prod.id] || 0) > 0) {
      alreadyInCartCount += 1;
      continue;
    }
    addableProducts.push(prod);
  }

  return {
    addableProducts,
    skippedOutOfStockNames,
    alreadyInCartCount,
  };
}

export function parseRestockWatchIds(
  rawJson: string | null | undefined,
  limit = 40
): number[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<number>();
    const out: number[] = [];
    for (const val of parsed) {
      const id = Number(val);
      if (Number.isFinite(id) && id > 0 && !seen.has(id)) {
        seen.add(id);
        out.push(id);
        if (out.length >= limit) break;
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function toggleRestockWatchId(
  existing: number[],
  productId: number,
  limit = 40
): { nextIds: number[]; watching: boolean } {
  const clean = Array.isArray(existing) ? existing.filter((id) => Number.isFinite(id) && id > 0) : [];
  if (!Number.isFinite(productId) || productId <= 0) {
    return { nextIds: clean, watching: false };
  }
  if (clean.includes(productId)) {
    return { nextIds: clean.filter((id) => id !== productId), watching: false };
  }
  return {
    nextIds: [productId, ...clean].slice(0, Math.max(1, limit)),
    watching: true,
  };
}

export function findNewlyRestockedWatchedProducts(
  watchedIds: number[],
  products: AppProduct[]
): AppProduct[] {
  if (!Array.isArray(watchedIds) || watchedIds.length === 0 || !Array.isArray(products)) {
    return [];
  }
  const watchSet = new Set(watchedIds);
  const matched: AppProduct[] = [];
  for (const prod of products) {
    if (!prod || !prod.inStock || prod.price <= 0) continue;
    if (
      watchSet.has(prod.id) ||
      (typeof prod.wpProductId === 'number' && watchSet.has(prod.wpProductId))
    ) {
      matched.push(prod);
    }
  }
  return matched;
}

// 1. Add forgotten item to an active non-dispatched order
export const ADDABLE_ORDER_STATUSES: ReadonlyArray<OrderStatus> = [
  'pending',
  'on_hold',
  'processing',
];

export function canAddItemsToOrder(order: Pick<AppOrder, 'status'> | null | undefined): boolean {
  if (!order) return false;
  return ADDABLE_ORDER_STATUSES.includes(order.status);
}

export function getActiveAddableOrder(orders: AppOrder[]): AppOrder | null {
  if (!Array.isArray(orders)) return null;
  for (const ord of orders) {
    if (canAddItemsToOrder(ord)) {
      return ord;
    }
  }
  return null;
}

// 2. Substitution policy options
export const SUBSTITUTION_POLICY_OPTIONS: ReadonlyArray<{
  id: SubstitutionPolicy;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'call_first',
    title: 'تماس بگیرید و هماهنگ کنید',
    subtitle: 'پیش از هر تغییر یا حذف با شما تماس گرفته می‌شود',
  },
  {
    id: 'replace_similar',
    title: 'جایگزینی با کالای مشابه هم‌قیمت',
    subtitle: 'در صورت کسری انبار، بهترین برند مشابه بدون معطلی ارسال شود',
  },
  {
    id: 'refund_wallet',
    title: 'حذف کالا و بازگشت وجه به کیف پول',
    subtitle: 'بدون تماس؛ مبلغ کالای ناموجود فوراً به کیف پول زبیلو برگردد',
  },
];

export function getSubstitutionPolicyLabel(policy?: SubstitutionPolicy | null): string {
  switch (policy) {
    case 'replace_similar':
      return 'جایگزینی با کالای مشابه';
    case 'refund_wallet':
      return 'حذف و برگشت به کیف پول';
    case 'call_first':
      return 'تماس و هماهنگی با مشتری';
    default:
      return 'تماس و هماهنگی با مشتری';
  }
}

// 3. Recurring grocery subscriptions
export type SubscriptionCadenceDays = 3 | 7 | 14 | 30;

export const SUBSCRIPTION_CADENCE_OPTIONS: ReadonlyArray<{
  days: SubscriptionCadenceDays;
  label: string;
}> = [
  { days: 3, label: 'هر ۳ روز' },
  { days: 7, label: 'هر هفته (۷ روز)' },
  { days: 14, label: 'هر ۲ هفته (۱۴ روز)' },
  { days: 30, label: 'ماهانه (۳۰ روز)' },
];

export interface RecurringSubscriptionItem {
  productId: number;
  wpProductId?: number;
  name: string;
  quantity: number;
  visualKey: string;
}

export interface RecurringSubscription {
  id: string;
  title: string;
  cadenceDays: SubscriptionCadenceDays;
  paused: boolean;
  items: RecurringSubscriptionItem[];
  createdAtIso: string;
  nextOrderAtIso: string;
  lastOrderedAtIso?: string;
}

export function isValidSubscriptionCadence(days: unknown): days is SubscriptionCadenceDays {
  return days === 3 || days === 7 || days === 14 || days === 30;
}

export function parseSubscriptions(
  rawJson: string | null | undefined,
  limit = 15
): RecurringSubscription[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: RecurringSubscription[] = [];
    for (const raw of parsed) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      const id = String(r.id || '').trim();
      const title = String(r.title || '').trim();
      const cadenceDays = Number(r.cadenceDays);
      const rawItems = Array.isArray(r.items) ? r.items : [];
      if (!id || !title || !isValidSubscriptionCadence(cadenceDays) || rawItems.length === 0) {
        continue;
      }
      const items: RecurringSubscriptionItem[] = [];
      for (const it of rawItems) {
        if (!it || typeof it !== 'object') continue;
        const itemObj = it as Record<string, unknown>;
        const productId = Number(itemObj.productId);
        const name = String(itemObj.name || '').trim();
        const quantity = Math.max(1, Math.min(99, Math.round(Number(itemObj.quantity) || 1)));
        if (!Number.isFinite(productId) || productId <= 0 || !name) continue;
        items.push({
          productId,
          ...(typeof itemObj.wpProductId === 'number' && itemObj.wpProductId > 0
            ? { wpProductId: itemObj.wpProductId }
            : {}),
          name,
          quantity,
          visualKey: String(itemObj.visualKey || 'dairy'),
        });
      }
      if (items.length === 0) continue;
      const createdAtIso =
        typeof r.createdAtIso === 'string' && r.createdAtIso ? r.createdAtIso : new Date().toISOString();
      const nextOrderAtIso =
        typeof r.nextOrderAtIso === 'string' && r.nextOrderAtIso
          ? r.nextOrderAtIso
          : new Date(Date.now() + cadenceDays * 86_400_000).toISOString();
      out.push({
        id,
        title,
        cadenceDays,
        paused: Boolean(r.paused),
        items,
        createdAtIso,
        nextOrderAtIso,
        ...(typeof r.lastOrderedAtIso === 'string' && r.lastOrderedAtIso
          ? { lastOrderedAtIso: r.lastOrderedAtIso }
          : {}),
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function createSubscriptionFromCart(
  existing: RecurringSubscription[],
  title: string,
  cadenceDays: SubscriptionCadenceDays,
  cartItems: CartItem[],
  nowMs = Date.now(),
  limit = 15
):
  | { ok: true; subscriptions: RecurringSubscription[]; created: RecurringSubscription }
  | { ok: false; message: string } {
  const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim();
  if (cleanTitle.length < 2) {
    return { ok: false, message: 'لطفاً یک عنوان حداقل ۲ حرفی برای خرید دوره‌ای بنویسید.' };
  }
  const validItems = cartItems.filter((c) => c && c.quantity > 0 && c.product?.id);
  if (validItems.length === 0) {
    return { ok: false, message: 'سبد خرید خالی است.' };
  }
  const safeCadence: SubscriptionCadenceDays = isValidSubscriptionCadence(cadenceDays)
    ? cadenceDays
    : 7;

  const created: RecurringSubscription = {
    id: `sub-${nowMs}-${Math.floor(Math.random() * 1000)}`,
    title: cleanTitle.slice(0, 48),
    cadenceDays: safeCadence,
    paused: false,
    createdAtIso: new Date(nowMs).toISOString(),
    nextOrderAtIso: new Date(nowMs + safeCadence * 86_400_000).toISOString(),
    lastOrderedAtIso: new Date(nowMs).toISOString(),
    items: validItems.map((entry) => ({
      productId: entry.product.id,
      ...(typeof entry.product.wpProductId === 'number' && entry.product.wpProductId > 0
        ? { wpProductId: entry.product.wpProductId }
        : {}),
      name: entry.product.name,
      quantity: Math.max(1, Math.min(99, Math.round(entry.quantity))),
      visualKey: entry.product.visualKey || 'dairy',
    })),
  };

  return {
    ok: true,
    created,
    subscriptions: [created, ...(Array.isArray(existing) ? existing : [])].slice(
      0,
      Math.max(1, limit)
    ),
  };
}

export function toggleSubscriptionPause(
  existing: RecurringSubscription[],
  subscriptionId: string
): RecurringSubscription[] {
  return (Array.isArray(existing) ? existing : []).map((sub) =>
    sub.id === subscriptionId ? { ...sub, paused: !sub.paused } : sub
  );
}

export function markSubscriptionOrdered(
  existing: RecurringSubscription[],
  subscriptionId: string,
  nowMs = Date.now()
): RecurringSubscription[] {
  return (Array.isArray(existing) ? existing : []).map((sub) =>
    sub.id === subscriptionId
      ? {
          ...sub,
          lastOrderedAtIso: new Date(nowMs).toISOString(),
          nextOrderAtIso: new Date(nowMs + sub.cadenceDays * 86_400_000).toISOString(),
        }
      : sub
  );
}

export function deleteSubscription(
  existing: RecurringSubscription[],
  subscriptionId: string
): RecurringSubscription[] {
  return (Array.isArray(existing) ? existing : []).filter((sub) => sub.id !== subscriptionId);
}

export function getDueSubscriptions(
  subscriptions: RecurringSubscription[],
  nowMs = Date.now()
): RecurringSubscription[] {
  if (!Array.isArray(subscriptions)) return [];
  return subscriptions.filter((sub) => {
    if (!sub || sub.paused || sub.items.length === 0) return false;
    const nextMs = Date.parse(sub.nextOrderAtIso);
    return Number.isFinite(nextMs) && nextMs <= nowMs;
  });
}

// 4. Promo Bundles resolution & cart discount evaluation
export interface ResolvedBundle {
  bundle: PromoBundle;
  matchedItems: Array<{ product: AppProduct; quantity: number }>;
  missingCount: number;
  replacedCount?: number;
  isPersonal?: boolean;
  originalTotal: number;
  discountAmount: number;
  finalPrice: number;
  available: boolean;
}

export function normalizePromoBundles(raw: unknown): PromoBundle[] {
  if (!Array.isArray(raw)) return [];
  const result: PromoBundle[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    if (rec.enabled === false) continue;

    const title = String(rec.title ?? '').trim();
    if (!title) continue;

    const rawId = String(rec.id ?? `bundle-${i + 1}`)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    const baseId = rawId || `bundle-${i + 1}`;
    let id = baseId;
    let suffix = 2;
    while (seenIds.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }

    const discountRaw = Number(rec.discountPercent);
    const discountPercent = Number.isFinite(discountRaw)
      ? Math.max(0, Math.min(50, Math.round(discountRaw)))
      : 0;

    const itemsRaw = Array.isArray(rec.items) ? rec.items : [];
    const items: PromoBundleItem[] = [];
    for (const itemEntry of itemsRaw) {
      if (!itemEntry || typeof itemEntry !== 'object') continue;
      const itemRec = itemEntry as Record<string, unknown>;
      const rawWpId = Math.round(Number(itemRec.wpProductId) || 0);
      const rawProdId = Math.round(Number(itemRec.productId) || 0);
      const wpProductId = rawWpId > 0 ? rawWpId : rawProdId > 0 ? rawProdId : 0;
      const productId = rawProdId > 0 ? rawProdId : wpProductId;
      if (productId <= 0) continue;

      const quantity = Math.max(1, Math.min(20, Math.round(Number(itemRec.quantity) || 1)));
      const nameHint =
        typeof itemRec.nameHint === 'string' && itemRec.nameHint.trim()
          ? itemRec.nameHint.trim()
          : undefined;
      const categoryId =
        typeof itemRec.categoryId === 'string' && itemRec.categoryId.trim()
          ? itemRec.categoryId.trim()
          : undefined;
      const existing = items.find(
        (x) => (x.wpProductId || x.productId) === (wpProductId || productId)
      );
      if (existing) {
        existing.quantity = Math.min(20, existing.quantity + quantity);
      } else {
        items.push({
          productId,
          ...(wpProductId > 0 ? { wpProductId } : {}),
          ...(nameHint ? { nameHint } : {}),
          ...(categoryId ? { categoryId } : {}),
          quantity,
        });
      }
    }

    if (items.length === 0) continue;

    seenIds.add(id);
    const subtitle = String(rec.subtitle ?? '').trim();
    const badge =
      typeof rec.badge === 'string' && rec.badge.trim()
        ? rec.badge.trim()
        : discountPercent > 0
          ? `${toPersianDigits(discountPercent)}٪ تخفیف ترکیبی`
          : undefined;
    const visualKey =
      typeof rec.visualKey === 'string' && rec.visualKey.trim()
        ? rec.visualKey.trim()
        : undefined;

    result.push({
      id,
      title,
      subtitle,
      ...(badge ? { badge } : {}),
      discountPercent,
      ...(visualKey ? { visualKey } : {}),
      enabled: true,
      autoReplace: rec.autoReplace !== false,
      items,
    });
  }

  return result;
}

export function resolveBundleProducts(
  bundle: PromoBundle,
  products: AppProduct[],
  options?: { autoReplace?: boolean }
): ResolvedBundle {
  if (!bundle || bundle.enabled === false) {
    return {
      bundle,
      matchedItems: [],
      missingCount: (bundle?.items || []).length,
      replacedCount: 0,
      originalTotal: 0,
      discountAmount: 0,
      finalPrice: 0,
      available: false,
    };
  }

  const byId = new Map<number, AppProduct>();
  for (const p of products) {
    if (!p) continue;
    byId.set(p.id, p);
    if (typeof p.wpProductId === 'number' && p.wpProductId > 0) {
      byId.set(p.wpProductId, p);
    }
  }

  const allowAutoReplace = bundle.autoReplace !== false && options?.autoReplace !== false;
  const matchedItems: Array<{ product: AppProduct; quantity: number }> = [];
  const usedIds = new Set<number>();
  let missingCount = 0;
  let replacedCount = 0;

  for (const spec of bundle.items || []) {
    const qty = Math.max(1, Math.min(20, Math.round(spec.quantity || 1)));
    const originalProduct =
      byId.get(spec.productId) ||
      (spec.wpProductId ? byId.get(spec.wpProductId) : undefined);
    let match = originalProduct;
    let wasReplaced = false;

    if ((!match || !match.inStock || match.price <= 0) && spec.nameHint) {
      const hint = normalizeSearchText(spec.nameHint);
      if (hint.length >= 2) {
        const hintMatch = products.find(
          (p) =>
            p.inStock &&
            p.price > 0 &&
            !usedIds.has(p.id) &&
            normalizeSearchText(p.name).includes(hint)
        );
        if (hintMatch) {
          match = hintMatch;
          wasReplaced = Boolean(originalProduct && originalProduct.id !== hintMatch.id);
        }
      }
    }

    if ((!match || !match.inStock || match.price <= 0) && allowAutoReplace) {
      const targetCategoryKey =
        spec.categoryId ||
        (originalProduct && !isGenericProductCategory({ slug: originalProduct.categoryId, name: originalProduct.categoryName })
          ? originalProduct.categoryId
          : '');
      const fallbackCategoryName =
        originalProduct && !isGenericProductCategory({ slug: originalProduct.categoryId, name: originalProduct.categoryName })
          ? originalProduct.categoryName
          : '';
      if (targetCategoryKey || fallbackCategoryName) {
        const target = targetCategoryKey
          ? { id: targetCategoryKey, name: fallbackCategoryName }
          : { id: fallbackCategoryName, name: fallbackCategoryName };
        const candidates = products
          .filter(
            (p) =>
              p.inStock &&
              p.price > 0 &&
              !usedIds.has(p.id) &&
              productMatchesCategory(p, target)
          )
          .sort((a, b) => {
            const salesDiff = (b.salesCount || 0) - (a.salesCount || 0);
            if (salesDiff !== 0) return salesDiff;
            const discDiff = (b.discountPercent || 0) - (a.discountPercent || 0);
            if (discDiff !== 0) return discDiff;
            return a.price - b.price;
          });
        if (candidates.length > 0) {
          match = candidates[0];
          wasReplaced = true;
        }
      }
    }

    if (!match || !match.inStock || match.price <= 0) {
      missingCount += 1;
      continue;
    }

    usedIds.add(match.id);
    if (wasReplaced) {
      replacedCount += 1;
    }

    const existing = matchedItems.find((m) => m.product.id === match!.id);
    if (existing) {
      existing.quantity += qty;
    } else {
      matchedItems.push({ product: match, quantity: qty });
    }
  }

  const originalTotal = matchedItems.reduce(
    (sum, entry) => sum + entry.product.price * entry.quantity,
    0
  );
  const pct = Math.max(0, Math.min(50, Number(bundle.discountPercent) || 0));
  const discountAmount = Math.round((originalTotal * pct) / 100);
  const finalPrice = Math.max(0, originalTotal - discountAmount);

  return {
    bundle,
    matchedItems,
    missingCount,
    replacedCount,
    originalTotal,
    discountAmount,
    finalPrice,
    available: matchedItems.length > 0 && missingCount === 0,
  };
}

export function buildPersonalSmartBundle(
  orders: AppOrder[],
  products: AppProduct[],
  options?: { discountPercent?: number; limit?: number }
): ResolvedBundle | null {
  if (!Array.isArray(orders) || orders.length === 0 || !Array.isArray(products) || products.length === 0) {
    return null;
  }
  const limit = Math.max(2, Math.min(4, Math.round(options?.limit ?? 3)));
  const pct = Math.max(0, Math.min(50, Math.round(Number(options?.discountPercent) || 0)));

  const prodById = new Map<number, AppProduct>();
  const prodByName = new Map<string, AppProduct>();
  for (const p of products) {
    if (!p || !p.inStock || p.price <= 0) continue;
    prodById.set(p.id, p);
    if (typeof p.wpProductId === 'number' && p.wpProductId > 0) {
      prodById.set(p.wpProductId, p);
    }
    const norm = normalizeSearchText(p.name);
    if (norm && !prodByName.has(norm)) prodByName.set(norm, p);
  }

  const scoreByProdId = new Map<number, { product: AppProduct; score: number }>();
  const activeOrders = orders.filter((o) => o && o.status !== 'cancelled');
  activeOrders.forEach((order, orderIdx) => {
    const recencyBoost = Math.max(1, 4 - Math.floor(orderIdx / 2));
    for (const item of order.items || []) {
      const matched =
        prodById.get(item.productId) ||
        (item.wpProductId ? prodById.get(item.wpProductId) : undefined) ||
        prodByName.get(normalizeSearchText(item.name));
      if (!matched) continue;
      const qty = Math.max(1, Number(item.quantity) || 1);
      const prev = scoreByProdId.get(matched.id);
      if (prev) {
        prev.score += qty * 10 + recencyBoost;
      } else {
        scoreByProdId.set(matched.id, { product: matched, score: qty * 10 + recencyBoost });
      }
    }
  });

  const topItems = Array.from(scoreByProdId.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => ({ product: entry.product, quantity: 1 }));

  if (topItems.length < 2) {
    return null;
  }

  const originalTotal = topItems.reduce(
    (sum, entry) => sum + entry.product.price * entry.quantity,
    0
  );
  const discountAmount = Math.round((originalTotal * pct) / 100);
  const finalPrice = Math.max(0, originalTotal - discountAmount);

  return {
    bundle: {
      id: 'personal-smart-bundle',
      title: 'پکیج شخصی پیشنهادی شما',
      subtitle: 'بر اساس خریدهای قبلی شما (همگی موجود)',
      badge: pct > 0 ? `${toPersianDigits(pct)}٪ تخفیف ویژه` : 'پیشنهاد هوشمند',
      discountPercent: pct,
      enabled: true,
      autoReplace: false,
      items: topItems.map((entry) => ({
        productId: entry.product.id,
        ...(entry.product.wpProductId ? { wpProductId: entry.product.wpProductId } : {}),
        quantity: entry.quantity,
      })),
    },
    matchedItems: topItems,
    missingCount: 0,
    replacedCount: 0,
    isPersonal: true,
    originalTotal,
    discountAmount,
    finalPrice,
    available: true,
  };
}

export function evaluateCartBundleDiscount(
  cartItems: CartItem[],
  bundles: PromoBundle[]
): {
  discountAmount: number;
  appliedTitles: string[];
  appliedBundleIds: string[];
} {
  if (!Array.isArray(cartItems) || cartItems.length === 0 || !Array.isArray(bundles) || bundles.length === 0) {
    return { discountAmount: 0, appliedTitles: [], appliedBundleIds: [] };
  }

  const catalogInCart = cartItems.map((c) => c.product).filter(Boolean);
  const qtyByProductId = new Map<number, number>();
  for (const c of cartItems) {
    if (!c || c.quantity <= 0 || !c.product?.id) continue;
    qtyByProductId.set(c.product.id, (qtyByProductId.get(c.product.id) || 0) + c.quantity);
  }

  let bestDiscount = 0;
  let bestTitle = '';
  let bestId = '';

  for (const bundle of bundles) {
    const resolved = resolveBundleProducts(bundle, catalogInCart);
    if (!resolved.available || resolved.discountAmount <= 0) continue;

    let minBundleCopies = Infinity;
    for (const reqItem of resolved.matchedItems) {
      const inCartQty = qtyByProductId.get(reqItem.product.id) || 0;
      const copies = Math.floor(inCartQty / reqItem.quantity);
      minBundleCopies = Math.min(minBundleCopies, copies);
    }

    if (minBundleCopies >= 1 && Number.isFinite(minBundleCopies)) {
      const totalBundleSavings = resolved.discountAmount;
      if (totalBundleSavings > bestDiscount) {
        bestDiscount = totalBundleSavings;
        bestTitle = bundle.title;
        bestId = bundle.id;
      }
    }
  }

  return bestDiscount > 0
    ? {
        discountAmount: bestDiscount,
        appliedTitles: [bestTitle],
        appliedBundleIds: [bestId],
      }
    : { discountAmount: 0, appliedTitles: [], appliedBundleIds: [] };
}

// 5. Wallet Cashback & Smart Consumption-Cycle Reminders
export interface CashbackEvaluation {
  enabled: boolean;
  eligible: boolean;
  amount: number;
  percent: number;
  expiryDays: number;
  minOrderAmount: number;
  remainingForMinOrder: number;
}

export function calculateOrderCashback(
  subtotal: number,
  config?: CashbackConfig | null
): CashbackEvaluation {
  const enabled = Boolean(config?.enabled && Number(config?.percent) > 0);
  const percent = enabled ? Math.max(0, Math.min(50, Number(config?.percent || 0))) : 0;
  const minOrderAmount = Math.max(0, Number(config?.minOrderAmount || 0));
  const maxPerOrder = Math.max(0, Number(config?.maxPerOrder || 0));
  const expiryDays = Math.max(1, Number(config?.expiryDays || 14));
  const safeSubtotal = Math.max(0, Math.round(subtotal));

  if (!enabled || safeSubtotal <= 0) {
    return {
      enabled,
      eligible: false,
      amount: 0,
      percent,
      expiryDays,
      minOrderAmount,
      remainingForMinOrder: Math.max(0, minOrderAmount - safeSubtotal),
    };
  }

  if (safeSubtotal < minOrderAmount) {
    return {
      enabled: true,
      eligible: false,
      amount: 0,
      percent,
      expiryDays,
      minOrderAmount,
      remainingForMinOrder: minOrderAmount - safeSubtotal,
    };
  }

  const rawReward = Math.round((safeSubtotal * percent) / 100);
  const amount = maxPerOrder > 0 ? Math.min(maxPerOrder, rawReward) : rawReward;

  return {
    enabled: true,
    eligible: amount > 0,
    amount,
    percent,
    expiryDays,
    minOrderAmount,
    remainingForMinOrder: 0,
  };
}

export interface ConsumptionReorderReminder {
  product: AppProduct;
  daysSinceLastPurchase: number;
  estimatedCycleDays: number;
  reasonText: string;
}

function estimateProductCycleDays(product: AppProduct): number {
  const cat = normalizeSearchText(`${product.categoryId} ${product.categoryName} ${product.name}`);
  if (cat.includes('لبن') || cat.includes('شیر') || cat.includes('ماست') || cat.includes('نان') || cat.includes('dairy') || cat.includes('bread')) {
    return 4;
  }
  if (cat.includes('تخم') || cat.includes('گوشت') || cat.includes('مرغ') || cat.includes('میوه') || cat.includes('سبزی') || cat.includes('protein') || cat.includes('fruits')) {
    return 7;
  }
  if (cat.includes('برنج') || cat.includes('روغن') || cat.includes('چای') || cat.includes('شوینده') || cat.includes('بهداشت') || cat.includes('canned') || cat.includes('cleaning')) {
    return 18;
  }
  return 10;
}

export function findConsumptionReorderReminders(
  orders: AppOrder[],
  products: AppProduct[],
  options?: {
    nowMs?: number;
    limit?: number;
    cartQuantities?: Record<number, number>;
  }
): ConsumptionReorderReminder[] {
  if (!Array.isArray(orders) || !Array.isArray(products)) return [];
  const nowMs = options?.nowMs ?? Date.now();
  const limit = options?.limit ?? 4;
  const cartQuantities = options?.cartQuantities ?? {};

  const byId = new Map<number, AppProduct>();
  const byName = new Map<string, AppProduct>();
  for (const p of products) {
    if (!p || !p.inStock || p.price <= 0) continue;
    byId.set(p.id, p);
    if (typeof p.wpProductId === 'number' && p.wpProductId > 0) {
      byId.set(p.wpProductId, p);
    }
    const norm = normalizeSearchText(p.name);
    if (norm && !byName.has(norm)) byName.set(norm, p);
  }

  const lastPurchaseByProductId = new Map<number, { product: AppProduct; tsMs: number }>();

  for (const ord of orders) {
    if (!ord || ord.status === 'cancelled' || ord.status === 'pending') continue;
    const ordMs = Date.parse(ord.createdAtIso);
    if (!Number.isFinite(ordMs) || ordMs > nowMs) continue;

    for (const item of ord.items || []) {
      const matched =
        byId.get(item.productId) ||
        (item.wpProductId ? byId.get(item.wpProductId) : undefined) ||
        byName.get(normalizeSearchText(item.name));
      if (!matched) continue;
      if ((cartQuantities[matched.id] || 0) > 0) continue;

      const prev = lastPurchaseByProductId.get(matched.id);
      if (!prev || ordMs > prev.tsMs) {
        lastPurchaseByProductId.set(matched.id, { product: matched, tsMs: ordMs });
      }
    }
  }

  const reminders: Array<ConsumptionReorderReminder & { score: number }> = [];
  for (const entry of lastPurchaseByProductId.values()) {
    const daysSince = Math.floor((nowMs - entry.tsMs) / 86_400_000);
    const cycle = estimateProductCycleDays(entry.product);
    if (daysSince < cycle) continue;
    reminders.push({
      product: entry.product,
      daysSinceLastPurchase: daysSince,
      estimatedCycleDays: cycle,
      reasonText: `حدود ${toPersianDigits(daysSince)} روز از خرید قبلی ${entry.product.name} گذشته است`,
      score: daysSince / cycle,
    });
  }

  return reminders
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, limit))
    .map(({ score: _s, ...r }) => r);
}

// 6. Live 4-step dispatch progress timeline
export const ORDER_PROGRESS_STEPS: ReadonlyArray<{
  key: 'pending' | 'processing' | 'shipping' | 'completed';
  label: string;
}> = [
  { key: 'pending', label: 'ثبت سفارش' },
  { key: 'processing', label: 'آماده‌سازی' },
  { key: 'shipping', label: 'ارسال با پیک' },
  { key: 'completed', label: 'تحویل‌شده' },
];

export function getOrderTimelineState(status: OrderStatus): {
  activeIndex: number;
  isCancelled: boolean;
  steps: Array<{
    key: string;
    label: string;
    state: 'done' | 'current' | 'upcoming';
  }>;
} {
  if (status === 'cancelled') {
    return {
      activeIndex: -1,
      isCancelled: true,
      steps: ORDER_PROGRESS_STEPS.map((step) => ({
        ...step,
        state: 'upcoming',
      })),
    };
  }
  const indexMap: Record<Exclude<OrderStatus, 'cancelled'>, number> = {
    pending: 0,
    on_hold: 1,
    processing: 1,
    shipping: 2,
    completed: 3,
  };
  const activeIndex = indexMap[status] ?? 1;

  return {
    activeIndex,
    isCancelled: false,
    steps: ORDER_PROGRESS_STEPS.map((step, idx) => ({
      ...step,
      state:
        idx < activeIndex || (status === 'completed' && idx === activeIndex)
          ? 'done'
          : idx === activeIndex
            ? 'current'
            : 'upcoming',
    })),
  };
}

// 7. Catalog caching & popular home category shelves (performance + UX)
export const CATALOG_CACHE_KEY = 'zabilo_catalog_cache_v1';

export interface CachedCatalogPayload {
  products: AppProduct[];
  categories: AppCategory[];
  syncedAt: string;
}

export function serializeCachedCatalog(
  payload: CachedCatalogPayload,
  maxProducts = 250
): string {
  const safeProducts = (Array.isArray(payload.products) ? payload.products : [])
    .slice(0, Math.max(1, maxProducts))
    .map((p) => ({
      ...p,
      // Trim verbose full descriptions in local cache to keep startup storage tiny & fast
      description: p.description ? p.description.slice(0, 180) : '',
      images: Array.isArray(p.images) ? p.images.slice(0, 1) : undefined,
    }));

  return JSON.stringify({
    products: safeProducts,
    categories: Array.isArray(payload.categories) ? payload.categories : [],
    syncedAt: payload.syncedAt || new Date().toISOString(),
  });
}

export function parseCachedCatalog(
  rawJson: string | null | undefined,
  maxAgeMs = 24 * 60 * 60 * 1000,
  nowMs = Date.now()
): CachedCatalogPayload | null {
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as Partial<CachedCatalogPayload> | null;
    if (
      !parsed ||
      !Array.isArray(parsed.products) ||
      parsed.products.length === 0 ||
      !Array.isArray(parsed.categories)
    ) {
      return null;
    }
    const syncedAt = typeof parsed.syncedAt === 'string' ? parsed.syncedAt : '';
    const syncedMs = Date.parse(syncedAt);
    if (Number.isFinite(syncedMs) && maxAgeMs > 0 && nowMs - syncedMs > maxAgeMs) {
      return null;
    }
    const validProducts = parsed.products.filter(
      (p): p is AppProduct =>
        Boolean(p && typeof p.id === 'number' && p.id > 0 && typeof p.name === 'string')
    );
    if (validProducts.length === 0) return null;
    return {
      products: validProducts,
      categories: parsed.categories.filter(
        (c): c is AppCategory =>
          Boolean(c && typeof c.id === 'string' && typeof c.name === 'string')
      ),
      syncedAt: syncedAt || new Date(nowMs).toISOString(),
    };
  } catch {
    return null;
  }
}

export interface HomeCategoryShelf {
  category: AppCategory;
  products: AppProduct[];
  totalCount: number;
  score: number;
}

export function buildHomeCategoryShelves(
  categories: AppCategory[],
  products: AppProduct[],
  orders: AppOrder[] = [],
  options?: {
    maxShelves?: number;
    itemsPerShelf?: number;
  }
): HomeCategoryShelf[] {
  if (!Array.isArray(categories) || categories.length === 0 || !Array.isArray(products) || products.length === 0) {
    return [];
  }
  const maxShelves = Math.max(1, options?.maxShelves ?? 8);
  const itemsPerShelf = Math.max(1, options?.itemsPerShelf ?? 10);

  // Build product lookup + inverted category index once (O(P + C) instead of O(C * P))
  const prodById = new Map<number, AppProduct>();
  const prodByName = new Map<string, AppProduct>();
  const productsByToken = new Map<string, AppProduct[]>();
  const productsByCatName = new Map<string, AppProduct[]>();

  const pushToIndex = (map: Map<string, AppProduct[]>, key: string, prod: AppProduct) => {
    if (!key) return;
    let bucket = map.get(key);
    if (!bucket) {
      bucket = [];
      map.set(key, bucket);
    }
    bucket.push(prod);
  };

  for (const p of products) {
    if (!p) continue;
    prodById.set(p.id, p);
    if (typeof p.wpProductId === 'number' && p.wpProductId > 0) {
      prodById.set(p.wpProductId, p);
    }
    const norm = normalizeSearchText(p.name);
    if (norm && !prodByName.has(norm)) prodByName.set(norm, p);

    const tokenSet = new Set<string>();
    const rawTokens = [p.categoryId, ...(Array.isArray(p.categoryIds) ? p.categoryIds : [])];
    for (const rawTok of rawTokens) {
      const clean = String(rawTok || '').trim();
      if (!clean) continue;
      tokenSet.add(clean.toLowerCase());
      const decoded = safeDecodeSlug(clean);
      if (decoded) tokenSet.add(decoded);
    }
    for (const tok of tokenSet) {
      pushToIndex(productsByToken, tok, p);
    }

    const nameSet = new Set<string>();
    const rawNames = [p.categoryName, ...(Array.isArray(p.categoryNames) ? p.categoryNames : [])];
    for (const rawName of rawNames) {
      const cleanName = String(rawName || '').trim().toLowerCase();
      if (cleanName) nameSet.add(cleanName);
    }
    for (const catName of nameSet) {
      pushToIndex(productsByCatName, catName, p);
    }
  }

  const orderHitsByCategory = new Map<string, number>();
  for (const ord of orders) {
    if (!ord || ord.status === 'cancelled') continue;
    for (const item of ord.items || []) {
      const matched =
        prodById.get(item.productId) ||
        (item.wpProductId ? prodById.get(item.wpProductId) : undefined) ||
        prodByName.get(normalizeSearchText(item.name));
      if (!matched) continue;
      const qty = Math.max(1, Number(item.quantity) || 1);
      const catKeys = new Set<string>([
        matched.categoryId,
        ...(Array.isArray(matched.categoryIds) ? matched.categoryIds : []),
      ]);
      for (const k of catKeys) {
        if (!k) continue;
        orderHitsByCategory.set(k, (orderHitsByCategory.get(k) || 0) + qty);
      }
    }
  }

  const shelves: HomeCategoryShelf[] = [];
  for (const cat of categories) {
    if (!cat || !cat.id || isGenericProductCategory(cat)) continue;

    const seenProdIds = new Set<number>();
    const matched: AppProduct[] = [];
    const addMatches = (list: AppProduct[] | undefined) => {
      if (!list) return;
      for (const prod of list) {
        if (seenProdIds.has(prod.id)) continue;
        seenProdIds.add(prod.id);
        matched.push(prod);
      }
    };

    const catTokenSet = new Set<string>();
    for (const raw of [
      cat.id,
      cat.slug,
      cat.wpCategoryId !== undefined ? String(cat.wpCategoryId) : '',
    ]) {
      const clean = String(raw || '').trim();
      if (!clean) continue;
      catTokenSet.add(clean.toLowerCase());
      const decoded = safeDecodeSlug(clean);
      if (decoded) catTokenSet.add(decoded);
    }
    for (const tok of catTokenSet) {
      addMatches(productsByToken.get(tok));
    }
    const targetName = String(cat.name || '').trim().toLowerCase();
    if (targetName) {
      addMatches(productsByCatName.get(targetName));
    }

    const inStockCount = matched.reduce((cnt, p) => cnt + (p.inStock ? 1 : 0), 0);
    if (matched.length === 0 || inStockCount === 0) continue;

    // Sort in-stock first, then best-selling, then discounted
    const sorted = [...matched].sort((a, b) => {
      if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
      const salesDiff = (b.salesCount || 0) - (a.salesCount || 0);
      if (salesDiff !== 0) return salesDiff;
      return (b.discountPercent || 0) - (a.discountPercent || 0);
    });

    const totalSales = matched.reduce((sum, p) => sum + (p.inStock ? p.salesCount || 0 : 0), 0);
    const catKeys = Array.from(
      new Set(
        [cat.id, cat.slug, cat.wpCategoryId ? String(cat.wpCategoryId) : ''].filter(
          Boolean
        ) as string[]
      )
    );
    const userOrderBoost = catKeys.reduce(
      (sum, k) => sum + (orderHitsByCategory.get(k) || 0),
      0
    );
    const score =
      userOrderBoost * 500 +
      totalSales * 2 +
      inStockCount * 10 +
      Math.min(cat.productCount || 0, 100);

    shelves.push({
      category: cat,
      products: sorted.slice(0, itemsPerShelf),
      totalCount: matched.length,
      score,
    });
  }

  return shelves.sort((a, b) => b.score - a.score).slice(0, maxShelves);
}

export interface PriceFilterOption {
  label: string;
  maxPrice: number;
}

export const PRICE_FILTER_OPTIONS: PriceFilterOption[] = [
  { label: 'همه قیمت‌ها', maxPrice: 0 },
  { label: 'تا ۱۰۰ هزار تومان', maxPrice: 100000 },
  { label: 'تا ۲۵۰ هزار تومان', maxPrice: 250000 },
  { label: 'تا ۵۰۰ هزار تومان', maxPrice: 500000 },
  { label: 'تا ۱ میلیون تومان', maxPrice: 1000000 },
];

export function matchesPriceFilter(price: number, maxPrice: number): boolean {
  if (!Number.isFinite(maxPrice) || maxPrice <= 0) return true;
  if (!Number.isFinite(price) || price < 0) return false;
  return price <= maxPrice;
}

export function getTopDiscountedProducts(
  products: AppProduct[],
  limit = 12
): AppProduct[] {
  const safeLimit = Math.max(0, Math.floor(limit));
  if (safeLimit === 0) return [];
  return products
    .filter((p) => Boolean(p && p.inStock && (p.discountPercent || 0) > 0))
    .sort((a, b) => {
      const discDiff = (b.discountPercent || 0) - (a.discountPercent || 0);
      if (discDiff !== 0) return discDiff;
      return (b.salesCount || 0) - (a.salesCount || 0);
    })
    .slice(0, safeLimit);
}

const IGNORED_BRAND_VALUES = new Set([
  '',
  '-',
  '—',
  '–',
  'نامشخص',
  'ندارد',
  'بدون برند',
  'متفرقه',
  'سایر',
  'unknown',
  'n/a',
  'na',
  'none',
]);

function normalizeBrandLabel(raw: unknown): string {
  const clean = String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  if (clean.length > 40) return '';
  const lowered = clean.toLowerCase();
  if (IGNORED_BRAND_VALUES.has(lowered)) return '';
  return clean;
}

export function extractProductBrand(product: AppProduct): string {
  const fromSpec = normalizeBrandLabel(product.specs?.brand);
  if (fromSpec) return fromSpec;

  if (Array.isArray(product.attributeSpecs)) {
    for (const attr of product.attributeSpecs) {
      if (!attr || !attr.name) continue;
      if (/(برند|brand)/i.test(attr.name)) {
        const val = normalizeBrandLabel(attr.value);
        if (val) return val;
      }
    }
  }

  return '';
}

export function getAvailableBrands(products: AppProduct[]): string[] {
  const counts = new Map<string, number>();
  for (const product of products) {
    const brand = extractProductBrand(product);
    if (!brand) continue;
    counts.set(brand, (counts.get(brand) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0], 'fa');
    })
    .map(([brand]) => brand);
}

export const LOW_STOCK_THRESHOLD = 5;

export function getLowStockBadgeLabel(product: AppProduct): string | null {
  if (!product || !product.inStock) return null;
  const qty = Number(product.stockQuantity);
  if (!Number.isFinite(qty) || qty <= 0 || qty > LOW_STOCK_THRESHOLD) return null;
  return `تنها ${toPersianDigits(Math.floor(qty))} عدد مانده`;
}

function parseWeightOrVolume(rawText: string): { kind: 'weight' | 'volume'; amount: number } | null {
  if (!rawText) return null;
  const normalized = toEnglishDigits(rawText)
    .replace(/[٬,]/g, '')
    .replace(/[٫]/g, '.')
    .replace(/\u200c/g, ' ')
    .replace(/(\d)\s*\/\s*(\d)/g, '$1.$2')
    .toLowerCase();

  // Match number immediately followed by weight/volume unit (including Persian گرمی / لیتری / کیلویی)
  const regex =
    /(\d+(?:\.\d+)?)\s*(کیلوگرمی|کیلوگرم|کیلویی|کیلو|گرمی|گرم|میلی\s*لیتری|میلی\s*لیتر|میلی|سی\s*سی|لیتری|لیتر|kg|gr|gm|g|ml|cc|l)(?![a-zآ-ی])/gi;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(normalized)) !== null) {
    const num = Number.parseFloat(match[1]);
    if (!Number.isFinite(num) || num <= 0) continue;
    const unit = match[2].replace(/\s+/g, '');

    let kind: 'weight' | 'volume';
    let amount: number;
    if (
      unit === 'کیلوگرم' ||
      unit === 'کیلوگرمی' ||
      unit === 'کیلو' ||
      unit === 'کیلویی' ||
      unit === 'kg'
    ) {
      kind = 'weight';
      amount = num * 1000;
    } else if (
      unit === 'گرم' ||
      unit === 'گرمی' ||
      unit === 'gr' ||
      unit === 'gm' ||
      unit === 'g'
    ) {
      kind = 'weight';
      amount = num;
    } else if (unit === 'لیتر' || unit === 'لیتری' || unit === 'l') {
      kind = 'volume';
      amount = num * 1000;
    } else {
      kind = 'volume';
      amount = num;
    }

    if (amount >= 20 && amount <= 50000) {
      return { kind, amount };
    }
  }
  return null;
}

export function calculateUnitPriceLabel(product: AppProduct): string | null {
  if (!product || !product.inStock || !Number.isFinite(product.price) || product.price <= 0) {
    return null;
  }

  const candidates: string[] = [];
  if (product.specs?.weight) candidates.push(product.specs.weight);
  if (Array.isArray(product.attributeSpecs)) {
    for (const attr of product.attributeSpecs) {
      if (attr?.name && attr?.value && /(وزن|حجم|weight|volume)/i.test(attr.name)) {
        candidates.push(attr.value);
      }
    }
  }
  if (product.name) candidates.push(product.name);
  if (product.subtitle) candidates.push(product.subtitle);

  let parsed: { kind: 'weight' | 'volume'; amount: number } | null = null;
  for (const text of candidates) {
    parsed = parseWeightOrVolume(text);
    if (parsed) break;
  }
  if (!parsed) return null;

  // Skip exact 1 kg / 1 L packs because the unit price would duplicate the product price
  if (parsed.amount >= 950 && parsed.amount <= 1050) return null;

  if (parsed.amount >= 100) {
    const perBase = Math.round((product.price / parsed.amount) * 1000);
    const label = parsed.kind === 'weight' ? 'هر کیلو' : 'هر لیتر';
    return `${label}: ${formatToman(perBase)}`;
  }

  const perHundred = Math.round((product.price / parsed.amount) * 100);
  const label = parsed.kind === 'weight' ? 'هر ۱۰۰ گرم' : 'هر ۱۰۰ میلی‌لیتر';
  return `${label}: ${formatToman(perHundred)}`;
}

export interface ParsedShoppingListLine {
  raw: string;
  query: string;
  quantity: number;
}

export interface SmartListMatchItem extends ParsedShoppingListLine {
  matches: AppProduct[];
  selectedProductId: number | null;
  checked: boolean;
  isPartialMatch?: boolean;
}

const QTY_UNITS_RE = '(?:عدد|تا|بسته|قوطی|بطری|شانه|پاکت|جفت|جعبه|کارتن|برگ|x|×)';

export function parseSmartShoppingListText(
  rawText: string,
  maxItems = 25
): ParsedShoppingListLine[] {
  if (!rawText || typeof rawText !== 'string') return [];
  const safeMax = Math.max(1, Math.min(50, Math.floor(maxItems)));
  const rawParts = rawText
    .split(/[\r\n,،;؛]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const out: ParsedShoppingListLine[] = [];
  for (const raw of rawParts) {
    if (out.length >= safeMax) break;
    // Strip leading bullets or list numbering like "1. " or "۲) "
    let text = toEnglishDigits(raw)
      .replace(/^[\s•\-*·▪►]+/, '')
      .replace(/^\d{1,2}\s*[.)\-:]\s+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;

    let quantity = 1;
    let query = text;

    // Leading quantity: "2 عدد شیر" or "2x پنیر" or "3 نان بربری"
    const leadWithUnit = new RegExp(`^(\\d{1,2})\\s*${QTY_UNITS_RE}\\s+(.+)$`, 'i').exec(text);
    const leadPlain = !leadWithUnit ? /^(\d{1,2})\s+(.+)$/.exec(text) : null;
    // Trailing quantity: "شیر 2 عدد" or "شیر x2" or "نان بربری 3"
    const trailWithUnit =
      !leadWithUnit && !leadPlain
        ? new RegExp(`^(.+?)\\s+(?:${QTY_UNITS_RE}\\s*(\\d{1,2})|(\\d{1,2})\\s*${QTY_UNITS_RE})$`, 'i').exec(text)
        : null;
    const trailPlain =
      !leadWithUnit && !leadPlain && !trailWithUnit
        ? /^(.+?)\s+(\d{1,2})$/.exec(text)
        : null;

    if (leadWithUnit) {
      quantity = Number.parseInt(leadWithUnit[1], 10);
      query = leadWithUnit[2].trim();
    } else if (leadPlain) {
      const rest = leadPlain[2].trim();
      // Do not mistake "1 لیتری" or "500 گرم" as quantity
      if (!/^(لیتر|لیتری|کیلوگرمی|کیلویی|کیلوگرم|کیلو|گرمی|گرم|میلی\s*لیتری|میلی\s*لیتر|میلی|سی\s*سی|درصد|%|l|g|kg|ml)(?![a-zآ-ی])/i.test(rest)) {
        quantity = Number.parseInt(leadPlain[1], 10);
        query = rest;
      }
    } else if (trailWithUnit) {
      query = trailWithUnit[1].trim();
      quantity = Number.parseInt(trailWithUnit[2] || trailWithUnit[3], 10);
    } else if (trailPlain) {
      const qNum = Number.parseInt(trailPlain[2], 10);
      if (qNum >= 1 && qNum <= 20) {
        query = trailPlain[1].trim();
        quantity = qNum;
      }
    }

    if (!Number.isFinite(quantity) || quantity < 1) quantity = 1;
    if (quantity > 20) quantity = 20;

    // Require at least 2 meaningful non-digit characters
    const cleanCheck = query.replace(/[\d\s\-_.]/g, '');
    if (cleanCheck.length < 2) continue;

    out.push({ raw, query, quantity });
  }
  return out;
}

export function matchSmartShoppingList(
  rawText: string,
  products: AppProduct[],
  maxAlternatives = 3
): SmartListMatchItem[] {
  const parsed = parseSmartShoppingListText(rawText, 25);
  if (parsed.length === 0) return [];
  const inStockPool = products.filter((p) => p && p.inStock);
  const safeAlts = Math.max(1, Math.min(5, Math.floor(maxAlternatives)));

  return parsed.map((line) => {
    const strictMatches = searchCatalogProducts(inStockPool, line.query, {
      inStockOnly: true,
      limit: safeAlts,
    });
    if (strictMatches.length > 0) {
      return {
        ...line,
        matches: strictMatches,
        selectedProductId: strictMatches[0]?.id ?? null,
        checked: true,
        isPartialMatch: false,
      };
    }

    // Multi-word partial fallback (e.g. "پنیر خامه ای ویلی" when exact brand is missing or out of stock)
    const foldedQ = foldSearchText(line.query);
    const tokens = buildSearchTokens(foldedQ).filter((t) => t.length >= 2);
    if (tokens.length >= 2) {
      const minRequired = Math.max(2, Math.ceil(tokens.length * 0.6));
      const partialScored: Array<{ product: AppProduct; score: number }> = [];
      for (const p of inStockPool) {
        const foldedName = foldSearchText(p.name);
        const compactName = foldedName.replace(/\s+/g, '');
        const foldedCombined = foldSearchText(getProductSearchFields(p).join(' '));
        const compactCombined = foldedCombined.replace(/\s+/g, '');
        let nameHits = 0;
        let combinedHits = 0;
        for (const tok of tokens) {
          if (textContainsToken(foldedName, compactName, tok)) {
            nameHits += 1;
            combinedHits += 1;
          } else if (textContainsToken(foldedCombined, compactCombined, tok)) {
            combinedHits += 1;
          }
        }
        if (combinedHits >= minRequired) {
          const score =
            combinedHits * 25 +
            nameHits * 15 +
            (p.salesCount && p.salesCount > 0 ? Math.min(10, Math.floor(p.salesCount / 5)) : 0);
          partialScored.push({ product: p, score });
        }
      }
      if (partialScored.length > 0) {
        partialScored.sort((a, b) => b.score - a.score);
        const fallbackMatches = partialScored.slice(0, safeAlts).map((e) => e.product);
        return {
          ...line,
          matches: fallbackMatches,
          selectedProductId: fallbackMatches[0]?.id ?? null,
          checked: true,
          isPartialMatch: true,
        };
      }
    }

    return {
      ...line,
      matches: [],
      selectedProductId: null,
      checked: false,
      isPartialMatch: false,
    };
  });
}

export function validateOtherRecipient(
  enabled: boolean,
  rawName: string,
  rawPhone: string
): {
  ok: boolean;
  error?: string;
  cleanName?: string;
  normalizedPhone?: string;
} {
  if (!enabled) return { ok: true };
  const cleanName = String(rawName ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleanName.length < 2) {
    return { ok: false, error: 'لطفاً نام و نام خانوادگی تحویل‌گیرنده را وارد کنید.' };
  }
  const normalizedPhone = normalizeIranPhone(String(rawPhone ?? ''));
  if (!/^09\d{9}$/.test(normalizedPhone)) {
    return {
      ok: false,
      error: 'لطفاً شماره موبایل معتبر تحویل‌گیرنده (با شروع ۰۹) را وارد کنید.',
    };
  }
  return { ok: true, cleanName, normalizedPhone };
}

export function normalizeOpenAiCompatibleBaseUrl(rawUrl?: string | null): string {
  const clean = String(rawUrl || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/+$/, '');
  if (!clean) return 'https://api.gapgpt.app/v1';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return 'https://api.gapgpt.app/v1';
    }
    const normalized = `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
    return /\/v\d+[a-z]*(?:\/openai)?$/i.test(normalized) ? normalized : `${normalized}/v1`;
  } catch {
    return 'https://api.gapgpt.app/v1';
  }
}

export function extractBudgetTomanFromText(rawText: string): number {
  let str = String(rawText || '');
  const fa = '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩';
  const en = '01234567890123456789';
  str = str.replace(/[۰-۹٠-٩]/g, (d) => en[fa.indexOf(d)] || d);

  const words: Array<[string, string]> = [
    ['نیم', '0.5'],
    ['یک', '1'],
    ['یه', '1'],
    ['دو', '2'],
    ['سه', '3'],
    ['چهار', '4'],
    ['پنج', '5'],
    ['شش', '6'],
    ['هفت', '7'],
    ['هشت', '8'],
    ['نه', '9'],
    ['ده', '10'],
  ];
  for (const [word, digit] of words) {
    str = str.replace(
      new RegExp(`(?<![a-zآ-ی])${word}\\s+(میلیون|ملیون|هزار)`, 'g'),
      `${digit} $1`
    );
  }

  const millionMatch = str.match(/(\d+(?:[.,]\d+)?)\s*(?:میلیون|ملیون)/);
  if (millionMatch) {
    const num = Number(millionMatch[1].replace(',', '.'));
    if (Number.isFinite(num) && num > 0 && num <= 500) {
      return Math.round(num * 1_000_000);
    }
  }

  const thousandMatch = str.match(/(\d+(?:[.,]\d+)?)\s*هزار/);
  if (thousandMatch) {
    const num = Number(thousandMatch[1].replace(',', '.'));
    if (Number.isFinite(num) && num > 0 && num <= 500_000) {
      return Math.round(num * 1_000);
    }
  }

  const rawToman = str.match(/(\d{1,3}(?:,\d{3})+|\d{5,9})\s*(?:تومان|تومن)/);
  if (rawToman) {
    const num = Number(rawToman[1].replace(/,/g, ''));
    if (Number.isFinite(num) && num >= 10_000) {
      return Math.round(num);
    }
  }

  return 0;
}

export function extractJsonObjectFromAiText(raw: string): Record<string, unknown> | null {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  if (!cleaned) return null;
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fallback to slicing first outer JSON object
  }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

const AI_GENERIC_CATEGORY_NAMES = new Set([
  'همه محصولات',
  'همه کالاها',
  'all products',
  'all-products',
  'uncategorized',
  'دسته بندی نشده',
]);

const AI_BROAD_INTENT_MAP: Array<{
  triggers: string[];
  terms: string[];
  intent: AiCatalogSearchPlan['intent'];
}> = [
  {
    intent: 'guest_hosting',
    triggers: ['مهمان', 'مهمون', 'مهمانی', 'مهمونی', 'دورهمی', 'تولد', 'پذیرایی', 'پیک نیک'],
    terms: [
      'نوشابه', 'کوکاکولا', 'پپسی', 'دلستر', 'آبمیوه', 'نکتار', 'لیموناد', 'دوغ', 'ماءالشعیر', 'شربت', 'موهیتو', 'آیس تی',
      'چیپس', 'پفک', 'پاپ کورن', 'پفیلا', 'تخمه', 'آجیل', 'پسته', 'بادام', 'شکلات', 'بیسکویت', 'ویفر', 'کلوچه', 'کیک', 'اسنک', 'پاستیل',
    ],
  },
  {
    intent: 'category_bundle',
    triggers: ['نوشیدنی', 'نوشیدنیا', 'خوردنی مایع', 'نوشابه', 'آبمیوه', 'دلستر', 'ماءالشعیر', 'دوغ', 'شربت', 'انرژی زا'],
    terms: [
      'نوشیدنی', 'نوشابه', 'کوکاکولا', 'پپسی', 'فانتا', 'اسپرایت', 'دلستر', 'ماءالشعیر', 'آبمیوه', 'نکتار', 'لیموناد', 'موهیتو',
      'سن ایچ', 'سان استار', 'باربیکن', 'دوغ', 'آب معدنی', 'آب آشامیدنی', 'آیس تی', 'شربت', 'انرژی زا', 'هایپ', 'ردبول', 'شیر کاکائو',
    ],
  },
  {
    intent: 'category_bundle',
    triggers: ['تنقلات', 'خوراکی', 'میان وعده', 'هله هوله', 'چیپس', 'پفک', 'آجیل', 'تخمه'],
    terms: [
      'تنقلات', 'چیپس', 'پفک', 'اسنک', 'پاپ کورن', 'پفیلا', 'تخمه', 'آجیل', 'پسته', 'بادام', 'فندق', 'گردو',
      'مغز', 'خشکبار', 'بیسکویت', 'ویفر', 'کلوچه', 'کیک', 'شکلات', 'پاستیل', 'آبنبات', 'آدامس', 'لواشک', 'آلوچه', 'چوب شور', 'پف',
    ],
  },
  {
    intent: 'category_bundle',
    triggers: ['شوینده', 'بهداشتی', 'تمیز', 'نظافت', 'صابون', 'شامپو'],
    terms: [
      'شوینده', 'مایع ظرفشویی', 'مایع لباسشویی', 'پودر لباسشویی', 'جرم گیر', 'سفید کننده', 'وایتکس', 'شیشه پاک کن',
      'اسکاچ', 'دستمال کاغذی', 'دستمال توالت', 'شامپو', 'صابون', 'مایع دستشویی', 'خمیر دندان', 'مسواک', 'نرم کننده',
    ],
  },
  {
    intent: 'category_bundle',
    triggers: ['لبنیات', 'شیر', 'ماست', 'پنیر', 'دوغ', 'کره', 'خامه'],
    terms: ['شیر', 'ماست', 'پنیر', 'دوغ', 'کره', 'خامه', 'کشک', 'لبنیات'],
  },
  {
    intent: 'category_bundle',
    triggers: ['پروتئین', 'گوشت', 'مرغ', 'ماهی', 'سوسیس', 'کالباس', 'تن ماهی'],
    terms: ['گوشت', 'مرغ', 'ماهی', 'میگو', 'تخم مرغ', 'سوسیس', 'کالباس', 'همبرگر', 'ناگت', 'تن ماهی', 'پروتئین'],
  },
  {
    intent: 'weekly_grocery',
    triggers: ['یک هفته', 'هفتگی', 'خانواده', 'خرید خونه', 'خرید منزل', 'اساسی', 'خواربار', 'مایحتاج'],
    terms: [
      'برنج', 'روغن', 'ماکارونی', 'رب', 'نان', 'تخم مرغ', 'شیر', 'ماست', 'پنیر', 'کره', 'چای', 'قند', 'شکر',
      'مرغ', 'گوشت', 'تن ماهی', 'عدس', 'لوبیا', 'نخود', 'لپه', 'ادویه', 'نمک', 'دستمال', 'مایع ظرفشویی',
    ],
  },
  {
    intent: 'category_bundle',
    triggers: ['میوه', 'سبزی', 'تره بار', 'صیفی'],
    terms: ['میوه', 'سیب', 'موز', 'پرتقال', 'خیار', 'گوجه', 'پیاز', 'سیب زمینی', 'سبزی', 'لیمو', 'هویج'],
  },
];

const AI_RECIPE_INGREDIENT_MAP: Array<{ triggers: string[]; ingredients: string[] }> = [
  {
    triggers: ['کیک', 'کاپ کیک', 'پنکیک', 'شیرینی', 'مافین', 'دسر', 'بیسکویت'],
    ingredients: [
      'آرد',
      'ارد',
      'شکر',
      'تخم مرغ',
      'روغن',
      'کره',
      'شیر',
      'وانیل',
      'بکینگ پودر',
      'بیکینگ پودر',
      'کاکائو',
      'خامه',
      'نشاسته',
      'ماست',
    ],
  },
  {
    triggers: ['پیتزا', 'لازانیا'],
    ingredients: ['آرد', 'خمیر', 'پنیر', 'پیتزا', 'سس', 'گوجه', 'قارچ', 'سوسیس', 'کالباس', 'ذرت', 'روغن', 'مخمر'],
  },
  {
    triggers: ['ماکارونی', 'پاستا', 'اسپاگتی', 'رشته'],
    ingredients: ['ماکارونی', 'پاستا', 'اسپاگتی', 'رب', 'گوجه', 'پنیر', 'خامه', 'روغن', 'قارچ', 'گوشت', 'مرغ', 'سیر'],
  },
  {
    triggers: ['آش', 'سوپ', 'حلیم', 'عدسی'],
    ingredients: ['عدس', 'نخود', 'لوبیا', 'رشته', 'جو', 'کشک', 'پیاز', 'رب', 'ادویه', 'مرغ', 'روغن'],
  },
  {
    triggers: ['پلو', 'چلو', 'برنج', 'خورشت', 'خورش', 'قورمه', 'قیمه', 'فسنجان', 'کباب', 'جوجه'],
    ingredients: ['برنج', 'روغن', 'لپه', 'لوبیا', 'رب', 'زعفران', 'آبلیمو', 'ادویه', 'سماق', 'ماست', 'گوشت', 'مرغ'],
  },
  {
    triggers: ['کوکو', 'کتلت', 'املت', 'صبحانه', 'نیمرو'],
    ingredients: ['تخم مرغ', 'روغن', 'نان', 'پنیر', 'کره', 'مربا', 'عسل', 'شیر', 'چای', 'ارده', 'شیره'],
  },
  {
    triggers: ['سالاد', 'ساندویچ'],
    ingredients: ['سس', 'مایونز', 'روغن زیتون', 'سرکه', 'آبلیمو', 'خیارشور', 'ذرت', 'نخودفرنگی', 'تن', 'ماست', 'گردو', 'نان'],
  },
];

const AI_STOP_TOKENS = new Set([
  'من', 'تو', 'ما', 'شما', 'او', 'هم', 'که', 'با', 'بی', 'یه', 'یک', 'تا', 'از', 'در', 'به', 'را', 'رو',
  'این', 'آن', 'ان', 'برای', 'بودجه', 'تومان', 'تومن', 'هزار', 'میلیون', 'زیر', 'حداکثر', 'نفر', 'نفره',
  'میخوام', 'میخواهم', 'برام', 'بچین', 'اضافه', 'کن', 'کنید', 'پیشنهاد', 'بده', 'بدید', 'سبد', 'خرید',
  'دارم', 'هست', 'باشه', 'بشه', 'خانواده', 'مواد', 'اولیه', 'لازم', 'چند', 'نوع', 'خوب', 'کامل', 'لطفا',
]);

const AI_COOKING_INTENT_REGEX =
  /بپزم|پختن|پخت|درست کنم|مواد اولیه|مواد لازم|طرز تهیه|رسپی|دستور پخت|میخوام درست|می‌خوام درست|بدرستم/;

export interface AiCatalogSearchPlan {
  needsProducts: boolean;
  intent: 'direct_items' | 'cooking_recipe' | 'guest_hosting' | 'weekly_grocery' | 'category_bundle' | 'chat';
  excludeReadyMade: boolean;
  selectedCategories: string[];
  searchTerms: string[];
  directReply?: string;
}

export function isAiCookingOrBakingIntent(query: string): boolean {
  return AI_COOKING_INTENT_REGEX.test(normalizeSearchText(query));
}

function getNormalizedProductCategories(p: AppProduct): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (raw?: string) => {
    if (!raw) return;
    const norm = normalizeSearchText(raw);
    if (!norm || AI_GENERIC_CATEGORY_NAMES.has(norm) || seen.has(norm)) return;
    seen.add(norm);
    out.push(norm);
  };
  push(p.categoryName);
  if (Array.isArray(p.categoryNames)) {
    for (const c of p.categoryNames) push(c);
  }
  return out;
}

function isLikelyReadyMadeProductForCooking(nameNorm: string): boolean {
  const readyMadeKeywords = [
    'کیک آماده',
    'کیک صبحانه',
    'تی تاب',
    'کلوچه',
    'ویفر',
    'بیسکویت',
    'اسنک',
    'چیپس',
    'پفک',
    'پیتزا آماده',
    'لازانیا آماده',
    'بستنی',
  ];
  const cakeProductRegex = /(?:^|\s)(کیک|کاپ کیک|مافین|پنکیک)(?:\s|$)/;
  const bakingMixOrToolRegex = /پودر کیک|مخلوط کیک|قالب|اسانس|بکینگ|بیکینگ|خمیر/;

  if (bakingMixOrToolRegex.test(nameNorm)) return false;
  if (readyMadeKeywords.some((rm) => nameNorm.includes(normalizeSearchText(rm)))) return true;
  if (cakeProductRegex.test(nameNorm) && !nameNorm.includes('پودر') && !nameNorm.includes('پنیر')) {
    return true;
  }
  return false;
}

function aiTextMatchesTerm(text: string, term: string): boolean {
  if (!text || !term || !text.includes(term)) return false;
  // Prevent "شیر" from matching "شیرینی" / "شیرین"
  if (term === 'شیر' && /(?:^|\s)شیرین/.test(text) && !/(?:^|\s)شیر(?:\s|$)/.test(text)) {
    return false;
  }
  // Prevent "ارد" from matching "ارده" / "کارد" / "باردار"
  if (term === 'ارد' && !/(?:^|\s)ارد(?:\s|$)/.test(text)) {
    return false;
  }
  return true;
}

export function summarizeCatalogCategoriesForAi(
  products: AppProduct[],
  maxCategories = 60,
  includeCounts = true
): string[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const p of products) {
    if (!p || !p.inStock || Number(p.price) <= 0) continue;
    const rawCats = [p.categoryName, ...(Array.isArray(p.categoryNames) ? p.categoryNames : [])];
    const seenForProduct = new Set<string>();
    for (const raw of rawCats) {
      const label = String(raw || '').trim();
      const norm = normalizeSearchText(label);
      if (!label || !norm || AI_GENERIC_CATEGORY_NAMES.has(norm) || seenForProduct.has(norm)) continue;
      seenForProduct.add(norm);
      const prev = counts.get(norm);
      if (prev) prev.count += 1;
      else counts.set(norm, { label, count: 1 });
    }
  }
  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, maxCategories)
    .map((entry) => (includeCounts ? `${entry.label} (${entry.count})` : entry.label));
}

export function formatCompactCatalogLinesForAi(
  items: Array<{ id: number; name: string; cat?: string; price: number }>
): string {
  return items
    .map((p) => {
      const cleanName = String(p.name || '')
        .replace(/[|\r\n]+/g, ' ')
        .trim()
        .slice(0, 48);
      return `${p.id}|${cleanName}|${Math.round(p.price)}`;
    })
    .join('\n');
}

export function shouldRunAiSearchPlanner(
  query: string,
  fallbackPlan: AiCatalogSearchPlan,
  matchedGroupsCount: number,
  candidateCount: number
): boolean {
  const norm = normalizeSearchText(query);
  // Skip planner for short greetings or clear intents already strongly matched locally
  if (norm.length < 3) return false;
  if (
    fallbackPlan.intent !== 'direct_items' &&
    matchedGroupsCount >= 1 &&
    candidateCount >= 12
  ) {
    return false;
  }
  // Also skip for crisp single/double-item requests with solid direct matches
  if (
    norm.split(/\s+/).length <= 5 &&
    matchedGroupsCount >= 1 &&
    candidateCount >= 10
  ) {
    return false;
  }
  return true;
}

export function buildFallbackAiSearchPlan(query: string, products: AppProduct[] = []): AiCatalogSearchPlan {
  const normQuery = normalizeSearchText(query);
  const cookingIntent = isAiCookingOrBakingIntent(normQuery);
  const termSet = new Set<string>();
  let intent: AiCatalogSearchPlan['intent'] = cookingIntent ? 'cooking_recipe' : 'direct_items';

  if (cookingIntent) {
    for (const rule of AI_RECIPE_INGREDIENT_MAP) {
      if (rule.triggers.some((trig) => normQuery.includes(normalizeSearchText(trig)))) {
        for (const ing of rule.ingredients) termSet.add(normalizeSearchText(ing));
      }
    }
    if (termSet.size === 0) {
      for (const base of ['آرد', 'شکر', 'تخم مرغ', 'روغن', 'کره', 'شیر', 'وانیل', 'بکینگ پودر', 'برنج', 'رب', 'ماکارونی', 'ادویه', 'نمک']) {
        termSet.add(normalizeSearchText(base));
      }
    }
  }

  // Broad shopping/category synonym expansion (drinks, snacks, hosting, cleaning, breakfast, weekly, etc.)
  for (const group of AI_BROAD_INTENT_MAP) {
    if (group.triggers.some((trig) => normQuery.includes(normalizeSearchText(trig)))) {
      if (!cookingIntent && intent === 'direct_items') {
        intent = group.intent;
      }
      for (const term of group.terms) termSet.add(normalizeSearchText(term));
    }
  }

  // Also include non-cooking recipe matches when user asks e.g. "صبحانه" without "درست کنم"
  if (!cookingIntent) {
    for (const rule of AI_RECIPE_INGREDIENT_MAP) {
      if (rule.triggers.some((trig) => normQuery.includes(normalizeSearchText(trig)))) {
        for (const ing of rule.ingredients) termSet.add(normalizeSearchText(ing));
      }
    }
  }

  // Raw query tokens (excluding filler words)
  for (const token of normQuery.split(/\s+/)) {
    if (token.length >= 2 && !AI_STOP_TOKENS.has(token) && !/^\d+$/.test(token)) {
      termSet.add(token);
    }
  }

  // Match actual store categories against query tokens + expanded terms
  const selectedCats: string[] = [];
  const seenCats = new Set<string>();
  const allTerms = Array.from(termSet).slice(0, 36);
  if (products.length > 0 && allTerms.length > 0) {
    for (const p of products) {
      if (!p || !p.inStock || Number(p.price) <= 0) continue;
      for (const rawCat of [p.categoryName, ...(Array.isArray(p.categoryNames) ? p.categoryNames : [])]) {
        const label = String(rawCat || '').trim();
        const catNorm = normalizeSearchText(label);
        if (!label || !catNorm || AI_GENERIC_CATEGORY_NAMES.has(catNorm) || seenCats.has(catNorm)) continue;
        if (allTerms.some((t) => aiTextMatchesTerm(catNorm, t))) {
          seenCats.add(catNorm);
          selectedCats.push(label);
        }
      }
      if (selectedCats.length >= 20) break;
    }
  }

  return {
    needsProducts: true,
    intent,
    excludeReadyMade: cookingIntent,
    selectedCategories: selectedCats,
    searchTerms: allTerms,
  };
}

export function normalizeAiCatalogSearchPlan(
  raw: unknown,
  query: string,
  products: AppProduct[]
): AiCatalogSearchPlan {
  const fallback = buildFallbackAiSearchPlan(query, products);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const cookingIntent = isAiCookingOrBakingIntent(query);

  const needsProducts = typeof obj.needsProducts === 'boolean' ? obj.needsProducts : true;
  const directReply = typeof obj.directReply === 'string' ? obj.directReply.trim().slice(0, 500) : '';
  const validIntents = new Set<AiCatalogSearchPlan['intent']>([
    'direct_items',
    'cooking_recipe',
    'guest_hosting',
    'weekly_grocery',
    'category_bundle',
    'chat',
  ]);
  const intentRaw = String(obj.intent || '') as AiCatalogSearchPlan['intent'];
  const intent = validIntents.has(intentRaw) ? intentRaw : fallback.intent;

  const cleanList = (arr: unknown, limit: number): string[] => {
    if (!Array.isArray(arr)) return [];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const v of arr) {
      const s = String(v || '').replace(/\s*\(\d+\)\s*$/, '').trim().slice(0, 40);
      const n = normalizeSearchText(s);
      if (!s || !n || n.length < 2 || AI_GENERIC_CATEGORY_NAMES.has(n) || seen.has(n)) continue;
      seen.add(n);
      out.push(s);
      if (out.length >= limit) break;
    }
    return out;
  };

  const llmCats = cleanList(obj.selectedCategories, 18);
  const llmTerms = cleanList(obj.searchTerms, 28);

  // Merge LLM terms/categories with fallback so recall never drops below baseline
  const mergedCats: string[] = [];
  const seenCats = new Set<string>();
  for (const c of [...llmCats, ...fallback.selectedCategories]) {
    const n = normalizeSearchText(c);
    if (!n || seenCats.has(n)) continue;
    seenCats.add(n);
    mergedCats.push(c);
    if (mergedCats.length >= 22) break;
  }

  const mergedTerms: string[] = [];
  const seenTerms = new Set<string>();
  for (const t of [...llmTerms, ...fallback.searchTerms]) {
    const n = normalizeSearchText(t);
    if (!n || seenTerms.has(n)) continue;
    seenTerms.add(n);
    mergedTerms.push(n);
    if (mergedTerms.length >= 40) break;
  }

  return {
    needsProducts,
    intent,
    excludeReadyMade: cookingIntent || Boolean(obj.excludeReadyMade) || intent === 'cooking_recipe',
    selectedCategories: mergedCats,
    searchTerms: mergedTerms,
    directReply: directReply || undefined,
  };
}

export function selectCatalogByAiSearchPlan(
  products: AppProduct[],
  plan: AiCatalogSearchPlan,
  queryHint: string,
  maxItems = 220
): {
  compact: Array<{ id: number; name: string; cat: string; price: number }>;
  matchedGroups: string[];
} {
  const limit = Math.max(30, Math.min(350, maxItems));
  const inStock = products.filter((p) => p && p.inStock && Number(p.price) > 0);
  if (inStock.length === 0) return { compact: [], matchedGroups: [] };

  const indexed = inStock.map((p) => {
    const nameNorm = normalizeSearchText(p.name);
    const subNorm = normalizeSearchText(p.subtitle);
    const catNorms = getNormalizedProductCategories(p);
    const catJoined = catNorms.join(' ');
    const isReadyMade = plan.excludeReadyMade && isLikelyReadyMadeProductForCooking(nameNorm);
    return { p, nameNorm, subNorm, catNorms, catJoined, isReadyMade };
  });

  // Step 1: Build per-category & per-term buckets so no single category (e.g. chips) drowns out another (e.g. drinks)
  const buckets: Array<{ label: string; items: Array<{ p: AppProduct; score: number }> }> = [];
  const matchedGroups: string[] = [];

  for (const rawCat of plan.selectedCategories) {
    const targetNorm = normalizeSearchText(rawCat);
    if (!targetNorm || AI_GENERIC_CATEGORY_NAMES.has(targetNorm)) continue;
    const matches: Array<{ p: AppProduct; score: number }> = [];
    for (const row of indexed) {
      if (row.isReadyMade) continue;
      if (row.catNorms.some((c) => c === targetNorm || aiTextMatchesTerm(c, targetNorm))) {
        const exact = row.catNorms.includes(targetNorm);
        matches.push({ p: row.p, score: exact ? 12 : 8 });
      }
    }
    if (matches.length > 0) {
      matches.sort((a, b) => b.score - a.score || (b.p.salesCount || 0) - (a.p.salesCount || 0));
      buckets.push({ label: rawCat, items: matches });
      matchedGroups.push(`${rawCat} (${matches.length})`);
    }
  }

  for (const rawTerm of plan.searchTerms) {
    const termNorm = normalizeSearchText(rawTerm);
    if (!termNorm || termNorm.length < 2) continue;
    const matches: Array<{ p: AppProduct; score: number }> = [];
    for (const row of indexed) {
      if (row.isReadyMade) continue;
      if (aiTextMatchesTerm(row.nameNorm, termNorm)) {
        const exactWord = new RegExp(`(?:^|\\s)${termNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s|$)`).test(row.nameNorm);
        matches.push({ p: row.p, score: exactWord ? 14 : 10 });
      } else if (aiTextMatchesTerm(row.catJoined, termNorm)) {
        matches.push({ p: row.p, score: 6 });
      } else if (row.subNorm && aiTextMatchesTerm(row.subNorm, termNorm)) {
        matches.push({ p: row.p, score: 4 });
      }
    }
    if (matches.length > 0) {
      matches.sort((a, b) => b.score - a.score || (b.p.salesCount || 0) - (a.p.salesCount || 0));
      buckets.push({ label: rawTerm, items: matches });
    }
  }

  // Step 2: Round-robin selection across buckets for balanced diversity
  const selected: AppProduct[] = [];
  const seenIds = new Set<number>();
  let round = 0;
  let addedInRound = true;
  while (selected.length < limit && addedInRound && round < 40) {
    addedInRound = false;
    for (const bucket of buckets) {
      if (selected.length >= limit) break;
      const cand = bucket.items[round];
      if (!cand) continue;
      addedInRound = true;
      if (seenIds.has(cand.p.id)) continue;
      seenIds.add(cand.p.id);
      selected.push(cand.p);
    }
    round += 1;
  }

  // Step 3: Fill remaining budget with category-diverse bestsellers (skipping ready-made when cooking)
  if (selected.length < limit) {
    const queryNorm = normalizeSearchText(queryHint);
    const fillRows = indexed
      .filter((row) => !seenIds.has(row.p.id) && !row.isReadyMade)
      .sort((a, b) => {
        const aHit = queryNorm && a.nameNorm.includes(queryNorm) ? 1 : 0;
        const bHit = queryNorm && b.nameNorm.includes(queryNorm) ? 1 : 0;
        if (bHit !== aHit) return bHit - aHit;
        return (b.p.salesCount || 0) - (a.p.salesCount || 0);
      });

    // One pass per category first for broad coverage (e.g. weekly grocery baskets)
    const usedCatInFill = new Set<string>();
    for (const row of fillRows) {
      if (selected.length >= limit) break;
      const primary = row.catNorms[0] || '';
      if (primary && !usedCatInFill.has(primary)) {
        usedCatInFill.add(primary);
        seenIds.add(row.p.id);
        selected.push(row.p);
      }
    }
    for (const row of fillRows) {
      if (selected.length >= limit) break;
      if (!seenIds.has(row.p.id)) {
        seenIds.add(row.p.id);
        selected.push(row.p);
      }
    }
  }

  return {
    compact: selected.map((p) => ({
      id: p.id,
      name: p.name.slice(0, 75),
      cat: p.categoryName,
      price: Math.round(p.price),
    })),
    matchedGroups: matchedGroups.slice(0, 20),
  };
}

export function selectCompactCatalogForAi(
  products: AppProduct[],
  queryHint: string,
  maxItems = 220
): Array<{ id: number; name: string; cat: string; price: number }> {
  const plan = buildFallbackAiSearchPlan(queryHint, products);
  return selectCatalogByAiSearchPlan(products, plan, queryHint, maxItems).compact;
}

export function findCheaperInStockAlternative(
  product: AppProduct,
  allProducts: AppProduct[],
  excludedIds?: Set<number>
): AppProduct | null {
  const currentPrice = Math.round(Number(product.price) || 0);
  if (currentPrice <= 0 || !product.categoryId) return null;

  let best: AppProduct | null = null;
  for (const cand of allProducts) {
    if (!cand || cand.id === product.id || !cand.inStock) continue;
    if (excludedIds && excludedIds.has(cand.id)) continue;
    if (cand.categoryId !== product.categoryId) continue;
    const cPrice = Math.round(Number(cand.price) || 0);
    if (cPrice <= 0 || cPrice >= currentPrice) continue;
    if (!best || cPrice < best.price) {
      best = cand;
    }
  }
  return best;
}

export function verifyAndBuildAiSuggestedCart(
  aiPlan: Record<string, unknown> | null,
  allProducts: AppProduct[],
  explicitBudgetToman = 0
): {
  reply: string;
  budgetToman: number;
  totalPrice: number;
  overBudget: boolean;
  items: AiAssistantSuggestedItem[];
} {
  const byId = new Map<number, AppProduct>();
  for (const p of allProducts) {
    if (p && p.id > 0) {
      byId.set(p.id, p);
      if (p.wpProductId && p.wpProductId > 0) {
        byId.set(p.wpProductId, p);
      }
    }
  }

  const rawItems = Array.isArray(aiPlan?.items) ? aiPlan!.items : [];
  const planBudget = Number(aiPlan?.budgetToman || 0);
  const budgetToman =
    explicitBudgetToman > 0
      ? Math.round(explicitBudgetToman)
      : Number.isFinite(planBudget) && planBudget > 0
        ? Math.round(planBudget)
        : 0;

  const items: AiAssistantSuggestedItem[] = [];
  const seenIds = new Set<number>();
  let totalPrice = 0;

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const rawId = Number(row.productId ?? row.id ?? 0);
    const product = byId.get(rawId);
    if (!product || !product.inStock || seenIds.has(product.id)) continue;

    const unitPrice = Math.round(Number(product.price) || 0);
    if (unitPrice <= 0) continue;

    let qty = Math.max(1, Math.min(20, Math.round(Number(row.quantity ?? row.qty ?? 1) || 1)));
    if (typeof product.stockQuantity === 'number' && product.stockQuantity > 0) {
      qty = Math.min(qty, product.stockQuantity);
    }

    seenIds.add(product.id);
    const lineTotal = unitPrice * qty;
    totalPrice += lineTotal;

    const altId = Number(row.cheaperAlternativeId || 0);
    let cheaperAlternative: AppProduct | null = null;
    if (altId > 0 && altId !== product.id) {
      const cand = byId.get(altId);
      if (cand && cand.inStock && cand.price > 0 && cand.price < unitPrice) {
        cheaperAlternative = cand;
      }
    }
    if (!cheaperAlternative) {
      cheaperAlternative = findCheaperInStockAlternative(product, allProducts, seenIds);
    }

    items.push({
      product,
      quantity: qty,
      unitPrice,
      lineTotal,
      reason: typeof row.reason === 'string' ? row.reason.trim().slice(0, 120) : undefined,
      cheaperAlternative,
    });

    if (items.length >= 24) break;
  }

  const rawReply = typeof aiPlan?.reply === 'string' ? aiPlan.reply.trim() : '';
  const reply =
    rawReply ||
    (items.length > 0
      ? 'سبد پیشنهادی شما بر اساس کالاهای موجود فروشگاه آماده شد.'
      : 'پیشنهاد مرتبطی از کالاهای موجود فروشگاه پیدا نشد. لطفاً جزئیات بیشتری بنویسید.');

  return {
    reply,
    budgetToman,
    totalPrice,
    overBudget: budgetToman > 0 && totalPrice > budgetToman,
    items,
  };
}

// ---------- Zebilo Loyalty Club Pure Helpers ----------

export const DEFAULT_LOYALTY_CONFIG: LoyaltyConfig = {
  enabled: false,
  canEarn: false,
  canRedeem: false,
  clubTitle: 'باشگاه مشتریان زبیلو',
  clubDescription: 'با هر خرید تکمیل‌شده امتیاز بگیرید و در سفارش‌های بعدی به تخفیف نقدی تبدیل کنید.',
  earnAmountStepToman: 100_000,
  earnPointsPerStep: 10,
  minOrderAmountToman: 0,
  maxPointsPerOrder: 0,
  includedCategoryIds: [],
  excludedCategoryIds: [],
  includedProductIds: [],
  excludedProductIds: [],
  pointsExpiryDays: 180,
  redeemPointsStep: 100,
  redeemTomanPerStep: 10_000,
  minRedeemPoints: 100,
  maxRedeemPointsPerOrder: 0,
  maxRedeemPercentOfOrder: 30,
  maxRedeemTomanPerOrder: 0,
  tiersEnabled: false,
  tierEvaluationMetric: 'qualifying_spent',
  tierValidityDays: 365,
  campaignsEnabled: false,
  campaignStackingMode: 'best_only',
  missionsEnabled: false,
  rewardsEnabled: false,
};

export function isLoyaltyProductEligible(
  productId: number,
  categoryIds: number[],
  config?: LoyaltyConfig | null
): boolean {
  if (!config) return true;
  const pid = Math.max(0, Math.floor(Number(productId) || 0));
  const cats = (categoryIds || []).map((c) => Math.floor(Number(c) || 0)).filter((c) => c > 0);
  const excProds = config.excludedProductIds || [];
  const excCats = config.excludedCategoryIds || [];
  const incProds = config.includedProductIds || [];
  const incCats = config.includedCategoryIds || [];

  if (pid > 0 && excProds.includes(pid)) return false;
  if (excCats.length > 0 && cats.some((c) => excCats.includes(c))) return false;

  const hasInclude = incProds.length > 0 || incCats.length > 0;
  if (!hasInclude) return true;
  if (pid > 0 && incProds.includes(pid)) return true;
  if (incCats.length > 0 && cats.some((c) => incCats.includes(c))) return true;
  return false;
}

export function calculateEstimatedEarnPoints(
  eligibleSubtotalToman: number,
  config?: LoyaltyConfig | null
): number {
  if (!config?.enabled) return 0;
  const amount = Math.max(0, Math.round(Number(eligibleSubtotalToman) || 0));
  const step = Math.max(0, Math.floor(Number(config.earnAmountStepToman) || 0));
  const ptsPerStep = Math.max(0, Math.floor(Number(config.earnPointsPerStep) || 0));
  const minOrder = Math.max(0, Math.floor(Number(config.minOrderAmountToman) || 0));
  const maxPts = Math.max(0, Math.floor(Number(config.maxPointsPerOrder) || 0));

  if (amount <= 0 || step <= 0 || ptsPerStep <= 0) return 0;
  if (minOrder > 0 && amount < minOrder) return 0;
  const raw = Math.floor((amount / step) * ptsPerStep);
  return maxPts > 0 ? Math.min(raw, maxPts) : raw;
}

export function loyaltyPointsToToman(points: number, config?: LoyaltyConfig | null): number {
  if (!config) return 0;
  const pts = Math.max(0, Math.floor(Number(points) || 0));
  const step = Math.max(0, Math.floor(Number(config.redeemPointsStep) || 0));
  const tomanPerStep = Math.max(0, Math.floor(Number(config.redeemTomanPerStep) || 0));
  if (pts <= 0 || step <= 0 || tomanPerStep <= 0) return 0;
  return Math.max(0, Math.floor((pts * tomanPerStep) / step));
}

export function evaluateLoyaltyRedemptionPreview(
  requestedPoints: number,
  userBalance: number,
  orderSubtotalToman: number,
  config?: LoyaltyConfig | null
): LoyaltyRedemptionEvaluation {
  const reqPts = Math.max(0, Math.floor(Number(requestedPoints) || 0));
  const balance = Math.max(0, Math.floor(Number(userBalance) || 0));
  const subtotal = Math.max(0, Math.round(Number(orderSubtotalToman) || 0));

  const minPoints = Math.max(1, Math.floor(Number(config?.minRedeemPoints) || 1));
  if (!config?.enabled || config.redeemPointsStep <= 0 || config.redeemTomanPerStep <= 0) {
    return {
      ok: false,
      points: 0,
      discountToman: 0,
      minPoints,
      maxPointsAllowed: 0,
      maxDiscountToman: 0,
      message: 'استفاده از امتیاز باشگاه مشتریان در حال حاضر غیرفعال است.',
    };
  }
  if (subtotal <= 0) {
    return {
      ok: false,
      points: 0,
      discountToman: 0,
      minPoints,
      maxPointsAllowed: 0,
      maxDiscountToman: 0,
      message: 'مبلغ سفارش برای مصرف امتیاز نامعتبر است.',
    };
  }

  let maxDiscount = subtotal;
  const maxPct = Math.max(0, Math.min(100, Math.floor(Number(config.maxRedeemPercentOfOrder) || 0)));
  if (maxPct === 0) {
    maxDiscount = 0;
  } else if (maxPct < 100) {
    maxDiscount = Math.min(maxDiscount, Math.floor((subtotal * maxPct) / 100));
  }
  const maxToman = Math.max(0, Math.floor(Number(config.maxRedeemTomanPerOrder) || 0));
  if (maxToman > 0) {
    maxDiscount = Math.min(maxDiscount, maxToman);
  }

  const maxPtsByDiscount =
    maxDiscount > 0 ? Math.floor((maxDiscount * config.redeemPointsStep) / config.redeemTomanPerStep) : 0;
  let maxPointsAllowed = Math.min(balance, maxPtsByDiscount);
  const maxPtsCfg = Math.max(0, Math.floor(Number(config.maxRedeemPointsPerOrder) || 0));
  if (maxPtsCfg > 0) {
    maxPointsAllowed = Math.min(maxPointsAllowed, maxPtsCfg);
  }
  maxPointsAllowed = Math.max(0, maxPointsAllowed);
  const maxDiscountToman = loyaltyPointsToToman(maxPointsAllowed, config);

  if (reqPts <= 0) {
    return {
      ok: true,
      points: 0,
      discountToman: 0,
      minPoints,
      maxPointsAllowed,
      maxDiscountToman,
    };
  }
  if (balance < minPoints || reqPts < minPoints) {
    return {
      ok: false,
      points: 0,
      discountToman: 0,
      minPoints,
      maxPointsAllowed,
      maxDiscountToman,
      message: `حداقل امتیاز قابل استفاده ${minPoints.toLocaleString('fa-IR')} امتیاز است.`,
    };
  }
  if (reqPts > balance) {
    return {
      ok: false,
      points: 0,
      discountToman: 0,
      minPoints,
      maxPointsAllowed,
      maxDiscountToman,
      message: 'موجودی امتیاز شما کافی نیست.',
    };
  }
  if (reqPts > maxPointsAllowed) {
    return {
      ok: false,
      points: 0,
      discountToman: 0,
      minPoints,
      maxPointsAllowed,
      maxDiscountToman,
      message: `حداکثر امتیاز قابل مصرف در این سفارش ${maxPointsAllowed.toLocaleString('fa-IR')} امتیاز است.`,
    };
  }

  const discountToman = Math.min(maxDiscount, loyaltyPointsToToman(reqPts, config));
  return {
    ok: discountToman > 0,
    points: discountToman > 0 ? reqPts : 0,
    discountToman,
    minPoints,
    maxPointsAllowed,
    maxDiscountToman,
    message: discountToman > 0 ? undefined : 'تعداد امتیاز برای ایجاد تخفیف کافی نیست.',
  };
}

export function getLoyaltyTxTypeMeta(type: LoyaltyTxType): {
  label: string;
  badgeClass: string;
  signClass: string;
} {
  switch (type) {
    case 'earn':
      return {
        label: 'امتیاز خرید',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        signClass: 'text-emerald-700',
      };
    case 'redeem':
      return {
        label: 'مصرف در سفارش',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
        signClass: 'text-sky-700',
      };
    case 'restore':
      return {
        label: 'بازگشت امتیاز',
        badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
        signClass: 'text-teal-700',
      };
    case 'revoke':
      return {
        label: 'ابطال / مرجوعی',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        signClass: 'text-rose-700',
      };
    case 'expire':
      return {
        label: 'انقضای اعتبار',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        signClass: 'text-amber-700',
      };
    case 'mission':
      return {
        label: 'پاداش مأموریت',
        badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
        signClass: 'text-violet-700',
      };
    case 'campaign':
      return {
        label: 'پاداش کمپین',
        badgeClass: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
        signClass: 'text-fuchsia-700',
      };
    case 'reward':
      return {
        label: 'فروشگاه جوایز',
        badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
        signClass: 'text-orange-700',
      };
    case 'tier_bonus':
      return {
        label: 'پاداش سطح عضویت',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
        signClass: 'text-amber-700',
      };
    default:
      return {
        label: 'تعدیل دستی',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        signClass: 'text-slate-700',
      };
  }
}

export function buildAiChatStorageKey(userPhone?: string): string {
  const digits = toEnglishDigits(String(userPhone || '')).replace(/\D+/g, '');
  if (digits.length >= 10) {
    return `zabilo_ai_chat_v1_${digits.slice(-11)}`;
  }
  return 'zabilo_ai_chat_v1_guest';
}

export function pruneAiChatHistory(
  messages: AiAssistantChatMessage[],
  maxMessages = 40
): AiAssistantChatMessage[] {
  if (!Array.isArray(messages)) return [];
  const cap = Math.max(1, Math.min(100, Math.round(maxMessages)));
  const cleaned = messages.filter(
    (m) =>
      m &&
      typeof m.id === 'string' &&
      (m.role === 'user' || m.role === 'assistant') &&
      typeof m.content === 'string' &&
      m.content.trim().length > 0
  );
  return cleaned.slice(-cap);
}

export function rehydrateAiChatMessages(
  messages: AiAssistantChatMessage[],
  catalog: AppProduct[]
): AiAssistantChatMessage[] {
  const byId = new Map<number, AppProduct>();
  for (const p of catalog || []) {
    if (p && p.id > 0) byId.set(p.id, p);
  }
  return pruneAiChatHistory(messages).map((msg) => {
    if (!Array.isArray(msg.items) || msg.items.length === 0) return msg;
    const nextItems = msg.items.map((it) => {
      const liveProd = it?.product?.id ? byId.get(it.product.id) : undefined;
      const liveAlt = it?.cheaperAlternative?.id ? byId.get(it.cheaperAlternative.id) : undefined;
      return {
        ...it,
        product: liveProd || it.product,
        cheaperAlternative: liveAlt || it.cheaperAlternative || null,
      };
    });
    return { ...msg, items: nextItems };
  });
}

// ---------------------------------------------------------------------------
// Extended Customer Profile Completion (All fields optional except signup name)
// ---------------------------------------------------------------------------

export type ProfileGender = '' | 'male' | 'female' | 'unspecified';
export type ProfileHouseholdSize = '' | '1' | '2' | '3_4' | '5_plus';
export type ProfileInterestSlug =
  | 'breakfast_dairy'
  | 'meat_protein'
  | 'organic_healthy'
  | 'diet_low_sugar'
  | 'baby_kids'
  | 'snacks_party'
  | 'cleaning_hygiene';

export type ProfileCompletionFieldKey =
  | 'name'
  | 'birthday'
  | 'address'
  | 'email'
  | 'gender'
  | 'household'
  | 'interests';

export interface ProfileBirthdayValue {
  year: number;
  month: number;
  day: number;
  calendarType: 'jalali' | 'gregorian';
}

export interface ExtendedProfileData {
  ok?: boolean;
  name?: string;
  email?: string;
  gender: ProfileGender;
  householdSize: ProfileHouseholdSize;
  interests: ProfileInterestSlug[];
  birthday: ProfileBirthdayValue | null;
  birthdayLocked?: boolean;
  birthdayChangesLeft?: number;
  hasMappedAddress?: boolean;
  completionPercent: number;
  missingFields: ProfileCompletionFieldKey[];
  rewardEnabled: boolean;
  rewardPoints: number;
  rewardClaimed: boolean;
  rewardAwarded?: boolean;
  awardedPoints?: number;
  birthdayWarning?: string;
  message?: string;
}

export const PROFILE_COMPLETION_WEIGHTS: Record<ProfileCompletionFieldKey, number> = {
  name: 20,
  birthday: 25,
  address: 15,
  email: 10,
  gender: 10,
  household: 10,
  interests: 10,
};

export const PROFILE_COMPLETION_LABELS: Record<ProfileCompletionFieldKey, string> = {
  name: 'نام و نام خانوادگی',
  birthday: 'تاریخ تولد شمسی',
  address: 'آدرس روی نقشه',
  email: 'ایمیل',
  gender: 'جنسیت',
  household: 'تعداد نفرات خانوار',
  interests: 'علاقه‌مندی‌های خرید',
};

export const GENDER_OPTIONS: Array<{ value: Exclude<ProfileGender, ''>; label: string }> = [
  { value: 'male', label: 'آقا' },
  { value: 'female', label: 'خانم' },
  { value: 'unspecified', label: 'ترجیح می‌دهم نگویم' },
];

export const HOUSEHOLD_SIZE_OPTIONS: Array<{ value: Exclude<ProfileHouseholdSize, ''>; label: string }> = [
  { value: '1', label: '۱ نفر' },
  { value: '2', label: '۲ نفر' },
  { value: '3_4', label: '۳ تا ۴ نفر' },
  { value: '5_plus', label: '۵ نفر و بیشتر' },
];

export const PROFILE_INTEREST_OPTIONS: Array<{ slug: ProfileInterestSlug; label: string }> = [
  { slug: 'breakfast_dairy', label: 'صبحانه و لبنیات' },
  { slug: 'meat_protein', label: 'گوشت و پروتئین' },
  { slug: 'organic_healthy', label: 'ارگانیک و سالم' },
  { slug: 'diet_low_sugar', label: 'رژیمی و کم‌قند' },
  { slug: 'baby_kids', label: 'کودک و نوزاد' },
  { slug: 'snacks_party', label: 'تنقلات و مهمانی' },
  { slug: 'cleaning_hygiene', label: 'شوینده و بهداشتی' },
];

export const JALALI_BIRTH_MONTH_LABELS: string[] = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export function isJalaliLeapYear(jy: number): boolean {
  const y = Math.trunc(jy);
  const rem = ((y % 33) + 33) % 33;
  return rem === 1 || rem === 5 || rem === 9 || rem === 13 || rem === 17 || rem === 22 || rem === 26 || rem === 30;
}

export function getJalaliMonthMaxDays(jy: number, jm: number): number {
  const m = Math.trunc(jm);
  if (m >= 1 && m <= 6) return 31;
  if (m >= 7 && m <= 11) return 30;
  if (m === 12) return isJalaliLeapYear(jy) ? 30 : 29;
  return 31;
}

export function isRealUserEmail(email: string | undefined | null): boolean {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || !clean.includes('@') || !clean.includes('.')) return false;
  if (
    clean.endsWith('@zabilo.local') ||
    clean.endsWith('@otp.zabilo') ||
    clean.endsWith('@mobile.zabilo') ||
    clean.endsWith('@example.invalid')
  ) {
    return false;
  }
  return true;
}

export function computeProfileCompletion(input: {
  name?: string;
  email?: string;
  birthday?: ProfileBirthdayValue | null;
  hasMappedAddress?: boolean;
  gender?: ProfileGender;
  householdSize?: ProfileHouseholdSize;
  interests?: string[];
}): { percent: number; missingFields: ProfileCompletionFieldKey[]; completedCount: number; totalCount: number } {
  const checks: Record<ProfileCompletionFieldKey, boolean> = {
    name: String(input.name || '').trim().length > 0,
    birthday: Boolean(input.birthday && input.birthday.year > 0 && input.birthday.month > 0 && input.birthday.day > 0),
    address: Boolean(input.hasMappedAddress),
    email: isRealUserEmail(input.email),
    gender: input.gender === 'male' || input.gender === 'female' || input.gender === 'unspecified',
    household:
      input.householdSize === '1' ||
      input.householdSize === '2' ||
      input.householdSize === '3_4' ||
      input.householdSize === '5_plus',
    interests: Array.isArray(input.interests) && input.interests.length > 0,
  };

  let percent = 0;
  let completedCount = 0;
  const missingFields: ProfileCompletionFieldKey[] = [];
  const keys = Object.keys(PROFILE_COMPLETION_WEIGHTS) as ProfileCompletionFieldKey[];
  for (const key of keys) {
    if (checks[key]) {
      percent += PROFILE_COMPLETION_WEIGHTS[key];
      completedCount++;
    } else {
      missingFields.push(key);
    }
  }

  return {
    percent: Math.min(100, percent),
    missingFields,
    completedCount,
    totalCount: keys.length,
  };
}

