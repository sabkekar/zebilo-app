<?php
/**
 * Zabilo Loyalty Club — Settings, Earning & Redemption Rules Engine
 * Completely independent from Toman cashback/wallet balance.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_default_settings() {
  return array(
    'enabled'                   => false,
    'earn_amount_step_toman'    => 100000,
    'earn_points_per_step'      => 10,
    'min_order_amount_toman'    => 0,
    'max_points_per_order'      => 0,
    'included_category_ids'     => array(),
    'excluded_category_ids'     => array(),
    'included_product_ids'      => array(),
    'excluded_product_ids'      => array(),
    'points_expiry_days'        => 180,
    'redeem_points_step'        => 100,
    'redeem_toman_per_step'     => 10000,
    'min_redeem_points'         => 100,
    'max_redeem_points_per_order' => 0,
    'max_redeem_percent_of_order' => 30,
    'max_redeem_toman_per_order'  => 0,
    'club_title'                => 'باشگاه مشتریان زبیلو',
    'club_description'          => 'با هر خرید تکمیل‌شده امتیاز بگیرید و در سفارش‌های بعدی به تخفیف نقدی تبدیل کنید.',
    // Phase 2 settings (independent, configurable, safe defaults)
    'tiers_enabled'             => false,
    'tier_evaluation_metric'    => 'qualifying_spent', // qualifying_spent | lifetime_earned | qualifying_orders
    'tier_validity_days'        => 365,
    'campaigns_enabled'         => false,
    'campaign_stacking_mode'    => 'best_only', // best_only | stack_all | stack_marked
    'missions_enabled'          => false,
    'rewards_enabled'           => false,
    // One-time automatic reward when customer reaches 100% profile completion
    'profile_completion_enabled'=> false,
    'profile_completion_points' => 50,
  );
}

function zabilo_loyalty_parse_id_list($raw) {
  if (is_array($raw)) {
    $parts = $raw;
  } else {
    $parts = preg_split('/[\s,،;|]+/', (string) $raw);
  }
  $ids = array();
  foreach ((array) $parts as $p) {
    $id = absint($p);
    if ($id > 0) {
      $ids[$id] = $id;
    }
  }
  return array_values($ids);
}

function zabilo_loyalty_sanitize_settings($raw) {
  $defaults = zabilo_loyalty_default_settings();
  $src = is_array($raw) ? $raw : array();

  return array(
    'enabled'                     => !empty($src['enabled']),
    'earn_amount_step_toman'      => max(1000, min(100000000, (int) ($src['earn_amount_step_toman'] ?? $defaults['earn_amount_step_toman']))),
    'earn_points_per_step'        => max(0, min(100000, (int) ($src['earn_points_per_step'] ?? $defaults['earn_points_per_step']))),
    'min_order_amount_toman'      => max(0, min(100000000, (int) ($src['min_order_amount_toman'] ?? $defaults['min_order_amount_toman']))),
    'max_points_per_order'        => max(0, min(1000000, (int) ($src['max_points_per_order'] ?? $defaults['max_points_per_order']))),
    'included_category_ids'       => zabilo_loyalty_parse_id_list($src['included_category_ids'] ?? array()),
    'excluded_category_ids'       => zabilo_loyalty_parse_id_list($src['excluded_category_ids'] ?? array()),
    'included_product_ids'        => zabilo_loyalty_parse_id_list($src['included_product_ids'] ?? array()),
    'excluded_product_ids'        => zabilo_loyalty_parse_id_list($src['excluded_product_ids'] ?? array()),
    'points_expiry_days'          => max(0, min(3650, (int) ($src['points_expiry_days'] ?? $defaults['points_expiry_days']))),
    'redeem_points_step'          => max(1, min(1000000, (int) ($src['redeem_points_step'] ?? $defaults['redeem_points_step']))),
    'redeem_toman_per_step'       => max(0, min(100000000, (int) ($src['redeem_toman_per_step'] ?? $defaults['redeem_toman_per_step']))),
    'min_redeem_points'           => max(1, min(1000000, (int) ($src['min_redeem_points'] ?? $defaults['min_redeem_points']))),
    'max_redeem_points_per_order' => max(0, min(10000000, (int) ($src['max_redeem_points_per_order'] ?? $defaults['max_redeem_points_per_order']))),
    'max_redeem_percent_of_order' => max(0, min(100, (int) ($src['max_redeem_percent_of_order'] ?? $defaults['max_redeem_percent_of_order']))),
    'max_redeem_toman_per_order'  => max(0, min(500000000, (int) ($src['max_redeem_toman_per_order'] ?? $defaults['max_redeem_toman_per_order']))),
    'club_title'                  => sanitize_text_field((string) ($src['club_title'] ?? $defaults['club_title'])) ?: $defaults['club_title'],
    'club_description'            => sanitize_textarea_field((string) ($src['club_description'] ?? $defaults['club_description'])) ?: $defaults['club_description'],
    'tiers_enabled'               => !empty($src['tiers_enabled']),
    'tier_evaluation_metric'      => in_array(($src['tier_evaluation_metric'] ?? ''), array('qualifying_spent', 'lifetime_earned', 'qualifying_orders'), true) ? (string) $src['tier_evaluation_metric'] : 'qualifying_spent',
    'tier_validity_days'          => max(0, min(3650, (int) ($src['tier_validity_days'] ?? $defaults['tier_validity_days']))),
    'campaigns_enabled'           => !empty($src['campaigns_enabled']),
    'campaign_stacking_mode'      => in_array(($src['campaign_stacking_mode'] ?? ''), array('best_only', 'stack_all', 'stack_marked'), true) ? (string) $src['campaign_stacking_mode'] : 'best_only',
    'missions_enabled'            => !empty($src['missions_enabled']),
    'rewards_enabled'             => !empty($src['rewards_enabled']),
    'profile_completion_enabled'  => !empty($src['profile_completion_enabled']),
    'profile_completion_points'   => max(0, min(100000, (int) ($src['profile_completion_points'] ?? $defaults['profile_completion_points']))),
  );
}

function zabilo_get_loyalty_settings() {
  $saved = get_option(ZABILO_LOYALTY_SETTINGS_OPTION, array());
  if (!is_array($saved)) {
    $saved = array();
  }
  return zabilo_loyalty_sanitize_settings(array_merge(zabilo_loyalty_default_settings(), $saved));
}

function zabilo_build_loyalty_public_config($settings = null) {
  $s = is_array($settings) ? zabilo_loyalty_sanitize_settings($settings) : zabilo_get_loyalty_settings();
  $can_earn = !empty($s['enabled']) && $s['earn_amount_step_toman'] > 0 && $s['earn_points_per_step'] > 0;
  $can_redeem = !empty($s['enabled']) && $s['redeem_points_step'] > 0 && $s['redeem_toman_per_step'] > 0;

  return array(
    'enabled'                  => !empty($s['enabled']),
    'canEarn'                  => $can_earn,
    'canRedeem'                => $can_redeem,
    'clubTitle'                => (string) $s['club_title'],
    'clubDescription'          => (string) $s['club_description'],
    'earnAmountStepToman'      => (int) $s['earn_amount_step_toman'],
    'earnPointsPerStep'        => (int) $s['earn_points_per_step'],
    'minOrderAmountToman'      => (int) $s['min_order_amount_toman'],
    'maxPointsPerOrder'        => (int) $s['max_points_per_order'],
    'includedCategoryIds'      => array_values($s['included_category_ids']),
    'excludedCategoryIds'      => array_values($s['excluded_category_ids']),
    'includedProductIds'       => array_values($s['included_product_ids']),
    'excludedProductIds'       => array_values($s['excluded_product_ids']),
    'pointsExpiryDays'         => (int) $s['points_expiry_days'],
    'redeemPointsStep'         => (int) $s['redeem_points_step'],
    'redeemTomanPerStep'       => (int) $s['redeem_toman_per_step'],
    'minRedeemPoints'          => (int) $s['min_redeem_points'],
    'maxRedeemPointsPerOrder'  => (int) $s['max_redeem_points_per_order'],
    'maxRedeemPercentOfOrder'  => (int) $s['max_redeem_percent_of_order'],
    'maxRedeemTomanPerOrder'   => (int) $s['max_redeem_toman_per_order'],
    'tiersEnabled'             => !empty($s['tiers_enabled']),
    'tierEvaluationMetric'     => (string) $s['tier_evaluation_metric'],
    'tierValidityDays'         => (int) $s['tier_validity_days'],
    'campaignsEnabled'         => !empty($s['campaigns_enabled']),
    'campaignStackingMode'     => (string) $s['campaign_stacking_mode'],
    'missionsEnabled'          => !empty($s['missions_enabled']),
    'rewardsEnabled'           => !empty($s['rewards_enabled']),
    'profileCompletionEnabled' => !empty($s['profile_completion_enabled']),
    'profileCompletionPoints'  => (int) $s['profile_completion_points'],
  );
}

/**
 * Determine whether a single product (with its category IDs) qualifies for loyalty points.
 * Exclusion rules always win over inclusion rules.
 */
function zabilo_loyalty_is_product_eligible($product_id, $category_ids, $settings = null) {
  $s = is_array($settings) ? $settings : zabilo_get_loyalty_settings();
  $pid = absint($product_id);
  $cats = array_map('absint', is_array($category_ids) ? $category_ids : array());

  $inc_prods = array_map('absint', (array) ($s['included_product_ids'] ?? array()));
  $exc_prods = array_map('absint', (array) ($s['excluded_product_ids'] ?? array()));
  $inc_cats = array_map('absint', (array) ($s['included_category_ids'] ?? array()));
  $exc_cats = array_map('absint', (array) ($s['excluded_category_ids'] ?? array()));

  if ($pid > 0 && !empty($exc_prods) && in_array($pid, $exc_prods, true)) {
    return false;
  }
  if (!empty($exc_cats) && !empty(array_intersect($cats, $exc_cats))) {
    return false;
  }

  $has_include_filter = !empty($inc_prods) || !empty($inc_cats);
  if (!$has_include_filter) {
    return true;
  }
  if ($pid > 0 && !empty($inc_prods) && in_array($pid, $inc_prods, true)) {
    return true;
  }
  if (!empty($inc_cats) && !empty(array_intersect($cats, $inc_cats))) {
    return true;
  }
  return false;
}

/**
 * Compute eligible Toman amount from a WooCommerce order object based on item line totals
 * and configured include/exclude product/category rules.
 */
function zabilo_loyalty_calculate_wc_order_eligible_amount(WC_Order $order, $settings = null) {
  $s = is_array($settings) ? $settings : zabilo_get_loyalty_settings();
  $eligible = 0.0;

  foreach ($order->get_items() as $item) {
    if (!is_callable(array($item, 'get_product_id'))) {
      continue;
    }
    $pid = absint($item->get_product_id());
    $parent_id = $pid;
    $cat_ids = array();
    $product = is_callable(array($item, 'get_product')) ? $item->get_product() : null;
    if ($product && is_callable(array($product, 'is_type')) && $product->is_type('variation') && is_callable(array($product, 'get_parent_id'))) {
      $parent_id = absint($product->get_parent_id()) ?: $pid;
      $parent_prod = function_exists('wc_get_product') ? wc_get_product($parent_id) : null;
      if ($parent_prod && is_callable(array($parent_prod, 'get_category_ids'))) {
        $cat_ids = (array) $parent_prod->get_category_ids();
      }
    } elseif ($product && is_callable(array($product, 'get_category_ids'))) {
      $cat_ids = (array) $product->get_category_ids();
    }

    $is_eligible = zabilo_loyalty_is_product_eligible($parent_id, $cat_ids, $s);
    if (!$is_eligible && $pid !== $parent_id) {
      $is_eligible = zabilo_loyalty_is_product_eligible($pid, $cat_ids, $s);
    }
    if (!$is_eligible) {
      continue;
    }
    $line_total = max(0.0, (float) $item->get_total());
    $eligible += $line_total;
  }

  return max(0, (int) round($eligible));
}

/**
 * Compute points earned from an eligible Toman amount strictly from server settings.
 */
function zabilo_loyalty_calculate_earn_points($eligible_amount_toman, $settings = null) {
  $s = is_array($settings) ? $settings : zabilo_get_loyalty_settings();
  $amount = max(0, (int) round((float) $eligible_amount_toman));
  $step = max(0, (int) ($s['earn_amount_step_toman'] ?? 0));
  $pts_per_step = max(0, (int) ($s['earn_points_per_step'] ?? 0));
  $min_order = max(0, (int) ($s['min_order_amount_toman'] ?? 0));
  $max_pts = max(0, (int) ($s['max_points_per_order'] ?? 0));

  if (empty($s['enabled']) || $step <= 0 || $pts_per_step <= 0 || $amount <= 0) {
    return 0;
  }
  if ($min_order > 0 && $amount < $min_order) {
    return 0;
  }

  $raw_points = (int) floor(($amount / $step) * $pts_per_step);
  if ($max_pts > 0) {
    $raw_points = min($raw_points, $max_pts);
  }
  return max(0, $raw_points);
}

/**
 * Convert a number of points to Toman using configured redeem rate (never hardcoded).
 */
function zabilo_loyalty_points_to_toman($points, $settings = null) {
  $s = is_array($settings) ? $settings : zabilo_get_loyalty_settings();
  $pts = max(0, (int) $points);
  $step = max(0, (int) ($s['redeem_points_step'] ?? 0));
  $toman_per_step = max(0, (int) ($s['redeem_toman_per_step'] ?? 0));
  if ($pts <= 0 || $step <= 0 || $toman_per_step <= 0) {
    return 0;
  }
  return max(0, (int) floor(($pts * $toman_per_step) / $step));
}

/**
 * Evaluate and clamp a customer's requested point redemption against server rules,
 * user's real DB balance, and order subtotal. Never trusts client discount amount.
 */
function zabilo_loyalty_evaluate_redemption($requested_points, $user_balance, $order_subtotal_toman, $settings = null) {
  $s = is_array($settings) ? $settings : zabilo_get_loyalty_settings();
  $req_pts = max(0, (int) floor((float) $requested_points));
  $balance = max(0, (int) $user_balance);
  $subtotal = max(0, (int) round((float) $order_subtotal_toman));

  $step = max(0, (int) ($s['redeem_points_step'] ?? 0));
  $toman_per_step = max(0, (int) ($s['redeem_toman_per_step'] ?? 0));
  $min_pts = max(1, (int) ($s['min_redeem_points'] ?? 1));
  $max_pts_cfg = max(0, (int) ($s['max_redeem_points_per_order'] ?? 0));
  $max_pct = max(0, min(100, (int) ($s['max_redeem_percent_of_order'] ?? 100)));
  $max_toman_cfg = max(0, (int) ($s['max_redeem_toman_per_order'] ?? 0));

  $empty = array(
    'ok'              => false,
    'points'          => 0,
    'discountToman'   => 0,
    'minPoints'       => $min_pts,
    'maxPointsAllowed'=> 0,
    'maxDiscountToman'=> 0,
    'message'         => '',
  );

  if (empty($s['enabled']) || $step <= 0 || $toman_per_step <= 0) {
    $empty['message'] = 'استفاده از امتیاز باشگاه مشتریان در حال حاضر غیرفعال است.';
    return $empty;
  }
  if ($subtotal <= 0) {
    $empty['message'] = 'مبلغ سفارش برای مصرف امتیاز نامعتبر است.';
    return $empty;
  }

  $max_discount = $subtotal;
  if ($max_pct > 0 && $max_pct < 100) {
    $max_discount = min($max_discount, (int) floor(($subtotal * $max_pct) / 100));
  } elseif ($max_pct === 0) {
    $max_discount = 0;
  }
  if ($max_toman_cfg > 0) {
    $max_discount = min($max_discount, $max_toman_cfg);
  }

  $max_pts_by_discount = $max_discount > 0
    ? (int) floor(($max_discount * $step) / $toman_per_step)
    : 0;
  $max_pts_allowed = min($balance, $max_pts_by_discount);
  if ($max_pts_cfg > 0) {
    $max_pts_allowed = min($max_pts_allowed, $max_pts_cfg);
  }
  $max_pts_allowed = max(0, $max_pts_allowed);

  $empty['maxPointsAllowed'] = $max_pts_allowed;
  $empty['maxDiscountToman'] = zabilo_loyalty_points_to_toman($max_pts_allowed, $s);

  if ($req_pts <= 0) {
    $empty['ok'] = true;
    return $empty;
  }
  if ($balance < $min_pts) {
    $empty['message'] = sprintf('حداقل امتیاز قابل استفاده %s امتیاز است.', number_format($min_pts));
    return $empty;
  }
  if ($req_pts < $min_pts) {
    $empty['message'] = sprintf('حداقل امتیاز قابل مصرف در هر سفارش %s امتیاز است.', number_format($min_pts));
    return $empty;
  }
  if ($req_pts > $balance) {
    $empty['message'] = 'موجودی امتیاز شما کافی نیست.';
    return $empty;
  }
  if ($max_pts_allowed <= 0 || $req_pts > $max_pts_allowed) {
    $empty['message'] = $max_pts_allowed > 0
      ? sprintf('حداکثر امتیاز قابل مصرف در این سفارش %s امتیاز است.', number_format($max_pts_allowed))
      : 'در حال حاضر امکان مصرف امتیاز برای این مبلغ سفارش وجود ندارد.';
    return $empty;
  }

  $discount = min($max_discount, zabilo_loyalty_points_to_toman($req_pts, $s));
  if ($discount <= 0) {
    $empty['message'] = 'تعداد امتیاز انتخاب‌شده برای ایجاد تخفیف کافی نیست.';
    return $empty;
  }

  return array(
    'ok'               => true,
    'points'           => $req_pts,
    'discountToman'    => $discount,
    'minPoints'        => $min_pts,
    'maxPointsAllowed' => $max_pts_allowed,
    'maxDiscountToman' => zabilo_loyalty_points_to_toman($max_pts_allowed, $s),
    'message'          => '',
  );
}
