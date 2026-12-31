import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  appendQuickOrderNote,
  applyCartQuantityDelta,
  applyCartQuantitySet,
  AVATAR_PRESET_IDS,
  computeProfileCompletion,
  getJalaliMonthMaxDays,
  isJalaliLeapYear,
  isRealUserEmail,
  PROFILE_COMPLETION_WEIGHTS,
  buildCourierMapUrl,
  buildFavoritesBulkAddPlan,
  buildInviteMessage,
  buildPersonalSmartBundle,
  buildReorderCartPlan,
  buildSavedListCartPlan,
  buildWooOrderPayload,
  calculateCartSummary,
  calculateDistanceMeters,
  calculateEstimatedEarnPoints,
  calculateOrderCashback,
  canAddItemsToOrder,
  canPayWithWallet,
  computeAvailableDeliverySlots,
  computeWalletSplit,
  DEFAULT_LOYALTY_CONFIG,
  evaluateLoyaltyRedemptionPreview,
  getLoyaltyTxTypeMeta,
  isLoyaltyProductEligible,
  loyaltyPointsToToman,
  createSavedShoppingList,
  createSubscriptionFromCart,
  deleteSavedShoppingList,
  deleteSubscription,
  deriveFrequentProductIdsFromOrders,
  estimateCourierEtaMinutes,
  evaluateCartBundleDiscount,
  extractOtpDigits,
  findConsumptionReorderReminders,
  findNewlyRestockedWatchedProducts,
  formatCourierEtaLabelFa,
  formatDistanceLabelFa,
  formatJalaliDateLabel,
  formatJalaliSlash,
  formatToman,
  formatTrackingAgeLabelFa,
  getActiveAddableOrder,
  getCartComplementSuggestions,
  getCategoryAncestorTrail,
  getCategoryTreeFilterTargets,
  getChildCategories,
  getDueSubscriptions,
  getOrderTimelineState,
  getProductDisplaySpecs,
  getRelatedInStockProducts,
  getRootCategories,
  getSubstitutionPolicyLabel,
  getTehranClockParts,
  gregorianToJalali,
  inferCategoryVisualKey,
  isValidCoordinatePair,
  isValidIranPhone,
  isValidWooCategory,
  mapWooCategoryToAppCategory,
  mapWooOrderToAppOrder,
  mapWooProductToAppProduct,
  mapWooStatusToAppStatus,
  mapWooStoreProductToAppProduct,
  markSubscriptionOrdered,
  mergeCatalogProducts,
  mergeCategoryParentIds,
  normalizeIranPhone,
  normalizePromoBundles,
  normalizeSearchText,
  ORDER_NOTE_PRESETS,
  ORDER_PROGRESS_STEPS,
  parseCheckoutPreferences,
  parseRecentSearchList,
  parseRestockWatchIds,
  parseSavedShoppingLists,
  parseSubscriptions,
  popNavigationStack,
  productMatchesCategory,
  productMatchesSearchQuery,
  pushNavigationStack,
  recordRecentSearchQuery,
  removeRecentSearchQuery,
  resolveBannerAction,
  resolveBundleProducts,
  safeDecodeSlug,
  sanitizeAvatarValue,
  sanitizeIranMobileLocalInput,
  sanitizeSafeTelPhone,
  searchCatalogProducts,
  shouldTriggerHorizontalSwipeBack,
  sortProductsInStockFirst,
  SUBSTITUTION_POLICY_OPTIONS,
  toggleRestockWatchId,
  toggleSubscriptionPause,
  toPersianDigits,
  validateReferralPhone,
  buildFallbackAiSearchPlan,
  extractBudgetTomanFromText,
  extractJsonObjectFromAiText,
  formatCompactCatalogLinesForAi,
  isAiCookingOrBakingIntent,
  normalizeAiCatalogSearchPlan,
  normalizeOpenAiCompatibleBaseUrl,
  selectCatalogByAiSearchPlan,
  selectCompactCatalogForAi,
  shouldRunAiSearchPlanner,
  summarizeCatalogCategoriesForAi,
  verifyAndBuildAiSuggestedCart,
  buildAiChatStorageKey,
  pruneAiChatHistory,
  rehydrateAiChatMessages,
  type AppOrder,
  type AppProduct,
  type AppPromoBanner,
  type CouponInfo,
  type DeliveryRuleConfig,
  type PromoBundle,
} from './storeLogic';
import { evaluateOtaUpdate, isValidOtaHttpsUrl } from './otaUpdate';

function readZabiloBridgePluginPhp(): string {
  const pluginDir = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const mainPhp = fs.readFileSync(path.join(pluginDir, 'zabilo-wp-bridge.php'), 'utf-8');
  const includesDir = path.join(pluginDir, 'includes');
  const moduleOrder = [
    'core-catalog.php',
    'auth-customers.php',
    'wallet-referrals.php',
    'orders-cron.php',
    'payments.php',
    'ai-assistant.php',
    'rest-api.php',
    'admin-pages.php',
  ];
  const chunks = [mainPhp];
  for (const file of moduleOrder) {
    const full = path.join(includesDir, file);
    if (fs.existsSync(full)) {
      chunks.push(fs.readFileSync(full, 'utf-8'));
    }
  }
  return chunks.join('\n\n');
}

const milk: AppProduct = {
  id: 101,
  wpProductId: 501,
  name: 'شیر تازه میهن',
  subtitle: '۱ لیتری',
  categoryId: 'dairy',
  categoryName: 'لبنیات',
  price: 24000,
  originalPrice: 28500,
  discountPercent: 15,
  rating: 4.8,
  reviewCount: 120,
  salesCount: 640,
  inStock: true,
  stockQuantity: 40,
  visualKey: 'milk',
  description: 'شیر تازه پاستوریزه',
  specs: {
    brand: 'میهن',
    productType: 'لبنیات',
    weight: '۱ لیتر',
    origin: 'ایران',
    expiry: '۵ روز',
    storage: 'یخچال',
  },
};

const rice: AppProduct = {
  ...milk,
  id: 102,
  wpProductId: 502,
  name: 'برنج ایرانی طارم',
  subtitle: '۲ کیلویی',
  categoryId: 'bread',
  price: 185000,
};

test('toPersianDigits and formatToman format numbers cleanly', () => {
  assert.equal(toPersianDigits('24000'), '۲۴۰۰۰');
  assert.equal(formatToman(24000), '۲۴,۰۰۰ تومان');
});

test('Iranian phone normalization, local sanitization, and validation handle +98, leading 0, and length cap', () => {
  assert.equal(sanitizeIranMobileLocalInput('0'), '');
  assert.equal(sanitizeIranMobileLocalInput('0009123456789'), '9123456789');
  assert.equal(sanitizeIranMobileLocalInput('۰۹۱۲۱۲۳۴۵۶۷۸۹'), '9121234567');
  assert.equal(sanitizeIranMobileLocalInput('+989123456789'), '9123456789');
  assert.equal(sanitizeIranMobileLocalInput('00989123456789'), '9123456789');
  assert.equal(normalizeIranPhone('9121234567'), '09121234567');
  assert.equal(normalizeIranPhone('۰۹۱۲ ۱۲۳ ۴۵۶۷'), '09121234567');
  assert.equal(normalizeIranPhone('+989121234567'), '09121234567');
  assert.equal(isValidIranPhone('9121234567'), true);
  assert.equal(isValidIranPhone('09121234567'), true);
  assert.equal(isValidIranPhone('۰۹۱۲۱۲۳۴۵۶۷'), true);
  assert.equal(isValidIranPhone('12345'), false);
});

test('calculateCartSummary computes shipping, coupon discount, and free-shipping threshold', () => {
  const summary = calculateCartSummary(
    [
      { product: milk, quantity: 2 },
      { product: rice, quantity: 1 },
    ],
    {
      code: 'ZABILO20',
      type: 'fixed',
      amount: 20000,
      description: 'تخفیف بیست هزار تومانی',
    }
  );

  assert.equal(summary.subtotal, 233000);
  assert.equal(summary.shippingFee, 29000);
  assert.equal(summary.discountAmount, 20000);
  assert.equal(summary.totalPayable, 242000);
  assert.equal(summary.remainingForFreeShipping, 267000);
  assert.equal(summary.freeShippingProgress, 47);
});

test('calculateCartSummary grants free shipping above 500,000 Toman or with FREESHIP coupon', () => {
  const highOrder = calculateCartSummary([{ product: rice, quantity: 3 }], null);
  assert.equal(highOrder.subtotal, 555000);
  assert.equal(highOrder.shippingFee, 0);
  assert.equal(highOrder.remainingForFreeShipping, 0);
  assert.equal(highOrder.freeShippingProgress, 100);

  const freeShipCoupon: CouponInfo = {
    code: 'FREESHIP',
    type: 'free_shipping',
    amount: 0,
    description: 'ارسال رایگان',
  };
  const withCoupon = calculateCartSummary([{ product: milk, quantity: 1 }], freeShipCoupon);
  assert.equal(withCoupon.shippingFee, 0);
  assert.equal(withCoupon.totalPayable, 24000);
});

test('buildWooOrderPayload produces valid WooCommerce REST API v3 payload', () => {
  const payload = buildWooOrderPayload({
    customerName: 'احمد رضایی',
    customerPhone: '۰۹۱۲۱۲۳۴۵۶۷',
    address: {
      id: 'home',
      label: 'خانه',
      addressLine: 'خیابان مطهری، کوچه ۱۲، پلاک ۸',
      city: 'رامسر',
      postalCode: '4691712345',
    },
    deliverySlot: {
      id: 'express',
      dayLabel: 'ارسال سریع',
      timeLabel: 'تا ۲ ساعت',
      isExpress: true,
    },
    paymentMethod: 'online',
    customerNote: 'زنگ بزنید',
    couponCode: 'ZABILO20',
    items: [{ product: milk, quantity: 2 }],
    shippingFee: 29000,
    discountAmount: 20000,
  });

  assert.equal(payload.payment_method, 'online');
  assert.equal(payload.set_paid, false);
  assert.equal(payload.status, 'pending');
  assert.equal(payload.billing.phone, '09121234567');
  assert.equal(payload.line_items[0].product_id, 501);
  assert.equal(payload.line_items[0].quantity, 2);
  assert.equal(payload.coupon_lines[0].code, 'ZABILO20');
  assert.equal(payload.shipping_lines[0].total, '29000');

  const walletPayload = buildWooOrderPayload({
    customerName: 'سارا محمدی',
    customerPhone: '09121234567',
    address: {
      id: 'home',
      label: 'خانه',
      addressLine: 'خیابان مطهری، کوچه ۱۲، پلاک ۸',
      city: 'رامسر',
      postalCode: '4691712345',
    },
    deliverySlot: {
      id: 'tomorrow-am',
      dayLabel: 'فردا',
      timeLabel: '۱۰:۰۰ - ۱۲:۰۰',
    },
    paymentMethod: 'wallet',
    items: [{ product: milk, quantity: 1 }],
    shippingFee: 0,
    discountAmount: 0,
  });
  assert.equal(walletPayload.payment_method, 'wallet');
  assert.equal(walletPayload.set_paid, true);
  assert.equal(walletPayload.status, 'processing');
});

test('mapWooProductToAppProduct and mapWooOrderToAppOrder map WooCommerce objects', () => {
  const mappedProduct = mapWooProductToAppProduct({
    id: 88,
    name: 'پنیر سفید پگاه',
    regular_price: '40000',
    sale_price: '34000',
    stock_status: 'instock',
    categories: [{ id: 3, name: 'لبنیات', slug: 'dairy' }],
  });
  assert.equal(mappedProduct.price, 34000);
  assert.equal(mappedProduct.originalPrice, 40000);
  assert.equal(mappedProduct.discountPercent, 15);
  assert.equal(mappedProduct.wpProductId, 88);

  const mappedOrder = mapWooOrderToAppOrder({
    id: 9912,
    number: '548900',
    status: 'completed',
    total: '68000',
    shipping_total: '0',
    discount_total: '0',
    payment_method_title: 'پرداخت آنلاین',
    line_items: [{ product_id: 88, name: 'پنیر سفید پگاه', quantity: 2, total: '68000' }],
  });
  assert.equal(mappedOrder.wpOrderId, 9912);
  assert.equal(mappedOrder.wpSynced, true);
  assert.equal(mappedOrder.status, 'completed');
  assert.equal(mappedOrder.totalAmount, 68000);
});

test('zabiloApi enforces SMS-only OTP and handles standalone mode cleanly', async () => {
  const {
    createStoreOrder,
    getSessionStatus,
    getStoreCatalog,
    getWpConfig,
    getWpPluginSnippet,
    sendOtpCode,
    validateCoupon,
    verifyOtpCode,
  } = await import('./zabiloApi');

  const wpCfg = await getWpConfig();
  assert.equal(wpCfg.connectedByDefault, true);
  assert.equal(wpCfg.hasSecret, false);
  assert.equal(wpCfg.consumerKeyMasked, '');

  const sess = await getSessionStatus();
  assert.equal(sess.authenticated, false);

  const catalog = await getStoreCatalog(false);
  assert.ok(['wordpress', 'unconfigured', 'error'].includes(catalog.source));
  assert.ok(Array.isArray(catalog.products));
  assert.ok(Array.isArray(catalog.categories));

  const otpSendRes = await sendOtpCode('12345');
  assert.equal(otpSendRes.ok, false);
  assert.ok(otpSendRes.message.length > 0);

  const otpVerifyRes = await verifyOtpCode('09123456789', '000000');
  assert.equal(otpVerifyRes.ok, false);

  const couponRes = await validateCoupon('INVALID_CODE');
  assert.equal(couponRes.ok, false);

  const orderRes = await createStoreOrder({
    customerName: 'سارا محمدی',
    customerPhone: '09123456789',
    address: {
      id: 'addr-1',
      label: 'منزل',
      addressLine: 'خیابان مطهری، پلاک ۱۰',
      city: 'تهران',
      lat: 35.6892,
      lng: 51.389,
    },
    deliverySlot: {
      id: 'express',
      dayLabel: 'ارسال سریع',
      timeLabel: 'تا ۲ ساعت',
      isExpress: true,
    },
    paymentMethod: 'online',
    items: [{ product: milk, quantity: 2 }],
  });
  assert.equal(orderRes.ok, true);
  assert.equal(orderRes.order?.subtotal, 48000);
  assert.ok((orderRes.order?.totalAmount ?? 0) >= 48000);
  assert.equal(orderRes.order?.shippingMethod, 'express');
  assert.equal(orderRes.order?.deliveryCode, undefined);

  const customSummary = calculateCartSummary([{ product: milk, quantity: 2 }], null, 0, {
    freeShippingThreshold: 40000,
    standardDeliveryFee: 20000,
  });
  assert.equal(customSummary.shippingFee, 0);

  const snippet = await getWpPluginSnippet();
  assert.ok(snippet.includes('rest_api_init'));

  const phpPluginSource = readZabiloBridgePluginPhp();
  assert.ok(phpPluginSource.includes('zabilo_issue_customer_token'));
  assert.ok(phpPluginSource.includes('zabilo_verify_customer_token_from_request'));
  assert.ok(phpPluginSource.includes('zabilo_is_allowed_origin'));
  assert.ok(phpPluginSource.includes('hash_equals'));
  assert.ok(phpPluginSource.includes('https://api.iranpayamak.com/ws/v1/sms/pattern'));
  assert.ok(phpPluginSource.includes("'Api-Key'"));
  assert.ok(phpPluginSource.includes("'attributes'"));
  assert.ok(phpPluginSource.includes("'line_number'"));
  assert.ok(phpPluginSource.includes("'number_format' => 'english'"));
  assert.ok(phpPluginSource.includes('zabilo_find_or_create_customer_by_phone'));
  assert.ok(phpPluginSource.includes('wp_insert_user'));
  assert.ok(phpPluginSource.includes("'/profile'"));
  assert.ok(phpPluginSource.includes('set_customer_id'));
  assert.ok(phpPluginSource.includes('zabilo_sanitize_avatar_value'));
  assert.ok(phpPluginSource.includes('_zabilo_delivery_lat'));
  assert.ok(phpPluginSource.includes('_zabilo_delivery_lng'));
  assert.ok(phpPluginSource.includes('_zabilo_map_url'));
  assert.ok(phpPluginSource.includes('neshan.org'));
  assert.equal(phpPluginSource.includes('api2.ippanel.com'), false);
});

test('mapWooProductToAppProduct extracts full image gallery and mapWooCategoryToAppCategory preserves category image', () => {
  const product = mapWooProductToAppProduct({
    id: 77,
    name: 'پنیر لاکتیکی',
    regular_price: '48000',
    images: [
      { src: 'https://shop.ir/wp-content/uploads/cheese-1.jpg' },
      { src: 'https://shop.ir/wp-content/uploads/cheese-2.jpg' },
      { src: 'https://shop.ir/wp-content/uploads/cheese-3.jpg' },
    ],
    categories: [{ id: 12, name: 'لبنیات تازه', slug: 'fresh-dairy' }],
  });
  assert.equal(product.image, 'https://shop.ir/wp-content/uploads/cheese-1.jpg');
  assert.deepEqual(product.images, [
    'https://shop.ir/wp-content/uploads/cheese-1.jpg',
    'https://shop.ir/wp-content/uploads/cheese-2.jpg',
    'https://shop.ir/wp-content/uploads/cheese-3.jpg',
  ]);

  const cat = mapWooCategoryToAppCategory(
    {
      id: 21,
      name: 'شوینده و نظافت منزل',
      slug: 'cat-21',
      count: 14,
      image: { src: 'https://shop.ir/wp-content/uploads/cleaning.png' },
    },
    0
  );
  assert.equal(cat.image, 'https://shop.ir/wp-content/uploads/cleaning.png');
  assert.equal(cat.visualKey, 'cleaning');
  assert.equal(inferCategoryVisualKey('cat-99', 'گوشت قرمز و مرغ', 5), 'protein');

  const storeProd = mapWooStoreProductToAppProduct({
    id: 118,
    name: 'جوجه یکروزه پلیموت راک',
    is_in_stock: true,
    prices: { price: '170000', regular_price: '180000', sale_price: '170000', currency_minor_unit: 0 },
    images: [{ src: 'https://zebilo.ir/a.webp' }, { src: 'javascript:alert(1)' }],
    categories: [{ id: 23, name: 'جوجه یکروزه', slug: 'chicks' }],
  });
  assert.equal(storeProd.price, 170000);
  assert.equal(storeProd.originalPrice, 180000);
  assert.equal(storeProd.discountPercent, 6);
  assert.deepEqual(storeProd.images, ['https://zebilo.ir/a.webp']);
});

test('computeAvailableDeliverySlots adapts shipping methods and time slots to cart items and cutoff hour', () => {
  const rules: DeliveryRuleConfig = {
    freeShippingThreshold: 500000,
    standardDeliveryFee: 29000,
    expressDeliveryFee: 15000,
    expressEnabled: true,
    coldChainCategories: ['dairy', 'protein'],
    scheduledOnlyCategories: ['cleaning'],
    sameDayCutoffHour: 20,
    slots: [
      {
        id: 'express-2h',
        dayLabel: 'ارسال سریع',
        timeLabel: 'تا ۲ ساعت',
        isExpress: true,
        isSameDay: true,
        allowedShippingMethods: ['express', 'cold_chain'],
      },
      {
        id: 'today-eve',
        dayLabel: 'امروز',
        timeLabel: '۱۸:۰۰ - ۲۰:۰۰',
        isExpress: false,
        isSameDay: true,
        allowedShippingMethods: ['standard', 'cold_chain'],
      },
      {
        id: 'tomorrow-am',
        dayLabel: 'فردا',
        timeLabel: '۱۰:۰۰ - ۱۲:۰۰',
        isExpress: false,
        isSameDay: false,
        allowedShippingMethods: ['standard', 'cold_chain'],
      },
    ],
  };

  // Cold-chain items keep 2 clear speed choices (express/standard) with a refrigerated packaging notice
  const coldEval = computeAvailableDeliverySlots([{ product: milk, quantity: 1 }], 'cold_chain', rules, 14);
  assert.equal(coldEval.hasColdChainItems, true);
  assert.equal(coldEval.recommendedShippingMethod, 'express');
  assert.deepEqual(
    coldEval.methods.map((m) => m.id),
    ['express', 'standard']
  );
  assert.ok(coldEval.ruleNotice.includes('کالای یخچالی'));
  // Legacy 'cold_chain' maps safely to 'standard' (matching standard slots)
  assert.equal(coldEval.slots.find((s) => s.id === 'today-eve')?.available, true);
  assert.equal(coldEval.slots.find((s) => s.id === 'tomorrow-am')?.available, true);
  assert.equal(coldEval.slots.find((s) => s.id === 'express-2h')?.available, false);

  const coldExpressEval = computeAvailableDeliverySlots([{ product: milk, quantity: 1 }], 'express', rules, 14);
  assert.equal(coldExpressEval.slots.find((s) => s.id === 'express-2h')?.available, true);

  // Scheduled-only item locks express shipping method
  const cleaner: AppProduct = {
    ...rice,
    id: 300,
    name: 'مایع ظرفشویی ۵ لیتری',
    categoryId: 'cleaning',
    categoryName: 'شوینده',
  };
  const schedEval = computeAvailableDeliverySlots([{ product: cleaner, quantity: 1 }], 'standard', rules, 14);
  assert.equal(schedEval.hasScheduledOnlyItems, true);
  assert.equal(schedEval.recommendedShippingMethod, 'standard');
  assert.equal(schedEval.methods.find((m) => m.id === 'express')?.available, false);
  assert.equal(schedEval.slots.find((s) => s.id === 'express-2h')?.available, false);
  assert.equal(schedEval.slots.find((s) => s.id === 'today-eve')?.available, true);

  // Past cutoff hour locks all same-day slots
  const lateEval = computeAvailableDeliverySlots([{ product: rice, quantity: 1 }], 'standard', rules, 21);
  assert.equal(lateEval.slots.find((s) => s.id === 'today-eve')?.available, false);
  assert.equal(lateEval.slots.find((s) => s.id === 'tomorrow-am')?.available, true);
});

test('extractOtpDigits parses WebOTP SMS strings with Persian/Arabic numerals cleanly', () => {
  assert.equal(extractOtpDigits('کد تایید شما: ۴۸۲۹۱۰\n@zebilo.ir #482910'), '482910');
  assert.equal(extractOtpDigits('کد ورود زبیلو: ٤٨٢٩١٠'), '482910');
  assert.equal(extractOtpDigits('123456'), '123456');
  assert.equal(extractOtpDigits('متن بدون کد'), '');
});

test('sanitizeAvatarValue accepts presets, HTTPS URLs, and safe raster data URIs while blocking unsafe strings', () => {
  assert.ok(AVATAR_PRESET_IDS.includes('preset:basket'));
  assert.equal(sanitizeAvatarValue('preset:basket'), 'preset:basket');
  assert.equal(sanitizeAvatarValue('https://zebilo.ir/avatar.jpg'), 'https://zebilo.ir/avatar.jpg');
  assert.equal(
    sanitizeAvatarValue('data:image/jpeg;base64,abc123=='),
    'data:image/jpeg;base64,abc123=='
  );
  assert.equal(sanitizeAvatarValue('javascript:alert(1)'), '');
  assert.equal(sanitizeAvatarValue('data:image/svg+xml;base64,PHN2Zz4='), '');
});

test('isValidCoordinatePair, buildCourierMapUrl, and order mapping handle delivery map coordinates safely', () => {
  assert.equal(isValidCoordinatePair(35.6892, 51.389), true);
  assert.equal(isValidCoordinatePair(0, 0), false);
  assert.equal(isValidCoordinatePair(95, 51.389), false);
  assert.equal(isValidCoordinatePair(35.6892, 185), false);
  assert.equal(isValidCoordinatePair(undefined, 51.389), false);

  const mapUrl = buildCourierMapUrl(35.68921234, 51.38901234);
  assert.equal(mapUrl, 'https://maps.google.com/?q=35.689212,51.389012');

  const payload = buildWooOrderPayload({
    customerName: 'مریم اکبری',
    customerPhone: '09123456789',
    address: {
      id: 'map-1',
      label: 'منزل',
      addressLine: 'تهران، خیابان ولیعصر',
      city: 'تهران',
      lat: 35.6892,
      lng: 51.389,
    },
    deliverySlot: {
      id: 'today-eve',
      dayLabel: 'امروز',
      timeLabel: '۱۸:۰۰ - ۲۰:۰۰',
    },
    paymentMethod: 'online',
    items: [{ product: milk, quantity: 1 }],
    shippingFee: 0,
    discountAmount: 0,
  });

  const latMeta = payload.meta_data.find((m) => m.key === '_zabilo_delivery_lat');
  const lngMeta = payload.meta_data.find((m) => m.key === '_zabilo_delivery_lng');
  const urlMeta = payload.meta_data.find((m) => m.key === '_zabilo_map_url');
  assert.equal(latMeta?.value, '35.689200');
  assert.equal(lngMeta?.value, '51.389000');
  assert.equal(urlMeta?.value, 'https://maps.google.com/?q=35.689200,51.389000');

  const mappedOrder = mapWooOrderToAppOrder({
    id: 4001,
    status: 'processing',
    total: '24000',
    meta_data: payload.meta_data,
    line_items: [{ product_id: 501, name: 'شیر تازه میهن', quantity: 1, total: '24000' }],
  });
  assert.equal(mappedOrder.deliveryLat, 35.6892);
  assert.equal(mappedOrder.deliveryLng, 51.389);
  assert.equal(mappedOrder.deliveryMapUrl, 'https://maps.google.com/?q=35.689200,51.389000');
});

test('WP plugin v2.2.0 supports X-Zabilo-Token, atomic wallet tables, SQL locks, Aqayepardakht payment gateway, Jalali slots & capacity, delivery codes, and courier module', () => {
  const phpPluginSource = readZabiloBridgePluginPhp();
  assert.ok(phpPluginSource.includes('Version: 2.2.9'));
  assert.match(phpPluginSource, /'app_latest_version'\s*=>\s*'2\.9\.7'/);
  assert.ok(phpPluginSource.includes('aqayepardakht_enabled'));
  assert.ok(phpPluginSource.includes('aqayepardakht_pin'));
  assert.ok(phpPluginSource.includes('aqayepardakht_sandbox'));
  assert.ok(phpPluginSource.includes('zabilo_ap_start'));
  assert.ok(phpPluginSource.includes('zabilo_ap_callback'));
  assert.ok(phpPluginSource.includes('https://panel.aqayepardakht.ir/api/v2/create'));
  assert.ok(phpPluginSource.includes('https://panel.aqayepardakht.ir/api/v2/verify'));
  assert.ok(phpPluginSource.includes("'/payment/aqayepardakht/status'"));
  assert.ok(phpPluginSource.includes("'/payment/aqayepardakht/retry'"));
  assert.ok(phpPluginSource.includes("'/orders/(?P<id>\\d+)/cancel-pending'"));
  assert.ok(phpPluginSource.includes('get_attributes()'));
  assert.ok(phpPluginSource.includes('wc_attribute_label'));
  assert.ok(phpPluginSource.includes('wc_get_product_terms'));
  assert.ok(phpPluginSource.includes("'weight_unit'"));
  assert.ok(phpPluginSource.includes('zabilo_wallets'));
  assert.ok(phpPluginSource.includes('zabilo_wallet_transactions'));
  assert.ok(phpPluginSource.includes('GET_LOCK'));
  assert.ok(phpPluginSource.includes('RELEASE_LOCK'));
  assert.ok(phpPluginSource.includes('START TRANSACTION'));
  assert.ok(phpPluginSource.includes('WHERE user_id = %d AND balance >= %d'));
  assert.ok(phpPluginSource.includes('rows_affected'));
  assert.ok(phpPluginSource.includes("zabilo_acquire_wallet_lock"));
  assert.ok(phpPluginSource.includes("zabilo_ord_"));
  assert.ok(phpPluginSource.includes("idempotencyKey"));
  assert.ok(phpPluginSource.includes('X-Zabilo-Token'));
  assert.ok(phpPluginSource.includes('zabilo_rest_require_customer_token'));
  assert.ok(phpPluginSource.includes("'zabilo_invalid_token'"));
  assert.ok(phpPluginSource.includes('zabilo_get_customer_addresses'));
  assert.ok(phpPluginSource.includes("'/addresses'"));
  assert.ok(phpPluginSource.includes("'/app-version'"));
  assert.ok(phpPluginSource.includes('zabilo_build_app_update_payload'));
  assert.ok(phpPluginSource.includes('app_latest_version'));
  assert.ok(phpPluginSource.includes('app_myket_url'));
  assert.ok(phpPluginSource.includes('zabilo_sanitize_myket_store_url'));
  assert.ok(phpPluginSource.includes("'/faqs'"));
  assert.ok(phpPluginSource.includes("'/tickets'"));
  assert.ok(phpPluginSource.includes("'/wallet'"));
  assert.ok(phpPluginSource.includes("'/referrals'"));
  assert.ok(phpPluginSource.includes("'customer_id'"));
  assert.ok(phpPluginSource.includes("'billing_phone'"));
  assert.ok(phpPluginSource.includes('zabilo-product-requests'));
  assert.ok(phpPluginSource.includes('zabilo_manage_requests'));
  assert.ok(phpPluginSource.includes('zabilo-faqs'));
  assert.ok(phpPluginSource.includes('zabilo-support-tickets'));
  assert.ok(phpPluginSource.includes('zabilo-wallet-referrals'));
  assert.ok(phpPluginSource.includes('zabilo_maybe_reward_referral_on_first_order'));
  assert.ok(phpPluginSource.includes('signup_gift_amount'));
  assert.ok(phpPluginSource.includes('_zabilo_signup_gift_granted'));
  assert.ok(phpPluginSource.includes('WC_Order_Item_Fee'));
  assert.ok(phpPluginSource.includes('_zabilo_wallet_used'));
  assert.ok(phpPluginSource.includes('useWallet'));
  assert.ok(phpPluginSource.includes('targetProductId'));
  assert.ok(phpPluginSource.includes('targetUrl'));
});

test('resolveBannerAction handles product, category, safe URLs, and rejects unsafe URLs', () => {
  const prodBanner: AppPromoBanner = {
    id: 'b-prod',
    title: 'تخفیف شیر',
    highlight: '۲۰٪',
    subtitle: 'ویژه امروز',
    linkType: 'product',
    targetProductId: 501,
    targetCategoryId: 'dairy',
  };
  assert.deepEqual(resolveBannerAction(prodBanner), { kind: 'product', productId: 501 });

  const catBanner: AppPromoBanner = {
    id: 'b-cat',
    title: 'لبنیات',
    highlight: 'تازه',
    subtitle: 'همه اقلام',
    linkType: 'category',
    targetCategoryId: 'dairy',
  };
  assert.deepEqual(resolveBannerAction(catBanner), { kind: 'category', categoryId: 'dairy' });

  const urlBanner: AppPromoBanner = {
    id: 'b-url',
    title: 'جشنواره',
    highlight: 'ویژه',
    subtitle: 'بازدید',
    linkType: 'url',
    targetUrl: 'https://zebilo.ir/sale',
  };
  assert.deepEqual(resolveBannerAction(urlBanner), { kind: 'url', url: 'https://zebilo.ir/sale' });

  const unsafeBanner: AppPromoBanner = {
    id: 'b-xss',
    title: 'بدافزار',
    highlight: 'تست',
    subtitle: 'تست',
    linkType: 'url',
    targetUrl: 'javascript:alert(1)',
  };
  assert.deepEqual(resolveBannerAction(unsafeBanner), { kind: 'search' });
});

test('buildInviteMessage, validateReferralPhone, and canPayWithWallet enforce safe referral and wallet rules', () => {
  const templated = buildInviteMessage('سلام! نصب کن: {link}', 'https://zebilo.ir/app');
  assert.equal(templated, 'سلام! نصب کن: https://zebilo.ir/app');

  const noPlaceholder = buildInviteMessage('دعوت‌نامه زبیلو', 'https://zebilo.ir/dl');
  assert.equal(noPlaceholder, 'دعوت‌نامه زبیلو\nhttps://zebilo.ir/dl');

  const unsafeLink = buildInviteMessage('دعوت: {link}', 'javascript:alert(1)');
  assert.equal(unsafeLink, 'دعوت: https://zebilo.ir');

  const validRef = validateReferralPhone('9123456789', '09351112233');
  assert.deepEqual(validRef, { ok: true, phone: '09123456789' });

  const selfRef = validateReferralPhone('09351112233', '9351112233');
  assert.equal(selfRef.ok, false);

  const badRef = validateReferralPhone('12345', '09351112233');
  assert.equal(badRef.ok, false);

  assert.equal(canPayWithWallet(0, 50000), false);
  assert.equal(canPayWithWallet(49000, 50000), false);
  assert.equal(canPayWithWallet(50000, 50000), true);
  assert.equal(canPayWithWallet(120000, 50000), true);

  assert.deepEqual(computeWalletSplit(25000, 170000, false), {
    walletUsed: 0,
    remainingPayable: 170000,
    coveredByWalletFull: false,
  });
  assert.deepEqual(computeWalletSplit(0, 170000, true), {
    walletUsed: 0,
    remainingPayable: 170000,
    coveredByWalletFull: false,
  });
  assert.deepEqual(computeWalletSplit(25000, 170000, true), {
    walletUsed: 25000,
    remainingPayable: 145000,
    coveredByWalletFull: false,
  });
  assert.deepEqual(computeWalletSplit(170000, 170000, true), {
    walletUsed: 170000,
    remainingPayable: 0,
    coveredByWalletFull: true,
  });
  assert.deepEqual(computeWalletSplit(250000, 170000, true), {
    walletUsed: 170000,
    remainingPayable: 0,
    coveredByWalletFull: true,
  });

  const partialWalletOrder = mapWooOrderToAppOrder({
    id: 5002,
    status: 'processing',
    total: '145000',
    shipping_total: '0',
    discount_total: '0',
    payment_method: 'cod',
    payment_method_title: 'پرداخت تاریخی ثبت‌شده (مابقی پس از کسر کیف پول)',
    meta_data: [
      { key: '_zabilo_payment_channel', value: 'cod' },
      { key: '_zabilo_wallet_used', value: '25000' },
    ],
    line_items: [{ product_id: 1002, name: 'برنج ایرانی طارم', quantity: 1, total: '170000' }],
  });
  assert.equal(partialWalletOrder.walletUsed, 25000);
  assert.equal(partialWalletOrder.totalAmount, 145000);
  assert.equal(partialWalletOrder.subtotal, 170000);
  assert.equal(partialWalletOrder.paymentMethod, 'online');
});

test('Android native configuration embeds synchronous SharedPreferences auth storage, speech search, and share bridges', () => {
  const androidScript = fs.readFileSync(
    path.resolve(process.cwd(), 'scripts/configure-android.mjs'),
    'utf-8'
  );
  assert.ok(androidScript.includes('ZabiloNativeStorage'));
  assert.ok(androidScript.includes('saveAuthSession'));
  assert.ok(androidScript.includes('loadAuthSession'));
  assert.ok(androidScript.includes('.commit()'));
  assert.ok(androidScript.includes('startVoiceSearch'));
  assert.ok(androidScript.includes('RecognizerIntent.ACTION_RECOGNIZE_SPEECH'));
  assert.ok(androidScript.includes('shareText'));
  assert.ok(androidScript.includes('JSONObject.quote'));
  assert.ok(androidScript.includes('ic_launcher_foreground.png'));
  assert.ok(androidScript.includes('ic_launcher_background.xml'));
  assert.ok(androidScript.includes('mipmap-anydpi-v26'));
  assert.ok(androidScript.includes('POST_NOTIFICATIONS'));
  assert.ok(androidScript.includes('ZABILO_OPEN_CONTENT'));
  assert.ok(androidScript.includes('zabilo_general_notifications'));
  assert.ok(androidScript.includes('ZabiloNativePush'));
  assert.ok(androidScript.includes('consumePendingPushLaunch'));
  assert.ok(androidScript.includes('hasFirebaseConfigured'));
  assert.equal(androidScript.includes('downloadAndInstallApk'), false);
  assert.equal(androidScript.includes('FileProvider.getUriForFile'), false);
  assert.equal(androidScript.includes('zabilo-update-progress'), false);
  assert.equal(androidScript.includes('<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES"'), false);
  assert.ok(androidScript.includes('ir.mservices.market'));
  assert.ok(androidScript.includes('myket://details?id='));
  assert.ok(androidScript.includes('ZabiloNativeUpdate'));
  assert.ok(androidScript.includes('openMyketStore'));
  assert.ok(androidScript.includes('OnBackPressedCallback'));
  assert.ok(androidScript.includes('__zabiloHandleSystemBack'));
  assert.ok(androidScript.includes('ZABILO_KEYSTORE_PATH'));
  assert.ok(androidScript.includes('debuggable false'));
  assert.ok(androidScript.includes('proguard-rules.pro'));
  assert.ok(androidScript.includes('android:scheme="zebilo"'));
  assert.ok(androidScript.includes('android:host="payment-result"'));
  assert.ok(androidScript.includes('capturePaymentReturnIntent'));
  assert.ok(androidScript.includes('consumePendingPaymentReturn'));
  assert.ok(androidScript.includes('zabilo-payment-return'));
  assert.ok(androidScript.includes('#189708'));
  assert.ok(androidScript.includes('zabilo_launch_bg'));
  assert.ok(androidScript.includes('zabilo_transparent_icon'));
  assert.ok(androidScript.includes('windowSplashScreenBackground'));

  const workflowSource = fs.readFileSync(
    path.resolve(process.cwd(), '.github/workflows/build-android-apk.yml'),
    'utf-8'
  );
  assert.ok(workflowSource.includes('assembleRelease'));
  assert.ok(workflowSource.includes('app-release.apk'));
  assert.equal(workflowSource.includes('assembleDebug'), false);

  for (const rel of [
    'public/pwa-192x192.png',
    'public/pwa-512x512.png',
    'public/pwa-maskable-512x512.png',
    'public/apple-touch-icon.png',
    'public/favicon.png',
    'scripts/android-icons/xxxhdpi-launcher.png',
    'scripts/android-icons/xxxhdpi-round.png',
    'scripts/android-icons/xxxhdpi-foreground.png',
  ]) {
    const buf = fs.readFileSync(path.resolve(process.cwd(), rel));
    assert.ok(buf.length > 1000, `Expected non-empty icon asset: ${rel}`);
  }
});

test('extractPushNotificationPayload, resolvePushDestination, and mergePushNotifications handle WP push schemas safely', async () => {
  const {
    extractPushNotificationPayload,
    resolvePushDestination,
    mergePushNotifications,
  } = await import('./storeLogic');

  const extracted = extractPushNotificationPayload({
    title: 'وضعیت سفارش تغییر کرد',
    body: 'سفارش شما ارسال شد.',
    data: {
      type: 'order',
      target_id: '5512',
      notification_id: '89',
      image: 'https://zebilo.ir/banner.jpg',
    },
  });
  assert.deepEqual(extracted, {
    notification_id: '89',
    title: 'وضعیت سفارش تغییر کرد',
    body: 'سفارش شما ارسال شد.',
    type: 'order',
    target_id: '5512',
    image: 'https://zebilo.ir/banner.jpg',
  });

  assert.deepEqual(
    resolvePushDestination({ type: 'product', target_id: '420' }),
    { kind: 'product', productId: 420 }
  );
  assert.deepEqual(
    resolvePushDestination({ type: 'product', url: 'https://zebilo.ir/?p=712' }),
    { kind: 'product', productId: 712 }
  );
  assert.deepEqual(
    resolvePushDestination({ type: 'category', target_id: 'dairy' }),
    { kind: 'category', categoryId: 'dairy' }
  );
  assert.deepEqual(
    resolvePushDestination({ type: 'order', target_id: '9001' }),
    { kind: 'order', orderId: '9001' }
  );
  assert.deepEqual(
    resolvePushDestination({ type: 'wallet' }),
    { kind: 'wallet' }
  );
  assert.deepEqual(
    resolvePushDestination({ type: 'url', url: 'https://zebilo.ir/promo' }),
    { kind: 'url', url: 'https://zebilo.ir/promo' }
  );
  assert.deepEqual(
    resolvePushDestination({ type: 'url', url: 'javascript:alert(1)' }),
    { kind: 'home' }
  );

  const merged = mergePushNotifications(
    [
      { id: 10, title: 'جدید', body: 'متن ۱', data: { type: 'general' }, created_at: '2026-12-06' },
      { id: 12, title: 'تخفیف', body: 'متن ۲', data: { type: 'wallet' }, created_at: '2026-12-07' },
    ],
    [
      { id: 10, title: 'قدیمی', body: 'متن', data: {}, created_at: '2026-12-05', read: true },
    ],
    [12]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 12);
  assert.equal(merged[0].read, true);
  assert.equal(merged[1].id, 10);
  assert.equal(merged[1].read, true);
});

test('compareSemVer, sanitizeSafeUpdateUrl, and evaluateAppUpdate handle optional, required, and unsafe update configs', async () => {
  const {
    APP_VERSION,
    compareSemVer,
    sanitizeSafeUpdateUrl,
    evaluateAppUpdate,
  } = await import('./storeLogic');

  assert.equal(APP_VERSION, '2.9.8');
  assert.equal(compareSemVer('2.9.8', '2.9.8'), 0);
  assert.equal(compareSemVer('v۳.۰.۰', '2.9.8'), 1);
  assert.equal(compareSemVer('1.9.9', '2.0'), -1);

  assert.equal(
    sanitizeSafeUpdateUrl('https://zebilo.ir/downloads/zebilo-2.2.0.apk'),
    'https://zebilo.ir/downloads/zebilo-2.2.0.apk'
  );
  assert.equal(sanitizeSafeUpdateUrl('http://zebilo.ir/app.apk'), undefined);
  assert.equal(sanitizeSafeUpdateUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeSafeUpdateUrl(''), undefined);

  const upToDate = evaluateAppUpdate('2.0.0', {
    latestVersion: '2.0.0',
    minSupportedVersion: '1.0.0',
    forceUpdate: false,
  });
  assert.equal(upToDate.status, 'up_to_date');
  assert.equal(upToDate.hasUpdate, false);
  assert.equal(upToDate.forceUpdate, false);

  const optionalUpdate = evaluateAppUpdate('2.0.0', {
    latestVersion: '2.1.0',
    minSupportedVersion: '1.5.0',
    forceUpdate: false,
    releaseNotes: 'اضافه شدن کد تخفیف جدید',
    apkUrl: 'https://zebilo.ir/app-2.1.0.apk',
  });
  assert.equal(optionalUpdate.status, 'optional');
  assert.equal(optionalUpdate.hasUpdate, true);
  assert.equal(optionalUpdate.forceUpdate, false);
  assert.equal(optionalUpdate.latestVersion, '2.1.0');
  assert.equal(optionalUpdate.apkUrl, 'https://zebilo.ir/app-2.1.0.apk');

  const forcedByMin = evaluateAppUpdate('1.4.2', {
    latestVersion: '2.1.0',
    minSupportedVersion: '1.5.0',
    forceUpdate: false,
    apkUrl: 'http://insecure.example/app.apk',
  });
  assert.equal(forcedByMin.status, 'required');
  assert.equal(forcedByMin.forceUpdate, true);
  assert.equal(forcedByMin.apkUrl, undefined);

  const swReadyOnly = evaluateAppUpdate(
    '2.0.0',
    { latestVersion: '2.0.0', minSupportedVersion: '1.0.0', forceUpdate: false },
    { swUpdateAvailable: true }
  );
  assert.equal(swReadyOnly.status, 'optional');
  assert.equal(swReadyOnly.hasUpdate, true);
});

test('Navigation stack, swipe-back thresholds, duplicate launch logo removal, and profile label behave cleanly', () => {
  let stack = pushNavigationStack(['home'], 'categories');
  stack = pushNavigationStack(stack, 'search');
  stack = pushNavigationStack(stack, 'search');
  stack = pushNavigationStack(stack, 'product-detail');
  assert.deepEqual(stack, ['home', 'categories', 'search', 'product-detail']);

  const step1 = popNavigationStack(stack);
  assert.equal(step1.atRoot, false);
  assert.equal(step1.nextRoute, 'search');
  assert.deepEqual(step1.nextStack, ['home', 'categories', 'search']);

  const step2 = popNavigationStack(['home']);
  assert.equal(step2.atRoot, true);
  assert.equal(step2.nextRoute, 'home');

  assert.equal(
    shouldTriggerHorizontalSwipeBack({ deltaX: 90, deltaY: 12, elapsedMs: 220 }),
    true
  );
  assert.equal(
    shouldTriggerHorizontalSwipeBack({ deltaX: -95, deltaY: 10, elapsedMs: 250 }),
    true
  );
  assert.equal(
    shouldTriggerHorizontalSwipeBack({ deltaX: 40, deltaY: 8, elapsedMs: 200 }),
    false
  );
  assert.equal(
    shouldTriggerHorizontalSwipeBack({ deltaX: 90, deltaY: 85, elapsedMs: 200 }),
    false
  );

  const authSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/OnboardingAuthScreen.tsx'),
    'utf-8'
  );
  assert.equal(authSrc.includes('ZabiloLogo'), false);
  assert.equal(authSrc.includes("'splash'"), false);

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  assert.equal(appSrc.includes('ZabiloLogo'), false);
  assert.ok(appSrc.includes('ZabiloAnimatedSplash'));
  assert.ok(appSrc.includes('__zabiloHandleSystemBack'));

  const splashSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ZabiloAnimatedSplash.tsx'),
    'utf-8'
  );
  assert.ok(splashSrc.includes('zabilo-splash-basket'));
  assert.ok(splashSrc.includes('zabilo-splash-smile'));
  assert.ok(splashSrc.includes('prefers-reduced-motion'));

  const profileSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfileView.tsx'),
    'utf-8'
  );
  assert.ok(profileSrc.includes("'اعلان‌ها و تنظیمات'"));
  assert.equal(profileSrc.includes('اعلان‌ها و تنظیمات پوش'), false);
});

test('mapWooProductToAppProduct and mapWooStoreProductToAppProduct preserve zero ratings/sales and extract dynamic WooCommerce attributes without fake fallbacks', () => {
  const emptyMetaProduct = mapWooProductToAppProduct({
    id: 401,
    name: 'زعفران قائنات',
    regular_price: '210000',
    average_rating: '0',
    rating_count: 0,
    total_sales: 0,
    stock_status: 'instock',
    categories: [{ id: 8, name: 'ادویه', slug: 'spices' }],
  });

  assert.equal(emptyMetaProduct.rating, 0);
  assert.equal(emptyMetaProduct.reviewCount, 0);
  assert.equal(emptyMetaProduct.salesCount, 0);
  assert.equal(emptyMetaProduct.stockQuantity, 0);
  assert.equal(emptyMetaProduct.subtitle, '');
  assert.equal(emptyMetaProduct.description, '');
  assert.equal(emptyMetaProduct.specs.brand, '');
  assert.equal(emptyMetaProduct.specs.origin, '');
  assert.deepEqual(emptyMetaProduct.attributeSpecs, []);
  assert.deepEqual(getProductDisplaySpecs(emptyMetaProduct), []);

  const dynamicProduct = mapWooProductToAppProduct({
    id: 402,
    name: 'ماست یونانی کاله',
    sku: 'KALEH-YOG-900',
    regular_price: '68000',
    average_rating: '4.35',
    rating_count: 7,
    total_sales: 19,
    stock_quantity: 12,
    weight: '0.9',
    weight_unit: 'kg',
    short_description: '<p>ماست پرچرب و تازه</p>',
    attributes: [
      { name: 'برند', options: ['کاله'], visible: true },
      { name: 'نوع بسته‌بندی', options: ['ظرف سطلی'], visible: true },
      { name: 'شرایط نگهداری', options: ['یخچالی ۲ تا ۴ درجه'], visible: true },
      { name: 'ویژگی مخفی داخلی', options: ['کد انبار'], visible: false },
    ],
  });

  assert.equal(dynamicProduct.rating, 4.4);
  assert.equal(dynamicProduct.reviewCount, 7);
  assert.equal(dynamicProduct.salesCount, 19);
  assert.equal(dynamicProduct.stockQuantity, 12);
  assert.equal(dynamicProduct.sku, 'KALEH-YOG-900');
  assert.equal(dynamicProduct.subtitle, '0.9 کیلوگرم');
  assert.equal(dynamicProduct.description, 'ماست پرچرب و تازه');
  assert.deepEqual(getProductDisplaySpecs(dynamicProduct), [
    { name: 'برند', value: 'کاله' },
    { name: 'نوع بسته‌بندی', value: 'ظرف سطلی' },
    { name: 'شرایط نگهداری', value: 'یخچالی ۲ تا ۴ درجه' },
    { name: 'وزن', value: '0.9 کیلوگرم' },
  ]);

  const storeFallbackProd = mapWooStoreProductToAppProduct({
    id: 403,
    name: 'چای سبز کیسه‌ای',
    average_rating: '0',
    review_count: 0,
    prices: { price: '55000', regular_price: '55000', currency_minor_unit: 0 },
    attributes: [
      { name: 'تعداد تی‌بگ', terms: [{ name: '۲۰ عددی' }] },
      { name: 'طعم', terms: [{ name: 'لیمو' }, { name: 'نعناع' }] },
    ],
  });
  assert.equal(storeFallbackProd.rating, 0);
  assert.equal(storeFallbackProd.reviewCount, 0);
  assert.equal(storeFallbackProd.salesCount, 0);
  assert.equal(storeFallbackProd.subtitle, '۲۰ عددی');
  assert.deepEqual(getProductDisplaySpecs(storeFallbackProd), [
    { name: 'تعداد تی‌بگ', value: '۲۰ عددی' },
    { name: 'طعم', value: 'لیمو، نعناع' },
  ]);

  // Cold-chain detection also reads dynamic attributeSpecs
  const evalColdAttr = computeAvailableDeliverySlots(
    [{ product: dynamicProduct, quantity: 1 }],
    'express',
    {
      freeShippingThreshold: 500000,
      standardDeliveryFee: 29000,
      expressDeliveryFee: 15000,
      expressEnabled: true,
      coldChainCategories: [],
      scheduledOnlyCategories: [],
      sameDayCutoffHour: 20,
      slots: [],
    },
    12
  );
  assert.equal(evalColdAttr.hasColdChainItems, true);
});

test('mapWooStatusToAppStatus distinguishes on_hold from shipping and mapWooOrderToAppOrder extracts Aqayepardakht, Jalali, and delivery code metadata safely', () => {
  assert.equal(mapWooStatusToAppStatus('pending'), 'pending');
  assert.equal(mapWooStatusToAppStatus('on-hold'), 'on_hold');
  assert.equal(mapWooStatusToAppStatus('processing'), 'processing');
  assert.equal(mapWooStatusToAppStatus('out-for-delivery'), 'shipping');
  assert.equal(mapWooStatusToAppStatus('completed'), 'completed');
  assert.equal(mapWooStatusToAppStatus('cancelled'), 'cancelled');

  const pendingGatewayOrder = mapWooOrderToAppOrder({
    id: 8821,
    number: 'ZB-8821',
    status: 'out-for-delivery',
    total: '125000',
    shipping_total: '0',
    discount_total: '0',
    payment_method: 'aqayepardakht',
    payment_method_title: 'درگاه پرداخت آنلاین آقای پرداخت',
    meta_data: [
      { key: '_zabilo_payment_channel', value: 'online' },
      { key: '_zabilo_gateway_provider', value: 'aqayepardakht' },
      { key: '_zabilo_ap_transid', value: 'AP-TRANS-998877' },
      { key: '_zabilo_ap_tracking_number', value: 'TRK-554433' },
      { key: '_zabilo_ap_cardnumber', value: '6037-99**-****-1234' },
      { key: '_zabilo_ap_bank', value: 'بانک ملی' },
      { key: '_zabilo_payment_url', value: 'https://zebilo.ir/?zabilo_ap_start=1&oid=8821' },
      { key: '_zabilo_slot_id', value: 'today-eve' },
      { key: '_zabilo_delivery_date', value: '2026-12-13' },
      { key: '_zabilo_delivery_date_jalali', value: '1405/09/22' },
      { key: '_zabilo_delivery_date_jalali_label', value: '۲۲ آذر ۱۴۰۵' },
      { key: '_zabilo_delivery_code', value: '4829' },
    ],
    line_items: [{ product_id: 501, name: 'شیر تازه میهن', quantity: 2, total: '125000' }],
  });

  assert.equal(pendingGatewayOrder.status, 'shipping');
  assert.equal(pendingGatewayOrder.gatewayProvider, 'aqayepardakht');
  assert.equal(pendingGatewayOrder.gatewayTransId, 'AP-TRANS-998877');
  assert.equal(pendingGatewayOrder.gatewayTrackingNumber, 'TRK-554433');
  assert.equal(pendingGatewayOrder.gatewayCardNumber, '6037-99**-****-1234');
  assert.equal(pendingGatewayOrder.gatewayBank, 'بانک ملی');
  assert.equal(pendingGatewayOrder.deliverySlotId, 'today-eve');
  assert.equal(pendingGatewayOrder.deliveryDate, '2026-12-13');
  assert.equal(pendingGatewayOrder.deliveryDateJalali, '1405/09/22');
  assert.equal(pendingGatewayOrder.deliveryDateLabel, '۲۲ آذر ۱۴۰۵');
  assert.equal(pendingGatewayOrder.deliveryCode, '4829');
  assert.equal(
    pendingGatewayOrder.paymentUrl,
    'https://zebilo.ir/?zabilo_ap_start=1&oid=8821'
  );

  const unsafeUrlOrder = mapWooOrderToAppOrder({
    id: 8822,
    status: 'pending',
    total: '50000',
    meta_data: [{ key: '_zabilo_payment_url', value: 'javascript:alert(1)' }],
    line_items: [],
  });
  assert.equal(unsafeUrlOrder.paymentUrl, undefined);
});

test('Jalali calendar conversion, per-slot startHour/capacity enforcement, and server-only delivery codes work accurately', () => {
  const nowruz = gregorianToJalali(2026, 3, 21);
  assert.deepEqual(nowruz, { year: 1405, month: 1, day: 1 });
  assert.equal(formatJalaliSlash(nowruz.year, nowruz.month, nowruz.day), '1405/01/01');
  assert.equal(formatJalaliDateLabel(nowruz.year, nowruz.month, nowruz.day), '۱ فروردین ۱۴۰۵');

  const dec13 = gregorianToJalali(2026, 12, 13);
  assert.deepEqual(dec13, { year: 1405, month: 9, day: 22 });
  assert.equal(formatJalaliDateLabel(dec13.year, dec13.month, dec13.day), '۲۲ آذر ۱۴۰۵');

  const tehran = getTehranClockParts(new Date('2026-12-13T10:00:00Z'), 0);
  assert.equal(tehran.ymd, '2026-12-13');
  assert.equal(tehran.jalaliYmd, '1405/09/22');
  assert.equal(tehran.hour, 13);
  assert.equal(tehran.minute, 30);

  const zabiloApiSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'),
    'utf-8'
  );
  assert.equal(zabiloApiSrc.includes('generateFourDigitDeliveryCode'), false);

  const rules: DeliveryRuleConfig = {
    freeShippingThreshold: 500000,
    standardDeliveryFee: 29000,
    expressDeliveryFee: 15000,
    expressEnabled: true,
    coldChainCategories: [],
    scheduledOnlyCategories: [],
    sameDayCutoffHour: 20,
    slots: [
      {
        id: 'today-eve',
        dayLabel: 'امروز',
        timeLabel: '۱۸:۰۰ - ۲۰:۰۰',
        startHour: 18,
        endHour: 20,
        maxOrders: 5,
        bookedOrders: 2,
        isExpress: false,
        isSameDay: true,
        allowedShippingMethods: ['standard'],
      },
      {
        id: 'today-full',
        dayLabel: 'امروز',
        timeLabel: '۲۰:۰۰ - ۲۲:۰۰',
        startHour: 20,
        endHour: 22,
        maxOrders: 3,
        bookedOrders: 3,
        isExpress: false,
        isSameDay: true,
        allowedShippingMethods: ['standard'],
      },
      {
        id: 'tomorrow-am',
        dayLabel: 'فردا',
        timeLabel: '۱۰:۰۰ - ۱۲:۰۰',
        startHour: 10,
        endHour: 12,
        maxOrders: 5,
        bookedOrders: 1,
        isExpress: false,
        isSameDay: false,
        allowedShippingMethods: ['standard'],
      },
    ],
  };

  // At 19:xx Tehran, today-eve (startHour 18) is already past even though cutoff is 20
  const at19Eval = computeAvailableDeliverySlots([{ product: rice, quantity: 1 }], 'standard', rules, 19);
  assert.equal(at19Eval.slots.find((s) => s.id === 'today-eve')?.available, false);
  assert.equal(at19Eval.slots.find((s) => s.id === 'today-eve')?.disabledReason, 'زمان شروع این بازه گذشته است');
  assert.equal(at19Eval.slots.find((s) => s.id === 'today-full')?.available, false);
  assert.equal(at19Eval.slots.find((s) => s.id === 'today-full')?.disabledReason, 'ظرفیت این بازه تکمیل شده است');

  const tomorrowSlot = at19Eval.slots.find((s) => s.id === 'tomorrow-am');
  assert.equal(tomorrowSlot?.available, true);
  assert.equal(tomorrowSlot?.remainingCapacity, 4);
  assert.match(tomorrowSlot?.deliveryDate || '', /^\d{4}-\d{2}-\d{2}$/);
  assert.match(tomorrowSlot?.deliveryDateJalali || '', /^\d{4}\/\d{2}\/\d{2}$/);
  assert.ok((tomorrowSlot?.deliveryDateLabel || '').length > 4);

  // Legacy cached cart item missing categoryId/categoryName & slot missing numeric startHour
  const legacyEval = computeAvailableDeliverySlots(
    [{ product: { ...rice, categoryId: undefined as unknown as string, categoryName: undefined as unknown as string }, quantity: 1 }],
    'standard',
    {
      ...rules,
      slots: [
        {
          id: 'legacy-today',
          dayLabel: 'امروز',
          timeLabel: '۱۴:۰۰ - ۱۶:۰۰',
          isExpress: false,
          isSameDay: true,
          allowedShippingMethods: ['standard'],
        },
      ],
    },
    15
  );
  assert.equal(legacyEval.slots[0]?.startHour, 14);
  assert.equal(legacyEval.slots[0]?.available, false);
  assert.equal(legacyEval.slots[0]?.disabledReason, 'زمان شروع این بازه گذشته است');
});

test('WP plugin scheduling, courier role/module, and customer-only delivery code privacy invariants hold', () => {
  const mainPhp = readZabiloBridgePluginPhp();
  const courierPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/courier.php'),
    'utf-8'
  );

  // Main plugin scheduling & Woo status invariants
  assert.ok(mainPhp.includes("includes/courier.php"));
  assert.ok(mainPhp.includes('wc-out-for-delivery'));
  assert.ok(mainPhp.includes('zabilo_gregorian_to_jalali'));
  assert.ok(mainPhp.includes('zabilo_tehran_today_info'));
  assert.ok(mainPhp.includes('zabilo_count_slot_orders'));
  assert.ok(mainPhp.includes('zabilo_ensure_order_delivery_code'));
  assert.ok(mainPhp.includes("zabilo_slot_"));
  assert.ok(mainPhp.includes("'startHour'"));
  assert.ok(mainPhp.includes("'endHour'"));
  assert.ok(mainPhp.includes("'maxOrders'"));
  assert.ok(mainPhp.includes('[startHour]'));
  assert.ok(mainPhp.includes('[endHour]'));
  assert.ok(mainPhp.includes('[maxOrders]'));
  assert.ok(mainPhp.includes('_zabilo_delivery_code'));
  assert.ok(mainPhp.includes('_zabilo_delivery_date_jalali'));

  // Courier module invariants
  assert.ok(courierPhp.includes("'zabilo_courier'"));
  assert.ok(courierPhp.includes('zabilo_courier_missions'));
  assert.ok(courierPhp.includes("zblc1."));
  assert.ok(courierPhp.includes("'/courier/login'"));
  assert.ok(courierPhp.includes("'/courier/orders'"));
  assert.ok(courierPhp.includes("'/courier/orders/(?P<id>\\d+)/depart'"));
  assert.ok(courierPhp.includes("'/courier/orders/(?P<id>\\d+)/deliver'"));
  assert.ok(courierPhp.includes('hash_equals'));
  assert.ok(courierPhp.includes('zabilo_assign_order_to_courier'));

  // Security check: courier mission formatter must NEVER leak _zabilo_delivery_code
  const formatterMatch = courierPhp.match(
    /function zabilo_format_mission_for_courier[\s\S]*?\n\}\n/
  );
  assert.ok(formatterMatch?.[0], 'Expected zabilo_format_mission_for_courier function');
  assert.equal(
    formatterMatch[0].includes("get_meta('_zabilo_delivery_code')"),
    false,
    'Courier mission formatter must never expose customer 4-digit delivery code'
  );
  assert.equal(formatterMatch[0].includes("'deliveryCode'"), false);
});

test('COD removal, courier status guards, delivered protection, status sync, abandoned pending cron, sole-courier auto-assign, and server location validation invariants hold', () => {
  const mainPhp = readZabiloBridgePluginPhp();
  const courierPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/courier.php'),
    'utf-8'
  );
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const checkoutSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CartCheckoutView.tsx'),
    'utf-8'
  );
  const profileSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfileView.tsx'),
    'utf-8'
  );
  const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf-8');
  const pkgJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8')
  ) as { version: string };

  // 1. Version bump & service worker cache bump
  assert.equal(pkgJson.version, '2.9.8');
  assert.ok(swSrc.includes('zabilo-pwa-v22'));

  // 2. COD completely removed from client UI and rejected on server/plugin
  assert.equal(checkoutSrc.includes('پرداخت درب منزل'), false);
  assert.equal(profileSrc.includes('پرداخت درب منزل'), false);
  assert.ok(serverSrc.includes("toLowerCase() === 'cod'"));
  assert.ok(serverSrc.includes('پرداخت درب منزل غیرفعال شده است'));
  assert.ok(mainPhp.includes("$payment_method === 'cod'"));
  assert.ok(mainPhp.includes('پرداخت درب منزل غیرفعال شده است'));

  // 3. Server-side mandatory coordinate validation & legacy untouched address exemption
  assert.ok(serverSrc.includes('isValidCoordinatePair(body.address.lat, body.address.lng)'));
  assert.ok(mainPhp.includes('zabilo_extract_valid_coords'));
  assert.ok(mainPhp.includes('zabilo_validate_addresses_have_coords'));
  assert.ok(mainPhp.includes('array $existing_addresses = array()'));
  assert.ok(mainPhp.includes('ثبت موقعیت دقیق روی نقشه الزامی است'));

  // 4. Courier depart & deliver restricted to processing / out-for-delivery
  assert.ok(courierPhp.includes("$wc_status !== 'processing'"));
  assert.ok(courierPhp.includes("in_array($wc_status, array('processing', 'out-for-delivery'), true)"));

  // 5. Delivered missions never resurrected on order re-save & explicit prev-courier unassign guard
  assert.ok(courierPhp.includes("'already_delivered'"));
  assert.ok(courierPhp.includes("zabilo_prev_courier_user_id"));
  assert.ok(mainPhp.includes('disabled="disabled"'));
  assert.ok(mainPhp.includes('name="zabilo_prev_courier_user_id"'));

  // 6. Manual WooCommerce order status change syncs courier mission
  assert.ok(courierPhp.includes('zabilo_sync_mission_on_order_status_change'));
  assert.ok(courierPhp.includes("add_action('woocommerce_order_status_changed'"));

  // 7. No fake delivery code generation in server.ts or zabiloApi.ts
  assert.equal(serverSrc.includes('generateFourDigitDeliveryCode'), false);

  // 8. Abandoned pending order auto-cancellation (last attempt ts + verify before cancel)
  assert.ok(mainPhp.includes('pending_expire_minutes'));
  assert.ok(mainPhp.includes('zabilo_five_minutes'));
  assert.ok(mainPhp.includes('zabilo_cron_expire_pending_orders'));
  assert.ok(mainPhp.includes('zabilo_cancel_unpaid_order_and_refund_wallet'));
  assert.ok(mainPhp.includes('zabilo_expire_abandoned_pending_orders'));
  assert.ok(mainPhp.includes('_zabilo_ap_last_attempt_ts'));
  assert.ok(mainPhp.includes("zabilo_aqayepardakht_verify_order($fresh, '', '1', array())"));
  assert.ok(mainPhp.includes('ap_verify_gateway_error'));
  assert.ok(serverSrc.includes('expireLocalAbandonedPendingOrders'));

  // 9. Optional auto-assign to sole active courier
  assert.ok(mainPhp.includes('auto_assign_single_courier'));
  assert.ok(courierPhp.includes('zabilo_get_active_courier_users'));
  assert.ok(courierPhp.includes('zabilo_maybe_auto_assign_sole_courier'));
  assert.ok(courierPhp.includes("add_action('woocommerce_order_status_processing'"));

  // 10. HomeView shows all categories above banner (no slice(0, 8) cap)
  const homeViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HomeView.tsx'),
    'utf-8'
  );
  assert.equal(homeViewSrc.includes('categories.slice(0, 8)'), false);
  assert.ok(mainPhp.includes("'number'     => 0"));
});

test('Out-of-stock products are blocked from cart additions and protected in ProductDetailView, SearchView, QuickBuyView, HomeView, FavoritesModal, CartCheckoutView, and WP plugin', async () => {
  const outOfStockMilk: AppProduct = { ...milk, id: 901, inStock: false, stockQuantity: 0 };
  const manageStockOffInStock: AppProduct = { ...milk, id: 902, inStock: true, stockQuantity: 0 };

  // Cannot add or set quantity > 0 for out-of-stock item
  assert.deepEqual(applyCartQuantityDelta([], outOfStockMilk, 1), []);
  assert.deepEqual(applyCartQuantitySet([], outOfStockMilk, 2), []);

  // In-stock item with stockQuantity 0 (manage_stock=false in Woo) CAN still be added
  assert.equal(applyCartQuantityDelta([], manageStockOffInStock, 1).length, 1);

  // Existing out-of-stock item in cart cannot be incremented, but can be decremented or removed
  const existingCart = [{ product: outOfStockMilk, quantity: 2 }];
  assert.equal(applyCartQuantityDelta(existingCart, outOfStockMilk, 1)[0]?.quantity, 2);
  assert.equal(applyCartQuantitySet(existingCart, outOfStockMilk, 5)[0]?.quantity, 2);
  assert.equal(applyCartQuantityDelta(existingCart, outOfStockMilk, -1)[0]?.quantity, 1);
  assert.deepEqual(applyCartQuantitySet(existingCart, outOfStockMilk, 0), []);

  const { createStoreOrder } = await import('./zabiloApi');
  const orderAttempt = await createStoreOrder({
    customerName: 'علی رضایی',
    customerPhone: '09123456789',
    address: {
      id: 'addr-oos',
      label: 'خانه',
      addressLine: 'خیابان مطهری، پلاک ۵',
      city: 'تهران',
      lat: 35.6892,
      lng: 51.389,
    },
    deliverySlot: {
      id: 'tomorrow-am',
      dayLabel: 'فردا',
      timeLabel: '۱۰:۰۰ - ۱۲:۰۰',
    },
    paymentMethod: 'online',
    items: [{ product: outOfStockMilk, quantity: 1 }],
  });
  assert.equal(orderAttempt.ok, false);
  assert.ok(orderAttempt.message?.includes('ناموجود'));

  for (const rel of [
    'src/components/ProductDetailView.tsx',
    'src/components/SearchView.tsx',
    'src/components/QuickBuyView.tsx',
    'src/components/HomeView.tsx',
    'src/components/FavoritesModal.tsx',
    'src/components/CartCheckoutView.tsx',
  ]) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
    assert.ok(
      src.includes('disabled={!product.inStock}'),
      `Expected disabled={!product.inStock} in ${rel}`
    );
    assert.ok(
      src.includes('text-rose-600') && src.includes('ناموجود'),
      `Expected red ناموجود label in ${rel}`
    );
  }

  const productDetailSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProductDetailView.tsx'),
    'utf-8'
  );
  assert.ok(productDetailSrc.includes('ناموجود در انبار'));
  assert.ok(productDetailSrc.includes("product.inStock ? formatToman(product.price) : 'ناموجود'"));
  assert.ok(productDetailSrc.includes('onOpenCategory'));
  assert.ok(productDetailSrc.includes('product.categoryName'));

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  assert.ok(appSrc.includes('onOpenCategory={handleOpenCategory}'));

  const mainPhp = readZabiloBridgePluginPhp();
  assert.ok(mainPhp.includes('!$product->is_in_stock()'));
});

test('Multi-category matching, percent-encoded Persian slugs, generic all-products skipping, catalog merge, and server/WP category endpoints work cleanly', () => {
  // 1. Percent-encoded Persian slug decoding
  assert.equal(safeDecodeSlug('%d8%b4%db%8c%d8%b1'), 'شیر');

  // 2. Generic "all-products" / "همه محصولات" is skipped when choosing primary category, while retaining all categories
  const storeProd = mapWooStoreProductToAppProduct({
    id: 1481,
    name: 'شیر کم چرب ۱ لیتری رامک',
    is_in_stock: false,
    prices: { price: '0', regular_price: '0', sale_price: '0', currency_minor_unit: 0 },
    categories: [
      { id: 91, name: 'همه محصولات', slug: 'all-products' },
      { id: 25, name: 'شیر', slug: '%d8%b4%db%8c%d8%b1' },
    ],
  });
  assert.equal(storeProd.categoryName, 'شیر');
  assert.equal(storeProd.categoryId, '%d8%b4%db%8c%d8%b1');
  assert.ok(storeProd.categoryIds?.includes('91'));
  assert.ok(storeProd.categoryIds?.includes('25'));
  assert.ok(storeProd.categoryIds?.includes('شیر'));
  assert.ok(storeProd.categoryNames?.includes('همه محصولات'));
  assert.ok(storeProd.categoryNames?.includes('شیر'));

  const wooProd = mapWooProductToAppProduct({
    id: 1435,
    name: 'شیر پرچرب ۳٪ کاله',
    regular_price: '45000',
    stock_status: 'instock',
    categories: [
      { id: 91, name: 'همه محصولات', slug: 'all-products' },
      { id: 25, name: 'شیر', slug: '%d8%b4%db%8c%d8%b1' },
      { id: 19, name: 'لبنیات', slug: 'dairy' },
    ],
  });
  assert.equal(wooProd.categoryName, 'شیر');

  // 3. productMatchesCategory matches by slug, decoded Persian slug, numeric wpCategoryId, secondary category, and name
  const milkCat = mapWooCategoryToAppCategory({
    id: 25,
    name: 'شیر',
    slug: '%d8%b4%db%8c%d8%b1',
    count: 9,
  });
  assert.equal(productMatchesCategory(storeProd, milkCat), true);
  assert.equal(productMatchesCategory(storeProd, 'شیر'), true);
  assert.equal(productMatchesCategory(storeProd, '%D8%B4%DB%8C%D8%B1'), true);
  assert.equal(productMatchesCategory(storeProd, '25'), true);
  assert.equal(productMatchesCategory(wooProd, { id: 'dairy', name: 'لبنیات' }), true);
  assert.equal(productMatchesCategory(wooProd, { id: 'snacks', name: 'تنقلات' }), false);

  // 4. mergeCatalogProducts preserves existing items, updates overlaps, and appends unseen products without duplicates
  const updatedFirst: AppProduct = { ...milk, price: 29000 };
  const merged = mergeCatalogProducts([milk, rice], [updatedFirst, storeProd, storeProd]);
  assert.equal(merged.length, 3);
  assert.equal(merged[0]?.price, 29000);
  assert.equal(merged[2]?.id, 1481);

  // 5. Server, client API, SearchView, HomeView, and WP plugin invariants
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  const searchViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SearchView.tsx'),
    'utf-8'
  );
  const homeViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HomeView.tsx'),
    'utf-8'
  );
  const mainPhp = readZabiloBridgePluginPhp();

  assert.ok(serverSrc.includes("app.get('/api/store/products'"));
  assert.ok(apiSrc.includes('export async function fetchStoreProductsByFilter'));
  assert.ok(searchViewSrc.includes('productMatchesCategory'));
  assert.ok(homeViewSrc.includes('onSelectCategory(cat.id)'));
  assert.ok(mainPhp.includes('* Version: 2.2.9'));
  assert.ok(mainPhp.includes("'filteredByCategory'"));
  assert.ok(mainPhp.includes("'filteredBySearch'"));
  assert.ok(mainPhp.includes('min(1000, $per_page_param) : -1'));
});

test('Product reviews helpers validate, map, summarize, merge, and wire cleanly across ProductDetailView, server, and WP plugin', async () => {
  const {
    mapWooStoreReviewToProductReview,
    computeProductReviewSummary,
    validateProductReviewInput,
    mergeProductReviews,
  } = await import('./storeLogic');

  // 1. Input validation rejects out-of-range ratings and short comments
  assert.equal(validateProductReviewInput({ rating: 0, comment: 'خیلی خوب' }).ok, false);
  assert.equal(validateProductReviewInput({ rating: 6, comment: 'خیلی خوب' }).ok, false);
  assert.equal(validateProductReviewInput({ rating: 5, comment: 'بد' }).ok, false);
  const validInput = validateProductReviewInput({
    rating: 4,
    comment: '  بسته‌بندی تمیز و   کیفیت عالی داشت  ',
  });
  assert.equal(validInput.ok, true);
  if (validInput.ok) {
    assert.equal(validInput.rating, 4);
    assert.equal(validInput.comment, 'بسته‌بندی تمیز و کیفیت عالی داشت');
  }

  // 2. WooCommerce Store review mapping strips HTML safely and formats Persian date
  const r1 = mapWooStoreReviewToProductReview(
    {
      id: 101,
      product_id: 1481,
      reviewer: '<b>سارا محمدی</b>',
      review: '<p>شیر کاملاً تازه بود</p>',
      rating: 5,
      verified: true,
      date_created_gmt: '2026-12-10T10:30:00',
    },
    1481
  );
  assert.equal(r1.reviewerName, 'سارا محمدی');
  assert.equal(r1.comment, 'شیر کاملاً تازه بود');
  assert.equal(r1.rating, 5);
  assert.equal(r1.verified, true);
  assert.ok(r1.createdAtLabel.length > 0);

  const r2 = mapWooStoreReviewToProductReview(
    {
      id: 102,
      product_id: 1481,
      reviewer: 'امیر',
      review: 'خوب بود ولی ارسال کمی دیر شد',
      rating: 3,
      verified: false,
      date_created_gmt: '2026-12-12T08:00:00',
    },
    1481
  );

  // 3. Merge deduplicates and orders newest first, summary calculates average & star breakdown
  const merged = mergeProductReviews([r1], [r1, r2]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.id, 102);
  const summary = computeProductReviewSummary(merged);
  assert.equal(summary.averageRating, 4);
  assert.equal(summary.reviewCount, 2);
  assert.equal(summary.breakdown[5], 1);
  assert.equal(summary.breakdown[3], 1);
  assert.equal(summary.breakdown[1], 0);

  // Empty list falls back to product aggregate rating/count
  const emptySummary = computeProductReviewSummary([], 4.6, 12);
  assert.equal(emptySummary.averageRating, 4.6);
  assert.equal(emptySummary.reviewCount, 12);

  // 4. Component, server, client API, and WordPress plugin invariants
  const productDetailSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProductDetailView.tsx'),
    'utf-8'
  );
  const reviewsCompSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProductReviewsSection.tsx'),
    'utf-8'
  );
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  const mainPhp = readZabiloBridgePluginPhp();

  assert.ok(productDetailSrc.includes('ProductReviewsSection'));
  assert.ok(productDetailSrc.includes('getProductReviews'));
  assert.ok(productDetailSrc.includes('submitProductReview'));
  assert.ok(reviewsCompSrc.includes('id="product-reviews-section"'));
  assert.ok(reviewsCompSrc.includes('ثبت نظر و امتیاز'));
  assert.equal(reviewsCompSrc.includes('dangerouslySetInnerHTML'), false);
  assert.ok(serverSrc.includes("app.get('/api/store/products/:id/reviews'"));
  assert.ok(serverSrc.includes("app.post('/api/store/products/:id/reviews'"));
  assert.ok(apiSrc.includes('export async function getProductReviews'));
  assert.ok(apiSrc.includes('export async function submitProductReview'));
  assert.ok(mainPhp.includes("'/products/(?P<id>\\d+)/reviews'"));
  assert.ok(mainPhp.includes("'permission_callback' => 'zabilo_rest_require_customer_token'"));
  assert.ok(mainPhp.includes('WC_Comments::clear_transients'));
});

test('CategoryVisual renders category images full-bleed without inner padding gaps', () => {
  const visualsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ZabiloVisuals.tsx'),
    'utf-8'
  );
  assert.ok(visualsSrc.includes('className="w-full h-full object-cover block"'));
  assert.equal(visualsSrc.includes("const imgCls = size === 'sm' ? 'w-11 h-11' : 'w-12 h-12'"), false);
});

test('App launches cleanly without static pre-splash icon, unifies login/signup with post-OTP name step, and frames ProductDetailView circle on white background', () => {
  const androidScript = fs.readFileSync(
    path.resolve(process.cwd(), 'scripts/configure-android.mjs'),
    'utf-8'
  );
  const authSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/OnboardingAuthScreen.tsx'),
    'utf-8'
  );
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const mainPhp = readZabiloBridgePluginPhp();
  const productDetailSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProductDetailView.tsx'),
    'utf-8'
  );

  // 1. Static pre-splash raster logo removed from Android launch screen
  assert.equal(
    androidScript.includes('android:drawable="@mipmap/ic_launcher_foreground"\\n        android:gravity="center"'),
    false
  );
  assert.ok(androidScript.includes('zabilo_transparent_icon.xml'));
  assert.ok(androidScript.includes('<item name="android:windowSplashScreenAnimatedIcon">@drawable/zabilo_transparent_icon</item>'));

  // 2. Unified login & registration flow (no separate tabs; post-OTP name completion only when isNewUser/missing name)
  assert.equal(authSrc.includes('authTab'), false);
  assert.ok(authSrc.includes("'complete-profile'"));
  assert.ok(authSrc.includes('ورود یا ثبت‌نام'));
  assert.ok(authSrc.includes('تکمیل ثبت‌نام'));
  assert.ok(authSrc.includes('updateUserProfile'));
  assert.ok(mainPhp.includes("'isNewUser'"));
  assert.ok(serverSrc.includes('isNewUser'));

  // 3. White circle background with soft mint border on single product gallery
  assert.ok(productDetailSrc.includes('rounded-full bg-white border-[6px] border-[#E7F5EB]'));
  assert.equal(productDetailSrc.includes('rounded-full bg-[#F2F9F4]'), false);
});

test('One-tap reorder, order-driven Quick Buy, and cart free-shipping complement suggestions work cleanly', () => {
  const cheese: AppProduct = {
    ...milk,
    id: 103,
    wpProductId: 503,
    name: 'پنیر سفید پگاه',
    categoryId: 'dairy',
    price: 42000,
    discountPercent: 10,
    salesCount: 15,
  };
  const bread: AppProduct = {
    ...milk,
    id: 104,
    wpProductId: 504,
    name: 'نان تست سبوس‌دار',
    categoryId: 'bread',
    categoryName: 'نان و غلات',
    price: 38000,
    discountPercent: undefined,
    salesCount: 8,
  };
  const outOfStockTea: AppProduct = {
    ...milk,
    id: 105,
    wpProductId: 505,
    name: 'چای سیاه ممتاز',
    categoryId: 'beverages',
    price: 95000,
    inStock: false,
    stockQuantity: 0,
  };
  const catalog = [milk, rice, cheese, bread, outOfStockTea];

  const pastOrder: AppOrder = {
    id: 'ord-901',
    orderNumber: 'ZB-901',
    wpSynced: true,
    createdAtLabel: 'دیروز',
    createdAtIso: '2026-12-17T10:00:00Z',
    status: 'completed',
    deliveryWindowLabel: 'امروز ۱۸ تا ۲۰',
    paymentMethod: 'online',
    paymentMethodTitle: 'پرداخت آنلاین',
    addressLabel: 'خانه',
    addressLine: 'تهران، خیابان شریعتی',
    customerName: 'مهدی حسینی',
    customerPhone: '09123456789',
    subtotal: 200000,
    shippingFee: 0,
    discountAmount: 0,
    totalAmount: 200000,
    items: [
      { productId: 501, name: 'شیر تازه میهن', quantity: 2, unitPrice: 24000, visualKey: 'dairy' },
      { productId: 9999, name: 'پنیر سفید پگاه', quantity: 1, unitPrice: 42000, visualKey: 'dairy' }, // fallback match by name
      { productId: 501, name: 'شیر تازه میهن', quantity: 98, unitPrice: 24000, visualKey: 'dairy' }, // merge & cap at 99
      { productId: 505, name: 'چای سیاه ممتاز', quantity: 1, unitPrice: 95000, visualKey: 'beverages' }, // out of stock
      { productId: 8888, name: 'محصول حذف‌شده', quantity: 1, unitPrice: 12000, visualKey: 'snacks' }, // missing
    ],
  };

  const cancelledOrder: AppOrder = {
    ...pastOrder,
    id: 'ord-cancelled',
    status: 'cancelled',
    items: [{ productId: 104, name: 'نان تست سبوس‌دار', quantity: 5, unitPrice: 38000, visualKey: 'bread' }],
  };

  // 1. buildReorderCartPlan merges matches, skips unavailable, caps quantities, counts total units
  const plan = buildReorderCartPlan(pastOrder, catalog);
  assert.equal(plan.addableItems.length, 2);
  assert.equal(plan.addableItems[0]?.product.id, 101);
  assert.equal(plan.addableItems[0]?.quantity, 99);
  assert.equal(plan.addableItems[1]?.product.id, 103);
  assert.equal(plan.addableItems[1]?.quantity, 1);
  assert.deepEqual(plan.unavailableNames, ['چای سیاه ممتاز', 'محصول حذف‌شده']);
  assert.equal(plan.addedUnits, 100);
  assert.deepEqual(buildReorderCartPlan(null, catalog), {
    addableItems: [],
    unavailableNames: [],
    addedUnits: 0,
  });

  // 2. deriveFrequentProductIdsFromOrders ignores cancelled orders and prioritizes in-stock items
  const recentCompleted: AppOrder = {
    ...pastOrder,
    id: 'ord-902',
    items: [
      { productId: 503, name: 'پنیر سفید پگاه', quantity: 4, unitPrice: 42000, visualKey: 'dairy' },
      { productId: 505, name: 'چای سیاه ممتاز', quantity: 3, unitPrice: 95000, visualKey: 'beverages' },
    ],
  };
  const frequentIds = deriveFrequentProductIdsFromOrders([cancelledOrder, recentCompleted, pastOrder], catalog, 5);
  assert.equal(frequentIds.includes(104), false); // from cancelled order only
  assert.ok(frequentIds.indexOf(103) < frequentIds.indexOf(105)); // in-stock ranked ahead of out-of-stock

  // 3. getCartComplementSuggestions excludes cart & OOS items and boosts bridging items + history
  const suggestions = getCartComplementSuggestions({
    products: catalog,
    cartQuantities: { [milk.id]: 1 },
    orders: [recentCompleted],
    remainingForFreeShipping: 45000,
    limit: 4,
  });
  assert.equal(suggestions.some((p) => p.id === milk.id), false); // already in cart
  assert.equal(suggestions.some((p) => p.id === outOfStockTea.id), false); // out of stock
  assert.equal(suggestions[0]?.id, cheese.id); // in history + bridges 45,000 + discounted

  // 4. UI wiring invariants across HomeView, OrdersView, QuickBuyView, CartCheckoutView, App
  const ordersViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OrdersView.tsx'), 'utf-8');
  const homeViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HomeView.tsx'), 'utf-8');
  const quickBuySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuickBuyView.tsx'), 'utf-8');
  const cartViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CartCheckoutView.tsx'), 'utf-8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');

  assert.ok(ordersViewSrc.includes('onReorderOrder'));
  assert.ok(ordersViewSrc.includes('خرید مجدد همه اقلام این سفارش'));
  assert.ok(homeViewSrc.includes('تکرار آخرین سفارش'));
  assert.ok(homeViewSrc.includes('onReorderOrder'));
  assert.ok(quickBuySrc.includes('deriveFrequentProductIdsFromOrders'));
  assert.ok(quickBuySrc.includes('پیشنهاد خودکار'));
  assert.ok(cartViewSrc.includes('getCartComplementSuggestions'));
  assert.ok(cartViewSrc.includes('تکمیل‌کننده سبد خرید'));
  assert.ok(cartViewSrc.includes('برای ارسال رایگان اضافه کنید'));
  assert.ok(cartViewSrc.includes('reorderBannerMessage'));
  assert.ok(appSrc.includes('buildReorderCartPlan'));
  assert.ok(appSrc.includes('handleReorderOrder'));
});

test('Instant search, Arabic/Persian normalization, recent searches, related in-stock alternatives, and live cart summary bar work cleanly', () => {
  // 1. Arabic/Persian letter & digit normalization
  assert.equal(normalizeSearchText('شير ۱ ليتري كاله'), 'شیر 1 لیتری کاله');

  const outOfStockMilk: AppProduct = {
    ...milk,
    id: 201,
    name: 'شیر کم‌چرب رامک',
    inStock: false,
    stockQuantity: 0,
  };
  const cheese: AppProduct = {
    ...milk,
    id: 202,
    name: 'پنیر خامه‌ای کاله',
    price: 49000,
    discountPercent: 12,
    salesCount: 25,
    inStock: true,
  };
  const yogurt: AppProduct = {
    ...milk,
    id: 203,
    name: 'ماست سون پرچرب',
    price: 58000,
    discountPercent: undefined,
    salesCount: 15,
    inStock: true,
  };
  const tea: AppProduct = {
    ...rice,
    id: 204,
    name: 'چای بهاره لاهیجان',
    categoryId: 'beverages',
    categoryName: 'نوشیدنی',
    price: 110000,
    inStock: true,
  };

  const riceItem: AppProduct = {
    ...rice,
    categoryId: 'rice',
    categoryName: 'برنج و غلات',
  };

  const catalog = [outOfStockMilk, milk, cheese, yogurt, riceItem, tea];

  // 2. productMatchesSearchQuery matches normalized Persian/Arabic text and attributes
  assert.equal(productMatchesSearchQuery(milk, 'شير ميهن'.split(' ')[0]), true);
  assert.equal(productMatchesSearchQuery(cheese, 'كاله'), true);

  // 3. searchCatalogProducts prioritizes in-stock items & honors inStockOnly and limit
  const milkMatches = searchCatalogProducts(catalog, 'شير', { limit: 6 });
  assert.equal(milkMatches.length, 2);
  assert.equal(milkMatches[0]?.id, milk.id); // in-stock ranked above out-of-stock

  const milkInStockOnly = searchCatalogProducts(catalog, 'شير', { inStockOnly: true });
  assert.equal(milkInStockOnly.length, 1);
  assert.equal(milkInStockOnly[0]?.id, milk.id);

  // 4. Recent search history helpers deduplicate case/Arabic variants, cap limit, parse & remove
  let recent = recordRecentSearchQuery([], 'شير', 4);
  recent = recordRecentSearchQuery(recent, 'برنج ایرانی', 4);
  recent = recordRecentSearchQuery(recent, 'شیر', 4); // normalized duplicate moves to front
  assert.deepEqual(recent, ['شیر', 'برنج ایرانی']);
  assert.deepEqual(recordRecentSearchQuery(recent, 'ا', 4), ['شیر', 'برنج ایرانی']); // too short ignored
  assert.deepEqual(removeRecentSearchQuery(recent, 'شير'), ['برنج ایرانی']);
  assert.deepEqual(parseRecentSearchList('["شیر","شير","  پگاه  ",123,""]'), ['شیر', 'پگاه']);
  assert.deepEqual(parseRecentSearchList('invalid-json'), []);

  // 5. getRelatedInStockProducts selects same-category in-stock alternatives, excludes self & OOS
  const dairyRelated = getRelatedInStockProducts(outOfStockMilk, catalog, 6);
  assert.equal(dairyRelated.some((p) => p.id === outOfStockMilk.id), false);
  assert.equal(dairyRelated.some((p) => p.id === riceItem.id), false); // stays in dairy when dairy exists
  assert.deepEqual(
    dairyRelated.map((p) => p.id),
    [milk.id, cheese.id, yogurt.id]
  );

  // Falls back to top in-stock catalog items when category has no other in-stock item
  const fallbackRelated = getRelatedInStockProducts(tea, [tea, outOfStockMilk, milk, cheese], 2);
  assert.equal(fallbackRelated.length, 2);
  assert.equal(fallbackRelated.some((p) => p.id === outOfStockMilk.id), false);

  // 6. UI wiring invariants across HomeView, SearchView, CategoriesView, ProductDetailView, App
  const homeViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HomeView.tsx'), 'utf-8');
  const searchViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SearchView.tsx'), 'utf-8');
  const categoriesViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CategoriesView.tsx'), 'utf-8');
  const productDetailSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ProductDetailView.tsx'), 'utf-8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');

  assert.ok(homeViewSrc.includes('home-instant-search-dropdown'));
  assert.ok(homeViewSrc.includes('searchCatalogProducts'));
  assert.ok(homeViewSrc.includes('جستجوهای اخیر'));
  assert.ok(searchViewSrc.includes('فقط کالاهای موجود'));
  assert.ok(searchViewSrc.includes('onlyInStock'));
  assert.ok(searchViewSrc.includes('productMatchesSearchQuery'));
  assert.ok(searchViewSrc.includes('جستجوهای اخیر شما'));
  assert.ok(categoriesViewSrc.includes('useVoiceSearch'));
  assert.ok(productDetailSrc.includes('getRelatedInStockProducts'));
  assert.ok(productDetailSrc.includes('جایگزین‌های موجود پیشنهادی'));
  assert.ok(productDetailSrc.includes('محصولات مشابه در این دسته‌بندی'));
  assert.ok(appSrc.includes('zabilo_recent_searches_v1'));
  assert.ok(appSrc.includes('remainingForFreeShipping'));
  assert.ok(appSrc.includes('مشاهده سبد'));
  assert.ok(appSrc.includes('supportPhone={remoteConfig.supportPhone}'));

  const ordersViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OrdersView.tsx'), 'utf-8');
  assert.ok(ordersViewSrc.includes('cancelled-order-support-link'));
  assert.ok(ordersViewSrc.includes('href={`tel:${supportTelNumber}`}'));
  assert.ok(ordersViewSrc.includes('تماس با پشتیبانی'));
});

test('Smart checkout defaults, saved shopping lists, bulk favorites add, and restock watchlist notifications work reliably', () => {
  const outOfStockTea: AppProduct = {
    ...rice,
    id: 301,
    wpProductId: 801,
    name: 'چای سبز کیسه‌ای',
    price: 78000,
    inStock: false,
    stockQuantity: 0,
  };
  const cheese: AppProduct = {
    ...milk,
    id: 302,
    wpProductId: 802,
    name: 'پنیر سفید کاله',
    price: 55000,
    inStock: true,
    stockQuantity: 10,
  };
  const honey: AppProduct = {
    ...rice,
    id: 303,
    wpProductId: 803,
    name: 'عسل طبیعی سبلان',
    price: 195000,
    inStock: true,
    stockQuantity: 5,
  };

  // 1. Checkout preferences parsing rejects malformed / invalid shipping methods cleanly
  assert.deepEqual(parseCheckoutPreferences(null), {});
  assert.deepEqual(parseCheckoutPreferences('bad-json'), {});
  assert.deepEqual(
    parseCheckoutPreferences(
      JSON.stringify({ shippingMethod: 'express', useWallet: true, preferredAddressId: 'addr-1' })
    ),
    { shippingMethod: 'express', useWallet: true, preferredAddressId: 'addr-1' }
  );
  assert.deepEqual(
    parseCheckoutPreferences(
      JSON.stringify({ shippingMethod: 'drone', useWallet: 'yes', preferredAddressId: '  ' })
    ),
    {}
  );

  // 2. One-tap quick order note presets append idempotently without duplicating Arabic/Persian variations
  assert.ok(ORDER_NOTE_PRESETS.length >= 3);
  const n1 = appendQuickOrderNote('', ORDER_NOTE_PRESETS[0]);
  assert.equal(n1, ORDER_NOTE_PRESETS[0]);
  const n2 = appendQuickOrderNote(n1, ORDER_NOTE_PRESETS[0]);
  assert.equal(n2, ORDER_NOTE_PRESETS[0]);
  const n3 = appendQuickOrderNote(n2, ORDER_NOTE_PRESETS[1]);
  assert.equal(n3, `${ORDER_NOTE_PRESETS[0]} · ${ORDER_NOTE_PRESETS[1]}`);

  // 3. Saved shopping lists: create, overwrite same normalized name, parse, delete, and build cart plan skipping OOS
  assert.equal(createSavedShoppingList([], 'ا', [{ product: milk, quantity: 1 }]).ok, false);
  assert.equal(createSavedShoppingList([], 'سبد تست', []).ok, false);

  const createdRes = createSavedShoppingList(
    [],
    'خرید هفتگی',
    [
      { product: milk, quantity: 2 },
      { product: cheese, quantity: 1 },
      { product: outOfStockTea, quantity: 1 },
    ],
    12
  );
  assert.equal(createdRes.ok, true);
  if (!createdRes.ok) return;
  assert.equal(createdRes.lists.length, 1);
  assert.equal(createdRes.created.items.length, 3);

  const parsedLists = parseSavedShoppingLists(JSON.stringify(createdRes.lists), 12);
  assert.equal(parsedLists.length, 1);
  assert.equal(parsedLists[0]?.name, 'خرید هفتگی');

  const listPlan = buildSavedListCartPlan(parsedLists[0], [milk, cheese, outOfStockTea]);
  assert.equal(listPlan.addableItems.length, 2);
  assert.equal(listPlan.addedUnits, 3);
  assert.deepEqual(listPlan.unavailableNames, ['چای سبز کیسه‌ای']);

  const afterDelete = deleteSavedShoppingList(createdRes.lists, createdRes.created.id);
  assert.equal(afterDelete.length, 0);

  // 4. Bulk favorites add includes only in-stock items not already in cart
  const bulkFavPlan = buildFavoritesBulkAddPlan(
    [milk, cheese, honey, outOfStockTea],
    { [milk.id]: 2 }
  );
  assert.deepEqual(
    bulkFavPlan.addableProducts.map((p) => p.id),
    [cheese.id, honey.id]
  );
  assert.deepEqual(bulkFavPlan.skippedOutOfStockNames, ['چای سبز کیسه‌ای']);
  assert.equal(bulkFavPlan.alreadyInCartCount, 1);

  // 5. Restock watchlist toggle & detection on catalog refresh
  assert.deepEqual(parseRestockWatchIds('[301, 301, -5, "abc", 801]'), [301, 801]);
  const toggledOn = toggleRestockWatchId([], outOfStockTea.id);
  assert.equal(toggledOn.watching, true);
  assert.deepEqual(toggledOn.nextIds, [301]);

  const stillOutOfStock = findNewlyRestockedWatchedProducts(toggledOn.nextIds, [
    outOfStockTea,
    milk,
  ]);
  assert.equal(stillOutOfStock.length, 0);

  const restockedNow: AppProduct = { ...outOfStockTea, inStock: true, stockQuantity: 8 };
  const detectedRestock = findNewlyRestockedWatchedProducts(toggledOn.nextIds, [
    milk,
    restockedNow,
  ]);
  assert.deepEqual(detectedRestock.map((p) => p.id), [301]);

  const toggledOff = toggleRestockWatchId(toggledOn.nextIds, outOfStockTea.id);
  assert.equal(toggledOff.watching, false);
  assert.deepEqual(toggledOff.nextIds, []);

  // 6. UI wiring invariants across CartCheckoutView, QuickBuyView, FavoritesModal, ProductDetailView, ProfileView, App
  const cartViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CartCheckoutView.tsx'), 'utf-8');
  const quickBuySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuickBuyView.tsx'), 'utf-8');
  const favoritesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FavoritesModal.tsx'), 'utf-8');
  const productDetailSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ProductDetailView.tsx'), 'utf-8');
  const profileSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ProfileView.tsx'), 'utf-8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');

  assert.ok(cartViewSrc.includes('zabilo_checkout_prefs_v1'));
  assert.ok(cartViewSrc.includes('checkout-note-presets'));
  assert.ok(cartViewSrc.includes('empty-cart-repeat-order'));
  assert.ok(cartViewSrc.includes('empty-cart-quick-adds'));
  assert.ok(cartViewSrc.includes('save-cart-list-toggle'));
  assert.ok(quickBuySrc.includes('quickbuy-saved-lists'));
  assert.ok(quickBuySrc.includes('onApplySavedList'));
  assert.ok(favoritesSrc.includes('favorites-bulk-add-button'));
  assert.ok(favoritesSrc.includes('buildFavoritesBulkAddPlan'));
  assert.ok(profileSrc.includes('onBulkAddFavoritesToCart'));
  assert.ok(productDetailSrc.includes('restock-watch-toggle'));
  assert.ok(productDetailSrc.includes('موجود شد خبرم کن'));
  assert.ok(appSrc.includes('restock-alert-banner'));
  assert.ok(appSrc.includes('zabilo_saved_lists_v1'));
  assert.ok(appSrc.includes('zabilo_restock_watch_v1'));
  assert.ok(appSrc.includes('findNewlyRestockedWatchedProducts'));
});

test('v2.9.6 growth features: active order add-items, substitution policy, subscriptions, promo bundles, cashback/reminders, and live timeline/courier contact', () => {
  const nowMs = Date.parse('2026-12-18T12:00:00Z');
  const cheese: AppProduct = {
    ...milk,
    id: 401,
    wpProductId: 901,
    name: 'پنیر سفید پگاه',
    categoryId: 'dairy',
    categoryName: 'لبنیات',
    price: 56000,
    inStock: true,
    stockQuantity: 12,
  };
  const bread: AppProduct = {
    ...milk,
    id: 402,
    wpProductId: 902,
    name: 'نان تست سبوس‌دار',
    categoryId: 'bread',
    categoryName: 'نان و غلات',
    price: 40000,
    inStock: true,
    stockQuantity: 8,
  };
  const catalog = [milk, rice, cheese, bread];

  const makeOrder = (overrides: Partial<AppOrder>): AppOrder => ({
    id: 'ord-base',
    orderNumber: '9001',
    wpSynced: true,
    createdAtLabel: 'امروز',
    createdAtIso: new Date(nowMs - 8 * 86_400_000).toISOString(),
    status: 'processing',
    deliveryWindowLabel: 'امروز ۱۸ تا ۲۰',
    paymentMethod: 'online',
    paymentMethodTitle: 'پرداخت آنلاین',
    addressLabel: 'منزل',
    addressLine: 'تهران، ولیعصر',
    customerName: 'علی رضایی',
    customerPhone: '09123456789',
    subtotal: 100000,
    shippingFee: 0,
    discountAmount: 0,
    totalAmount: 100000,
    items: [
      { productId: milk.id, wpProductId: milk.wpProductId, name: milk.name, quantity: 2, unitPrice: milk.price, visualKey: milk.visualKey },
    ],
    ...overrides,
  });

  // 1. Add forgotten items to active order
  assert.equal(canAddItemsToOrder({ status: 'pending' }), true);
  assert.equal(canAddItemsToOrder({ status: 'on_hold' }), true);
  assert.equal(canAddItemsToOrder({ status: 'processing' }), true);
  assert.equal(canAddItemsToOrder({ status: 'shipping' }), false);
  assert.equal(canAddItemsToOrder({ status: 'completed' }), false);
  assert.equal(canAddItemsToOrder({ status: 'cancelled' }), false);
  assert.equal(
    getActiveAddableOrder([
      makeOrder({ id: 'ship-1', status: 'shipping' }),
      makeOrder({ id: 'proc-1', status: 'processing' }),
      makeOrder({ id: 'done-1', status: 'completed' }),
    ])?.id,
    'proc-1'
  );

  // 2. Substitution policy options, preferences parsing & Woo payload meta
  assert.equal(SUBSTITUTION_POLICY_OPTIONS.length, 3);
  assert.equal(getSubstitutionPolicyLabel('call_first'), 'تماس و هماهنگی با مشتری');
  assert.equal(getSubstitutionPolicyLabel('replace_similar'), 'جایگزینی با کالای مشابه');
  assert.equal(getSubstitutionPolicyLabel('refund_wallet'), 'حذف و برگشت به کیف پول');
  assert.deepEqual(
    parseCheckoutPreferences(JSON.stringify({ substitutionPolicy: 'refund_wallet' })),
    { substitutionPolicy: 'refund_wallet' }
  );
  assert.deepEqual(
    parseCheckoutPreferences(JSON.stringify({ substitutionPolicy: 'invalid_policy' })),
    {}
  );
  const subPayload = buildWooOrderPayload({
    customerName: 'علی رضایی',
    customerPhone: '09123456789',
    address: { id: 'a1', label: 'خانه', addressLine: 'تهران', city: 'تهران' },
    deliverySlot: { id: 's1', dayLabel: 'امروز', timeLabel: '۱۸ تا ۲۰' },
    paymentMethod: 'online',
    substitutionPolicy: 'replace_similar',
    items: [{ product: milk, quantity: 1 }],
    shippingFee: 0,
    discountAmount: 0,
  });
  assert.equal(
    subPayload.meta_data.find((m) => m.key === '_zabilo_substitution_policy')?.value,
    'replace_similar'
  );

  // 3. Recurring grocery subscriptions lifecycle
  const createdSub = createSubscriptionFromCart(
    [],
    'صبحانه هفتگی',
    7,
    [
      { product: milk, quantity: 2 },
      { product: cheese, quantity: 1 },
    ],
    nowMs
  );
  assert.equal(createdSub.ok, true);
  if (!createdSub.ok) return;
  const parsedSubs = parseSubscriptions(JSON.stringify(createdSub.subscriptions));
  assert.equal(parsedSubs.length, 1);
  assert.equal(parsedSubs[0]?.title, 'صبحانه هفتگی');
  assert.equal(getDueSubscriptions(parsedSubs, nowMs + 6 * 86_400_000).length, 0);
  assert.equal(getDueSubscriptions(parsedSubs, nowMs + 8 * 86_400_000).length, 1);

  const pausedSubs = toggleSubscriptionPause(parsedSubs, createdSub.created.id);
  assert.equal(pausedSubs[0]?.paused, true);
  assert.equal(getDueSubscriptions(pausedSubs, nowMs + 10 * 86_400_000).length, 0);

  const orderedSubs = markSubscriptionOrdered(parsedSubs, createdSub.created.id, nowMs + 8 * 86_400_000);
  assert.equal(getDueSubscriptions(orderedSubs, nowMs + 10 * 86_400_000).length, 0);
  assert.equal(deleteSubscription(orderedSubs, createdSub.created.id).length, 0);

  // 4. Promo bundles resolution & automatic cart summary discount
  const bundle: PromoBundle = {
    id: 'bundle-test',
    title: 'پکیج صبحانه',
    subtitle: 'شیر + پنیر + نان',
    discountPercent: 10,
    items: [
      { productId: milk.id, quantity: 1 },
      { productId: cheese.id, quantity: 1 },
      { productId: bread.id, quantity: 1 },
    ],
  };
  const resolved = resolveBundleProducts(bundle, catalog);
  assert.equal(resolved.available, true);
  assert.equal(resolved.originalTotal, 120000);
  assert.equal(resolved.discountAmount, 12000);
  assert.equal(resolved.finalPrice, 108000);

  const bundleDiscountEval = evaluateCartBundleDiscount(
    [
      { product: milk, quantity: 1 },
      { product: cheese, quantity: 1 },
      { product: bread, quantity: 1 },
    ],
    [bundle]
  );
  assert.equal(bundleDiscountEval.discountAmount, 12000);

  const bundleCartSummary = calculateCartSummary(
    [
      { product: milk, quantity: 1 },
      { product: cheese, quantity: 1 },
      { product: bread, quantity: 1 },
    ],
    null,
    0,
    { bundles: [bundle] }
  );
  assert.equal(bundleCartSummary.bundleDiscountAmount, 12000);
  assert.equal(bundleCartSummary.discountAmount, 12000);

  // 5. Cashback evaluation & smart consumption reminders
  const belowMinCashback = calculateOrderCashback(150000, {
    enabled: true,
    percent: 5,
    minOrderAmount: 200000,
    maxPerOrder: 40000,
    expiryDays: 14,
  });
  assert.equal(belowMinCashback.eligible, false);
  assert.equal(belowMinCashback.remainingForMinOrder, 50000);

  const cappedCashback = calculateOrderCashback(1_000_000, {
    enabled: true,
    percent: 5,
    minOrderAmount: 200000,
    maxPerOrder: 30000,
    expiryDays: 14,
  });
  assert.equal(cappedCashback.eligible, true);
  assert.equal(cappedCashback.amount, 30000);

  const pantryRice: AppProduct = {
    ...rice,
    categoryId: 'canned',
    categoryName: 'خواربار و برنج',
  };

  const reminders = findConsumptionReorderReminders(
    [
      makeOrder({
        status: 'completed',
        createdAtIso: new Date(nowMs - 6 * 86_400_000).toISOString(),
        items: [{ productId: milk.id, name: milk.name, quantity: 1, unitPrice: milk.price, visualKey: milk.visualKey }],
      }),
      makeOrder({
        id: 'ord-rice',
        status: 'completed',
        createdAtIso: new Date(nowMs - 6 * 86_400_000).toISOString(),
        items: [{ productId: pantryRice.id, name: pantryRice.name, quantity: 1, unitPrice: pantryRice.price, visualKey: pantryRice.visualKey }],
      }),
    ],
    [milk, pantryRice, cheese, bread],
    { nowMs, cartQuantities: {} }
  );
  assert.deepEqual(
    reminders.map((r) => r.product.id),
    [milk.id]
  );

  // 6. Live 4-step progress timeline, safe tel: sanitization & courier security check
  assert.equal(ORDER_PROGRESS_STEPS.length, 4);
  const shippingTimeline = getOrderTimelineState('shipping');
  assert.equal(shippingTimeline.activeIndex, 2);
  assert.equal(shippingTimeline.steps[0]?.state, 'done');
  assert.equal(shippingTimeline.steps[1]?.state, 'done');
  assert.equal(shippingTimeline.steps[2]?.state, 'current');
  assert.equal(shippingTimeline.steps[3]?.state, 'upcoming');
  assert.equal(getOrderTimelineState('cancelled').isCancelled, true);

  assert.equal(sanitizeSafeTelPhone('۰۹۱۲-۳۴۵-۶۷۸۹'), '09123456789');
  assert.equal(sanitizeSafeTelPhone('javascript:alert(1)'), undefined);
  assert.equal(sanitizeSafeTelPhone('02100000000'), undefined);

  const mappedCourierOrder = mapWooOrderToAppOrder({
    id: 9501,
    status: 'out-for-delivery',
    total: '120000',
    meta_data: [
      { key: '_zabilo_assigned_courier_name', value: 'رضا محمدی' },
      { key: '_zabilo_assigned_courier_phone', value: '۰۹۳۵۱۲۳۴۵۶۷' },
      { key: '_zabilo_substitution_policy', value: 'refund_wallet' },
      { key: '_zabilo_bundle_discount', value: '12000' },
      { key: '_zabilo_cashback_amount', value: '6000' },
    ],
    line_items: [],
  });
  assert.equal(mappedCourierOrder.courierName, 'رضا محمدی');
  assert.equal(mappedCourierOrder.courierPhone, '09351234567');
  assert.equal(mappedCourierOrder.substitutionPolicy, 'refund_wallet');
  assert.equal(mappedCourierOrder.bundleDiscountAmount, 12000);
  assert.equal(mappedCourierOrder.cashbackEarned, 6000);

  // Wiring & security invariants across client, server, and WP bridge
  const homeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HomeView.tsx'), 'utf-8');
  const cartSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CartCheckoutView.tsx'), 'utf-8');
  const quickBuySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuickBuyView.tsx'), 'utf-8');
  const ordersSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OrdersView.tsx'), 'utf-8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const courierPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/courier.php'),
    'utf-8'
  );
  const mainPhp = readZabiloBridgePluginPhp();

  assert.ok(homeSrc.includes('home-due-subscriptions'));
  assert.ok(homeSrc.includes('home-promo-bundles'));
  assert.ok(homeSrc.includes('home-consumption-reminders'));
  assert.ok(cartSrc.includes('cart-add-to-active-order'));
  assert.ok(cartSrc.includes('cart-bundle-discount'));
  assert.ok(cartSrc.includes('cart-cashback-banner'));
  assert.ok(cartSrc.includes('create-subscription-toggle'));
  assert.ok(cartSrc.includes('checkout-substitution-policy'));
  assert.ok(quickBuySrc.includes('quickbuy-subscriptions'));
  assert.ok(quickBuySrc.includes('سفارش همین الان'));
  assert.ok(ordersSrc.includes('order-live-timeline'));
  assert.ok(ordersSrc.includes('order-call-courier'));
  assert.ok(ordersSrc.includes('order-add-more-btn'));
  assert.ok(ordersSrc.includes('sanitizeSafeTelPhone'));
  assert.ok(appSrc.includes('zabilo_subscriptions_v1'));
  assert.ok(appSrc.includes('handleAddBundleToCart'));
  assert.ok(appSrc.includes('handleAddCartToActiveOrder'));
  assert.ok(appSrc.includes('handleOrderSubscriptionNow'));
  assert.ok(serverSrc.includes("app.post('/api/store/orders/:id/add-items'"));
  assert.ok(mainPhp.includes("'/orders/(?P<id>\\d+)/add-items'"));
  assert.ok(courierPhp.includes('_zabilo_assigned_courier_phone'));
  const formatMissionStart = courierPhp.indexOf('function zabilo_format_mission_for_courier');
  const formatMissionBody = courierPhp.slice(formatMissionStart, formatMissionStart + 3500);
  assert.equal(formatMissionBody.includes("get_meta('_zabilo_delivery_code')"), false);
  assert.equal(formatMissionBody.includes("'deliveryCode'"), false);
});

test('Catalog caching, thumbnail sanitization, lazy loading, and popular horizontal category shelves work cleanly', async () => {
  const {
    CATALOG_CACHE_KEY,
    buildHomeCategoryShelves,
    parseCachedCatalog,
    serializeCachedCatalog,
  } = await import('./storeLogic');

  assert.equal(CATALOG_CACHE_KEY, 'zabilo_catalog_cache_v1');

  // 1. Thumbnail mapping preserves safe thumbnail URLs and rejects unsafe schemes
  const wooWithThumb = mapWooProductToAppProduct({
    id: 2101,
    name: 'شیر کم چرب',
    regular_price: '45000',
    stock_status: 'instock',
    thumbnail: 'https://zebilo.ir/wp-content/uploads/milk-300x300.jpg',
    images: [
      {
        src: 'https://zebilo.ir/wp-content/uploads/milk-full.jpg',
        thumbnail: 'https://zebilo.ir/wp-content/uploads/milk-300x300.jpg',
      },
    ],
  });
  assert.equal(wooWithThumb.thumbnail, 'https://zebilo.ir/wp-content/uploads/milk-300x300.jpg');
  assert.equal(wooWithThumb.image, 'https://zebilo.ir/wp-content/uploads/milk-full.jpg');

  const wooUnsafeThumb = mapWooProductToAppProduct({
    id: 2102,
    name: 'پنیر',
    regular_price: '60000',
    stock_status: 'instock',
    thumbnail: 'javascript:alert(1)',
    images: [{ src: 'https://zebilo.ir/wp-content/uploads/cheese-full.jpg' }],
  });
  assert.equal(wooUnsafeThumb.thumbnail, 'https://zebilo.ir/wp-content/uploads/cheese-full.jpg');

  const storeWithThumb = mapWooStoreProductToAppProduct({
    id: 2103,
    name: 'ماست',
    is_in_stock: true,
    prices: { price: '38000', regular_price: '38000', sale_price: '38000', currency_minor_unit: 0 },
    images: [
      {
        src: 'https://zebilo.ir/wp-content/uploads/yogurt-full.jpg',
        thumbnail: 'https://zebilo.ir/wp-content/uploads/yogurt-300x300.jpg',
      },
    ],
  });
  assert.equal(storeWithThumb.thumbnail, 'https://zebilo.ir/wp-content/uploads/yogurt-300x300.jpg');
  assert.equal(storeWithThumb.image, 'https://zebilo.ir/wp-content/uploads/yogurt-full.jpg');

  // 2. serializeCachedCatalog trims verbose descriptions/galleries and respects maxProducts
  const nowMs = Date.parse('2026-12-20T10:00:00.000Z');
  const longDesc = 'توضیحات طولانی محصول '.repeat(30);
  const serialized = serializeCachedCatalog(
    {
      products: [
        {
          ...milk,
          description: longDesc,
          images: ['https://zebilo.ir/a.jpg', 'https://zebilo.ir/b.jpg'],
        },
        rice,
      ],
      categories: [
        { id: 'dairy', slug: 'dairy', name: 'لبنیات', productCount: 10, visualKey: 'dairy' },
        { id: 'canned', slug: 'canned', name: 'خواربار', productCount: 8, visualKey: 'canned' },
      ],
      syncedAt: new Date(nowMs).toISOString(),
    },
    1
  );
  const parsed = parseCachedCatalog(serialized, 60_000, nowMs + 10_000);
  assert.ok(parsed);
  assert.equal(parsed.products.length, 1);
  assert.ok((parsed.products[0]?.description || '').length <= 180);
  assert.equal(parsed.products[0]?.images?.length, 1);

  // Expired cache & malformed JSON return null
  assert.equal(parseCachedCatalog(serialized, 60_000, nowMs + 120_000), null);
  assert.equal(parseCachedCatalog('{broken-json'), null);
  assert.equal(parseCachedCatalog(null), null);

  // 3. buildHomeCategoryShelves ranks by order history & sales, skips generic/empty/OOS categories, and puts in-stock first
  const cats: Parameters<typeof buildHomeCategoryShelves>[0] = [
    { id: 'all-products', name: 'همه محصولات', slug: 'all-products', productCount: 500, visualKey: 'canned' },
    { id: 'empty-cat', name: 'خالی', slug: 'empty-cat', productCount: 0, visualKey: 'canned' },
    { id: 'oos-cat', name: 'ناموجودها', slug: 'oos-cat', productCount: 5, visualKey: 'canned' },
    { id: 'drinks', name: 'نوشیدنی', slug: 'drinks', productCount: 20, visualKey: 'canned' },
    { id: 'dairy', name: 'لبنیات', slug: 'dairy', productCount: 10, visualKey: 'dairy' },
  ];
  const shelfProducts: AppProduct[] = [
    { ...milk, id: 1, categoryId: 'dairy', categoryIds: ['dairy'], categoryName: 'لبنیات', categoryNames: ['لبنیات'], inStock: false, salesCount: 999 },
    { ...milk, id: 2, name: 'شیر تازه', categoryId: 'dairy', categoryIds: ['dairy'], categoryName: 'لبنیات', categoryNames: ['لبنیات'], inStock: true, salesCount: 5 },
    { ...milk, id: 3, name: 'دوغ', categoryId: 'dairy', categoryIds: ['dairy'], categoryName: 'لبنیات', categoryNames: ['لبنیات'], inStock: true, salesCount: 20 },
    { ...rice, id: 4, name: 'آب معدنی', categoryId: 'drinks', categoryIds: ['drinks'], categoryName: 'نوشیدنی', categoryNames: ['نوشیدنی'], inStock: true, salesCount: 80 },
    { ...milk, id: 5, name: 'کالای ناموجود', categoryId: 'oos-cat', categoryIds: ['oos-cat'], categoryName: 'ناموجودها', categoryNames: ['ناموجودها'], inStock: false, salesCount: 100 },
  ];
  const shelvesWithOrder = buildHomeCategoryShelves(
    cats,
    shelfProducts,
    [
      {
        id: 'ord-dairy',
        orderNumber: '101',
        wpSynced: true,
        createdAtLabel: 'امروز',
        createdAtIso: new Date(nowMs).toISOString(),
        status: 'completed',
        paymentMethod: 'online',
        paymentMethodTitle: 'درگاه آنلاین',
        addressLabel: 'خانه',
        addressLine: 'خیابان مطهری',
        deliveryWindowLabel: 'فردا',
        customerName: 'سارا',
        customerPhone: '09123456789',
        items: [{ productId: 2, name: 'شیر تازه', quantity: 2, unitPrice: 28000, visualKey: milk.visualKey }],
        subtotal: 56000,
        discountAmount: 0,
        shippingFee: 0,
        totalAmount: 56000,
      },
    ],
    { maxShelves: 2, itemsPerShelf: 2 }
  );
  assert.equal(shelvesWithOrder.length, 2);
  assert.equal(shelvesWithOrder[0]?.category.id, 'dairy');
  assert.equal(shelvesWithOrder[1]?.category.id, 'drinks');
  assert.deepEqual(
    shelvesWithOrder[0]?.products.map((p) => p.id),
    [3, 2]
  );
  assert.equal(shelvesWithOrder[0]?.totalCount, 3);

  // 4. Wiring checks across UI, API, server, and WP plugin
  const homeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HomeView.tsx'), 'utf-8');
  const visualsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ZabiloVisuals.tsx'), 'utf-8');
  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const mainPhp = readZabiloBridgePluginPhp();

  assert.ok(homeSrc.includes('buildHomeCategoryShelves'));
  assert.ok(homeSrc.includes('IntersectionObserver'));
  assert.ok(homeSrc.includes('home-category-shelf-'));
  assert.ok(homeSrc.includes('product.thumbnail || product.image'));
  assert.ok(homeSrc.includes('overflow-x-auto'));
  assert.equal(homeSrc.includes('categories.slice(0, 8)'), false);
  assert.ok(visualsSrc.includes('decoding="async"'));
  assert.ok(apiSrc.includes('readCachedStoreCatalog'));
  assert.ok(apiSrc.includes('CATALOG_CACHE_KEY'));
  assert.ok(appSrc.includes('readCachedStoreCatalog'));
  assert.ok(serverSrc.includes('catalogCache'));
  assert.ok(serverSrc.includes('CATALOG_CACHE_TTL_MS'));
  assert.ok(mainPhp.includes('zabilo_catalog_cache_ver'));
  assert.ok(mainPhp.includes('set_transient'));
  assert.ok(mainPhp.includes('woocommerce_thumbnail'));
});

test('Home tab switching keeps HomeView mounted, uses instant scroll, and indexes large catalogs in O(P+C)', async () => {
  const { buildHomeCategoryShelves } = await import('./storeLogic');

  // 1. safeDecodeSlug fast-path matches plain & percent-encoded slugs identically
  assert.equal(safeDecodeSlug('Dairy'), 'dairy');
  assert.equal(safeDecodeSlug('%D8%B4%DB%8C%D8%B1'), 'شیر');

  // 2. Multi-category percent-encoded matching & deduplication + large-catalog speed
  const largeCats: Parameters<typeof buildHomeCategoryShelves>[0] = Array.from(
    { length: 40 },
    (_, i) => ({
      id: i === 0 ? '%d8%b4%db%8c%d8%b1' : `cat-${i}`,
      slug: i === 0 ? '%d8%b4%db%8c%d8%b1' : `cat-${i}`,
      name: i === 0 ? 'شیر' : `دسته ${i}`,
      productCount: 40,
      visualKey: 'canned',
      wpCategoryId: 100 + i,
    })
  );
  const largeProducts: AppProduct[] = Array.from({ length: 1500 }, (_, i) => {
    const catIdx = i % 40;
    const isPersian = catIdx === 0;
    return {
      ...milk,
      id: i + 1,
      name: `کالا ${i + 1}`,
      categoryId: isPersian ? 'شیر' : `cat-${catIdx}`,
      categoryIds: isPersian
        ? ['شیر', '%d8%b4%db%8c%d8%b1', '100']
        : [`cat-${catIdx}`, String(100 + catIdx)],
      categoryName: isPersian ? 'شیر' : `دسته ${catIdx}`,
      categoryNames: isPersian ? ['شیر'] : [`دسته ${catIdx}`],
      salesCount: (i * 7) % 100,
      inStock: Math.floor(i / 40) % 5 !== 0,
    };
  });

  const t0 = Date.now();
  const shelves = buildHomeCategoryShelves(largeCats, largeProducts, [], {
    maxShelves: 8,
    itemsPerShelf: 10,
  });
  const elapsedMs = Date.now() - t0;

  assert.equal(shelves.length, 8);
  assert.ok(elapsedMs < 250, `Expected buildHomeCategoryShelves to be fast, got ${elapsedMs}ms`);

  // Verify the percent-encoded Persian category is matched without duplicate items
  const allPersianShelf = buildHomeCategoryShelves([largeCats[0]], largeProducts, [], {
    maxShelves: 1,
    itemsPerShelf: 10,
  });
  assert.equal(allPersianShelf[0]?.totalCount, Math.ceil(1500 / 40));
  const ids = allPersianShelf[0]?.products.map((p) => p.id) || [];
  assert.equal(new Set(ids).size, ids.length);

  // 3. App.tsx & HomeView.tsx wiring checks for instant tab switching
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const homeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HomeView.tsx'), 'utf-8');

  assert.ok(appSrc.includes('isActive={route === \'home\'}'));
  assert.ok(appSrc.includes('aria-hidden={route !== \'home\'}'));
  assert.ok(appSrc.includes('window.scrollTo(0, 0)'));
  assert.equal(appSrc.includes("window.scrollTo({ top: 0, behavior: 'smooth' })"), false);
  assert.ok(appSrc.includes('touch-manipulation'));
  assert.ok(homeSrc.includes('if (!isActive || (!hasMoreShelves && !hasMoreGridItems)) return;'));
  assert.ok(homeSrc.includes('if (!isActive || activeBanners.length <= 1 || isDraggingBanner) return;'));
  assert.ok(homeSrc.includes('searchInput.trim().length < 2'));
});

test('ZarinPal REST v4 gateway integrates safely alongside Aqayepardakht across storeLogic, CartCheckoutView, zabiloApi, server.ts, and WP plugin', async () => {
  const { getOnlineGatewayTitle, resolveAvailableOnlineGateways } = await import('./storeLogic');

  assert.equal(getOnlineGatewayTitle('zarinpal'), 'درگاه پرداخت آنلاین زرین‌پال');
  assert.equal(getOnlineGatewayTitle('aqayepardakht'), 'درگاه پرداخت آنلاین آقای پرداخت');

  // 1. Multi-gateway config preserves both options, deduplicates, and fills fallback titles
  const both = resolveAvailableOnlineGateways({
    onlineEnabled: true,
    provider: 'aqayepardakht',
    title: 'آقای پرداخت',
    gateways: [
      { id: 'aqayepardakht', enabled: true, title: 'درگاه آقای پرداخت', sandbox: false },
      { id: 'zarinpal', enabled: true, title: '', sandbox: true },
      { id: 'zarinpal', enabled: false, title: 'Duplicate' },
    ],
  });
  assert.equal(both.length, 2);
  assert.equal(both[0]?.id, 'aqayepardakht');
  assert.equal(both[1]?.id, 'zarinpal');
  assert.equal(both[1]?.title, 'درگاه پرداخت آنلاین زرین‌پال');
  assert.equal(both[1]?.sandbox, true);

  // Legacy single-gateway config falls back cleanly
  const legacy = resolveAvailableOnlineGateways({
    onlineEnabled: true,
    provider: 'aqayepardakht',
    title: 'درگاه پرداخت آنلاین آقای پرداخت',
    sandbox: false,
  });
  assert.equal(legacy.length, 1);
  assert.equal(legacy[0]?.id, 'aqayepardakht');

  // 2. ZarinPal order metadata maps cleanly (authority, ref_id, card_pan)
  const zpOrder = mapWooOrderToAppOrder({
    id: 9701,
    status: 'processing',
    payment_method: 'online',
    payment_method_title: 'درگاه پرداخت آنلاین زرین‌پال',
    total: '185000',
    meta_data: [
      { key: '_zabilo_gateway_provider', value: 'zarinpal' },
      { key: '_zabilo_zp_authority', value: 'A00000000000000000000000000012345678' },
      { key: '_zabilo_zp_ref_id', value: '987654321' },
      { key: '_zabilo_zp_card_pan', value: '6037-99**-****-1234' },
    ],
    line_items: [],
  });
  assert.equal(zpOrder.gatewayProvider, 'zarinpal');
  assert.equal(zpOrder.gatewayTransId, 'A00000000000000000000000000012345678');
  assert.equal(zpOrder.gatewayTrackingNumber, '987654321');
  assert.equal(zpOrder.gatewayCardNumber, '6037-99**-****-1234');

  // 3. Wiring & security invariants across UI, API, server, and WP plugin
  const checkoutSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CartCheckoutView.tsx'),
    'utf-8'
  );
  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const mainPhp = readZabiloBridgePluginPhp();

  assert.ok(checkoutSrc.includes('resolveAvailableOnlineGateways'));
  assert.ok(checkoutSrc.includes('payment-gateway-${gw.id}'));
  assert.ok(checkoutSrc.includes('paymentGateway:'));
  assert.ok(apiSrc.includes('paymentGateway?: OnlineGatewayProvider'));
  assert.ok(serverSrc.includes('paymentGateway'));
  assert.ok(serverSrc.includes('raw.payment.gateways'));
  assert.ok(mainPhp.includes('zarinpal_enabled'));
  assert.ok(mainPhp.includes('zarinpal_merchant_id'));
  assert.ok(mainPhp.includes('zarinpal_sandbox'));
  assert.ok(mainPhp.includes('https://payment.zarinpal.com'));
  assert.ok(mainPhp.includes('https://sandbox.zarinpal.com'));
  assert.ok(mainPhp.includes('/pg/v4/payment/request.json'));
  assert.ok(mainPhp.includes('/pg/v4/payment/verify.json'));
  assert.ok(mainPhp.includes("'currency'     => 'IRT'"));
  assert.ok(mainPhp.includes('zabilo_zp_verify_'));
  assert.ok(mainPhp.includes('zabilo_zarinpal_sign'));
  assert.ok(mainPhp.includes("'/payment/zarinpal/callback'"));
  assert.ok(mainPhp.includes('zabilo_zarinpal_verify_order($fresh'));
  assert.ok(mainPhp.includes('name="zarinpal_merchant_id"'));

  // Merchant ID must NEVER be returned in public /config JSON
  const configStart = mainPhp.indexOf("'payment'               => call_user_func");
  const configSlice = mainPhp.slice(configStart, configStart + 1600);
  assert.equal(configSlice.includes('zarinpal_merchant_id'), false);
});

test('WP plugin main settings page organizes all 6 sections into allowlisted RTL tabs inside a single form', () => {
  const mainPhp = readZabiloBridgePluginPhp();

  assert.ok(mainPhp.includes('$zabilo_allowed_tabs'));
  assert.ok(mainPhp.includes("in_array($zabilo_active_tab, $zabilo_allowed_tabs, true)"));
  assert.ok(mainPhp.includes('zabilo-settings-tabs'));
  assert.ok(mainPhp.includes('name="zabilo_active_tab"'));
  assert.ok(mainPhp.includes('id="zabilo-active-tab-input"'));
  assert.ok(mainPhp.includes('activateZabiloTab'));

  const fnStart = mainPhp.indexOf('function zabilo_render_admin_page()');
  assert.ok(fnStart > -1, 'Expected zabilo_render_admin_page function');
  const expectedTabs = [
    'otp',
    'banners',
    'delivery',
    'version',
    'aqayepardakht',
    'zarinpal',
    'behpardakht',
  ];
  const formStart = mainPhp.indexOf('<form method="post"', fnStart);
  const formEnd = mainPhp.indexOf('</form>', formStart);
  assert.ok(formStart > -1 && formEnd > formStart, 'Expected single settings <form method="post" ...>');
  const formBlock = mainPhp.slice(formStart, formEnd);

  assert.ok(formBlock.includes('name="zabilo_save_btn"'));
  assert.ok(formBlock.includes('name="zabilo_active_tab"'));
  assert.ok(formBlock.includes('data-zabilo-tab="<?php echo esc_attr($tab_key); ?>"'));
  for (const key of expectedTabs) {
    assert.ok(mainPhp.includes(`'${key}'`), `Expected tab key ${key} in allowlist/meta`);
    assert.ok(
      formBlock.includes(`data-zabilo-panel="${key}"`),
      `Expected tab panel ${key} inside single settings form`
    );
  }
});

test('Behpardakht Mellat SOAP 1.1 gateway integrates safely alongside Aqayepardakht and ZarinPal without leaking credentials', async () => {
  const { getOnlineGatewayTitle, resolveAvailableOnlineGateways } = await import('./storeLogic');

  assert.equal(getOnlineGatewayTitle('behpardakht'), 'درگاه پرداخت آنلاین به‌پرداخت ملت');

  // 1. Multi-gateway config preserves all 3 providers, deduplicates, and fills fallback title
  const allThree = resolveAvailableOnlineGateways({
    onlineEnabled: true,
    provider: 'behpardakht',
    title: '',
    gateways: [
      { id: 'aqayepardakht', enabled: true, title: 'درگاه آقای پرداخت', sandbox: false },
      { id: 'zarinpal', enabled: true, title: 'درگاه زرین‌پال', sandbox: true },
      { id: 'behpardakht', enabled: true, title: '', sandbox: false },
      { id: 'behpardakht', enabled: false, title: 'Duplicate' },
    ],
  });
  assert.equal(allThree.length, 3);
  assert.equal(allThree[0]?.id, 'aqayepardakht');
  assert.equal(allThree[1]?.id, 'zarinpal');
  assert.equal(allThree[2]?.id, 'behpardakht');
  assert.equal(allThree[2]?.title, 'درگاه پرداخت آنلاین به‌پرداخت ملت');
  assert.equal(allThree[2]?.sandbox, false);

  // Legacy single-gateway fallback supports behpardakht
  const legacyBp = resolveAvailableOnlineGateways({
    onlineEnabled: true,
    provider: 'behpardakht',
    title: 'به‌پرداخت ملت',
    sandbox: false,
  });
  assert.equal(legacyBp.length, 1);
  assert.equal(legacyBp[0]?.id, 'behpardakht');

  // 2. Behpardakht order metadata maps cleanly (RefId, SaleReferenceId, CardHolderPan)
  const bpOrder = mapWooOrderToAppOrder({
    id: 9702,
    status: 'processing',
    payment_method: 'online',
    payment_method_title: 'درگاه پرداخت آنلاین به‌پرداخت ملت',
    total: '245000',
    meta_data: [
      { key: '_zabilo_gateway_provider', value: 'behpardakht' },
      { key: '_zabilo_bp_ref_id', value: '4E4A1B2C3D5E6F78' },
      { key: '_zabilo_bp_sale_reference_id', value: '123456789012' },
      { key: '_zabilo_bp_card_pan', value: '6104-33**-****-9876' },
    ],
    line_items: [],
  });
  assert.equal(bpOrder.gatewayProvider, 'behpardakht');
  assert.equal(bpOrder.gatewayTransId, '4E4A1B2C3D5E6F78');
  assert.equal(bpOrder.gatewayTrackingNumber, '123456789012');
  assert.equal(bpOrder.gatewayCardNumber, '6104-33**-****-9876');

  // 3. Cross-layer wiring & security invariants
  const checkoutSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CartCheckoutView.tsx'),
    'utf-8'
  );
  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const mainPhp = readZabiloBridgePluginPhp();

  assert.ok(checkoutSrc.includes("id === 'behpardakht'"));
  assert.ok(checkoutSrc.includes('PaymentGatewayLogo'));
  assert.ok(checkoutSrc.includes('getGatewayShortName'));
  assert.ok(checkoutSrc.includes('grid-cols-3'));
  assert.ok(apiSrc.includes("payload.paymentGateway === 'behpardakht'"));
  assert.ok(apiSrc.includes("paymentGateway === 'behpardakht'"));
  assert.ok(serverSrc.includes("gw.id === 'behpardakht'"));
  assert.ok(serverSrc.includes("body.paymentGateway === 'behpardakht'"));
  assert.ok(serverSrc.includes('AbortSignal.timeout(25000)'));

  assert.ok(mainPhp.includes('behpardakht_enabled'));
  assert.ok(mainPhp.includes('behpardakht_terminal_id'));
  assert.ok(mainPhp.includes('behpardakht_username'));
  assert.ok(mainPhp.includes('behpardakht_password'));
  assert.ok(mainPhp.includes("class_exists('SoapClient')"));
  assert.ok(mainPhp.includes('https://bpm.shaparak.ir/pgwchannel/services/pgw'));
  assert.ok(mainPhp.includes('https://bpm.shaparak.ir/pgwchannel/startpay.mellat'));
  assert.ok(mainPhp.includes('bpPayRequest'));
  assert.ok(mainPhp.includes('bpVerifyRequest'));
  assert.ok(mainPhp.includes('bpSettleRequest'));
  assert.ok(mainPhp.includes('bpReversalRequest'));
  assert.ok(mainPhp.includes('$amount_rial = $amount * 10;'));
  assert.ok(mainPhp.includes('zabilo_bp_verify_'));
  assert.ok(mainPhp.includes('zabilo_behpardakht_sign'));
  assert.ok(mainPhp.includes("'/payment/behpardakht/callback'"));
  assert.ok(mainPhp.includes('zabilo_behpardakht_verify_order('));
  assert.ok(mainPhp.includes('name="behpardakht_terminal_id"'));
  assert.ok(mainPhp.includes('name="behpardakht_username"'));
  assert.ok(mainPhp.includes('name="behpardakht_password"'));

  // Behpardakht credentials must NEVER appear in public /config JSON
  const configStart = mainPhp.indexOf("'payment'               => call_user_func");
  const configSlice = mainPhp.slice(configStart, configStart + 2000);
  assert.equal(configSlice.includes('behpardakht_terminal_id'), false);
  assert.equal(configSlice.includes('behpardakht_username'), false);
  assert.equal(configSlice.includes('behpardakht_password'), false);
  assert.equal(configSlice.includes('zarinpal_merchant_id'), false);
  assert.ok(configSlice.includes("'id'      => 'behpardakht'"));
});

test('Myket store compliance: strips REQUEST_INSTALL_PACKAGES, redirects Android updates solely to Myket, and hardens checkout submit UX', async () => {
  const {
    DEFAULT_MYKET_PACKAGE_NAME,
    DEFAULT_MYKET_WEB_URL,
    DEFAULT_MYKET_INTENT_URI,
    sanitizeSafeMyketStoreUrl,
    buildMyketStoreLinks,
    evaluateAppUpdate,
  } = await import('./storeLogic');

  assert.equal(DEFAULT_MYKET_PACKAGE_NAME, 'ir.zabilo.shop');
  assert.equal(DEFAULT_MYKET_WEB_URL, 'https://myket.ir/app/ir.zabilo.shop');
  assert.equal(DEFAULT_MYKET_INTENT_URI, 'myket://details?id=ir.zabilo.shop');

  assert.equal(
    sanitizeSafeMyketStoreUrl('https://myket.ir/app/ir.zabilo.shop'),
    'https://myket.ir/app/ir.zabilo.shop'
  );
  assert.equal(
    sanitizeSafeMyketStoreUrl('myket://details?id=ir.zabilo.shop'),
    'myket://details?id=ir.zabilo.shop'
  );
  assert.equal(sanitizeSafeMyketStoreUrl('https://zebilo.ir/app.apk'), undefined);
  assert.equal(sanitizeSafeMyketStoreUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeSafeMyketStoreUrl('http://myket.ir/app/ir.zabilo.shop'), undefined);

  assert.deepEqual(buildMyketStoreLinks('https://myket.ir/app/ir.zabilo.shop'), {
    packageName: 'ir.zabilo.shop',
    intentUri: 'myket://details?id=ir.zabilo.shop',
    webUrl: 'https://myket.ir/app/ir.zabilo.shop',
  });
  assert.deepEqual(buildMyketStoreLinks('https://evil.example/fake.apk'), {
    packageName: 'ir.zabilo.shop',
    intentUri: 'myket://details?id=ir.zabilo.shop',
    webUrl: 'https://myket.ir/app/ir.zabilo.shop',
  });

  // Same version as Myket build must NOT trigger startup update modal
  const currentOk = evaluateAppUpdate('2.9.8', {
    latestVersion: '2.9.8',
    minSupportedVersion: '1.0.0',
    forceUpdate: false,
    storeUrl: 'https://myket.ir/app/ir.zabilo.shop',
  });
  assert.equal(currentOk.hasUpdate, false);
  assert.equal(currentOk.storeUrl, 'https://myket.ir/app/ir.zabilo.shop');

  const modalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AppUpdateModal.tsx'),
    'utf-8'
  );
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const checkoutSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CartCheckoutView.tsx'),
    'utf-8'
  );
  const mainPhp = readZabiloBridgePluginPhp();
  const androidScript = fs.readFileSync(
    path.resolve(process.cwd(), 'scripts/configure-android.mjs'),
    'utf-8'
  );

  // Zero direct APK download flows in modal/app/android script
  assert.ok(modalSrc.includes('بروزرسانی از مایکت'));
  assert.equal(modalSrc.includes('دانلود فایل نصب مستقیم اندروید'), false);
  assert.equal(appSrc.includes('handleDownloadApkDirect'), false);
  assert.equal(appSrc.includes('startNativeApkUpdate'), false);
  assert.ok(appSrc.includes('openMyketStoreUpdate'));
  assert.ok(androidScript.includes('data android:scheme="myket"'));
  assert.ok(androidScript.includes('cleanedManifest'));
  assert.equal(androidScript.includes('REQUEST_INSTALL_PACKAGES" />'), false);
  assert.ok(mainPhp.includes('name="app_myket_url"'));
  assert.equal(mainPhp.includes('name="app_apk_url"'), false);

  // Checkout submit UX hardening
  assert.ok(checkoutSrc.includes('data-testid="proceed-to-checkout-btn"'));
  assert.ok(checkoutSrc.includes('data-testid="submit-order-btn"'));
  assert.ok(checkoutSrc.includes('ورود به {onlineGatewayTitle}'));
  assert.ok(checkoutSrc.includes('role="alert"'));
});

test('40. WordPress-managed promo bundles replace hardcoded seeds and validate server-side', () => {
  // Missing, non-array, or empty bundles must return [] (section hides cleanly)
  assert.deepEqual(normalizePromoBundles(undefined), []);
  assert.deepEqual(normalizePromoBundles(null), []);
  assert.deepEqual(normalizePromoBundles([]), []);

  // Disabled, empty-title, or itemless bundles are filtered out; discount clamped 0..50
  const normalized = normalizePromoBundles([
    {
      id: 'disabled-one',
      title: 'غیرفعال',
      subtitle: 'نباید نمایش داده شود',
      discountPercent: 15,
      enabled: false,
      items: [{ wpProductId: 101, quantity: 1 }],
    },
    {
      id: 'bad-empty-items',
      title: 'بدون محصول',
      subtitle: '',
      discountPercent: 10,
      enabled: true,
      items: [],
    },
    {
      id: 'bundle-ramsar!',
      title: 'سبد صبحانه رامسر',
      subtitle: 'شیر و پنیر محلی',
      discountPercent: 75,
      enabled: true,
      items: [
        { wpProductId: 201, quantity: 1 },
        { wpProductId: 201, quantity: 2 },
        { wpProductId: 202, quantity: 99 },
        { wpProductId: 0, quantity: 1 },
      ],
    },
  ]);

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0]?.id, 'bundle-ramsar');
  assert.equal(normalized[0]?.discountPercent, 50);
  assert.equal(normalized[0]?.items.length, 2);
  assert.equal(normalized[0]?.items[0]?.wpProductId, 201);
  assert.equal(normalized[0]?.items[0]?.quantity, 3);
  assert.equal(normalized[0]?.items[1]?.wpProductId, 202);
  assert.equal(normalized[0]?.items[1]?.quantity, 20);
  assert.equal(normalized[0]?.badge, '۵۰٪ تخفیف ترکیبی');

  // resolveBundleProducts rejects explicitly disabled bundles
  const sampleProducts: AppProduct[] = [
    {
      id: 201,
      wpProductId: 201,
      name: 'شیر محلی',
      subtitle: '۱ لیتر',
      categoryId: 'dairy',
      categoryName: 'لبنیات',
      price: 50000,
      rating: 0,
      reviewCount: 0,
      salesCount: 0,
      inStock: true,
      stockQuantity: 10,
      visualKey: 'dairy',
      description: '',
      specs: {
        brand: '',
        productType: '',
        weight: '',
        origin: '',
        expiry: '',
        storage: '',
      },
    },
  ];
  const disabledRes = resolveBundleProducts(
    {
      id: 'off',
      title: 'پکیج غیرفعال',
      subtitle: '',
      discountPercent: 10,
      enabled: false,
      items: [{ productId: 201, wpProductId: 201, quantity: 1 }],
    },
    sampleProducts
  );
  assert.equal(disabledRes.available, false);
  assert.equal(disabledRes.discountAmount, 0);

  // Structural checks: no default seed fallback, WP admin tab & server discount wired
  const seedSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/data/seedCatalog.ts'), 'utf-8');
  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const mainPhp = readZabiloBridgePluginPhp();

  assert.equal(seedSrc.includes('bundle-breakfast'), false);
  assert.equal(seedSrc.includes('bundle-kitchen'), false);
  assert.equal(seedSrc.includes('bundle-daily-milk'), false);
  assert.ok(seedSrc.includes('bundles: [],'));
  assert.ok(apiSrc.includes('bundles: normalizePromoBundles(raw.bundles)'));
  assert.ok(serverSrc.includes('bundles: normalizePromoBundles(raw.bundles)'));
  assert.ok(mainPhp.includes("'bundles'       => '۸. پکیج‌های اقتصادی'"));
  assert.ok(mainPhp.includes('zabilo_bundles_form_present'));
  assert.ok(mainPhp.includes('wp_ajax_zabilo_search_wc_products'));
  assert.ok(mainPhp.includes('zabilo_evaluate_order_bundle_discount'));
  assert.ok(mainPhp.includes('$active_bundles = zabilo_get_active_bundles_for_app($s);'));
  assert.ok(mainPhp.includes("'bundles'               => $active_bundles"));
});

test('41. Mobile catalog loads progressively with retries/compact JSON and splash eliminates white flash', () => {
  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const splashSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ZabiloAnimatedSplash.tsx'),
    'utf-8'
  );
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
  const androidScript = fs.readFileSync(
    path.resolve(process.cwd(), 'scripts/configure-android.mjs'),
    'utf-8'
  );
  const mainPhp = readZabiloBridgePluginPhp();

  // Catalog resilience & progressive first-paint
  assert.ok(apiSrc.includes('async function fetchJsonWithRetry'));
  assert.ok(apiSrc.includes("fullQs.set('compact', '1')"));
  assert.ok(apiSrc.includes('timeoutMs: 30000'));
  assert.ok(apiSrc.includes('onPartial?: (partial: CatalogResponse) => void'));
  assert.ok(appSrc.includes('Promise.allSettled([catalogTask, ordersTask, configTask])'));
  assert.ok(appSrc.includes('readCachedStoreCatalog(true)'));
  assert.ok(mainPhp.includes("$compact_mode = ($req->get_param('compact') === '1');"));
  assert.ok(mainPhp.includes('JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES'));
  assert.ok(mainPhp.includes('15 * MINUTE_IN_SECONDS'));

  // Seamless green launch (zero white flash)
  assert.ok(indexHtml.includes('background-color: #189708;'));
  assert.equal(indexHtml.includes('class="bg-[#F6FAF7]'), false);
  assert.ok(splashSrc.includes('onExitStart?.();'));
  assert.ok(appSrc.includes('onExitStart={handleSplashExitStart}'));
  assert.ok(appSrc.includes('uiBridge?.setSystemChrome?.(bgHex, lightBars)'));
  assert.ok(androidScript.includes('this.bridge.getWebView().setBackgroundColor(Color.parseColor("#189708"))'));
  assert.ok(androidScript.includes('injectThemeItems(stylesContent, \'AppTheme.NoActionBar\', greenThemeItems)'));
  assert.ok(androidScript.includes('<item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>'));
  assert.ok(androidScript.includes('class ZabiloNativeUiBridge'));
});

test('42. Empty WooCommerce categories (count <= 0) are excluded from API, HomeView, and CategoriesView', () => {
  assert.equal(isValidWooCategory({ id: 1, name: 'خالی', slug: 'empty', count: 0 }), false);
  assert.equal(isValidWooCategory({ id: 2, name: 'لبنیات', slug: 'dairy', count: 12 }), true);
  assert.equal(isValidWooCategory({ id: 3, name: 'نان', slug: 'bread' }), true);
  assert.equal(isValidWooCategory({ id: 4, name: 'دسته‌بندی نشده', slug: 'uncategorized', count: 5 }), false);

  const homeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HomeView.tsx'), 'utf-8');
  const catsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CategoriesView.tsx'), 'utf-8');
  const mainPhp = readZabiloBridgePluginPhp();

  assert.ok(homeSrc.includes('visibleCategories.map((cat)'));
  assert.ok(catsSrc.includes('nonEmptyCategories'));
  assert.ok(mainPhp.includes("'hide_empty' => true,"));
  assert.equal(mainPhp.includes("'hide_empty' => false,"), false);
});

test('43. Remote config (banners, bundles, slots) caches locally, retries with longer timeout, refuses fallback overwrite, and gets a head start on cold start', () => {
  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');

  // Local cache persistence for real plugin responses
  assert.ok(apiSrc.includes("remoteConfig: 'zabilo_remote_config_v1'"));
  assert.ok(apiSrc.includes('export function readCachedRemoteConfig()'));
  assert.ok(apiSrc.includes('function persistCachedRemoteConfig(cfg: ZabiloRemoteConfig)'));
  assert.ok(apiSrc.includes("if (typeof window === 'undefined' || !cfg.pluginDetected) return;"));

  // Longer timeout + retries + cached fallback in getRemoteConfig
  assert.ok(apiSrc.includes("'/api/store/remote-config'"));
  assert.ok(apiSrc.includes('{ timeoutMs: 18000, retries: 1, retryDelayMs: 700 }'));
  assert.ok(apiSrc.includes('{ timeoutMs: 18000, retries: 2, retryDelayMs: 900 }'));
  assert.ok(apiSrc.includes('return readCachedRemoteConfig() || SEED_REMOTE_CONFIG;'));

  // App hydrates from cache, never clobbers live config with fallback, and staggers catalogTask behind configTask
  assert.ok(appSrc.includes('() => initialCachedRemoteConfig || SEED_REMOTE_CONFIG'));
  assert.ok(appSrc.includes('loadedRemoteConfig.pluginDetected || !prev.pluginDetected'));
  assert.ok(appSrc.includes('await Promise.race(['));
  assert.ok(appSrc.includes('configTask,'));
  assert.ok(appSrc.includes('window.setTimeout(resolve, 4500)'));
});

test('44. Inline bundleProducts, targeted Store API bundle fallback, and NVMe static catalog snapshot eliminate missing bundles and PHP bottlenecks', () => {
  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const mainPhp = readZabiloBridgePluginPhp();

  // WP plugin inline bundle products + atomic static JSON snapshot
  assert.ok(mainPhp.includes('function zabilo_serialize_wc_product('));
  assert.ok(mainPhp.includes('function zabilo_get_bundle_products_for_app('));
  assert.ok(mainPhp.includes('function zabilo_write_static_catalog_snapshot('));
  assert.ok(mainPhp.includes('function zabilo_get_static_catalog_url('));
  assert.ok(mainPhp.includes("'bundleProducts'        => zabilo_get_bundle_products_for_app($active_bundles)"));
  assert.ok(mainPhp.includes("'staticCatalogUrl'      => $static_catalog_url"));
  assert.ok(mainPhp.includes('catalog-compact.json'));
  assert.ok(mainPhp.includes('LOCK_EX'));
  assert.ok(mainPhp.includes('AddOutputFilterByType DEFLATE application/json'));

  // Client API & server preserve bundleProducts and validate same-origin staticCatalogUrl
  assert.ok(apiSrc.includes('function sanitizeSameOriginStaticUrl('));
  assert.ok(apiSrc.includes("parsed.origin !== allowedOrigin || !parsed.pathname.endsWith('.json')"));
  assert.ok(apiSrc.includes('export async function fetchProductsByIds(ids: number[])'));
  assert.ok(apiSrc.includes('staticCatalogUrl?: string'));
  assert.ok(serverSrc.includes('bundleProducts:'));
  assert.ok(serverSrc.includes('staticCatalogUrl: sanitizeSafeUpdateUrl('));

  // App hydrates & preserves bundleProducts and fetches missing IDs independent of full catalog
  assert.ok(appSrc.includes('bundleProductsRef.current'));
  assert.ok(appSrc.includes('staticCatalogUrl: staticCatalogUrlRef.current'));
  assert.ok(appSrc.includes('fetchProductsByIds(missingBundleIds)'));
});

test('45. sortProductsInStockFirst preserves relative order, does not mutate, and is wired across all product list views', () => {
  const input = [
    { id: 1, inStock: false, label: 'oos-1' },
    { id: 2, inStock: true, label: 'in-1' },
    { id: 3, inStock: false, label: 'oos-2' },
    { id: 4, inStock: true, label: 'in-2' },
    { id: 5, inStock: true, label: 'in-3' },
  ];
  const sorted = sortProductsInStockFirst(input);
  assert.deepEqual(
    sorted.map((p) => p.id),
    [2, 4, 5, 1, 3]
  );
  // Does not mutate original array
  assert.deepEqual(
    input.map((p) => p.id),
    [1, 2, 3, 4, 5]
  );
  assert.deepEqual(sortProductsInStockFirst([]), []);
  assert.deepEqual(
    sortProductsInStockFirst([{ id: 9, inStock: false }]).map((p) => p.id),
    [9]
  );

  // Also guaranteed in searchCatalogProducts
  const outOfStockMilk = { ...milk, id: 901, inStock: false };
  const inStockMilk = { ...milk, id: 902, inStock: true, name: 'شیر تازه میهن ویژه' };
  const searchRes = searchCatalogProducts([outOfStockMilk, inStockMilk], 'شیر');
  assert.equal(searchRes[0]?.id, 902);
  assert.equal(searchRes[1]?.id, 901);

  for (const rel of [
    'src/components/HomeView.tsx',
    'src/components/SearchView.tsx',
    'src/components/QuickBuyView.tsx',
    'src/components/FavoritesModal.tsx',
  ]) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
    assert.ok(src.includes('sortProductsInStockFirst('), `Expected sortProductsInStockFirst in ${rel}`);
  }
});

test('46. Smart bundles (same-category auto-replace + personal smart bundle), 4-step checkout, compact 1-row shipping, and WP plugin toggles', () => {
  // Model 1: same-category auto-replacement when a bundle item is out of stock
  const dairyOos: AppProduct = {
    ...milk,
    id: 701,
    wpProductId: 7010,
    name: 'ماست کم‌چرب ویژه',
    categoryId: 'dairy',
    categoryName: 'لبنیات',
    inStock: false,
    price: 45000,
    salesCount: 10,
  };
  const dairyAltLow: AppProduct = {
    ...milk,
    id: 702,
    wpProductId: 7020,
    name: 'پنیر سفید صبحانه',
    categoryId: 'dairy',
    categoryName: 'لبنیات',
    inStock: true,
    price: 60000,
    salesCount: 5,
  };
  const dairyAltBest: AppProduct = {
    ...milk,
    id: 703,
    wpProductId: 7030,
    name: 'خامه صبحانه تازه',
    categoryId: 'dairy',
    categoryName: 'لبنیات',
    inStock: true,
    price: 50000,
    salesCount: 80,
  };
  const dairyFixed: AppProduct = {
    ...milk,
    id: 704,
    wpProductId: 7040,
    name: 'شیر پرچرب بطری',
    categoryId: 'dairy',
    categoryName: 'لبنیات',
    inStock: true,
    price: 30000,
    salesCount: 200,
  };
  const bundleSpec: PromoBundle = {
    id: 'bundle-smart-test',
    title: 'پکیج صبحانه هوشمند',
    subtitle: 'تست جایگزین',
    badge: '۱۰٪ تخفیف',
    discountPercent: 10,
    enabled: true,
    autoReplace: true,
    items: [
      { productId: dairyFixed.id, wpProductId: dairyFixed.wpProductId, categoryId: 'dairy', quantity: 1 },
      { productId: dairyOos.id, wpProductId: dairyOos.wpProductId, categoryId: 'dairy', quantity: 1 },
    ],
  };

  const catalog = [dairyFixed, dairyOos, dairyAltLow, dairyAltBest];
  const replaced = resolveBundleProducts(bundleSpec, catalog);
  assert.equal(replaced.available, true);
  assert.equal(replaced.missingCount, 0);
  assert.equal(replaced.replacedCount, 1);
  // Picks highest salesCount unused product in same category (dairyAltBest, not already-used dairyFixed)
  assert.deepEqual(
    replaced.matchedItems.map((m) => m.product.id),
    [dairyFixed.id, dairyAltBest.id]
  );
  assert.equal(replaced.originalTotal, 80000);
  assert.equal(replaced.discountAmount, 8000);
  assert.equal(replaced.finalPrice, 72000);

  // Refuses replacement when disabled on option or bundle
  const noReplaceOpt = resolveBundleProducts(bundleSpec, catalog, { autoReplace: false });
  assert.equal(noReplaceOpt.available, false);
  assert.equal(noReplaceOpt.missingCount, 1);
  assert.equal(noReplaceOpt.replacedCount, 0);

  const noReplaceBundle = resolveBundleProducts({ ...bundleSpec, autoReplace: false }, catalog);
  assert.equal(noReplaceBundle.available, false);
  assert.equal(noReplaceBundle.missingCount, 1);
  assert.equal(noReplaceBundle.replacedCount, 0);

  // Model 3: personal smart bundle built from non-cancelled past orders (only live in-stock items)
  const makeOrder = (id: string, status: AppOrder['status'], items: AppOrder['items']): AppOrder => ({
    id,
    orderNumber: id,
    wpSynced: true,
    createdAtLabel: '۱۴۰۵/۱۰/۰۱',
    createdAtIso: '2026-12-22T10:00:00.000Z',
    status,
    deliveryWindowLabel: '۱۰ تا ۱۳',
    paymentMethod: 'online',
    paymentMethodTitle: 'پرداخت آنلاین',
    addressLabel: 'خانه',
    addressLine: 'تهران، خیابان نمونه',
    customerName: 'مشتری تست',
    customerPhone: '09120000000',
    subtotal: 100000,
    totalAmount: 100000,
    shippingFee: 0,
    discountAmount: 0,
    items,
  });

  const orders: AppOrder[] = [
    makeOrder('o1', 'cancelled', [
      { productId: dairyAltLow.id, name: dairyAltLow.name, quantity: 9, unitPrice: 60000, visualKey: 'dairy' },
    ]),
    makeOrder('o2', 'completed', [
      { productId: dairyOos.id, name: dairyOos.name, quantity: 5, unitPrice: 45000, visualKey: 'dairy' }, // out of stock -> skipped
      { productId: dairyFixed.id, name: dairyFixed.name, quantity: 2, unitPrice: 30000, visualKey: 'dairy' },
      { productId: dairyAltBest.id, name: dairyAltBest.name, quantity: 1, unitPrice: 50000, visualKey: 'dairy' },
    ]),
    makeOrder('o3', 'completed', [
      { productId: dairyAltLow.id, name: dairyAltLow.name, quantity: 1, unitPrice: 60000, visualKey: 'dairy' },
    ]),
  ];

  const personal = buildPersonalSmartBundle(orders, catalog, { discountPercent: 5, limit: 3 });
  assert.ok(personal);
  assert.equal(personal.isPersonal, true);
  assert.equal(personal.available, true);
  assert.deepEqual(
    personal.matchedItems.map((m) => m.product.id),
    [dairyFixed.id, dairyAltBest.id, dairyAltLow.id]
  );
  assert.equal(personal.originalTotal, 140000);
  assert.equal(personal.discountAmount, 7000);
  assert.equal(personal.finalPrice, 133000);

  // Discount clamping + minimum 2 distinct in-stock items requirement
  const personalZero = buildPersonalSmartBundle(orders, catalog, { discountPercent: -10 });
  assert.ok(personalZero);
  assert.equal(personalZero.discountAmount, 0);
  assert.equal(personalZero.bundle.badge, 'پیشنهاد هوشمند');

  const onlyOneInStock = buildPersonalSmartBundle(
    [
      makeOrder('o4', 'completed', [
        { productId: dairyFixed.id, name: dairyFixed.name, quantity: 2, unitPrice: 30000, visualKey: 'dairy' },
      ]),
    ],
    catalog
  );
  assert.equal(onlyOneInStock, null);

  // Structural checks for 4-step checkout, compact 1-row shipping, and WP plugin smart bundle controls
  const cartSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CartCheckoutView.tsx'), 'utf-8');
  assert.ok(cartSrc.includes("'payment'"));
  assert.ok(cartSrc.includes('shipping-method-${method.id}'));
  assert.ok(cartSrc.includes('grid-cols-3'));
  assert.ok(cartSrc.includes('data-testid="proceed-to-payment-btn"'));
  assert.ok(cartSrc.includes('data-testid="submit-order-btn"'));

  const mainPhp = readZabiloBridgePluginPhp();
  assert.ok(mainPhp.includes('auto_replace_bundle_items'));
  assert.ok(mainPhp.includes('personal_bundle_enabled'));
  assert.ok(mainPhp.includes('personal_bundle_discount_percent'));
  assert.ok(mainPhp.includes("'personalBundle'"));
});

test('47. Category parent-child hierarchy (2-row Home roots + below-banner subcategories) and simplified refrigerated shipping notice', () => {
  const dairyRoot = mapWooCategoryToAppCategory({ id: 10, name: 'لبنیات', slug: 'dairy', count: 12, parent: 0 });
  const milkSub = mapWooCategoryToAppCategory({ id: 11, name: 'شیر و خامه', slug: 'milk-cream', count: 5, parent: 10 });
  const cheeseLeaf = mapWooCategoryToAppCategory({ id: 12, name: 'پنیر صبحانه', slug: 'cheese', count: 3, parent: 11 });
  const emptySub = mapWooCategoryToAppCategory({ id: 13, name: 'زیرمجموعه خالی', slug: 'empty-sub', count: 0, parent: 10 });
  const orphanChild = mapWooCategoryToAppCategory({ id: 21, name: 'تنقلات ویژه', slug: 'special-snacks', count: 4, parent: 999 });
  const allCats = [dairyRoot, milkSub, cheeseLeaf, emptySub, orphanChild];

  assert.equal(dairyRoot.parentId, undefined);
  assert.equal(milkSub.parentId, 10);

  // Root list shows strictly top-level parent categories (parent === 0 / undefined), never child subcategories
  assert.deepEqual(
    getRootCategories(allCats).map((c) => c.id),
    ['dairy']
  );

  // mergeCategoryParentIds restores parentId onto categories from older bridge/cache snapshots
  const strippedCats = allCats.map(({ parentId: _unused, ...rest }) => rest);
  const enriched = mergeCategoryParentIds(strippedCats, allCats);
  assert.deepEqual(
    getRootCategories(enriched).map((c) => c.id),
    ['dairy']
  );
  assert.equal(enriched.find((c) => c.id === 'milk-cream')?.parentId, 10);

  // Direct children omit empty subcategories
  assert.deepEqual(
    getChildCategories(allCats, dairyRoot).map((c) => c.id),
    ['milk-cream']
  );
  assert.deepEqual(
    getChildCategories(allCats, 'milk-cream').map((c) => c.id),
    ['cheese']
  );

  // Breadcrumb helper & full subtree filter targets
  assert.deepEqual(
    getCategoryAncestorTrail(allCats, 'cheese').map((c) => c.id),
    ['dairy', 'milk-cream', 'cheese']
  );
  assert.deepEqual(
    getCategoryTreeFilterTargets(allCats, 'dairy').map((c) => c.id),
    ['dairy', 'milk-cream', 'empty-sub', 'cheese']
  );

  // Structural checks
  const homeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HomeView.tsx'), 'utf-8');
  assert.ok(homeSrc.includes('grid-rows-2'));
  assert.ok(homeSrc.includes('onSelectCategory(cat.id)'));
  assert.equal(homeSrc.includes('data-testid="home-subcategories-section"'), false);
  assert.equal(homeSrc.includes('aria-label="مسیر دسته‌بندی"'), false);
  assert.ok(homeSrc.includes('getRootCategories(categories)'));

  const searchSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SearchView.tsx'), 'utf-8');
  assert.ok(searchSrc.includes('data-testid="category-subcategories-strip"'));
  assert.ok(searchSrc.includes('getChildCategories('));
  assert.ok(searchSrc.includes('getCategoryTreeFilterTargets('));

  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  assert.ok(apiSrc.includes('fetchAllDirectStoreCategories'));
  assert.ok(apiSrc.includes('mergeCategoryParentIds('));

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverSrc.includes('fetchAllStoreCategories'));
  assert.ok(serverSrc.includes('mergeCategoryParentIds('));

  const cartSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CartCheckoutView.tsx'), 'utf-8');
  assert.ok(cartSrc.includes('data-testid="cold-items-shipping-notice"'));
  assert.ok(cartSrc.includes('کالای یخچالی'));
  assert.equal(cartSrc.includes('زنجیره سرد'), false);

  const mainPhp = readZabiloBridgePluginPhp();
  assert.ok(mainPhp.includes("'parent' => (int) $t->parent,"));
});

test('Top discounted shelf, brand/price filters, skeleton loader, restock demand report, and abandoned-cart reminder wire cleanly', async () => {
  const {
    extractProductBrand,
    getAvailableBrands,
    getTopDiscountedProducts,
    matchesPriceFilter,
    PRICE_FILTER_OPTIONS,
  } = await import('./storeLogic');

  const mkProd = (overrides: Partial<import('./storeLogic').AppProduct>): import('./storeLogic').AppProduct => ({
    id: 1,
    name: 'کالا',
    subtitle: '',
    categoryId: 'dairy',
    categoryName: 'لبنیات',
    price: 100000,
    rating: 4,
    reviewCount: 10,
    salesCount: 1,
    inStock: true,
    stockQuantity: 10,
    visualKey: 'dairy',
    description: '',
    specs: { brand: '', productType: '', weight: '', origin: '', expiry: '', storage: '' },
    ...overrides,
  });

  const sampleProducts = [
    mkProd({
      id: 1,
      name: 'شیر کاله',
      price: 85000,
      discountPercent: 15,
      salesCount: 50,
      specs: { brand: 'کاله', productType: '', weight: '', origin: '', expiry: '', storage: '' },
    }),
    mkProd({
      id: 2,
      name: 'پنیر کاله',
      price: 140000,
      discountPercent: 30,
      salesCount: 10,
      specs: { brand: 'کاله', productType: '', weight: '', origin: '', expiry: '', storage: '' },
    }),
    mkProd({
      id: 3,
      name: 'ماست ناموجود پرتخفیف',
      price: 90000,
      discountPercent: 50,
      salesCount: 999,
      inStock: false,
      specs: { brand: 'رامک', productType: '', weight: '', origin: '', expiry: '', storage: '' },
    }),
    mkProd({
      id: 4,
      name: 'کره میهن',
      price: 260000,
      discountPercent: 30,
      salesCount: 40,
      specs: { brand: 'نامشخص', productType: '', weight: '', origin: '', expiry: '', storage: '' },
      attributeSpecs: [{ name: 'برند سازنده', value: 'میهن' }],
    }),
    mkProd({
      id: 5,
      name: 'نوشابه بدون تخفیف',
      price: 45000,
      discountPercent: 0,
      specs: { brand: '—', productType: '', weight: '', origin: '', expiry: '', storage: '' },
      attributeSpecs: [{ name: 'Brand', value: 'بدون برند' }],
    }),
  ];

  // Top discounted strictly excludes out-of-stock & 0% items and sorts by discount then sales
  const topDisc = getTopDiscountedProducts(sampleProducts, 10);
  assert.deepEqual(
    topDisc.map((p) => p.id),
    [4, 2, 1]
  );
  assert.equal(getTopDiscountedProducts(sampleProducts, 2).length, 2);

  // Brand extraction ignores placeholders and falls back to attributeSpecs
  assert.equal(extractProductBrand(sampleProducts[0]), 'کاله');
  assert.equal(extractProductBrand(sampleProducts[3]), 'میهن');
  assert.equal(extractProductBrand(sampleProducts[4]), '');

  // Available brands sorted by frequency desc then Persian alphabetical
  assert.deepEqual(getAvailableBrands(sampleProducts), ['کاله', 'رامک', 'میهن']);

  // Quick price filter options and matching
  assert.ok(PRICE_FILTER_OPTIONS.length >= 5);
  assert.equal(matchesPriceFilter(9999999, 0), true);
  assert.equal(matchesPriceFilter(85000, 100000), true);
  assert.equal(matchesPriceFilter(100000, 100000), true);
  assert.equal(matchesPriceFilter(140000, 100000), false);
  assert.equal(matchesPriceFilter(260000, 250000), false);
  assert.equal(matchesPriceFilter(260000, 500000), true);

  // Structural checks across frontend and WordPress plugin
  const homeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HomeView.tsx'), 'utf-8');
  assert.ok(homeSrc.includes('data-testid="home-discounted-shelf"'));
  assert.ok(homeSrc.includes('getTopDiscountedProducts(products, 12)'));
  assert.ok(homeSrc.includes('onlyDiscounted: true'));
  assert.ok(homeSrc.includes('min-h-[108px] sm:min-h-[126px]'));

  const searchSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SearchView.tsx'), 'utf-8');
  assert.ok(searchSrc.includes('initialOnlyDiscounted'));
  assert.ok(searchSrc.includes('data-testid="brand-filter-select"'));
  assert.ok(searchSrc.includes('data-testid="price-filter-select"'));
  assert.ok(searchSrc.includes('data-testid="category-loading-skeleton"'));
  assert.ok(searchSrc.includes('getAvailableBrands('));
  assert.ok(searchSrc.includes('matchesPriceFilter('));

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  assert.ok(appSrc.includes('searchInitOnlyDiscounted'));
  assert.ok(appSrc.includes('reportOutOfStockDemand('));
  assert.ok(appSrc.includes('sendCartHeartbeat('));

  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  assert.ok(apiSrc.includes('/wp-json/zabilo/v1/demand/restock'));
  assert.ok(apiSrc.includes('/wp-json/zabilo/v1/cart/heartbeat'));

  const mainPhp = readZabiloBridgePluginPhp();
  assert.ok(mainPhp.includes('* Version: 2.2.9'));
  assert.ok(mainPhp.includes("define('ZABILO_RESTOCK_DEMAND_OPTION', 'zabilo_restock_demand_stats');"));
  assert.ok(mainPhp.includes("define('ZABILO_ABANDONED_CARTS_OPTION', 'zabilo_abandoned_carts');"));
  assert.ok(mainPhp.includes("'/demand/restock'"));
  assert.ok(mainPhp.includes("'/cart/heartbeat'"));
  assert.ok(mainPhp.includes('zabilo_cron_abandoned_carts'));
  assert.ok(mainPhp.includes('zabilo_abandoned_cart_form_present'));
  assert.ok(mainPhp.includes('zabilo_clear_restock_demand'));
  assert.ok(mainPhp.includes('گزارش کالاهای ناموجودِ پرتقاضا'));
  assert.ok(mainPhp.includes('یادآوری خودکار سبد خرید رهاشده'));
});

test('49. Smart shopping list importer, send-to-other recipient, low-stock badge, and unit price labels work end-to-end', async () => {
  const {
    buildWooOrderPayload,
    calculateUnitPriceLabel,
    formatToman,
    getLowStockBadgeLabel,
    matchSmartShoppingList,
    parseSmartShoppingListText,
    validateOtherRecipient,
  } = await import('./storeLogic');

  const mkProd = (overrides: Partial<import('./storeLogic').AppProduct>): import('./storeLogic').AppProduct => ({
    id: 1,
    name: 'کالا',
    subtitle: '',
    categoryId: 'dairy',
    categoryName: 'لبنیات',
    price: 100000,
    rating: 4,
    reviewCount: 10,
    salesCount: 1,
    inStock: true,
    stockQuantity: 10,
    visualKey: 'dairy',
    description: '',
    specs: { brand: '', productType: '', weight: '', origin: '', expiry: '', storage: '' },
    ...overrides,
  });

  // Low-stock badge
  assert.equal(getLowStockBadgeLabel(mkProd({ stockQuantity: 3 })), 'تنها ۳ عدد مانده');
  assert.equal(getLowStockBadgeLabel(mkProd({ stockQuantity: 5 })), 'تنها ۵ عدد مانده');
  assert.equal(getLowStockBadgeLabel(mkProd({ stockQuantity: 6 })), null);
  assert.equal(getLowStockBadgeLabel(mkProd({ stockQuantity: 0 })), null);
  assert.equal(getLowStockBadgeLabel(mkProd({ stockQuantity: 2, inStock: false })), null);

  // Unit price label
  assert.equal(
    calculateUnitPriceLabel(mkProd({ name: 'پنیر سفید ۵۰۰ گرمی', price: 90000 })),
    `هر کیلو: ${formatToman(180000)}`
  );
  assert.equal(
    calculateUnitPriceLabel(mkProd({ name: 'شیر بطری', price: 60000, specs: { brand: '', productType: '', weight: '۱.۵ لیتر', origin: '', expiry: '', storage: '' } })),
    `هر لیتر: ${formatToman(40000)}`
  );
  assert.equal(
    calculateUnitPriceLabel(mkProd({ name: 'ادویه فلفل سیاه 50 گرم', price: 45000 })),
    `هر ۱۰۰ گرم: ${formatToman(90000)}`
  );
  assert.equal(
    calculateUnitPriceLabel(mkProd({ name: 'شیر ۱ لیتر', price: 50000 })),
    null
  );
  assert.equal(
    calculateUnitPriceLabel(mkProd({ name: 'پنیر ۵۰۰ گرمی', price: 90000, inStock: false })),
    null
  );

  // Smart shopping list text parser
  const parsed = parseSmartShoppingListText('شیر ۲ عدد، 3 عدد پنیر خامه‌ای\nنان بربری\n1 لیتری دوغ\n• تخم مرغ x2');
  assert.equal(parsed.length, 5);
  assert.deepEqual(parsed[0], { raw: 'شیر ۲ عدد', query: 'شیر', quantity: 2 });
  assert.deepEqual(parsed[1], { raw: '3 عدد پنیر خامه‌ای', query: 'پنیر خامه‌ای', quantity: 3 });
  assert.deepEqual(parsed[2], { raw: 'نان بربری', query: 'نان بربری', quantity: 1 });
  assert.deepEqual(parsed[3], { raw: '1 لیتری دوغ', query: '1 لیتری دوغ', quantity: 1 });
  assert.equal(parsed[4].quantity, 2);

  const catalog = [
    mkProd({ id: 101, name: 'شیر پرچرب کاله', inStock: true }),
    mkProd({ id: 102, name: 'شیر کم چرب ناموجود', inStock: false }),
    mkProd({ id: 103, name: 'پنیر خامه‌ای ویلی', inStock: true }),
  ];
  const matched = matchSmartShoppingList('شیر ۲ عدد، پنیر، پیتزا', catalog, 3);
  assert.equal(matched[0].selectedProductId, 101);
  assert.equal(matched[0].quantity, 2);
  assert.equal(matched[0].checked, true);
  assert.equal(matched[1].selectedProductId, 103);
  assert.equal(matched[2].selectedProductId, null);
  assert.equal(matched[2].checked, false);

  // Persian multi-token, glued suffix, extra word, Arabic diacritics, cross-field brand, and partial fallback
  const trickyDairy = [
    mkProd({ id: 201, name: 'پک پنیر خامه ای کاله ویلی ۲۰۰ گرمی', inStock: true }),
    mkProd({ id: 202, name: 'پنير خامهای (ويلی) کم چرب', inStock: true }),
    mkProd({
      id: 203,
      name: 'پک پنیر خامه‌ای و کره مهگل',
      specs: { brand: 'ویلی', productType: '', weight: '', origin: '', expiry: '', storage: '' },
      inStock: true,
    }),
    mkProd({ id: 204, name: 'پنیر خامه‌ای کاله', inStock: true }),
  ];
  const wiliMatched = matchSmartShoppingList('پنیر خامه ای ویلی', trickyDairy, 5);
  assert.equal(wiliMatched[0].isPartialMatch, false);
  assert.deepEqual(
    wiliMatched[0].matches.map((m) => m.id).sort((a, b) => a - b),
    [201, 202, 203]
  );
  // Also handles reordered tokens
  const reordered = matchSmartShoppingList('پنیر ویلی خامه ای', [trickyDairy[0]], 3);
  assert.equal(reordered[0].selectedProductId, 201);
  assert.equal(reordered[0].isPartialMatch, false);
  // Handles partial fallback when exact brand is absent
  const partial = matchSmartShoppingList('پنیر خامه ای میهن', [trickyDairy[3]], 3);
  assert.equal(partial[0].selectedProductId, 204);
  assert.equal(partial[0].isPartialMatch, true);

  // Send-to-other recipient validation & mapping
  assert.equal(validateOtherRecipient(false, '', '').ok, true);
  assert.equal(validateOtherRecipient(true, 'آ', '09123456789').ok, false);
  assert.equal(validateOtherRecipient(true, 'رضا محمدی', '12345').ok, false);
  const okRecip = validateOtherRecipient(true, 'رضا محمدی', '۰۹۱۲۳۴۵۶۷۸۹');
  assert.equal(okRecip.ok, true);
  assert.equal(okRecip.normalizedPhone, '09123456789');

  const wooPayload = buildWooOrderPayload({
    customerName: 'علی',
    customerPhone: '09111111111',
    address: { id: 'a1', label: 'خانه', addressLine: 'خیابان امام', city: 'رامسر', lat: 36.9, lng: 50.6 },
    deliverySlot: { id: 's1', dayLabel: 'امروز', timeLabel: '۱۸ تا ۲۰' },
    paymentMethod: 'online',
    isOtherRecipient: true,
    recipientName: 'رضا محمدی',
    recipientPhone: '09123456789',
    items: [{ product: catalog[0], quantity: 1 }],
    shippingFee: 0,
    discountAmount: 0,
  });
  assert.ok(wooPayload.meta_data.some((m) => m.key === '_zabilo_is_other_recipient' && m.value === '1'));
  assert.ok(wooPayload.meta_data.some((m) => m.key === '_zabilo_recipient_name' && m.value === 'رضا محمدی'));
  assert.ok(wooPayload.meta_data.some((m) => m.key === '_zabilo_recipient_phone' && m.value === '09123456789'));

  const mappedOrder = mapWooOrderToAppOrder({
    id: 9901,
    status: 'processing',
    total: '100000',
    meta_data: wooPayload.meta_data,
    line_items: [],
  });
  assert.equal(mappedOrder.isOtherRecipient, true);
  assert.equal(mappedOrder.recipientName, 'رضا محمدی');
  assert.equal(mappedOrder.recipientPhone, '09123456789');

  // Structural checks
  const quickBuySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuickBuyView.tsx'), 'utf-8');
  assert.ok(quickBuySrc.includes('data-testid="smart-shopping-list-card"'));
  assert.ok(quickBuySrc.includes('matchSmartShoppingList('));
  assert.ok(quickBuySrc.includes('onSearchRemoteProducts'));
  assert.ok(quickBuySrc.includes('line-clamp-2 min-h-[36px]'));

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  assert.ok(appSrc.includes('onSearchRemoteProducts='));

  const cartSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CartCheckoutView.tsx'), 'utf-8');
  assert.ok(cartSrc.includes('data-testid="other-recipient-toggle"'));
  assert.ok(cartSrc.includes('validateOtherRecipient('));

  const ordersSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OrdersView.tsx'), 'utf-8');
  assert.ok(ordersSrc.includes('selectedOrder.isOtherRecipient'));

  const detailSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ProductDetailView.tsx'), 'utf-8');
  assert.ok(detailSrc.includes('calculateUnitPriceLabel('));
  assert.ok(detailSrc.includes('getLowStockBadgeLabel('));

  const homeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HomeView.tsx'), 'utf-8');
  assert.ok(homeSrc.includes('getLowStockBadgeLabel('));
  assert.ok(homeSrc.includes('text-[13px] font-bold text-slate-900 leading-[19px] line-clamp-2 min-h-[38px]'));

  const searchSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SearchView.tsx'), 'utf-8');
  assert.ok(searchSrc.includes('getLowStockBadgeLabel('));
  assert.ok(searchSrc.includes('calculateUnitPriceLabel('));
  assert.ok(searchSrc.includes('text-[13px] font-bold text-slate-900 leading-[19px] line-clamp-2 min-h-[38px]'));

  const mainPhp = readZabiloBridgePluginPhp();
  assert.ok(mainPhp.includes('* Version: 2.2.9'));
  assert.ok(mainPhp.includes('_zabilo_is_other_recipient'));
  assert.ok(mainPhp.includes('_zabilo_recipient_name'));
  assert.ok(mainPhp.includes('_zabilo_recipient_phone'));
});

test('WP plugin is cleanly modularized into domain files under includes/ with conditional is_admin() loading and zero duplicate functions', () => {
  const pluginDir = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const mainPhp = fs.readFileSync(path.join(pluginDir, 'zabilo-wp-bridge.php'), 'utf-8');
  const mainLines = mainPhp.split('\n').length;

  assert.ok(mainLines < 150, `Expected lightweight bootstrap under 150 lines, got ${mainLines}`);
  assert.ok(mainPhp.includes('Version: 2.2.9'));
  assert.ok(mainPhp.includes("if (is_admin()) {"));
  assert.ok(mainPhp.includes("require_once __DIR__ . '/includes/admin-pages.php';"));

  const expectedModules = [
    'core-catalog.php',
    'auth-customers.php',
    'wallet-referrals.php',
    'courier.php',
    'orders-cron.php',
    'payments.php',
    'ai-assistant.php',
    'rest-api.php',
    'admin-pages.php',
  ];

  const declaredFunctions = new Map<string, string>();
  for (const file of ['zabilo-wp-bridge.php', ...expectedModules.map((m) => `includes/${m}`)]) {
    const fullPath = path.join(pluginDir, file);
    assert.ok(fs.existsSync(fullPath), `Missing plugin module: ${file}`);
    const content = fs.readFileSync(fullPath, 'utf-8');
    assert.ok(content.startsWith('<?php'), `${file} must start with <?php`);
    assert.ok(content.includes("if (!defined('ABSPATH'))"), `${file} must guard ABSPATH`);

    if (file !== 'zabilo-wp-bridge.php') {
      assert.ok(
        mainPhp.includes(`'/${file}'`),
        `Bootstrap must reference ${file}`
      );
    }

    for (const match of content.matchAll(/^function\s+(zabilo_[a-z0-9_]+)\s*\(/gm)) {
      const fnName = match[1];
      assert.ok(
        !declaredFunctions.has(fnName),
        `Duplicate PHP function ${fnName} in ${file} and ${declaredFunctions.get(fnName)}`
      );
      declaredFunctions.set(fnName, file);
    }
  }
});

test('51. Cashback settings are configurable in WP Admin, served via /config, calculated server-side, and credited idempotently on completed orders', () => {
  const seedSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/data/seedCatalog.ts'), 'utf-8');
  assert.match(seedSrc, /cashback:\s*\{\s*enabled:\s*false,/);

  const phpSource = readZabiloBridgePluginPhp();
  assert.ok(phpSource.includes("'cashback_enabled'          => false"));
  assert.ok(phpSource.includes("'cashback_percent'          => 3"));
  assert.ok(phpSource.includes("'cashback_min_order_amount' => 250000"));
  assert.ok(phpSource.includes("'cashback_max_per_order'    => 50000"));
  assert.ok(phpSource.includes("'cashback_expiry_days'      => 14"));
  assert.ok(phpSource.includes('function zabilo_build_cashback_config('));
  assert.ok(phpSource.includes('function zabilo_calculate_order_cashback('));
  assert.ok(phpSource.includes("'cashback'              => zabilo_build_cashback_config(),"));
  assert.ok(phpSource.includes('$cashback_eval = zabilo_calculate_order_cashback($subtotal);'));
  assert.ok(phpSource.includes("add_action('woocommerce_order_status_completed', 'zabilo_maybe_credit_cashback_on_completed_order'"));
  assert.ok(phpSource.includes("$idem_key = 'cashback_order_' . $order_id;"));
  assert.ok(phpSource.includes("'_zabilo_cashback_credited'"));
  assert.ok(phpSource.includes("zabilo_manage_cashback_settings"));
  assert.ok(phpSource.includes("array_merge($existing_cfg, array("));
});

test('52. Zebilo AI (GapGPT / OpenAI-compatible) parses budgets, normalizes URLs, rejects fake/OOS IDs, attaches real cheaper alternatives, and keeps keys server-side', () => {
  assert.equal(normalizeOpenAiCompatibleBaseUrl('https://api.gapgpt.app'), 'https://api.gapgpt.app/v1');
  assert.equal(normalizeOpenAiCompatibleBaseUrl('https://api.gapgpt.ir/v1/'), 'https://api.gapgpt.ir/v1');
  assert.equal(normalizeOpenAiCompatibleBaseUrl('https://api.gapgpt.app/v1/chat/completions'), 'https://api.gapgpt.app/v1');

  assert.equal(extractBudgetTomanFromText('برای ۴ نفر با بودجه ۲ میلیون تومان'), 2_000_000);
  assert.equal(extractBudgetTomanFromText('خرید یک هفته زیر دو میلیون'), 2_000_000);
  assert.equal(extractBudgetTomanFromText('سبد صبحانه اقتصادی تا ۵۰۰ هزار تومان'), 500_000);
  assert.equal(extractBudgetTomanFromText('حداکثر 1,500,000 تومان'), 1_500_000);

  const fenced = extractJsonObjectFromAiText('```json\n{"reply":"سلام","items":[{"productId":1,"quantity":2}]}\n```');
  assert.equal(fenced?.reply, 'سلام');
  assert.ok(Array.isArray(fenced?.items));

  const expensiveMilk: AppProduct = { ...milk, id: 901, categoryId: 'dairy', price: 48000, inStock: true, stockQuantity: 5 };
  const cheapMilk: AppProduct = { ...milk, id: 902, categoryId: 'dairy', price: 32000, inStock: true, stockQuantity: 10 };
  const oosMilk: AppProduct = { ...milk, id: 903, categoryId: 'dairy', price: 20000, inStock: false, stockQuantity: 0 };

  const compact = selectCompactCatalogForAi([expensiveMilk, cheapMilk, oosMilk], 'شیر', 50);
  assert.equal(compact.length, 2);
  assert.ok(compact.every((c) => c.id !== 903));

  const verified = verifyAndBuildAiSuggestedCart(
    {
      reply: 'سبد آماده شد',
      items: [
        { productId: 901, quantity: 3, price: 1, reason: 'شیر تازه' }, // fake client/AI price must be ignored
        { productId: 903, quantity: 1 }, // OOS must be dropped
        { productId: 999999, quantity: 1 }, // hallucinated ID must be dropped
      ],
    },
    [expensiveMilk, cheapMilk, oosMilk],
    100_000
  );

  assert.equal(verified.items.length, 1);
  assert.equal(verified.items[0].unitPrice, 48000);
  assert.equal(verified.totalPrice, 144000);
  assert.equal(verified.overBudget, true);
  assert.equal(verified.items[0].cheaperAlternative?.id, 902);

  // Security hygiene: never expose API key in client-side source
  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  const viewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AiAssistantView.tsx'), 'utf-8');
  assert.equal(apiSrc.includes('GAPGPT_API_KEY'), false);
  assert.equal(viewSrc.includes('GAPGPT_API_KEY'), false);

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverSrc.includes("app.get('/api/ai/status'"));
  assert.ok(serverSrc.includes("app.post('/api/ai/assistant'"));
  assert.ok(serverSrc.includes('process.env.GAPGPT_API_KEY'));
  assert.ok(serverSrc.includes('process.env.GAPGPT_BASE_URL'));

  const phpSource = readZabiloBridgePluginPhp();
  assert.ok(phpSource.includes("register_rest_route('zabilo/v1', '/ai/assistant'"));
  assert.ok(phpSource.includes('function zabilo_render_ai_assistant_page('));
  assert.ok(phpSource.includes('function zabilo_test_ai_connection('));
});

test('53. Zebilo AI prioritizes raw recipe ingredients over ready-made final products on cooking and baking requests', () => {
  const cakeQuery = 'من میخوام یه کیک وانیلی بپزم، مواد اولیه کیک رو برام اضافه کن';
  assert.equal(isAiCookingOrBakingIntent(cakeQuery), true);
  assert.equal(isAiCookingOrBakingIntent('دو تا شیر میخوام'), false);

  const mkItem = (id: number, name: string, categoryName: string, price: number): AppProduct => ({
    ...milk,
    id,
    name,
    categoryId: categoryName,
    categoryName,
    price,
    inStock: true,
    stockQuantity: 10,
  });

  const mixedCatalog: AppProduct[] = [
    mkItem(1, 'کیک وانیلی آماده ۲ عددی', 'کیک و شیرینی', 65000),
    mkItem(2, 'آرد سفید قنادی ۱ کیلویی', 'لوازم قنادی', 42000),
    mkItem(3, 'شکر سفید ۱ کیلویی', 'مواد غذایی', 49000),
    mkItem(4, 'تخم مرغ ۱۵ عددی', 'تخم مرغ و لبنیات', 98000),
    mkItem(5, 'وانیل شکری ۵۰ گرمی', 'لوازم قنادی', 28000),
    mkItem(6, 'بکینگ پودر ۵۰ گرمی', 'لوازم قنادی', 22000),
    mkItem(7, 'روغن مایع آفتابگردان', 'روغن', 85000),
    mkItem(8, 'شیر کم چرب ۱ لیتری', 'لبنیات', 36000),
  ];

  const compact = selectCompactCatalogForAi(mixedCatalog, cakeQuery, 30);
  const topIds = compact.map((c) => c.id);
  const firstSeven = topIds.slice(0, 7);

  // All 7 baking ingredients must be present and ready-made vanilla cake must be excluded entirely
  for (const ingredientId of [2, 3, 4, 5, 6, 7, 8]) {
    assert.ok(
      topIds.includes(ingredientId),
      `Expected baking ingredient #${ingredientId} to be included, got ${topIds.join(',')}`
    );
  }
  assert.equal(
    topIds.includes(1),
    false,
    `Ready-made vanilla cake must be excluded when user asks to bake a cake, got ${topIds.join(',')}`
  );

  // With >30 items (neutral fillers + ingredients + ready-made cake), cake must remain excluded
  const fillers = Array.from({ length: 30 }, (_, i) => mkItem(100 + i, `مایع ظرفشویی ${i + 1}`, 'شوینده', 45000));
  const largeCompact = selectCompactCatalogForAi([...mixedCatalog, ...fillers], cakeQuery, 30);
  assert.equal(largeCompact.length, 30);
  assert.equal(
    largeCompact.some((c) => c.id === 1),
    false,
    'Ready-made vanilla cake must never enter compact catalog on cooking intent'
  );

  // Server & WordPress plugin prompt & intent parity
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverSrc.includes('selectCatalogByAiSearchPlan'));
  assert.ok(serverSrc.includes('محصول آماده'));

  const aiPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/ai-assistant.php'),
    'utf-8'
  );
  assert.ok(aiPhp.includes('function zabilo_is_ai_cooking_intent('));
  assert.ok(aiPhp.includes('محصول آماده'));
});

test('54. Zebilo AI uses 2-step search planning and balanced multi-bucket retrieval across >500 products without dropping drinks or snacks', () => {
  const mkItem = (
    id: number,
    name: string,
    categoryName: string,
    categoryNames: string[],
    price: number,
    salesCount = 1
  ): AppProduct => ({
    ...milk,
    id,
    name,
    categoryId: categoryName,
    categoryName,
    categoryNames,
    price,
    salesCount,
    inStock: true,
    stockQuantity: 10,
  });

  // Simulate a real 600+ product store where drinks sit past index 550 and don't literally say "نوشیدنی" in their names
  const hugeCatalog: AppProduct[] = [];
  for (let i = 1; i <= 540; i += 1) {
    hugeCatalog.push(mkItem(i, `چیپس نمکی مدل ${i}`, 'چیپس و پفک', ['تنقلات', 'چیپس و پفک'], 28000, 100));
  }
  hugeCatalog.push(mkItem(601, 'کوکاکولا خانواده ۱.۵ لیتری', 'نوشابه', ['نوشابه', 'نوشیدنی'], 42000, 5));
  hugeCatalog.push(mkItem(602, 'دلستر هلو ۱ لیتری بهنوش', 'ماءالشعیر', ['ماءالشعیر'], 39000, 3));
  hugeCatalog.push(mkItem(603, 'آبمیوه انبه سن ایچ', 'آبمیوه', ['آبمیوه'], 55000, 2));
  hugeCatalog.push(mkItem(604, 'پفک نمکی مینو', 'پفک', ['تنقلات'], 18000, 10));

  const categories = summarizeCatalogCategoriesForAi(hugeCatalog, 50);
  assert.ok(categories.some((c) => c.startsWith('نوشابه (')));
  assert.ok(categories.some((c) => c.startsWith('ماءالشعیر (')));
  assert.ok(categories.some((c) => c.startsWith('آبمیوه (')));

  const query = 'مهمان دارم نوشیدنی و تنقلات برام بچین';
  const fallbackPlan = buildFallbackAiSearchPlan(query, hugeCatalog);
  const normalizedPlan = normalizeAiCatalogSearchPlan(
    {
      needsProducts: true,
      intent: 'guest_hosting',
      excludeReadyMade: false,
      selectedCategories: ['نوشابه', 'ماءالشعیر', 'آبمیوه', 'چیپس و پفک'],
      searchTerms: ['کوکاکولا', 'دلستر', 'آبمیوه', 'چیپس', 'پفک'],
    },
    query,
    hugeCatalog
  );

  for (const plan of [fallbackPlan, normalizedPlan]) {
    const { compact } = selectCatalogByAiSearchPlan(hugeCatalog, plan, query, 40);
    const ids = compact.map((c) => c.id);
    assert.ok(ids.includes(601), 'Must include Coca-Cola past index 500');
    assert.ok(ids.includes(602), 'Must include Delster even without literal word نوشیدنی');
    assert.ok(ids.includes(603), 'Must include Sunich juice even without literal word نوشیدنی');
    assert.ok(compact.some((c) => c.cat === 'چیپس و پفک' || c.id === 604), 'Must also include snacks for balanced hosting cart');
  }

  // Client, Express server, and WP plugin must all search beyond 500 items and wire 2-step planner
  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  assert.equal(apiSrc.includes('.slice(0, 500)'), false, 'zabiloApi must not truncate catalog to 500 items');
  assert.ok(apiSrc.includes('slice(0, 3000)'));
  assert.ok(apiSrc.includes('categoryNames'));

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverSrc.includes('summarizeCatalogCategoriesForAi('));
  assert.ok(serverSrc.includes('normalizeAiCatalogSearchPlan('));
  assert.ok(serverSrc.includes("aiCatalogJsonParser = express.json({ limit: '4mb' })"));

  const aiPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/ai-assistant.php'),
    'utf-8'
  );
  assert.ok(aiPhp.includes('function zabilo_ai_load_full_instock_catalog('));
  assert.ok(aiPhp.includes('function zabilo_ai_plan_catalog_search('));
  assert.ok(aiPhp.includes('function zabilo_ai_select_catalog_by_plan('));
  assert.ok(aiPhp.includes('wc_get_product($pid)'));
  assert.equal(aiPhp.includes("'limit'        => 500"), false);
});

test('55. Zebilo AI cost optimizations: compact pipe-delimited catalog, smart planner gate, and 30-min response cache parity', () => {
  // 1. formatCompactCatalogLinesForAi strips pipes/newlines, trims name to 48 chars, and cuts size >75% vs verbose JSON
  const sampleItems = Array.from({ length: 220 }, (_, i) => ({
    id: 1000 + i,
    name: i === 0
      ? 'چیپس|نمکی\nفوق‌العاده ترد و خوشمزه با طعم سرکه و نمک مخصوص مهمانی خانواده بزرگ'
      : `نوشابه کوکاکولا خانواده ${i + 1}`,
    cat: 'نوشیدنی‌ها',
    price: 42000 + i * 100,
  }));

  const firstCompactLine = formatCompactCatalogLinesForAi([sampleItems[0]]);
  const parts = firstCompactLine.split('|');
  assert.equal(parts.length, 3, 'Compact line must have strictly id|name|price segments');
  assert.equal(parts[0], '1000');
  assert.equal(parts[1].includes('\n'), false);
  assert.equal(parts[1].includes('\r'), false);
  assert.ok(parts[1].length <= 48, `Trimmed name length ${parts[1].length} must be <= 48`);
  assert.equal(parts[2], '42000');

  const verboseJson = JSON.stringify(
    sampleItems.map((p) => ({ id: p.id, name: p.name, category: p.cat, price: p.price }))
  );
  const compact70 = formatCompactCatalogLinesForAi(sampleItems.slice(0, 70));
  const savingsRatio = 1 - compact70.length / verboseJson.length;
  assert.ok(
    savingsRatio > 0.75,
    `Expected >75% char reduction vs 220-item JSON, got ${(savingsRatio * 100).toFixed(1)}%`
  );

  // 2. summarizeCatalogCategoriesForAi supports count-free labels for compact planner prompts
  const catProducts: AppProduct[] = [
    { ...milk, id: 1, categoryId: 'drinks', categoryName: 'نوشیدنی‌ها', categoryNames: ['نوشیدنی‌ها'], inStock: true },
    { ...milk, id: 2, categoryId: 'snacks', categoryName: 'تنقلات', categoryNames: ['تنقلات'], inStock: true },
  ];
  const withCounts = summarizeCatalogCategoriesForAi(catProducts, 10, true);
  const withoutCounts = summarizeCatalogCategoriesForAi(catProducts, 10, false);
  assert.ok(withCounts.every((c) => /\(\d+\)$/.test(c)));
  assert.ok(withoutCounts.every((c) => !/\(\d+\)$/.test(c)));

  // 3. shouldRunAiSearchPlanner skips LLM planner when local intent/matches are already strong
  const hostingPlan = buildFallbackAiSearchPlan('تنقلات و نوشیدنی برای مهمانی ۶ نفره', catProducts);
  assert.equal(
    shouldRunAiSearchPlanner('تنقلات و نوشیدنی برای مهمانی ۶ نفره', hostingPlan, 2, 24),
    false,
    'Clear guest hosting request with strong local matches must skip LLM planner call'
  );
  const shortDirectPlan = buildFallbackAiSearchPlan('شیر کم چرب', catProducts);
  assert.equal(
    shouldRunAiSearchPlanner('شیر کم چرب', shortDirectPlan, 1, 12),
    false,
    'Crisp short item query with solid local matches must skip LLM planner call'
  );
  const ambiguousPlan = buildFallbackAiSearchPlan('یه غذای سبک و رژیمی برای شام تابستانی بدون قند میخوام', catProducts);
  assert.equal(
    shouldRunAiSearchPlanner('یه غذای سبک و رژیمی برای شام تابستانی بدون قند میخوام', ambiguousPlan, 0, 2),
    true,
    'Ambiguous long query with weak local matches must still invoke LLM planner'
  );

  // 4. Server & WP plugin parity for compact format, cache, planner gate, and capped tokens/items
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverSrc.includes('aiResponseCache'));
  assert.ok(serverSrc.includes('shouldRunAiSearchPlanner('));
  assert.ok(serverSrc.includes('formatCompactCatalogLinesForAi('));
  assert.ok(serverSrc.includes('id|نام|تومان'));
  assert.ok(serverSrc.includes('maxTokens: 700'));

  const aiPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/ai-assistant.php'),
    'utf-8'
  );
  assert.ok(aiPhp.includes("'max_catalog_items' => 70"));
  assert.ok(aiPhp.includes('zabilo_ai_ans_'));
  assert.ok(aiPhp.includes('$skip_planner'));
  assert.ok(aiPhp.includes('id|نام|تومان'));
  assert.ok(aiPhp.includes("'max_tokens'  => 700"));
});

test('56. Zebilo AI supports Google AI Studio (/v1beta/openai + @google/genai Interactions API) and master enable/disable toggles', () => {
  // 1. Google AI Studio OpenAI-compatible URL must NOT get an extra /v1 suffix
  assert.equal(
    normalizeOpenAiCompatibleBaseUrl('https://generativelanguage.googleapis.com/v1beta/openai/'),
    'https://generativelanguage.googleapis.com/v1beta/openai'
  );
  assert.equal(
    normalizeOpenAiCompatibleBaseUrl('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'),
    'https://generativelanguage.googleapis.com/v1beta/openai'
  );
  // Standard GapGPT root still gets /v1 appended
  assert.equal(
    normalizeOpenAiCompatibleBaseUrl('https://api.gapgpt.app'),
    'https://api.gapgpt.app/v1'
  );

  // 2. Server wires @google/genai Interactions API with User-Agent, store:false, minimal thinking, provider routing, and kill switch
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverSrc.includes("import { GoogleGenAI } from '@google/genai';"));
  assert.ok(serverSrc.includes("'User-Agent': 'aistudio-build'"));
  assert.ok(serverSrc.includes('ai.interactions.create('));
  assert.ok(serverSrc.includes('store: false'));
  assert.ok(serverSrc.includes("thinking_level: 'minimal'"));
  assert.ok(serverSrc.includes('process.env.AI_ASSISTANT_ENABLED'));
  assert.ok(serverSrc.includes('process.env.AI_PROVIDER'));
  assert.ok(serverSrc.includes('${provider.kind}:${provider.model}|'));
  assert.ok(serverSrc.includes('User location is not supported'));
  assert.ok(serverSrc.includes("payload.reasoning_effort = 'minimal'"));
  assert.ok(serverSrc.includes('isGeminiReasoning && opts.maxTokens < 2048 ? 2048'));

  // 3. WP plugin normalizes /v1beta/openai properly and admin panel enforces 40..120 items + ai_enabled toggle
  const aiPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/ai-assistant.php'),
    'utf-8'
  );
  assert.ok(aiPhp.includes('#/v\\d+[a-z]*(?:/openai)?$#i'));
  assert.ok(aiPhp.includes("$body['reasoning_effort'] = 'minimal'"));
  assert.ok(aiPhp.includes('$is_gemini_reasoning && $max_tokens < 2048'));

  const adminPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/admin-pages.php'),
    'utf-8'
  );
  assert.ok(adminPhp.includes('name="ai_enabled"'));
  assert.ok(adminPhp.includes('min="40" max="120"'));
  assert.ok(adminPhp.includes('https://generativelanguage.googleapis.com/v1beta/openai'));
});

test('57. Native voice search events only reach the active screen that called startListening()', async () => {
  const { shouldConsumeNativeVoiceEvent } = await import('../hooks/useVoiceSearch');
  assert.equal(shouldConsumeNativeVoiceEvent(null, 1), false);
  assert.equal(shouldConsumeNativeVoiceEvent(2, 1), false, 'Mounted HomeView must ignore AiAssistantView voice events');
  assert.equal(shouldConsumeNativeVoiceEvent(2, 2), true, 'Active AiAssistantView must consume its own voice transcript');

  const hookSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useVoiceSearch.ts'), 'utf-8');
  assert.ok(hookSrc.includes('activeVoiceSessionId = sessionIdRef.current;'));
  assert.ok(hookSrc.includes('shouldConsumeNativeVoiceEvent(activeVoiceSessionId, myId)'));
});

test('58. Live courier tracking endpoints, Haversine/age formatters, cleanup on delivery, and Leaflet UI card work end-to-end', () => {
  // 1. Distance & age helpers
  const dist = calculateDistanceMeters(
    { lat: 35.6892, lng: 51.389 },
    { lat: 35.6982, lng: 51.389 }
  );
  assert.ok(dist > 900 && dist < 1100, `Expected ~1000m, got ${dist}`);
  assert.equal(formatDistanceLabelFa(45), 'کمتر از ۱۰۰ متر');
  assert.equal(formatDistanceLabelFa(420), 'حدود ۴۰۰ متر');
  assert.equal(formatDistanceLabelFa(1350), 'حدود ۱.۴ کیلومتر');
  assert.equal(formatTrackingAgeLabelFa(10), 'همین الان');
  assert.equal(formatTrackingAgeLabelFa(45), '۴۵ ثانیه پیش');
  assert.equal(formatTrackingAgeLabelFa(180), '۳ دقیقه پیش');

  // 2. WP plugin: transient storage, departure hook, cleanup on deliver/unassign, auth-guarded routes
  const courierPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/courier.php'),
    'utf-8'
  );
  assert.ok(courierPhp.includes("do_action('zabilo_courier_departed'"));
  assert.ok(courierPhp.includes('function zabilo_save_courier_order_location('));
  assert.ok(courierPhp.includes('function zabilo_get_courier_order_location('));
  assert.ok(courierPhp.includes('function zabilo_clear_courier_order_location('));
  assert.ok(courierPhp.includes("'/courier/location'"));
  assert.ok(courierPhp.includes("'/orders/(?P<id>\\d+)/tracking'"));
  assert.ok(courierPhp.includes("$is_active ? zabilo_get_courier_order_location($oid) : null"));

  // 3. Express proxy & customer API + OrdersView Leaflet card wiring
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverSrc.includes("app.get('/api/store/orders/:id/tracking'"));

  const apiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  assert.ok(apiSrc.includes('export async function fetchOrderLiveTracking('));

  const ordersSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OrdersView.tsx'), 'utf-8');
  assert.ok(ordersSrc.includes('order-live-tracking-toggle'));
  assert.ok(ordersSrc.includes('LiveCourierTrackingCard'));

  const cardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LiveCourierTrackingCard.tsx'),
    'utf-8'
  );
  assert.ok(cardSrc.includes('tile.openstreetmap.org'));
  assert.ok(cardSrc.includes('data-no-swipe-back="true"'));
  assert.ok(cardSrc.includes('visibilitychange'));
});

test('59. Courier ETA estimator handles distance, live speed blending, nearby arrival, Persian formatting, and LiveCourierTrackingCard display', () => {
  // Invalid inputs
  assert.equal(estimateCourierEtaMinutes(Number.NaN), null);
  assert.equal(estimateCourierEtaMinutes(-50), null);
  assert.equal(formatCourierEtaLabelFa(null), '');

  // Very close courier
  assert.equal(estimateCourierEtaMinutes(80), 1);
  assert.equal(formatCourierEtaLabelFa(1, 80), 'نزدیک شما (کمتر از ۱ دقیقه)');

  // 5.5 km straight-line distance (matches Ramsar/Chaboksar live tracking example)
  const defaultEta = estimateCourierEtaMinutes(5500);
  assert.ok(defaultEta !== null && defaultEta >= 14 && defaultEta <= 20, `Expected ~17m, got ${defaultEta}`);
  assert.equal(formatCourierEtaLabelFa(defaultEta, 5500), 'حدود ۱۷ دقیقه');

  // Red light (speed = 0) or crazy GPS spike (speed = 60 m/s) keeps conservative fallback
  assert.equal(estimateCourierEtaMinutes(5500, 0), defaultEta);
  assert.equal(estimateCourierEtaMinutes(5500, 60), defaultEta);

  // Valid live speed blends smoothly
  const fastEta = estimateCourierEtaMinutes(5500, 14);
  const slowEta = estimateCourierEtaMinutes(5500, 4);
  assert.ok(fastEta !== null && defaultEta !== null && fastEta < defaultEta, `Expected fastEta (${fastEta}) < defaultEta (${defaultEta})`);
  assert.ok(slowEta !== null && defaultEta !== null && slowEta > defaultEta, `Expected slowEta (${slowEta}) > defaultEta (${defaultEta})`);

  // Hour+ formatting
  assert.equal(formatCourierEtaLabelFa(60, 25000), 'حدود ۱ ساعت');
  assert.equal(formatCourierEtaLabelFa(75, 25000), 'حدود ۱ ساعت و ۱۵ دقیقه');
  assert.equal(formatCourierEtaLabelFa(1, 300), 'حدود ۱ دقیقه');

  // UI wiring in LiveCourierTrackingCard
  const cardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LiveCourierTrackingCard.tsx'),
    'utf-8'
  );
  assert.ok(cardSrc.includes('estimateCourierEtaMinutes'));
  assert.ok(cardSrc.includes('formatCourierEtaLabelFa'));
  assert.ok(cardSrc.includes('live-courier-eta-strip'));
  assert.ok(cardSrc.includes('زمان تقریبی رسیدن'));
  assert.ok(cardSrc.includes('آخرین برآورد رسیدن'));
  assert.ok(cardSrc.includes('برآورد تقریبی بدون احتساب ترافیک'));
});

test('60. Profile favoritesCount reflects only existing catalog products and redesigned QuickBuyView wires 4-step layout cleanly', () => {
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  assert.ok(
    appSrc.includes('favoritesCount={favoriteProducts.length}'),
    'ProfileView favoritesCount must match resolved favoriteProducts.length so deleted products are excluded'
  );
  assert.equal(appSrc.includes('favoritesCount={favoriteIds.size}'), false);

  const quickBuySrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuickBuyView.tsx'),
    'utf-8'
  );
  assert.ok(quickBuySrc.includes('quickbuy-tab-smart'));
  assert.ok(quickBuySrc.includes('quickbuy-tab-recent'));
  assert.ok(quickBuySrc.includes('quickbuy-tab-frequent'));
  assert.ok(quickBuySrc.includes('quickbuy-recent-toggle'));
  assert.ok(quickBuySrc.includes('quickbuy-frequent-toggle'));
  assert.ok(quickBuySrc.includes('quickbuy-custom-input'));
  assert.ok(quickBuySrc.includes('quickbuy-view-cart-btn'));
  assert.ok(quickBuySrc.includes('/assets/quickbuy-checklist.jpg'));
  assert.ok(quickBuySrc.includes('/assets/quickbuy-search-box.jpg'));
  assert.ok(quickBuySrc.includes('مشاهده سبد خرید'));
});

test('61. Zebilo Loyalty Club Phase 1: configurable rules, strict wallet separation, modular PHP backend, and UI wiring', () => {
  // Pure earning calculations (zero hardcoded rates)
  const cfg = {
    ...DEFAULT_LOYALTY_CONFIG,
    enabled: true,
    canEarn: true,
    canRedeem: true,
    earnAmountStepToman: 100_000,
    earnPointsPerStep: 10,
    minOrderAmountToman: 200_000,
    maxPointsPerOrder: 80,
    includedCategoryIds: [10],
    excludedCategoryIds: [20],
    includedProductIds: [500],
    excludedProductIds: [501],
    redeemPointsStep: 100,
    redeemTomanPerStep: 10_000,
    minRedeemPoints: 100,
    maxRedeemPointsPerOrder: 500,
    maxRedeemPercentOfOrder: 30,
    maxRedeemTomanPerOrder: 40_000,
  };

  assert.equal(calculateEstimatedEarnPoints(1_000_000, { ...cfg, enabled: false }), 0);
  assert.equal(calculateEstimatedEarnPoints(150_000, cfg), 0, 'Below minimum order must earn 0');
  assert.equal(calculateEstimatedEarnPoints(500_000, cfg), 50, '500k at 10 pts per 100k = 50');
  assert.equal(calculateEstimatedEarnPoints(1_200_000, cfg), 80, 'Must respect maxPointsPerOrder cap');

  // Include/exclude product & category precedence (exclusion wins)
  assert.equal(isLoyaltyProductEligible(500, [99], cfg), true, 'Included product qualifies');
  assert.equal(isLoyaltyProductEligible(500, [20], cfg), false, 'Excluded category overrides inclusion');
  assert.equal(isLoyaltyProductEligible(501, [10], cfg), false, 'Excluded product overrides inclusion');
  assert.equal(isLoyaltyProductEligible(777, [10], cfg), true, 'Included category qualifies');
  assert.equal(isLoyaltyProductEligible(777, [99], cfg), false, 'Unlisted category excluded when include list set');

  // Pure redemption rules
  assert.equal(loyaltyPointsToToman(250, cfg), 25_000);
  const redDisabled = evaluateLoyaltyRedemptionPreview(100, 300, 200_000, { ...cfg, enabled: false });
  assert.equal(redDisabled.ok, false);
  const redMinFail = evaluateLoyaltyRedemptionPreview(50, 300, 200_000, cfg);
  assert.equal(redMinFail.ok, false);
  const redBalFail = evaluateLoyaltyRedemptionPreview(200, 150, 500_000, cfg);
  assert.equal(redBalFail.ok, false);
  // On 100,000 order with 30% cap => max discount 30,000 => max 300 pts
  const redPctCap = evaluateLoyaltyRedemptionPreview(350, 600, 100_000, cfg);
  assert.equal(redPctCap.ok, false);
  assert.equal(redPctCap.maxPointsAllowed, 300);
  // On 500,000 order with 30%=150k, maxRedeemTomanPerOrder=40k => max 400 pts
  const redTomanCap = evaluateLoyaltyRedemptionPreview(400, 1000, 500_000, cfg);
  assert.equal(redTomanCap.ok, true);
  assert.equal(redTomanCap.discountToman, 40_000);
  const redTomanOver = evaluateLoyaltyRedemptionPreview(450, 1000, 500_000, cfg);
  assert.equal(redTomanOver.ok, false);
  assert.equal(getLoyaltyTxTypeMeta('revoke').label.includes('ابطال'), true);

  // Modular PHP plugin files & security invariants
  const pluginDir = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const mainPhp = fs.readFileSync(path.join(pluginDir, 'zabilo-wp-bridge.php'), 'utf-8');
  assert.ok(mainPhp.includes('ZABILO_LOYALTY_SETTINGS_OPTION'));
  assert.ok(mainPhp.includes("require_once __DIR__ . '/includes/loyalty.php';"));
  assert.ok(mainPhp.includes('zabilo_cron_loyalty_expiry'));

  const loyaltyFiles = [
    'includes/loyalty.php',
    'includes/loyalty/rules.php',
    'includes/loyalty/ledger.php',
    'includes/loyalty/hooks.php',
    'includes/loyalty/api.php',
    'includes/loyalty/admin.php',
  ];
  for (const rel of loyaltyFiles) {
    const src = fs.readFileSync(path.join(pluginDir, rel), 'utf-8');
    assert.ok(src.startsWith('<?php'), `${rel} must start with <?php`);
    assert.ok(src.includes("if (!defined('ABSPATH'))"), `${rel} must guard ABSPATH`);
  }

  const rulesPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/rules.php'), 'utf-8');
  const ledgerPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/ledger.php'), 'utf-8');
  const hooksPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/hooks.php'), 'utf-8');
  const apiPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/api.php'), 'utf-8');
  const adminPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/admin.php'), 'utf-8');
  const restPhp = fs.readFileSync(path.join(pluginDir, 'includes/rest-api.php'), 'utf-8');
  const ordersCronPhp = fs.readFileSync(path.join(pluginDir, 'includes/orders-cron.php'), 'utf-8');

  assert.ok(rulesPhp.includes("'enabled'                   => false"), 'Loyalty must default disabled');
  assert.ok(!rulesPhp.includes('cashback_enabled'), 'Loyalty rules must never auto-enable cashback');
  assert.ok(ledgerPhp.includes('zabilo_loyalty_accounts'));
  assert.ok(ledgerPhp.includes('zabilo_loyalty_transactions'));
  assert.ok(ledgerPhp.includes('GET_LOCK'));
  assert.ok(ledgerPhp.includes('START TRANSACTION'));
  assert.ok(ledgerPhp.includes('idempotency_key'));
  assert.ok(ledgerPhp.includes('$wpdb->prepare('));
  assert.ok(hooksPhp.includes("add_action('woocommerce_order_status_completed', 'zabilo_loyalty_award_on_completed'"));
  assert.ok(hooksPhp.includes("add_action('woocommerce_order_status_cancelled', 'zabilo_loyalty_handle_order_cancelled'"));
  assert.ok(hooksPhp.includes("add_action('woocommerce_order_status_refunded', 'zabilo_loyalty_handle_full_refund'"));
  assert.ok(hooksPhp.includes("add_action('woocommerce_order_refunded', 'zabilo_loyalty_handle_partial_refund'"));
  assert.ok(hooksPhp.includes("'earn_order_' . $oid"));
  assert.ok(hooksPhp.includes("'revoke_partial_' . $rid"));
  assert.ok(apiPhp.includes("'permission_callback' => 'zabilo_rest_require_customer_token'"));
  assert.ok(adminPhp.includes("current_user_can('manage_options')"));
  assert.ok(adminPhp.includes("check_admin_referer('zabilo_loyalty_settings_nonce')"));
  assert.ok(adminPhp.includes("check_admin_referer('zabilo_loyalty_adjust_nonce')"));
  assert.ok(restPhp.includes('zabilo_build_loyalty_public_config()'));
  assert.ok(restPhp.includes('loyaltyPointsToRedeem'));
  assert.ok(restPhp.includes('zabilo_loyalty_debit_points('));
  assert.ok(ordersCronPhp.includes('zabilo_loyalty_restore_redeemed_points'));

  // Express proxy & client separation invariants
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverSrc.includes("app.get('/api/store/loyalty'"));
  assert.ok(serverSrc.includes("app.post('/api/store/loyalty/preview-redemption'"));
  assert.ok(serverSrc.includes('loyaltyPointsToRedeem'));

  const seedSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/data/seedCatalog.ts'), 'utf-8');
  assert.match(seedSrc, /loyalty:\s*\{\s*enabled:\s*false,/);

  const loyaltyViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LoyaltyClubView.tsx'),
    'utf-8'
  );
  assert.ok(loyaltyViewSrc.includes('data-testid="loyalty-club-view"'));
  assert.ok(loyaltyViewSrc.includes('walletBalanceSeparate'));
  assert.ok(!loyaltyViewSrc.includes('dangerouslySetInnerHTML'));

  const profileSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfileView.tsx'),
    'utf-8'
  );
  assert.ok(profileSrc.includes('باشگاه مشتریان زبیلو'));

  const cartSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CartCheckoutView.tsx'),
    'utf-8'
  );
  assert.ok(cartSrc.includes('data-testid="checkout-loyalty-card"'));
  assert.ok(cartSrc.includes('data-testid="checkout-loyalty-toggle"'));
  assert.ok(cartSrc.includes('data-testid="checkout-loyalty-earn-row"'));
});

test('Phase 2 Loyalty Club: audit fixes, tiers, missions, rewards, campaigns, 9 admin tabs, REST/proxy & UI', () => {
  const pluginDir = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const mainPhp = fs.readFileSync(path.join(pluginDir, 'zabilo-wp-bridge.php'), 'utf-8');
  assert.ok(mainPhp.includes('Version: 2.2.9'));
  assert.ok(mainPhp.includes("define('ZABILO_LOYALTY_DB_VERSION', '2');"));
  assert.ok(mainPhp.includes('zabilo_cron_loyalty_tiers'));

  const phase2Files = [
    'includes/loyalty/tiers.php',
    'includes/loyalty/campaigns.php',
    'includes/loyalty/missions.php',
    'includes/loyalty/rewards.php',
    'includes/loyalty/admin-tabs.php',
  ];
  for (const rel of phase2Files) {
    const src = fs.readFileSync(path.join(pluginDir, rel), 'utf-8');
    assert.ok(src.startsWith('<?php'), `${rel} must start with <?php`);
    assert.ok(src.includes("if (!defined('ABSPATH'))"), `${rel} must guard ABSPATH`);
  }

  const ledgerPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/ledger.php'), 'utf-8');
  const rulesPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/rules.php'), 'utf-8');
  const hooksPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/hooks.php'), 'utf-8');
  const tiersPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/tiers.php'), 'utf-8');
  const campaignsPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/campaigns.php'), 'utf-8');
  const missionsPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/missions.php'), 'utf-8');
  const rewardsPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/rewards.php'), 'utf-8');
  const apiPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/api.php'), 'utf-8');
  const adminPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/admin.php'), 'utf-8');
  const adminTabsPhp = fs.readFileSync(path.join(pluginDir, 'includes/loyalty/admin-tabs.php'), 'utf-8');

  for (const tbl of [
    'zabilo_loyalty_tiers',
    'zabilo_loyalty_missions',
    'zabilo_loyalty_mission_progress',
    'zabilo_loyalty_rewards',
    'zabilo_loyalty_reward_redemptions',
    'zabilo_loyalty_campaigns',
  ]) {
    assert.ok(ledgerPhp.includes(tbl), `Missing DB table ${tbl}`);
  }
  assert.ok(ledgerPhp.includes("'slug' => 'bronze'"));
  assert.ok(ledgerPhp.includes("'slug' => 'silver'"));
  assert.ok(ledgerPhp.includes("'slug' => 'gold'"));
  assert.ok(ledgerPhp.includes("'slug' => 'platinum'"));
  assert.ok(ledgerPhp.includes('zabilo_loyalty_acquire_named_lock'));

  assert.ok(rulesPhp.includes("'tiers_enabled'             => false"));
  assert.ok(rulesPhp.includes("'campaigns_enabled'         => false"));
  assert.ok(rulesPhp.includes("'missions_enabled'          => false"));
  assert.ok(rulesPhp.includes("'rewards_enabled'           => false"));
  assert.ok(!rulesPhp.includes('cashback_enabled'));

  assert.ok(hooksPhp.includes("zabilo_loyalty_acquire_named_lock('ord_' . $oid"));
  assert.ok(hooksPhp.includes('zabilo_loyalty_get_order_refund_denominator'));
  assert.ok(hooksPhp.includes('_zabilo_loyalty_processed_refund_ids'));
  assert.ok(hooksPhp.includes('_zabilo_loyalty_rule_snapshot'));
  assert.ok(hooksPhp.includes('_zabilo_loyalty_tier_bonus_points'));
  assert.ok(hooksPhp.includes('_zabilo_loyalty_campaign_bonus_points'));
  assert.ok(hooksPhp.includes("add_action('woocommerce_before_trash_order', 'zabilo_loyalty_handle_order_trash'"));
  assert.ok(hooksPhp.includes("add_action('wp_trash_post'"));
  assert.ok(hooksPhp.includes("add_action('zabilo_cron_loyalty_tiers'"));
  assert.ok(hooksPhp.includes("add_action('zabilo_referral_rewarded'"));

  assert.ok(tiersPhp.includes('zabilo_loyalty_evaluate_and_update_user_tier'));
  assert.ok(tiersPhp.includes('zabilo_loyalty_process_expired_tiers'));
  assert.ok(tiersPhp.includes("'tier_upgrade_'"));
  assert.ok(tiersPhp.includes("'tier_renew_'"));
  assert.ok(campaignsPhp.includes('best_only'));
  assert.ok(campaignsPhp.includes('stack_all'));
  assert.ok(campaignsPhp.includes('stack_marked'));
  assert.ok(campaignsPhp.includes('zabilo_loyalty_increment_campaign_usage'));
  assert.ok(missionsPhp.includes('zabilo_loyalty_get_period_key'));
  assert.ok(missionsPhp.includes("'mission_' . $mid . '_' . $period_key"));
  assert.ok(missionsPhp.includes('zabilo_loyalty_process_referral_mission'));
  assert.ok(rewardsPhp.includes("zabilo_loyalty_acquire_named_lock('reward_' . $rid"));
  assert.ok(rewardsPhp.includes('zabilo_loyalty_acquire_lock($uid'));
  assert.ok(rewardsPhp.includes('stock_remaining - 1'));
  assert.ok(rewardsPhp.includes('START TRANSACTION'));
  assert.ok(rewardsPhp.includes('ROLLBACK'));
  assert.ok(rewardsPhp.includes('WC_Coupon'));

  for (const route of [
    "'/loyalty'",
    "'/loyalty/preview-redemption'",
    "'/loyalty/tiers'",
    "'/loyalty/missions'",
    "'/loyalty/rewards'",
    "'/loyalty/rewards/(?P<id>\\d+)'",
    "'/loyalty/rewards/(?P<id>\\d+)/redeem'",
    "'/loyalty/my-rewards'",
    "'/loyalty/campaigns'",
    "'/loyalty/benefits'",
  ]) {
    assert.ok(apiPhp.includes(route), `Missing REST route ${route}`);
  }
  assert.ok(!apiPhp.includes('/missions/complete'));

  for (const tab of [
    "'dashboard'",
    "'settings'",
    "'tiers'",
    "'missions'",
    "'rewards'",
    "'campaigns'",
    "'members'",
    "'transactions'",
    "'reports'",
  ]) {
    assert.ok(adminPhp.includes(tab), `Missing WP Admin tab ${tab}`);
  }
  for (const nonce of [
    'zabilo_loyalty_tier_nonce',
    'zabilo_loyalty_mission_nonce',
    'zabilo_loyalty_reward_nonce',
    'zabilo_loyalty_campaign_nonce',
  ]) {
    assert.ok(adminPhp.includes(nonce), `Missing nonce ${nonce}`);
  }
  assert.ok(adminTabsPhp.includes('zabilo_loyalty_render_tab_reports'));

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  for (const p of [
    '/api/store/loyalty/tiers',
    '/api/store/loyalty/missions',
    '/api/store/loyalty/rewards',
    '/api/store/loyalty/rewards/:id',
    '/api/store/loyalty/rewards/:id/redeem',
    '/api/store/loyalty/my-rewards',
    '/api/store/loyalty/campaigns',
    '/api/store/loyalty/benefits',
  ]) {
    assert.ok(serverSrc.includes(p), `Missing Express proxy route ${p}`);
  }

  assert.ok(getLoyaltyTxTypeMeta('mission').label.includes('مأموریت'));
  assert.ok(getLoyaltyTxTypeMeta('campaign').label.includes('کمپین'));
  assert.ok(getLoyaltyTxTypeMeta('reward').label.includes('جوایز'));
  assert.ok(getLoyaltyTxTypeMeta('tier_bonus').label.includes('سطح'));

  const loyaltyViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LoyaltyClubView.tsx'),
    'utf-8'
  );
  const rewardsTabSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/loyalty/LoyaltyRewardsTab.tsx'),
    'utf-8'
  );
  assert.ok(loyaltyViewSrc.includes('loyalty-tab-'));
  assert.ok(loyaltyViewSrc.includes('LoyaltyTiersTab'));
  assert.ok(loyaltyViewSrc.includes('LoyaltyMissionsTab'));
  assert.ok(loyaltyViewSrc.includes('LoyaltyRewardsTab'));
  assert.ok(!loyaltyViewSrc.includes('dangerouslySetInnerHTML'));
  assert.ok(rewardsTabSrc.includes('reward-redeem-confirm-modal'));
  assert.ok(!rewardsTabSrc.includes('dangerouslySetInnerHTML'));
});

test('Phase 3 Smart CRM & Marketing Automation: RFM, Churn, AND/OR Segments, Opt-In, DB Schema, API, Proxy & Sandbox', async () => {
  const {
    scoreRfmRecency,
    scoreRfmDescending,
    classifyRfmSegment,
    evaluateChurnRisk,
    matchesSegment,
    filterNotificationsByOptIn,
  } = await import('./crmLogic');

  // 1. RFM scoring & 9-segment classification
  assert.equal(scoreRfmRecency(5), 5);
  assert.equal(scoreRfmRecency(25), 4);
  assert.equal(scoreRfmRecency(45), 3);
  assert.equal(scoreRfmRecency(90), 2);
  assert.equal(scoreRfmRecency(180), 1);
  assert.equal(scoreRfmDescending(12, [10, 6, 3, 2]), 5);
  assert.equal(scoreRfmDescending(1, [10, 6, 3, 2]), 1);

  assert.equal(classifyRfmSegment(5, 5, 5, 12), 'champions');
  assert.equal(classifyRfmSegment(3, 4, 3, 6), 'loyal_customers');
  assert.equal(classifyRfmSegment(4, 2, 2, 2), 'potential_loyalists');
  assert.equal(classifyRfmSegment(5, 1, 1, 1), 'new_customers');
  assert.equal(classifyRfmSegment(3, 1, 1, 1), 'promising');
  assert.equal(classifyRfmSegment(1, 5, 5, 10), 'cant_lose_them');
  assert.equal(classifyRfmSegment(2, 3, 2, 4), 'at_risk');
  assert.equal(classifyRfmSegment(2, 2, 1, 2), 'hibernating');
  assert.equal(classifyRfmSegment(1, 1, 1, 1), 'lost_customers');

  // 2. Transparent rule-based Churn Detection (no fake AI)
  const freshUser = evaluateChurnRisk({ successful_orders: 0, days_since_last_order: 0 });
  assert.equal(freshUser.activityStatus, 'new');
  assert.equal(freshUser.riskLevel, 'low');

  const healthyUser = evaluateChurnRisk({
    successful_orders: 5,
    days_since_last_order: 10,
    avg_order_interval_days: 12,
    missed_campaigns_count: 0,
  });
  assert.equal(healthyUser.activityStatus, 'active');
  assert.equal(healthyUser.riskLevel, 'low');

  const criticalUser = evaluateChurnRisk({
    successful_orders: 6,
    days_since_last_order: 130,
    avg_order_interval_days: 15,
    missed_campaigns_count: 3,
  });
  assert.equal(criticalUser.activityStatus, 'churn_risk');
  assert.equal(criticalUser.riskLevel, 'critical');
  assert.ok(criticalUser.riskScore >= 70);
  assert.ok(criticalUser.reason.includes('130'));
  assert.ok(criticalUser.recommendedAction.includes('Win-Back'));

  // 3. AND / OR customer segmentation rules
  const vipProfile = {
    successful_orders: 2,
    total_spent: 15_000_000,
    days_since_last_order: 12,
    tier_slug: 'bronze',
    favorite_category_ids: [15, 22],
  };
  assert.equal(
    matchesSegment(vipProfile, 'OR', [
      { field: 'total_spent', op: 'gte', value: 10_000_000 },
      { field: 'tier_slug', op: 'in', value: ['gold', 'platinum'] },
    ]),
    true
  );
  assert.equal(
    matchesSegment(vipProfile, 'AND', [
      { field: 'total_spent', op: 'gte', value: 10_000_000 },
      { field: 'tier_slug', op: 'in', value: ['gold', 'platinum'] },
    ]),
    false
  );
  assert.equal(
    matchesSegment(vipProfile, 'AND', [
      { field: 'favorite_category_id', op: 'eq', value: 22 },
      { field: 'days_since_last_order', op: 'lte', value: 30 },
    ]),
    true
  );

  // 4. Notification opt-in protects essential order/security alerts
  const mixedNotifs = [
    { id: 1, type: 'offer' as const, isEssential: false },
    { id: 2, type: 'winback' as const, isEssential: false },
    { id: 3, type: 'order' as const, isEssential: true },
    { id: 4, type: 'security' as const, isEssential: false },
  ];
  assert.equal(filterNotificationsByOptIn(mixedNotifs, true).length, 4);
  const optedOut = filterNotificationsByOptIn(mixedNotifs, false);
  assert.deepEqual(
    optedOut.map((n) => n.id),
    [3, 4]
  );

  // 5. WordPress plugin file integrity, 9 DB tables, version lock & zero-new-plugin constraint
  const mainPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/zabilo-wp-bridge.php'),
    'utf-8'
  );
  assert.ok(mainPhp.includes('Version: 2.2.9'));
  assert.ok(mainPhp.includes("includes/crm.php"));
  assert.ok(mainPhp.includes('zabilo_cron_crm_sync'));
  assert.ok(mainPhp.includes('zabilo_cron_crm_automations'));

  const crmDir = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/crm');
  for (const fname of [
    'schema.php',
    'intelligence.php',
    'segments.php',
    'notifications.php',
    'automation.php',
    'winback.php',
    'recommendations.php',
    'sandbox.php',
    'hooks.php',
    'api.php',
    'admin-tabs.php',
    'admin.php',
  ]) {
    const content = fs.readFileSync(path.join(crmDir, fname), 'utf-8');
    assert.ok(content.includes("defined('ABSPATH')"), `Missing ABSPATH guard in crm/${fname}`);
  }

  const schemaPhp = fs.readFileSync(path.join(crmDir, 'schema.php'), 'utf-8');
  for (const tbl of [
    'zabilo_crm_profiles',
    'zabilo_crm_segments',
    'zabilo_crm_segment_members',
    'zabilo_crm_automations',
    'zabilo_crm_automation_logs',
    'zabilo_crm_winback_campaigns',
    'zabilo_crm_winback_enrollments',
    'zabilo_crm_notifications',
    'zabilo_crm_notification_reads',
  ]) {
    assert.ok(schemaPhp.includes(tbl), `Missing CRM DB table ${tbl}`);
  }
  assert.ok(schemaPhp.includes("'enabled'                  => false"), 'CRM must default disabled');

  const sandboxPhp = fs.readFileSync(path.join(crmDir, 'sandbox.php'), 'utf-8');
  assert.ok(sandboxPhp.includes('90000000'), 'Sandbox must use reserved high user ID range');
  assert.ok(sandboxPhp.includes('WHERE is_test = 1'), 'Sandbox purge must strictly scope to is_test = 1');

  const adminPhp = fs.readFileSync(path.join(crmDir, 'admin.php'), 'utf-8');
  assert.ok(adminPhp.includes("'zabilo-smart-crm'"));
  assert.ok(adminPhp.includes('بازاریابی هوشمند'));
  for (const tab of [
    "'dashboard'",
    "'customers'",
    "'segments'",
    "'rfm'",
    "'churn'",
    "'automations'",
    "'winback'",
    "'recommendations'",
    "'reports'",
  ]) {
    assert.ok(adminPhp.includes(tab), `Missing CRM WP Admin tab ${tab}`);
  }
  for (const nonce of [
    'zabilo_crm_settings_nonce',
    'zabilo_crm_rfm_nonce',
    'zabilo_crm_churn_nonce',
    'zabilo_crm_sandbox_nonce',
    'zabilo_crm_privacy_nonce',
  ]) {
    assert.ok(adminPhp.includes(nonce), `Missing CRM nonce ${nonce}`);
  }

  const apiPhp = fs.readFileSync(path.join(crmDir, 'api.php'), 'utf-8');
  for (const route of [
    '/crm/recommendations',
    '/crm/notifications',
    '/crm/notifications/(?P<id>\\d+)/read',
    '/crm/notification-preferences',
    '/crm/my-offers',
    '/crm/admin/dashboard',
    '/crm/admin/sync',
    '/crm/admin/privacy/(?P<user_id>\\d+)',
  ]) {
    assert.ok(apiPhp.includes(route), `Missing CRM REST route ${route}`);
  }

  const restApiPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/rest-api.php'),
    'utf-8'
  );
  assert.ok(restApiPhp.includes('zabilo_build_crm_public_config'));

  // 6. Express proxy routes & React UI components
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  for (const route of [
    '/api/store/crm/recommendations',
    '/api/store/crm/notifications',
    '/api/store/crm/notifications/:id/read',
    '/api/store/crm/notification-preferences',
    '/api/store/crm/my-offers',
  ]) {
    assert.ok(serverSrc.includes(route), `Missing Express CRM route ${route}`);
  }

  const recShelfSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SmartRecommendationsShelf.tsx'),
    'utf-8'
  );
  const prefsCardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/NotificationPreferencesCard.tsx'),
    'utf-8'
  );
  const loyaltyViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LoyaltyClubView.tsx'),
    'utf-8'
  );
  const profileViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfileView.tsx'),
    'utf-8'
  );

  assert.ok(recShelfSrc.includes('crm-rec-shelf-'));
  assert.ok(!recShelfSrc.includes('dangerouslySetInnerHTML'));
  assert.ok(prefsCardSrc.includes('crm-notification-preferences-card'));
  assert.ok(!prefsCardSrc.includes('dangerouslySetInnerHTML'));
  assert.ok(loyaltyViewSrc.includes('SmartRecommendationsShelf'));
  assert.ok(profileViewSrc.includes('NotificationPreferencesCard'));
});

test('Loyalty Club Phase 3: Lucky Wheel, Birthday, Occasions, Chain Missions, Community Challenges, Advanced Referral, Personalized Rewards, and VIP Benefits', async () => {
  const {
    computeWheelTargetAngle,
    computeWeightedChances,
    validateBirthDate,
    canSpinWheel,
    evaluateChainProgress,
    checkReferralFraud,
  } = await import('./loyaltyPhase3Logic');

  // 1. Wheel angle math always lands inside target slice under top pointer
  const segments = 6;
  const target = computeWheelTargetAngle(2, segments, 0, 5);
  assert.ok(target >= 5 * 360);
  const slice = 360 / segments;
  const expectedCenter = 2 * slice + slice / 2;
  const landedMod = (360 - (target % 360)) % 360;
  assert.ok(Math.abs(landedMod - expectedCenter) < 0.01, `Expected ${expectedCenter}, got ${landedMod}`);

  // 2. Transparent weighted chances exclude out-of-stock prizes and apply VIP boost fairly to points
  const baseChances = computeWeightedChances(
    [
      { id: 1, prizeType: 'points', weight: 50, stockRemaining: -1 },
      { id: 2, prizeType: 'coupon_fixed', weight: 50, stockRemaining: -1 },
      { id: 3, prizeType: 'gift_product', weight: 100, stockRemaining: 0 },
    ],
    0
  );
  assert.equal(baseChances.find((c) => c.id === 3)?.chancePercent, 0);
  assert.equal(baseChances.find((c) => c.id === 1)?.chancePercent, 50);
  const vipChances = computeWeightedChances(
    [
      { id: 1, prizeType: 'points', weight: 50, stockRemaining: -1 },
      { id: 2, prizeType: 'coupon_fixed', weight: 50, stockRemaining: -1 },
      { id: 3, prizeType: 'gift_product', weight: 100, stockRemaining: 0 },
    ],
    20
  );
  assert.ok((vipChances.find((c) => c.id === 1)?.chancePercent ?? 0) > 50);
  assert.equal(vipChances.find((c) => c.id === 3)?.chancePercent, 0);

  // 3. Spin eligibility checks ticket first, then points, then blocked
  assert.deepEqual(
    canSpinWheel({ eligible: false, ticketsRemaining: 5, spinCostPoints: 10, pointsBalance: 500 }).mode,
    'blocked'
  );
  assert.deepEqual(
    canSpinWheel({ eligible: true, ticketsRemaining: 1, spinCostPoints: 100, pointsBalance: 0 }),
    { allowed: true, mode: 'ticket' }
  );
  assert.deepEqual(
    canSpinWheel({ eligible: true, ticketsRemaining: 0, spinCostPoints: 100, pointsBalance: 150 }),
    { allowed: true, mode: 'points' }
  );
  assert.equal(
    canSpinWheel({ eligible: true, ticketsRemaining: 0, spinCostPoints: 100, pointsBalance: 50 }).allowed,
    false
  );

  // 4. Birth date validation (Jalali & Gregorian)
  assert.equal(validateBirthDate(1372, 6, 31, 'jalali').valid, true);
  assert.equal(validateBirthDate(1372, 7, 31, 'jalali').valid, false);
  assert.equal(validateBirthDate(1410, 1, 1, 'jalali').valid, false);
  assert.equal(validateBirthDate(1995, 2, 28, 'gregorian').valid, true);
  assert.equal(validateBirthDate(1995, 2, 30, 'gregorian').valid, false);

  // 5. Chain mission enforces strict sequential step order
  const chainSteps = [
    { stepOrder: 1, title: 'اولین سفارش', stepType: 'order_count', targetValue: 2, stepPoints: 50 },
    { stepOrder: 2, title: 'چرخش گردونه', stepType: 'spin_wheel', targetValue: 1, stepPoints: 30 },
  ];
  // Out-of-order event does nothing
  const outOfOrder = evaluateChainProgress(chainSteps, [], 1, 0, 'spin_wheel', 1);
  assert.equal(outOfOrder.stepCompleted, false);
  assert.equal(outOfOrder.nextStepOrder, 1);
  // First step partial -> complete -> unlock step 2 -> finish chain
  const step1Half = evaluateChainProgress(chainSteps, [], 1, 0, 'order_count', 1);
  assert.equal(step1Half.nextStepProgress, 1);
  assert.equal(step1Half.stepCompleted, false);
  const step1Done = evaluateChainProgress(chainSteps, [], 1, 1, 'order_count', 1);
  assert.equal(step1Done.stepCompleted, true);
  assert.equal(step1Done.nextStepOrder, 2);
  assert.equal(step1Done.chainCompleted, false);
  const chainDone = evaluateChainProgress(chainSteps, step1Done.nextCompletedSteps, 2, 0, 'spin_wheel', 1);
  assert.equal(chainDone.chainCompleted, true);

  // 6. Referral anti-fraud blocks self-referral, duplicate phone, and cap
  assert.equal(
    checkReferralFraud({
      referrerUserId: 10,
      referredUserId: 10,
      referrerPhone: '09121111111',
      referredPhone: '09122222222',
      existingPhones: [],
      successfulCount: 0,
      maxSuccessful: 10,
    }).code,
    'self_referral'
  );
  assert.equal(
    checkReferralFraud({
      referrerUserId: 10,
      referredUserId: 11,
      referrerPhone: '09121111111',
      referredPhone: '0912-111-1111',
      existingPhones: [],
      successfulCount: 0,
      maxSuccessful: 10,
    }).code,
    'duplicate_phone_self'
  );
  assert.equal(
    checkReferralFraud({
      referrerUserId: 10,
      referredUserId: 11,
      referrerPhone: '09121111111',
      referredPhone: '09123333333',
      existingPhones: ['09123333333'],
      successfulCount: 0,
      maxSuccessful: 10,
    }).code,
    'duplicate_referral'
  );
  assert.equal(
    checkReferralFraud({
      referrerUserId: 10,
      referredUserId: 11,
      referrerPhone: '09121111111',
      referredPhone: '09124444444',
      existingPhones: [],
      successfulCount: 10,
      maxSuccessful: 10,
    }).code,
    'referral_cap_reached'
  );
  assert.equal(
    checkReferralFraud({
      referrerUserId: 10,
      referredUserId: 11,
      referrerPhone: '09121111111',
      referredPhone: '09124444444',
      existingPhones: [],
      successfulCount: 3,
      maxSuccessful: 10,
    }).ok,
    true
  );

  // 7. WordPress plugin structure, version lock, 12 new PHP modules & ABSPATH guards
  const loyaltyDir = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/loyalty');
  const mainPluginPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/zabilo-wp-bridge.php'),
    'utf-8'
  );
  assert.ok(mainPluginPhp.includes('Version: 2.2.9'), 'Plugin version must remain 2.2.9');
  assert.ok(mainPluginPhp.includes('ZABILO_LOYALTY_PHASE3_SETTINGS_OPTION'));
  assert.ok(mainPluginPhp.includes('zabilo_cron_loyalty_phase3'));

  const p3Files = [
    'phase3-schema.php',
    'lucky-wheel.php',
    'birthday-rewards.php',
    'occasions.php',
    'advanced-missions.php',
    'community-challenges.php',
    'advanced-referral.php',
    'personalized-rewards.php',
    'vip-benefits.php',
    'phase3-hooks.php',
    'phase3-api.php',
    'phase3-admin.php',
  ];
  for (const f of p3Files) {
    const full = path.join(loyaltyDir, f);
    assert.ok(fs.existsSync(full), `Missing Loyalty Phase 3 module: ${f}`);
    const content = fs.readFileSync(full, 'utf-8');
    assert.ok(content.includes('ABSPATH'), `Missing ABSPATH guard in ${f}`);
  }

  // 8. All 16 DB tables defined and defaults disabled
  const p3Schema = fs.readFileSync(path.join(loyaltyDir, 'phase3-schema.php'), 'utf-8');
  const expectedTables = [
    'zabilo_loyalty_wheels',
    'zabilo_loyalty_wheel_prizes',
    'zabilo_loyalty_wheel_tickets',
    'zabilo_loyalty_wheel_spins',
    'zabilo_loyalty_birthdays',
    'zabilo_loyalty_birthday_grants',
    'zabilo_loyalty_occasions',
    'zabilo_loyalty_occasion_grants',
    'zabilo_loyalty_chain_missions',
    'zabilo_loyalty_chain_steps',
    'zabilo_loyalty_chain_progress',
    'zabilo_loyalty_challenges',
    'zabilo_loyalty_challenge_members',
    'zabilo_loyalty_referral_events',
    'zabilo_loyalty_personalized_grants',
    'zabilo_loyalty_vip_benefits',
  ];
  for (const tbl of expectedTables) {
    assert.ok(p3Schema.includes(tbl), `Missing Phase 3 DB table ${tbl}`);
  }
  assert.ok(/'wheel_enabled'\s*=>\s*false/.test(p3Schema), 'wheel_enabled must default to false');

  // 9. Central ledger usage, server-authoritative RNG, sandbox isolation, REST routes & 9 admin tabs
  const wheelPhp = fs.readFileSync(path.join(loyaltyDir, 'lucky-wheel.php'), 'utf-8');
  assert.ok(wheelPhp.includes('random_int'), 'Lucky wheel must use server-authoritative CSPRNG random_int');
  assert.ok(wheelPhp.includes('zabilo_loyalty_debit_points'), 'Wheel point spend must use central ledger');
  assert.ok(wheelPhp.includes('zabilo_loyalty_credit_points'), 'Wheel prizes/refunds must use central ledger');

  const hooksPhp = fs.readFileSync(path.join(loyaltyDir, 'phase3-hooks.php'), 'utf-8');
  assert.ok(hooksPhp.includes('is_test'), 'Sandbox must use isolated is_test = 1 flag');

  const p3ApiPhp = fs.readFileSync(path.join(loyaltyDir, 'phase3-api.php'), 'utf-8');
  for (const route of [
    '/loyalty/phase3/hub',
    '/loyalty/phase3/wheel/(?P<id>\\d+)/spin',
    '/loyalty/phase3/birthday',
    '/loyalty/phase3/occasions/(?P<id>\\d+)/claim',
    '/loyalty/phase3/challenges/(?P<id>\\d+)/claim',
    '/loyalty/phase3/admin/reports',
  ]) {
    assert.ok(p3ApiPhp.includes(route), `Missing Phase 3 REST route ${route}`);
  }

  const p3AdminPhp = fs.readFileSync(path.join(loyaltyDir, 'phase3-admin.php'), 'utf-8');
  for (const tab of [
    "'wheel'",
    "'birthday'",
    "'occasions'",
    "'chain_missions'",
    "'challenges'",
    "'adv_referral'",
    "'personalized'",
    "'vip'",
    "'p3_reports'",
  ]) {
    assert.ok(p3AdminPhp.includes(tab), `Missing Phase 3 WP Admin tab ${tab}`);
  }
  assert.ok(p3AdminPhp.includes('check_admin_referer'));
  assert.ok(p3AdminPhp.includes("current_user_can('manage_options')"));

  // 10. Express proxy routes & React UI components
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  for (const route of [
    '/api/store/loyalty/phase3/hub',
    '/api/store/loyalty/phase3/wheel/:id/spin',
    '/api/store/loyalty/phase3/birthday',
    '/api/store/loyalty/phase3/occasions/:id/claim',
    '/api/store/loyalty/phase3/challenges/:id/claim',
  ]) {
    assert.ok(serverSrc.includes(route), `Missing Express Phase 3 route ${route}`);
  }

  const wheelCardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/loyalty/LuckyWheelCard.tsx'),
    'utf-8'
  );
  const p3TabSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/loyalty/LoyaltyPhase3Tab.tsx'),
    'utf-8'
  );
  const loyaltyViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LoyaltyClubView.tsx'),
    'utf-8'
  );
  assert.ok(wheelCardSrc.includes('computeWheelTargetAngle'));
  assert.ok(wheelCardSrc.includes('spinLoyaltyWheel'));
  assert.ok(!wheelCardSrc.includes('dangerouslySetInnerHTML'));
  assert.ok(p3TabSrc.includes('getLoyaltyPhase3Hub'));
  assert.ok(!p3TabSrc.includes('dangerouslySetInnerHTML'));
  assert.ok(loyaltyViewSrc.includes('LoyaltyPhase3Tab'));
  assert.ok(loyaltyViewSrc.includes("id: 'phase3'"));
});

test('SmartRecommendationsShelf supports direct add-to-cart and quantity stepper inside LoyaltyClubView', () => {
  const shelfSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SmartRecommendationsShelf.tsx'),
    'utf-8'
  );
  const loyaltySrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LoyaltyClubView.tsx'),
    'utf-8'
  );
  const appSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/App.tsx'),
    'utf-8'
  );

  assert.ok(shelfSrc.includes('resolveRecommendedProduct'));
  assert.ok(shelfSrc.includes('onChangeCartQty'));
  assert.ok(shelfSrc.includes('افزودن به سبد'));
  assert.ok(shelfSrc.includes('crm-rec-add-'));
  assert.ok(shelfSrc.includes('crm-rec-stepper-'));
  assert.ok(shelfSrc.includes('e.stopPropagation()'));
  assert.ok(loyaltySrc.includes('onChangeCartQty={onChangeCartQty}'));
  assert.ok(loyaltySrc.includes('cartQuantities={cartQuantities}'));
  assert.ok(appSrc.includes('onChangeCartQty={handleUpdateCartQty}'));
  assert.ok(appSrc.includes("route === 'loyalty'"));
});

test('CRM manual notification form includes secure AJAX user search by phone/username with accidental-broadcast guard', () => {
  const crmAdminPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/crm/admin.php'),
    'utf-8'
  );
  const crmTabsPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/crm/admin-tabs.php'),
    'utf-8'
  );

  assert.ok(crmAdminPhp.includes("wp_ajax_zabilo_crm_search_users"));
  assert.ok(crmAdminPhp.includes('function zabilo_crm_ajax_search_users'));
  assert.ok(crmAdminPhp.includes("check_ajax_referer('zabilo_crm_user_search_nonce'"));
  assert.ok(crmAdminPhp.includes("current_user_can('manage_options')"));
  assert.ok(crmAdminPhp.includes('esc_like'));
  assert.ok(crmAdminPhp.includes('user_login LIKE %s'));
  assert.ok(crmAdminPhp.includes('billing_phone'));
  assert.ok(crmAdminPhp.includes("'۰' => '0'"));

  assert.ok(crmTabsPhp.includes('id="zabilo-crm-notif-user-search"'));
  assert.ok(crmTabsPhp.includes('id="zabilo-crm-notif-user-id"'));
  assert.ok(crmTabsPhp.includes('zabilo_crm_search_users'));
  assert.ok(crmTabsPhp.includes('zabilo_crm_user_search_nonce'));
  assert.ok(crmTabsPhp.includes('textContent'));
  assert.ok(!crmTabsPhp.includes('.innerHTML'));
  assert.ok(crmTabsPhp.includes("formEl.addEventListener('submit'"));
});

test('CRM in-app notifications merge into NotificationsDrawer bell inbox with read sync and broadcast safety', () => {
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const drawerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/NotificationsDrawer.tsx'),
    'utf-8'
  );
  const notifsPhp = fs.readFileSync(
    path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge/includes/crm/notifications.php'),
    'utf-8'
  );

  assert.ok(appSrc.includes('getCrmNotifications(40)'));
  assert.ok(appSrc.includes('markCrmNotificationRead(targetCrmId)'));
  assert.ok(appSrc.includes('mergedNotifications'));
  assert.ok(appSrc.includes('unreadNotificationsCount'));
  assert.ok(drawerSrc.includes("item.source || 'push'"));
  assert.ok(drawerSrc.includes("t === 'winback'"));
  assert.ok(drawerSrc.includes("t === 'welcome'"));
  assert.ok(drawerSrc.includes('whitespace-pre-line'));
  assert.ok(notifsPhp.includes('n.user_id IS NULL OR n.user_id = 0'));
});

test('Loyalty Phase 3 extended modules (achievements, badges, calendar, history, rules, Jalali leap-year birthdays)', async () => {
  const {
    isJalaliLeapYear,
    validateBirthDate,
    filterUnifiedHistory,
    sortCalendarEvents,
  } = await import('./loyaltyPhase3Logic');

  assert.equal(isJalaliLeapYear(1403), true);
  assert.equal(isJalaliLeapYear(1399), true);
  assert.equal(isJalaliLeapYear(1395), true);
  assert.equal(isJalaliLeapYear(1408), true);
  assert.equal(isJalaliLeapYear(1404), false);
  assert.equal(isJalaliLeapYear(1402), false);

  assert.equal(validateBirthDate(1403, 12, 30, 'jalali').valid, true);
  assert.equal(validateBirthDate(1404, 12, 30, 'jalali').valid, false);
  assert.equal(validateBirthDate(1404, 12, 29, 'jalali').valid, true);

  const hist = filterUnifiedHistory(
    [
      { id: '1', category: 'earn', title: 'A', detail: '+10', status: 'ok', createdAt: '2026-01-01T10:00:00Z' },
      { id: '2', category: 'wheel', title: 'B', detail: 'spin', status: 'ok', createdAt: '2026-01-03T10:00:00Z' },
      { id: '3', category: 'earn', title: 'C', detail: '+20', status: 'ok', createdAt: '2026-01-02T10:00:00Z' },
    ],
    'earn'
  );
  assert.deepEqual(hist.map((i) => i.id), ['3', '1']);

  const sortedEvents = sortCalendarEvents([
    { id: 'open', kind: 'wheel', kindLabel: 'w', title: 'Open', description: '', startsAt: null, endsAt: null, status: 'active' },
    { id: 'soon', kind: 'expiry', kindLabel: 'e', title: 'Soon', description: '', startsAt: null, endsAt: '2026-02-01T00:00:00Z', status: 'expiring' },
    { id: 'later', kind: 'occasion', kindLabel: 'o', title: 'Later', description: '', startsAt: null, endsAt: '2026-03-20T00:00:00Z', status: 'upcoming' },
  ]);
  assert.deepEqual(sortedEvents.map((e) => e.id), ['soon', 'later', 'open']);

  const pluginRoot = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const loyaltyDir = path.join(pluginRoot, 'includes/loyalty');
  const mainPhp = fs.readFileSync(path.join(pluginRoot, 'zabilo-wp-bridge.php'), 'utf-8');
  const loaderPhp = fs.readFileSync(path.join(pluginRoot, 'includes/loyalty.php'), 'utf-8');
  const schemaPhp = fs.readFileSync(path.join(loyaltyDir, 'phase3-schema.php'), 'utf-8');
  const bdayPhp = fs.readFileSync(path.join(loyaltyDir, 'birthday-rewards.php'), 'utf-8');
  const hooksPhp = fs.readFileSync(path.join(loyaltyDir, 'phase3-hooks.php'), 'utf-8');
  const apiPhp = fs.readFileSync(path.join(loyaltyDir, 'phase3-api.php'), 'utf-8');
  const adminPhp = fs.readFileSync(path.join(loyaltyDir, 'phase3-admin.php'), 'utf-8');
  const calPhp = fs.readFileSync(path.join(loyaltyDir, 'calendar.php'), 'utf-8');
  const rulesHistPhp = fs.readFileSync(path.join(loyaltyDir, 'rules-history.php'), 'utf-8');
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  const uiSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/loyalty/LoyaltyPhase3Tab.tsx'),
    'utf-8'
  );

  assert.ok(mainPhp.includes('Version: 2.2.9'));
  assert.ok(mainPhp.includes("define('ZABILO_LOYALTY_PHASE3_DB_VERSION', '2');"));

  for (const mod of ['achievements.php', 'badges.php', 'calendar.php', 'rules-history.php']) {
    assert.ok(fs.existsSync(path.join(loyaltyDir, mod)), `Missing module ${mod}`);
    assert.ok(loaderPhp.includes(mod), `Loader missing ${mod}`);
  }

  for (const tbl of ['zabilo_loyalty_achievements', 'zabilo_loyalty_user_achievements', 'zabilo_loyalty_badges', 'zabilo_loyalty_user_badges']) {
    assert.ok(schemaPhp.includes(tbl), `Schema missing table ${tbl}`);
  }
  assert.ok(schemaPhp.includes("'achievements_enabled'       => false"));
  assert.ok(schemaPhp.includes("'badges_enabled'             => false"));
  assert.ok(schemaPhp.includes("'calendar_enabled'           => false"));

  assert.ok(bdayPhp.includes('function zabilo_is_jalali_leap_year'));
  assert.ok(!bdayPhp.includes('function zabilo_gregorian_to_jalali'));
  assert.ok(bdayPhp.includes('zabilo_gregorian_to_jalali('));
  assert.ok(bdayPhp.includes("['year']"));
  assert.ok(bdayPhp.includes("calendar_type = 'jalali'"));

  assert.ok(hooksPhp.includes('zabilo_loyalty_evaluate_achievements'));
  assert.ok(hooksPhp.includes('zabilo_loyalty_evaluate_badges'));
  assert.ok(hooksPhp.includes("'user_achievements'"));
  assert.ok(hooksPhp.includes("'user_badges'"));

  assert.ok(calPhp.includes('zabilo_loyalty_get_active_campaigns_for_user'));
  assert.ok(rulesHistPhp.includes("zabilo_loyalty_get_transactions($uid, 40, 0, '')"));

  for (const route of ['achievements', 'badges', 'calendar', 'history', 'rules']) {
    assert.ok(apiPhp.includes(`/loyalty/phase3/${route}`), `WP REST missing ${route}`);
    assert.ok(serverSrc.includes(`/api/store/loyalty/phase3/${route}`), `Express proxy missing ${route}`);
  }
  assert.ok(apiPhp.includes("'achievementsUnlocked'"));
  assert.ok(apiPhp.includes("'badgesEarned'"));

  for (const tabKey of ['achievements', 'badges', 'calendar', 'rules']) {
    assert.ok(adminPhp.includes(`'${tabKey}'`), `Admin missing tab ${tabKey}`);
  }
  assert.ok(adminPhp.includes("check_admin_referer('zabilo_loy3_ach_nonce')"));
  assert.ok(adminPhp.includes("check_admin_referer('zabilo_loy3_badge_nonce')"));
  assert.ok(adminPhp.includes("check_admin_referer('zabilo_loy3_badge_grant_nonce')"));
  assert.ok(adminPhp.includes("check_admin_referer('zabilo_loy3_rules_nonce')"));

  for (const testId of ['loyalty-achievements', 'loyalty-badges', 'loyalty-calendar', 'loyalty-unified-history', 'loyalty-rules-center']) {
    assert.ok(uiSrc.includes(testId), `UI missing ${testId}`);
  }
});

test('Final Loyalty Club audit fixes enforce claim-first idempotency, concurrency locks, coupon payouts, rollback safety, and zero orphaned modules', () => {
  const pluginRoot = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const loyaltyDir = path.join(pluginRoot, 'includes/loyalty');
  const mainPhp = fs.readFileSync(path.join(pluginRoot, 'zabilo-wp-bridge.php'), 'utf-8');
  const loaderPhp = fs.readFileSync(path.join(pluginRoot, 'includes/loyalty.php'), 'utf-8');

  assert.ok(mainPhp.includes('Version: 2.2.9'), 'Plugin version must remain 2.2.9');

  const loyaltyFiles = fs.readdirSync(loyaltyDir).filter((f) => f.endsWith('.php'));
  assert.equal(loyaltyFiles.length, 26);
  for (const f of loyaltyFiles) {
    assert.ok(loaderPhp.includes(f), `Orphan loyalty module not required in loader: ${f}`);
  }

  const readLoy = (name: string) => fs.readFileSync(path.join(loyaltyDir, name), 'utf-8');

  const bday = readLoy('birthday-rewards.php');
  assert.ok(bday.includes('wp_date'));
  assert.ok(bday.includes('bday_'));
  assert.ok(bday.includes('INSERT IGNORE'));
  assert.ok(bday.indexOf('INSERT IGNORE') < bday.indexOf('zabilo_loyalty_p3_issue_wc_coupon'));

  const ach = readLoy('achievements.php');
  assert.ok(ach.includes('ach_'));
  assert.ok(ach.includes('INSERT IGNORE'));
  assert.ok(ach.indexOf('INSERT IGNORE') < ach.indexOf('zabilo_loyalty_p3_issue_wc_coupon'));

  const occ = readLoy('occasions.php');
  assert.ok(occ.includes('target_segment_slug'));
  assert.ok(occ.includes('budget_exhausted'));
  assert.ok(occ.includes('INSERT IGNORE'));
  assert.ok(occ.indexOf('INSERT IGNORE') < occ.indexOf('claims_count = claims_count + 1'));

  const pg = readLoy('personalized-rewards.php');
  assert.ok(pg.includes('pg_'));
  assert.ok(pg.includes('INSERT IGNORE'));
  assert.ok(pg.indexOf('INSERT IGNORE') < pg.indexOf('zabilo_loyalty_credit_points'));

  const ref = readLoy('advanced-referral.php');
  assert.ok(ref.includes('INSERT IGNORE'));
  assert.ok(ref.includes('ref_'));
  assert.ok(ref.includes("status <> 'rewarded'"));
  assert.ok(ref.indexOf("status <> 'rewarded'") < ref.indexOf('zabilo_loyalty_advance_chain_missions'));

  const chain = readLoy('advanced-missions.php');
  assert.ok(chain.includes('chain_'));
  assert.ok(chain.includes('INSERT IGNORE'));
  assert.ok(chain.includes('coupon_fixed'));

  const chg = readLoy('community-challenges.php');
  assert.ok(chg.includes('ch_c_'));
  assert.ok(chg.includes('INSERT IGNORE'));
  assert.ok(chg.includes('challenges_enabled'));
  assert.ok(chg.includes('coupon_fixed'));
  assert.ok(chg.indexOf('INSERT IGNORE') < chg.indexOf('participants_count = participants_count + 1'));

  const hooks = readLoy('hooks.php');
  assert.ok(hooks.includes('$credited_tier_bonus'));
  assert.ok(hooks.includes('$credited_campaign_bonus'));
  assert.ok(hooks.includes('$total_earned'));

  const ledger = readLoy('ledger.php');
  assert.ok(ledger.includes('$exp_res'));
  assert.ok(ledger.includes("'expired_flag' => 0"));

  const wheel = readLoy('lucky-wheel.php');
  assert.ok(wheel.includes('$spin_inserted'));
  assert.ok(wheel.includes('wheel_refund_'));
  assert.ok(wheel.includes('spin_record_failed'));

  const p3Hooks = readLoy('phase3-hooks.php');
  assert.ok(p3Hooks.includes('_zabilo_loyalty_p3_rolled_back'));

  const wheelUi = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/loyalty/LuckyWheelCard.tsx'),
    'utf-8'
  );
  assert.ok(wheelUi.includes('useEffect'));
  assert.ok(wheelUi.includes('clearTimeout(spinTimerRef.current)'));

  const rewardsUi = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/loyalty/LoyaltyRewardsTab.tsx'),
    'utf-8'
  );
  assert.ok(rewardsUi.includes('نیازمند سطح بالاتر'));
  assert.ok(rewardsUi.includes('ناموجود'));
});

test('Phase 4 staging hardening fixes refund discount meta key, Tehran timezone resets, Cron telemetry, manual fulfillment queue, monitoring metrics, and runbook', () => {
  const pluginRoot = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const loyaltyDir = path.join(pluginRoot, 'includes/loyalty');
  const mainPhp = fs.readFileSync(path.join(pluginRoot, 'zabilo-wp-bridge.php'), 'utf-8');
  assert.ok(mainPhp.includes('Version: 2.2.9'));

  const hooks = fs.readFileSync(path.join(loyaltyDir, 'hooks.php'), 'utf-8');
  assert.ok(!hooks.includes('_zabilo_loyalty_discount_toman'));
  assert.ok(hooks.includes('_zabilo_loyalty_redeemed_discount'));
  assert.ok(hooks.includes('function zabilo_loyalty_record_cron_run'));
  assert.ok(hooks.includes('function zabilo_loyalty_record_ops_event'));
  assert.ok(hooks.includes('function zabilo_loyalty_get_ops_summary'));
  assert.ok(hooks.includes('zabilo_loyalty_ops_log_v1'));

  const p3Hooks = fs.readFileSync(path.join(loyaltyDir, 'phase3-hooks.php'), 'utf-8');
  assert.ok(p3Hooks.includes('zabilo_loyalty_record_cron_run'));
  assert.ok(p3Hooks.includes('catch (Throwable $e)'));

  const occasions = fs.readFileSync(path.join(loyaltyDir, 'occasions.php'), 'utf-8');
  assert.ok(occasions.includes("wp_date('Y')"));

  const missions = fs.readFileSync(path.join(loyaltyDir, 'missions.php'), 'utf-8');
  assert.ok(missions.includes('wp_date($pattern, $ts)'));

  const admin = fs.readFileSync(path.join(loyaltyDir, 'admin.php'), 'utf-8');
  assert.ok(admin.includes("check_admin_referer('zabilo_loyalty_cron_nonce')"));
  assert.ok(admin.includes("check_admin_referer('zabilo_loyalty_fulfill_nonce')"));
  assert.ok(admin.includes('zabilo_loyalty_fulfill_redemption'));
  assert.ok(admin.includes("'pending_fulfillment'"));

  const adminTabs = fs.readFileSync(path.join(loyaltyDir, 'admin-tabs.php'), 'utf-8');
  for (const label of [
    'اعضای باشگاه مشتریان',
    'امتیاز صادرشده (بازه)',
    'امتیاز مصرف‌شده (بازه)',
    'امتیاز منقضی‌شده (بازه)',
    'جوایز بازخریدشده',
    'دستاوردهای کسب‌شده',
    'نشان‌های دریافت‌شده',
    'چرخش‌های گردونه',
    'خطاهای Cron',
    'عملیات ناموفق',
    'درخواست‌های تکراری مهارشده',
    'تطبیق سریع دفتر کل مرکزی',
    'صف تحویل دستی جوایز کالایی و VIP',
  ]) {
    assert.ok(adminTabs.includes(label), `Admin reports/rewards missing: ${label}`);
  }

  const runbook = fs.readFileSync(path.resolve(process.cwd(), 'docs/LOYALTY_PHASE4_STAGING_RUNBOOK.md'), 'utf-8');
  assert.ok(runbook.includes('Version: 2.2.9'));
  assert.ok(runbook.includes('Safe Rollback Procedure'));
  assert.ok(runbook.includes('Asia/Tehran'));
});

test('CRM and manual notifications bridge safely to zabilo-push-notifications (Zabilo_Push_FCM::send) with opt-in, test-mode, and segment guards', () => {
  const pluginRoot = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const mainPhp = fs.readFileSync(path.join(pluginRoot, 'zabilo-wp-bridge.php'), 'utf-8');
  assert.ok(mainPhp.includes('Version: 2.2.9'));

  const notifs = fs.readFileSync(path.join(pluginRoot, 'includes/crm/notifications.php'), 'utf-8');
  assert.ok(notifs.includes('function zabilo_crm_push_plugin_available'));
  assert.ok(notifs.includes('function zabilo_crm_dispatch_fcm_push'));
  assert.ok(notifs.includes("class_exists('Zabilo_Push_FCM')"));
  assert.ok(notifs.includes('Zabilo_Push_FCM::send($args)'));
  assert.ok(notifs.includes("'test_mode'"));
  assert.ok(notifs.includes("'marketing_opt_out'"));
  assert.ok(notifs.includes("'segment_broadcast'"));
  assert.ok(notifs.includes('catch (Throwable $e)'));

  const auto = fs.readFileSync(path.join(pluginRoot, 'includes/crm/automation.php'), 'utf-8');
  assert.ok(auto.includes("$want_push = ($action === 'push_notification')"));
  assert.ok(auto.includes("'send_push'  => $want_push"));
  assert.ok(auto.includes('zabilo_crm_get_last_push_result'));

  const admin = fs.readFileSync(path.join(pluginRoot, 'includes/crm/admin.php'), 'utf-8');
  assert.ok(admin.includes('zabilo_crm_get_last_push_result'));

  const tabs = fs.readFileSync(path.join(pluginRoot, 'includes/crm/admin-tabs.php'), 'utf-8');
  assert.ok(tabs.includes('name="send_push"'));
  assert.ok(tabs.includes('zabilo_crm_push_plugin_available'));
  assert.ok(tabs.includes('ارسال هم‌زمان به پوش نوتیفیکیشن اندروید (FCM)'));
});

test('Smart Shopping Assistant persists per-user chat history, enforces WP daily_limit quota across WP and server proxy, and uses taller composer with stacked mic/send buttons', () => {
  // 1) Pure chat history helpers
  assert.equal(buildAiChatStorageKey('۰۹۱۲۳۴۵۶۷۸۹'), 'zabilo_ai_chat_v1_09123456789');
  assert.equal(buildAiChatStorageKey('989123456789'), 'zabilo_ai_chat_v1_89123456789');
  assert.equal(buildAiChatStorageKey(''), 'zabilo_ai_chat_v1_guest');
  assert.equal(buildAiChatStorageKey('12345'), 'zabilo_ai_chat_v1_guest');

  const rawMessages = [
    { id: '', role: 'user' as const, content: 'hi' },
    { id: 'bad-role', role: 'system' as unknown as 'user', content: 'nope' },
    { id: 'empty', role: 'user' as const, content: '   ' },
    ...Array.from({ length: 45 }, (_, idx) => ({
      id: `m-${idx}`,
      role: idx % 2 === 0 ? ('user' as const) : ('assistant' as const),
      content: `پیام ${idx}`,
    })),
  ];
  const pruned = pruneAiChatHistory(rawMessages, 40);
  assert.equal(pruned.length, 40);
  assert.equal(pruned[0].id, 'm-5');
  assert.equal(pruned[39].id, 'm-44');

  const oldProd: AppProduct = {
    id: 501,
    name: 'برنج طارم',
    subtitle: '۱ کیلوگرم',
    categoryId: 'canned',
    categoryName: 'کالاهای اساسی',
    categoryIds: ['canned'],
    price: 100000,
    rating: 4.5,
    reviewCount: 10,
    salesCount: 25,
    inStock: true,
    stockQuantity: 3,
    visualKey: 'canned',
    description: '',
    specs: {
      brand: 'طارم',
      productType: 'برنج',
      weight: '۱ کیلوگرم',
      origin: 'ایران',
      expiry: '۱۴۰۶',
      storage: 'جای خشک',
    },
  };
  const liveProd: AppProduct = { ...oldProd, price: 125000, inStock: false, stockQuantity: 0 };
  const missingProd: AppProduct = { ...oldProd, id: 999, name: 'کالای قدیمی', price: 50000 };
  const rehydrated = rehydrateAiChatMessages(
    [
      {
        id: 'a-1',
        role: 'assistant',
        content: 'پیشنهاد سبد',
        items: [
          {
            quantity: 1,
            unitPrice: 100000,
            reason: 'مناسب',
            lineTotal: 100000,
            product: oldProd,
            cheaperAlternative: missingProd,
          },
        ],
      },
    ],
    [liveProd]
  );
  assert.equal(rehydrated[0].items?.[0].product.price, 125000);
  assert.equal(rehydrated[0].items?.[0].product.inStock, false);
  assert.equal(rehydrated[0].items?.[0].cheaperAlternative?.id, 999);
  assert.equal(rehydrated[0].items?.[0].cheaperAlternative?.price, 50000);

  // 2) WordPress plugin daily quota + Tehran date + refunds + version guard
  const pluginRoot = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const mainPhp = fs.readFileSync(path.join(pluginRoot, 'zabilo-wp-bridge.php'), 'utf-8');
  assert.ok(mainPhp.includes('Version: 2.2.9'));

  const aiPhp = fs.readFileSync(path.join(pluginRoot, 'includes/ai-assistant.php'), 'utf-8');
  assert.ok(aiPhp.includes("wp_date('Y-m-d')"));
  assert.ok(aiPhp.includes('function zabilo_get_ai_daily_rate_limit_status'));
  assert.ok(aiPhp.includes('function zabilo_handle_ai_quota_request'));
  assert.ok(aiPhp.includes("'dailyLimit'"));
  assert.ok(aiPhp.includes("'usedToday'"));
  assert.ok(aiPhp.includes('سقف استفاده روزانه شما (%d پیام) به پایان رسیده است.'));
  // Empty catalog & empty retrieval both refund the transient counter
  const refundMatches = aiPhp.match(/max\(0,\s*\(int\)\s*\$rl\['used'\]\s*-\s*1\)/g) || [];
  assert.ok(refundMatches.length >= 4, `expected >=4 quota refund sites, found ${refundMatches.length}`);

  const restPhp = fs.readFileSync(path.join(pluginRoot, 'includes/rest-api.php'), 'utf-8');
  assert.ok(restPhp.includes("'dailyLimit' => function_exists('zabilo_get_ai_settings')"));
  assert.ok(restPhp.includes("'/ai/quota'"));
  assert.ok(restPhp.includes('zabilo_handle_ai_quota_request'));

  // 3) Web proxy server.ts synced with WP daily_limit (no legacy aiRateWindow)
  const serverTs = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(!serverTs.includes('aiRateWindow'));
  assert.ok(serverTs.includes('Asia/Tehran'));
  assert.ok(serverTs.includes('resolveAiDailyLimit'));
  assert.ok(serverTs.includes('consumeServerAiQuota'));
  assert.ok(serverTs.includes('refundServerAiQuota'));

  // 4) Client API + View + App wiring
  const apiTs = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  assert.ok(apiTs.includes('/wp-json/zabilo/v1/ai/quota'));
  assert.ok(apiTs.includes('dailyLimit: typeof data?.dailyLimit ==='));

  const viewTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AiAssistantView.tsx'), 'utf-8');
  assert.ok(viewTsx.includes('localStorage'));
  assert.ok(viewTsx.includes('buildAiChatStorageKey'));
  assert.ok(viewTsx.includes('data-testid="ai-assistant-clear-history"'));
  assert.ok(viewTsx.includes('data-testid="ai-assistant-quota-bar"'));
  assert.ok(viewTsx.includes('min-h-[82px]'));
  assert.ok(viewTsx.includes('data-testid="ai-assistant-send-btn"'));
  assert.ok(viewTsx.includes('data-testid="ai-assistant-mic-btn"'));

  const appTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  assert.ok(appTsx.includes('userPhone={userPhone}'));
  assert.ok(appTsx.includes('aiDailyLimitHint={remoteConfig.aiAssistant?.dailyLimit}'));
});

test('Self-hosted Local-first OTA live update verifies HTTPS/SHA-256/zip-slip/rollback across WP, Android, CI, and React', () => {
  const validSha = 'a'.repeat(64);
  const validUrl = 'https://zebilo.ir/wp-content/uploads/zabilo-ota/zabilo-ota-2.9.9.zip';

  // 1) Pure URL validation
  assert.equal(isValidOtaHttpsUrl(validUrl), true);
  assert.equal(isValidOtaHttpsUrl('http://zebilo.ir/bundle.zip'), false);
  assert.equal(isValidOtaHttpsUrl('https://localhost/bundle.zip'), false);
  assert.equal(isValidOtaHttpsUrl('https://127.0.0.1/bundle.zip'), false);
  assert.equal(isValidOtaHttpsUrl('https://192.168.1.5/bundle.zip'), false);
  assert.equal(isValidOtaHttpsUrl('https://10.0.0.2/bundle.zip'), false);
  assert.equal(isValidOtaHttpsUrl('https://172.16.0.9/bundle.zip'), false);
  assert.equal(isValidOtaHttpsUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isValidOtaHttpsUrl('javascript:alert(1)'), false);

  // 2) Pure OTA manifest evaluation
  assert.deepEqual(
    evaluateOtaUpdate(
      { enabled: false, version: '2.9.9', url: validUrl, sha256: validSha },
      { nativeVersion: '2.9.8', activeVersion: '' }
    ),
    { shouldDownload: false, reason: 'disabled', targetVersion: '' }
  );
  assert.deepEqual(
    evaluateOtaUpdate(
      { enabled: true, version: '2.9.9', url: 'http://zebilo.ir/a.zip', sha256: validSha },
      { nativeVersion: '2.9.8' }
    ),
    { shouldDownload: false, reason: 'invalid_url', targetVersion: '' }
  );
  assert.deepEqual(
    evaluateOtaUpdate(
      { enabled: true, version: '2.9.9', url: validUrl, sha256: 'short' },
      { nativeVersion: '2.9.8' }
    ),
    { shouldDownload: false, reason: 'invalid_sha256', targetVersion: '' }
  );
  assert.deepEqual(
    evaluateOtaUpdate(
      { enabled: true, version: '2.9.9', url: validUrl, sha256: validSha, minNativeVersion: '3.0.0' },
      { nativeVersion: '2.9.8' }
    ),
    { shouldDownload: false, reason: 'native_too_old', targetVersion: '2.9.9' }
  );
  assert.deepEqual(
    evaluateOtaUpdate(
      { enabled: true, version: '2.9.9', url: validUrl, sha256: validSha },
      { nativeVersion: '2.9.8', rolledBackVersion: '2.9.9' }
    ),
    { shouldDownload: false, reason: 'rolled_back', targetVersion: '2.9.9' }
  );
  assert.deepEqual(
    evaluateOtaUpdate(
      { enabled: true, version: '2.9.9', url: validUrl, sha256: validSha },
      { nativeVersion: '2.9.8', pendingVersion: '2.9.9' }
    ),
    { shouldDownload: false, reason: 'already_staged', targetVersion: '2.9.9' }
  );
  assert.deepEqual(
    evaluateOtaUpdate(
      { enabled: true, version: '2.9.8', url: validUrl, sha256: validSha },
      { nativeVersion: '2.9.8' }
    ),
    { shouldDownload: false, reason: 'up_to_date', targetVersion: '2.9.8' }
  );
  assert.deepEqual(
    evaluateOtaUpdate(
      { enabled: true, version: '2.9.9', url: validUrl, sha256: validSha, minNativeVersion: '2.9.0' },
      { nativeVersion: '2.9.8', activeVersion: '' }
    ),
    { shouldDownload: true, reason: 'update_available', targetVersion: '2.9.9' }
  );

  // 3) WordPress backend contract & security guards (plugin remains v2.2.9)
  const pluginRoot = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const mainPhp = fs.readFileSync(path.join(pluginRoot, 'zabilo-wp-bridge.php'), 'utf-8');
  assert.ok(mainPhp.includes('Version: 2.2.9'));
  assert.ok(mainPhp.includes("require_once __DIR__ . '/includes/ota-updates.php';"));

  const otaPhp = fs.readFileSync(path.join(pluginRoot, 'includes/ota-updates.php'), 'utf-8');
  assert.ok(otaPhp.includes("current_user_can('manage_options')"));
  assert.ok(otaPhp.includes("hash_file('sha256'"));
  assert.ok(otaPhp.includes('zip_traversal'));
  assert.ok(otaPhp.includes('zip_forbidden_ext'));
  assert.ok(otaPhp.includes('.htaccess'));
  assert.ok(otaPhp.includes('zabilo_ota_rollback_version'));

  const restPhp = fs.readFileSync(path.join(pluginRoot, 'includes/rest-api.php'), 'utf-8');
  assert.ok(restPhp.includes("'/app-ota/manifest'"));
  assert.ok(restPhp.includes("zabilo_build_ota_manifest_payload"));

  const adminPhp = fs.readFileSync(path.join(pluginRoot, 'includes/admin-pages.php'), 'utf-8');
  assert.ok(adminPhp.includes('enctype="multipart/form-data"'));
  assert.ok(adminPhp.includes('zabilo_ota_handle_admin_post'));
  assert.ok(adminPhp.includes('zabilo_render_ota_admin_section'));

  // 4) Android native OTA engine (no REQUEST_INSTALL_PACKAGES, strict redirects, zip-slip, SHA-256, rollback)
  const cfgAndroid = fs.readFileSync(path.resolve(process.cwd(), 'scripts/configure-android.mjs'), 'utf-8');
  assert.ok(cfgAndroid.includes('ZabiloNativeOta'));
  assert.ok(cfgAndroid.includes('setServerBasePath'));
  assert.ok(cfgAndroid.includes('isSafeOtaHttpsUrl'));
  assert.ok(cfgAndroid.includes('setInstanceFollowRedirects(false)'));
  assert.ok(cfgAndroid.includes('Zip-slip blocked'));
  assert.ok(cfgAndroid.includes('SHA-256 mismatch'));
  assert.ok(cfgAndroid.includes('OTA_MAX_BOOT_ATTEMPTS'));
  assert.ok(cfgAndroid.includes('native_version_code'));

  // 5) Build script + CI workflow + React mount effect
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8'));
  assert.ok(String(pkg.scripts?.['build:ota'] || '').includes('build-ota-bundle.mjs'));
  const wf = fs.readFileSync(path.resolve(process.cwd(), '.github/workflows/build-android-apk.yml'), 'utf-8');
  assert.ok(wf.includes('scripts/build-ota-bundle.mjs'));
  assert.ok(wf.includes('zabilo-ota-bundle'));

  const appTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  assert.ok(appTsx.includes('confirmNativeOtaReady()'));
  assert.ok(appTsx.includes('checkAndStageOtaInBackground('));
  assert.ok(appTsx.includes('data-testid="ota-ready-toast"'));
  assert.ok(appTsx.includes("window.removeEventListener('zabilo-ota-status', otaStatusHandler)"));
});

test('CRM manual notification diagnostics harden FCM user_login phone fallback, zero-token error copy, zero-date SQL guards, push history log, and unchecked/disabled warnings', () => {
  const pluginRoot = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const mainPhp = fs.readFileSync(path.join(pluginRoot, 'zabilo-wp-bridge.php'), 'utf-8');
  assert.ok(mainPhp.includes('Version: 2.2.9'));

  const notifs = fs.readFileSync(path.join(pluginRoot, 'includes/crm/notifications.php'), 'utf-8');
  assert.ok(notifs.includes('function zabilo_crm_record_push_log'));
  assert.ok(notifs.includes('function zabilo_crm_get_push_log'));
  assert.ok(notifs.includes('function zabilo_crm_resolve_user_push_phone'));
  assert.ok(notifs.includes("zabilo_crm_notif_push_log"));
  assert.ok(notifs.includes("$retry_args['target_type'] = 'phone';"));
  assert.ok(notifs.includes("هیچ دستگاه فعالی (توکن FCM) برای این کاربر"));
  assert.ok(notifs.includes("n.publish_at = '0000-00-00 00:00:00'"));
  assert.ok(notifs.includes("n.expires_at = '0000-00-00 00:00:00'"));

  const admin = fs.readFileSync(path.join(pluginRoot, 'includes/crm/admin.php'), 'utf-8');
  assert.ok(admin.includes('تیک نخورده بود'));
  assert.ok(admin.includes("empty($crm_cfg_now['enabled']) || empty($crm_cfg_now['notifications_enabled'])"));
  assert.ok(admin.includes('zabilo_send_push_flag'));
  assert.ok(admin.includes('if ($want_push_post && !is_array($pr) && function_exists(\'zabilo_crm_dispatch_fcm_push\'))'));
  assert.ok(admin.includes('send_push: %s | flag: %s'));

  const tabs = fs.readFileSync(path.join(pluginRoot, 'includes/crm/admin-tabs.php'), 'utf-8');
  assert.ok(tabs.includes('آخرین اعلان‌های ثبت‌شده'));
  assert.ok(tabs.includes('zabilo_crm_get_push_log'));
  assert.ok(tabs.includes("empty($crm_cfg['notifications_enabled'])"));
  assert.ok(tabs.includes("tab=dashboard"));
  assert.ok(tabs.includes('name="zabilo_send_push_flag"'));
  assert.ok(tabs.includes('function syncPushFlag()'));
});

test('CRM admin uses clean standard copy without Phase 3 jargon, and NotificationsDrawer supports single and clear-all deletion', () => {
  const pluginRoot = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const admin = fs.readFileSync(path.join(pluginRoot, 'includes/crm/admin.php'), 'utf-8');
  assert.ok(admin.includes('<h1>بازاریابی هوشمند زبیلو</h1>'));
  assert.ok(!admin.includes('Smart CRM — Phase 3'));
  assert.ok(admin.includes('.zabilo-crm-card'));

  const tabs = fs.readFileSync(path.join(pluginRoot, 'includes/crm/admin-tabs.php'), 'utf-8');
  assert.ok(!tabs.includes('(is_test=1)'));
  assert.ok(!tabs.includes('90000000+'));
  assert.ok(!tabs.includes('بدون ادعای AI خارجی'));
  const reportsTabBody = tabs.slice(tabs.indexOf('function zabilo_crm_render_tab_reports'));
  assert.ok(reportsTabBody.indexOf('ارسال اعلان دستی') < reportsTabBody.indexOf('داده‌های آزمایشی'));

  const drawer = fs.readFileSync(path.resolve(process.cwd(), 'src/components/NotificationsDrawer.tsx'), 'utf-8');
  assert.ok(drawer.includes('notif-clear-all'));
  assert.ok(drawer.includes('notif-clear-all-confirm'));
  assert.ok(drawer.includes('notif-delete-'));
  assert.ok(drawer.includes('حذف همه'));
  assert.ok(!drawer.includes('window.confirm'));

  const apiTs = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/zabiloApi.ts'), 'utf-8');
  assert.ok(apiTs.includes('export function deletePushNotificationLocal'));
  assert.ok(apiTs.includes('export function clearAllPushNotificationsLocal'));
  assert.ok(apiTs.includes('export function deleteCrmNotificationLocal'));
  assert.ok(apiTs.includes('export function clearAllCrmNotificationsLocal'));

  const appTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  assert.ok(appTsx.includes('onDeleteNotification='));
  assert.ok(appTsx.includes('onClearAllNotifications='));
  assert.ok(appTsx.includes('getDismissedCrmNotificationIds()'));
});

test('CRM automation supports dynamic conditional fields, edit/toggle actions, and real birthday & points_expiring Cron triggers', () => {
  const pluginRoot = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const autoPhp = fs.readFileSync(path.join(pluginRoot, 'includes/crm/automation.php'), 'utf-8');
  assert.ok(autoPhp.includes("'birthday_offset_days'"));
  assert.ok(autoPhp.includes("'expiry_warn_days'"));
  assert.ok(autoPhp.includes('function zabilo_crm_toggle_automation('));
  assert.ok(autoPhp.includes("trigger_event = 'birthday'"));
  assert.ok(autoPhp.includes("trigger_event = 'points_expiring'"));
  assert.ok(autoPhp.includes('zabilo_loyalty_p3_tables'));
  assert.ok(autoPhp.includes('zabilo_gregorian_to_jalali'));
  assert.ok(autoPhp.includes('zabilo_is_jalali_leap_year'));
  assert.ok(autoPhp.includes("'points_expiry'"));

  const adminPhp = fs.readFileSync(path.join(pluginRoot, 'includes/crm/admin.php'), 'utf-8');
  assert.ok(adminPhp.includes('zabilo_crm_toggle_automation'));
  assert.ok(adminPhp.includes('گردش‌کار اتوماسیون ویرایش شد.'));

  const tabsPhp = fs.readFileSync(path.join(pluginRoot, 'includes/crm/admin-tabs.php'), 'utf-8');
  assert.ok(tabsPhp.includes('data-trigger-field="inactivity"'));
  assert.ok(tabsPhp.includes('data-trigger-field="order_amount"'));
  assert.ok(tabsPhp.includes('data-trigger-field="birthday"'));
  assert.ok(tabsPhp.includes('data-trigger-field="points_expiring"'));
  assert.ok(tabsPhp.includes('data-action-field="coupon"'));
  assert.ok(tabsPhp.includes('data-action-field="points"'));
  assert.ok(tabsPhp.includes('data-action-field="segment"'));
  assert.ok(tabsPhp.includes('edit_id='));
  assert.ok(tabsPhp.includes('zabilo_crm_toggle_automation'));
  assert.ok(tabsPhp.includes('function syncAutoFields()'));
});

test('Profile completion scoring sums strictly to 100%, excludes synthetic emails, validates Jalali leap years, and wires one-time Loyalty reward', () => {
  const weightSum = Object.values(PROFILE_COMPLETION_WEIGHTS).reduce((acc, v) => acc + v, 0);
  assert.equal(weightSum, 100);

  assert.equal(isJalaliLeapYear(1403), true);
  assert.equal(isJalaliLeapYear(1404), false);
  assert.equal(getJalaliMonthMaxDays(1403, 12), 30);
  assert.equal(getJalaliMonthMaxDays(1404, 12), 29);
  assert.equal(getJalaliMonthMaxDays(1404, 1), 31);
  assert.equal(getJalaliMonthMaxDays(1404, 7), 30);

  assert.equal(isRealUserEmail('09121234567@zabilo.local'), false);
  assert.equal(isRealUserEmail('user@example.com'), true);

  const empty = computeProfileCompletion({});
  assert.equal(empty.percent, 0);
  assert.equal(empty.missingFields.length, 7);

  const onlyNameAndSynthEmail = computeProfileCompletion({
    name: 'احمد',
    email: '09121234567@zabilo.local',
  });
  assert.equal(onlyNameAndSynthEmail.percent, 20);
  assert.ok(onlyNameAndSynthEmail.missingFields.includes('email'));

  const full = computeProfileCompletion({
    name: 'احمد پوررستمی',
    email: 'ahmad@gmail.com',
    birthday: { year: 1372, month: 4, day: 15, calendarType: 'jalali' },
    hasMappedAddress: true,
    gender: 'unspecified',
    householdSize: '3_4',
    interests: ['breakfast_dairy'],
  });
  assert.equal(full.percent, 100);
  assert.equal(full.missingFields.length, 0);

  const pluginRoot = path.resolve(process.cwd(), 'wordpress-plugin/zabilo-wp-bridge');
  const mainPhp = fs.readFileSync(path.join(pluginRoot, 'zabilo-wp-bridge.php'), 'utf-8');
  assert.ok(mainPhp.includes('Version: 2.2.9'));

  const crmLoader = fs.readFileSync(path.join(pluginRoot, 'includes/crm.php'), 'utf-8');
  assert.ok(crmLoader.includes("require_once __DIR__ . '/crm/profile-completion.php';"));

  const profPhp = fs.readFileSync(path.join(pluginRoot, 'includes/crm/profile-completion.php'), 'utf-8');
  assert.ok(profPhp.includes('zabilo_loyalty_save_user_birthday'));
  assert.ok(profPhp.includes('zabilo_loyalty_credit_points'));
  assert.ok(profPhp.includes("'profile_complete_' . $uid"));
  assert.ok(profPhp.includes("'/customer/profile-extended'"));
  assert.ok(!profPhp.includes('marriage'));
  assert.ok(!profPhp.includes('delivery_day'));

  const rulesPhp = fs.readFileSync(path.join(pluginRoot, 'includes/loyalty/rules.php'), 'utf-8');
  assert.ok(rulesPhp.includes("'profile_completion_enabled'"));
  assert.ok(rulesPhp.includes("'profile_completion_points'"));
  assert.ok(rulesPhp.includes("'profileCompletionEnabled'"));
  assert.ok(rulesPhp.includes("'profileCompletionPoints'"));

  const loyAdminPhp = fs.readFileSync(path.join(pluginRoot, 'includes/loyalty/admin.php'), 'utf-8');
  assert.ok(loyAdminPhp.includes('امتیاز تکمیل پروفایل'));
  assert.ok(loyAdminPhp.includes('name="profile_completion_enabled"'));
  assert.ok(loyAdminPhp.includes('name="profile_completion_points"'));

  const serverTs = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverTs.includes("app.get('/api/store/profile/extended'"));
  assert.ok(serverTs.includes("app.post('/api/store/profile/extended'"));

  const profileView = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ProfileView.tsx'), 'utf-8');
  assert.ok(profileView.includes('<ProfileCompletionCard'));
  const cardTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ProfileCompletionCard.tsx'), 'utf-8');
  assert.ok(cardTsx.includes('تاریخ تولد شمسی'));
  assert.ok(cardTsx.includes('جنسیت (اختیاری)'));
  assert.ok(cardTsx.includes('تعداد نفرات خانوار'));
  assert.ok(cardTsx.includes('علاقه‌مندی‌های خرید'));
  assert.ok(!cardTsx.includes('سالگرد ازدواج'));
  assert.ok(!cardTsx.includes('روز ترجیحی تحویل'));
});


