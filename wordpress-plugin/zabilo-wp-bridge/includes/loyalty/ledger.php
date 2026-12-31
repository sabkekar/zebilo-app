<?php
/**
 * Zabilo Loyalty Club — Atomic Points Ledger, Phase 2 Gamification Tables, SQL Locking & Reporting
 * Strictly separated from wp_zabilo_wallets. Preserves all Phase 1 rows safely via dbDelta.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_tables() {
  global $wpdb;
  return array(
    'accounts'          => $wpdb->prefix . 'zabilo_loyalty_accounts',
    'txs'               => $wpdb->prefix . 'zabilo_loyalty_transactions',
    'tiers'             => $wpdb->prefix . 'zabilo_loyalty_tiers',
    'missions'          => $wpdb->prefix . 'zabilo_loyalty_missions',
    'mission_progress'  => $wpdb->prefix . 'zabilo_loyalty_mission_progress',
    'rewards'           => $wpdb->prefix . 'zabilo_loyalty_rewards',
    'redemptions'       => $wpdb->prefix . 'zabilo_loyalty_reward_redemptions',
    'campaigns'         => $wpdb->prefix . 'zabilo_loyalty_campaigns',
  );
}

function zabilo_ensure_loyalty_tables($force = false) {
  static $verified = false;
  if ($verified && !$force) {
    return;
  }
  $installed = (string) get_option(ZABILO_LOYALTY_DB_VERSION_OPTION, '');
  if (!$force && $installed === ZABILO_LOYALTY_DB_VERSION) {
    $verified = true;
    return;
  }

  global $wpdb;
  $tables = zabilo_loyalty_tables();
  $charset_collate = $wpdb->get_charset_collate();

  if (!function_exists('dbDelta')) {
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
  }

  $sql_accounts = "CREATE TABLE {$tables['accounts']} (
    user_id BIGINT(20) UNSIGNED NOT NULL,
    points_balance BIGINT(20) NOT NULL DEFAULT 0,
    lifetime_earned BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    lifetime_spent BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    qualifying_spent BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    qualifying_orders INT(10) UNSIGNED NOT NULL DEFAULT 0,
    tier_id BIGINT(20) UNSIGNED NULL,
    tier_slug VARCHAR(32) NOT NULL DEFAULT 'bronze',
    tier_assigned_at DATETIME NULL,
    tier_expires_at DATETIME NULL,
    tier_period_spent BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    tier_period_orders INT(10) UNSIGNED NOT NULL DEFAULT 0,
    tier_period_points BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    last_order_at DATETIME NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (user_id),
    KEY idx_loy_tier_slug (tier_slug),
    KEY idx_loy_tier_exp (tier_expires_at)
  ) {$charset_collate};";

  $sql_txs = "CREATE TABLE {$tables['txs']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    tx_uid VARCHAR(64) NOT NULL,
    user_id BIGINT(20) UNSIGNED NOT NULL,
    type VARCHAR(20) NOT NULL,
    points BIGINT(20) NOT NULL DEFAULT 0,
    balance_after BIGINT(20) NOT NULL DEFAULT 0,
    discount_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    reason VARCHAR(255) NOT NULL,
    source VARCHAR(32) NOT NULL DEFAULT 'system',
    order_id BIGINT(20) UNSIGNED NULL,
    refund_id BIGINT(20) UNSIGNED NULL,
    reference_type VARCHAR(32) NULL,
    reference_id BIGINT(20) UNSIGNED NULL,
    idempotency_key VARCHAR(96) NULL,
    expires_at DATETIME NULL,
    expired_flag TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    meta_json LONGTEXT NULL,
    created_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_loy_tx_uid (tx_uid),
    UNIQUE KEY idx_loy_idempotency (user_id, idempotency_key),
    KEY idx_loy_user_id (user_id, id),
    KEY idx_loy_type (type),
    KEY idx_loy_ref (reference_type, reference_id),
    KEY idx_loy_created (created_at),
    KEY idx_loy_expiry (type, expired_flag, expires_at)
  ) {$charset_collate};";

  $sql_tiers = "CREATE TABLE {$tables['tiers']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    slug VARCHAR(32) NOT NULL,
    name VARCHAR(80) NOT NULL,
    description VARCHAR(255) NOT NULL DEFAULT '',
    icon VARCHAR(32) NOT NULL DEFAULT 'award',
    color_hex VARCHAR(16) NOT NULL DEFAULT '#059669',
    rank_order INT(10) UNSIGNED NOT NULL DEFAULT 1,
    min_points BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    min_spent BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    min_orders INT(10) UNSIGNED NOT NULL DEFAULT 0,
    earn_bonus_percent DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    exclusive_discount_percent DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    min_order_for_benefits BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    occasion_bonus_points INT(10) UNSIGNED NOT NULL DEFAULT 0,
    renewal_bonus_points INT(10) UNSIGNED NOT NULL DEFAULT 0,
    has_exclusive_campaigns TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    special_offers_note VARCHAR(255) NOT NULL DEFAULT '',
    validity_days INT(10) UNSIGNED NOT NULL DEFAULT 365,
    is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_tier_slug (slug),
    KEY idx_tier_rank (rank_order)
  ) {$charset_collate};";

  $sql_missions = "CREATE TABLE {$tables['missions']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    slug VARCHAR(64) NOT NULL,
    title VARCHAR(120) NOT NULL,
    description TEXT NULL,
    icon VARCHAR(32) NOT NULL DEFAULT 'target',
    image_url VARCHAR(255) NOT NULL DEFAULT '',
    category VARCHAR(24) NOT NULL DEFAULT 'once',
    mission_type VARCHAR(40) NOT NULL,
    target_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 1,
    reward_points INT(10) UNSIGNED NOT NULL DEFAULT 0,
    max_completions INT(10) UNSIGNED NOT NULL DEFAULT 1,
    condition_json LONGTEXT NULL,
    eligible_tiers_json TEXT NULL,
    starts_at DATETIME NULL,
    ends_at DATETIME NULL,
    is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_mission_slug (slug),
    KEY idx_mission_active (is_active, starts_at, ends_at),
    KEY idx_mission_type (mission_type)
  ) {$charset_collate};";

  $sql_mission_progress = "CREATE TABLE {$tables['mission_progress']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT(20) UNSIGNED NOT NULL,
    mission_id BIGINT(20) UNSIGNED NOT NULL,
    period_key VARCHAR(32) NOT NULL DEFAULT 'once',
    progress_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    completions_count INT(10) UNSIGNED NOT NULL DEFAULT 0,
    is_completed TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    reward_paid TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    last_order_id BIGINT(20) UNSIGNED NULL,
    completed_at DATETIME NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_user_mission_period (user_id, mission_id, period_key),
    KEY idx_mp_mission (mission_id, is_completed)
  ) {$charset_collate};";

  $sql_rewards = "CREATE TABLE {$tables['rewards']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    title VARCHAR(120) NOT NULL,
    description TEXT NULL,
    image_url VARCHAR(255) NOT NULL DEFAULT '',
    reward_type VARCHAR(32) NOT NULL DEFAULT 'coupon_fixed',
    points_cost INT(10) UNSIGNED NOT NULL DEFAULT 100,
    value_amount BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    value_percent DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    gift_product_id BIGINT(20) UNSIGNED NULL,
    stock_total INT(11) NOT NULL DEFAULT -1,
    stock_remaining INT(11) NOT NULL DEFAULT -1,
    per_user_limit INT(10) UNSIGNED NOT NULL DEFAULT 0,
    min_tier_rank INT(10) UNSIGNED NOT NULL DEFAULT 0,
    min_order_amount BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    coupon_expiry_days INT(10) UNSIGNED NOT NULL DEFAULT 30,
    starts_at DATETIME NULL,
    ends_at DATETIME NULL,
    is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    KEY idx_reward_active (is_active, starts_at, ends_at)
  ) {$charset_collate};";

  $sql_redemptions = "CREATE TABLE {$tables['redemptions']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    redemption_uid VARCHAR(64) NOT NULL,
    user_id BIGINT(20) UNSIGNED NOT NULL,
    reward_id BIGINT(20) UNSIGNED NOT NULL,
    points_spent INT(10) UNSIGNED NOT NULL DEFAULT 0,
    reward_type VARCHAR(32) NOT NULL,
    reward_title VARCHAR(120) NOT NULL,
    coupon_code VARCHAR(64) NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'issued',
    idempotency_key VARCHAR(96) NULL,
    expires_at DATETIME NULL,
    meta_json LONGTEXT NULL,
    created_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_red_uid (redemption_uid),
    UNIQUE KEY idx_red_user_idem (user_id, idempotency_key),
    KEY idx_red_user_reward (user_id, reward_id),
    KEY idx_red_created (created_at)
  ) {$charset_collate};";

  $sql_campaigns = "CREATE TABLE {$tables['campaigns']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(120) NOT NULL,
    description TEXT NULL,
    campaign_type VARCHAR(40) NOT NULL DEFAULT 'multiplier',
    bonus_multiplier DECIMAL(6,2) NOT NULL DEFAULT 1.00,
    bonus_fixed_points INT(10) UNSIGNED NOT NULL DEFAULT 0,
    product_ids_json TEXT NULL,
    category_ids_json TEXT NULL,
    eligible_tiers_json TEXT NULL,
    min_order_amount BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    max_bonus_points INT(10) UNSIGNED NOT NULL DEFAULT 0,
    inactivity_days INT(10) UNSIGNED NOT NULL DEFAULT 0,
    usage_limit INT(10) UNSIGNED NOT NULL DEFAULT 0,
    usage_count INT(10) UNSIGNED NOT NULL DEFAULT 0,
    priority INT(10) UNSIGNED NOT NULL DEFAULT 10,
    is_stackable TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    starts_at DATETIME NULL,
    ends_at DATETIME NULL,
    is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    KEY idx_camp_active (is_active, starts_at, ends_at, priority)
  ) {$charset_collate};";

  dbDelta($sql_accounts);
  dbDelta($sql_txs);
  dbDelta($sql_tiers);
  dbDelta($sql_missions);
  dbDelta($sql_mission_progress);
  dbDelta($sql_rewards);
  dbDelta($sql_redemptions);
  dbDelta($sql_campaigns);

  // Seed default Bronze / Silver / Gold / Platinum tiers once if table is empty
  $tier_count = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$tables['tiers']}");
  if ($tier_count === 0) {
    $now_mysql = current_time('mysql', true);
    $seed_tiers = array(
      array(
        'slug' => 'bronze', 'name' => 'برنزی', 'description' => 'سطح آغازین اعضای باشگاه مشتریان زبیلو',
        'icon' => 'shield', 'color_hex' => '#b45309', 'rank_order' => 1,
        'min_points' => 0, 'min_spent' => 0, 'min_orders' => 0,
        'earn_bonus_percent' => 0, 'exclusive_discount_percent' => 0, 'min_order_for_benefits' => 0,
        'occasion_bonus_points' => 0, 'renewal_bonus_points' => 0, 'has_exclusive_campaigns' => 0,
        'special_offers_note' => 'دریافت امتیاز روی تمام خریدهای واجد شرایط', 'validity_days' => 365,
      ),
      array(
        'slug' => 'silver', 'name' => 'نقره‌ای', 'description' => 'مشتریان وفادار با خرید مستمر',
        'icon' => 'award', 'color_hex' => '#64748b', 'rank_order' => 2,
        'min_points' => 200, 'min_spent' => 2000000, 'min_orders' => 3,
        'earn_bonus_percent' => 10, 'exclusive_discount_percent' => 0, 'min_order_for_benefits' => 200000,
        'occasion_bonus_points' => 50, 'renewal_bonus_points' => 30, 'has_exclusive_campaigns' => 0,
        'special_offers_note' => '۱۰٪ امتیاز بیشتر روی خریدهای واجد شرایط', 'validity_days' => 365,
      ),
      array(
        'slug' => 'gold', 'name' => 'طلایی', 'description' => 'مشتریان ویژه زبیلو با مزایای اختصاصی',
        'icon' => 'crown', 'color_hex' => '#d97706', 'rank_order' => 3,
        'min_points' => 600, 'min_spent' => 6000000, 'min_orders' => 8,
        'earn_bonus_percent' => 25, 'exclusive_discount_percent' => 3, 'min_order_for_benefits' => 300000,
        'occasion_bonus_points' => 150, 'renewal_bonus_points' => 100, 'has_exclusive_campaigns' => 1,
        'special_offers_note' => '۲۵٪ امتیاز بیشتر و دسترسی به کمپین‌های ویژه طلایی', 'validity_days' => 365,
      ),
      array(
        'slug' => 'platinum', 'name' => 'پلاتینیوم', 'description' => 'بالاترین سطح عضویت باشگاه مشتریان زبیلو',
        'icon' => 'gem', 'color_hex' => '#0f766e', 'rank_order' => 4,
        'min_points' => 1500, 'min_spent' => 15000000, 'min_orders' => 20,
        'earn_bonus_percent' => 50, 'exclusive_discount_percent' => 5, 'min_order_for_benefits' => 400000,
        'occasion_bonus_points' => 300, 'renewal_bonus_points' => 250, 'has_exclusive_campaigns' => 1,
        'special_offers_note' => '۵۰٪ امتیاز بیشتر، جوایز VIP و اولویت پیشنهادهای ویژه', 'validity_days' => 365,
      ),
    );
    foreach ($seed_tiers as $t) {
      $wpdb->insert($tables['tiers'], array_merge($t, array(
        'is_active'  => 1,
        'created_at' => $now_mysql,
        'updated_at' => $now_mysql,
      )));
    }
  }

  update_option(ZABILO_LOYALTY_DB_VERSION_OPTION, ZABILO_LOYALTY_DB_VERSION, true);
  $verified = true;
}

function zabilo_loyalty_acquire_lock($user_id, $timeout_sec = 5) {
  global $wpdb;
  $uid = absint($user_id);
  $lock_name = 'zabilo_loyalty_' . $uid;
  $acquired = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, %d)', $lock_name, max(1, (int) $timeout_sec)));
  return (string) $acquired === '1' ? $lock_name : false;
}

function zabilo_loyalty_acquire_named_lock($suffix, $timeout_sec = 5) {
  global $wpdb;
  $safe = preg_replace('/[^a-zA-Z0-9_]/', '_', (string) $suffix);
  $lock_name = mb_substr('zabilo_loy_' . $safe, 0, 60);
  $acquired = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, %d)', $lock_name, max(1, (int) $timeout_sec)));
  return (string) $acquired === '1' ? $lock_name : false;
}

function zabilo_loyalty_release_lock($lock_name) {
  if (!$lock_name) {
    return;
  }
  global $wpdb;
  $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
}

function zabilo_loyalty_ensure_account($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) {
    return false;
  }
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $now_mysql = current_time('mysql', true);
  $wpdb->query($wpdb->prepare(
    "INSERT IGNORE INTO {$tables['accounts']} (user_id, points_balance, lifetime_earned, lifetime_spent, qualifying_spent, qualifying_orders, tier_slug, updated_at) VALUES (%d, 0, 0, 0, 0, 0, 'bronze', %s)",
    $uid,
    $now_mysql
  ));
  return true;
}

function zabilo_loyalty_get_account($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) {
    return array(
      'userId'           => 0,
      'pointsBalance'    => 0,
      'lifetimeEarned'   => 0,
      'lifetimeSpent'    => 0,
      'qualifyingSpent'  => 0,
      'qualifyingOrders' => 0,
      'tierId'           => null,
      'tierSlug'         => 'bronze',
      'tierAssignedAt'   => null,
      'tierExpiresAt'    => null,
      'tierPeriodSpent'  => 0,
      'tierPeriodOrders' => 0,
      'tierPeriodPoints' => 0,
      'lastOrderAt'      => null,
      'updatedAt'        => gmdate('c'),
    );
  }
  zabilo_loyalty_ensure_account($uid);
  $tables = zabilo_loyalty_tables();
  $row = $wpdb->get_row($wpdb->prepare(
    "SELECT user_id, points_balance, lifetime_earned, lifetime_spent, qualifying_spent, qualifying_orders, tier_id, tier_slug, tier_assigned_at, tier_expires_at, tier_period_spent, tier_period_orders, tier_period_points, last_order_at, updated_at FROM {$tables['accounts']} WHERE user_id = %d LIMIT 1",
    $uid
  ), ARRAY_A);

  if (!is_array($row)) {
    return array(
      'userId'           => $uid,
      'pointsBalance'    => 0,
      'lifetimeEarned'   => 0,
      'lifetimeSpent'    => 0,
      'qualifyingSpent'  => 0,
      'qualifyingOrders' => 0,
      'tierId'           => null,
      'tierSlug'         => 'bronze',
      'tierAssignedAt'   => null,
      'tierExpiresAt'    => null,
      'tierPeriodSpent'  => 0,
      'tierPeriodOrders' => 0,
      'tierPeriodPoints' => 0,
      'lastOrderAt'      => null,
      'updatedAt'        => gmdate('c'),
    );
  }

  $ts = !empty($row['updated_at']) ? strtotime((string) $row['updated_at'] . ' UTC') : false;
  $ta = !empty($row['tier_assigned_at']) ? strtotime((string) $row['tier_assigned_at'] . ' UTC') : false;
  $te = !empty($row['tier_expires_at']) ? strtotime((string) $row['tier_expires_at'] . ' UTC') : false;
  $lo = !empty($row['last_order_at']) ? strtotime((string) $row['last_order_at'] . ' UTC') : false;

  $slug = (string) ($row['tier_slug'] ?? 'bronze');
  if ($slug === 'member' || $slug === '') {
    $slug = 'bronze';
  }

  return array(
    'userId'           => (int) $row['user_id'],
    'pointsBalance'    => max(0, (int) ($row['points_balance'] ?? 0)),
    'lifetimeEarned'   => max(0, (int) ($row['lifetime_earned'] ?? 0)),
    'lifetimeSpent'    => max(0, (int) ($row['lifetime_spent'] ?? 0)),
    'qualifyingSpent'  => max(0, (int) ($row['qualifying_spent'] ?? 0)),
    'qualifyingOrders' => max(0, (int) ($row['qualifying_orders'] ?? 0)),
    'tierId'           => !empty($row['tier_id']) ? (int) $row['tier_id'] : null,
    'tierSlug'         => $slug,
    'tierAssignedAt'   => $ta ? gmdate('c', $ta) : null,
    'tierExpiresAt'    => $te ? gmdate('c', $te) : null,
    'tierPeriodSpent'  => max(0, (int) ($row['tier_period_spent'] ?? 0)),
    'tierPeriodOrders' => max(0, (int) ($row['tier_period_orders'] ?? 0)),
    'tierPeriodPoints' => max(0, (int) ($row['tier_period_points'] ?? 0)),
    'lastOrderAt'      => $lo ? gmdate('c', $lo) : null,
    'updatedAt'        => $ts ? gmdate('c', $ts) : gmdate('c'),
  );
}

function zabilo_loyalty_get_balance($user_id) {
  $acct = zabilo_loyalty_get_account($user_id);
  return max(0, (int) $acct['pointsBalance']);
}

function zabilo_loyalty_format_tx_row($row) {
  $ts = !empty($row['created_at']) ? strtotime((string) $row['created_at'] . ' UTC') : false;
  $exp_ts = !empty($row['expires_at']) ? strtotime((string) $row['expires_at'] . ' UTC') : false;
  return array(
    'id'            => (string) ($row['tx_uid'] ?? ''),
    'userId'        => (int) ($row['user_id'] ?? 0),
    'type'          => (string) ($row['type'] ?? 'adjust'),
    'points'        => (int) ($row['points'] ?? 0),
    'balanceAfter'  => max(0, (int) ($row['balance_after'] ?? 0)),
    'discountToman' => max(0, (int) ($row['discount_toman'] ?? 0)),
    'reason'        => (string) ($row['reason'] ?? ''),
    'source'        => (string) ($row['source'] ?? 'system'),
    'orderId'       => !empty($row['order_id']) ? (int) $row['order_id'] : null,
    'refundId'      => !empty($row['refund_id']) ? (int) $row['refund_id'] : null,
    'referenceType' => !empty($row['reference_type']) ? (string) $row['reference_type'] : null,
    'referenceId'   => !empty($row['reference_id']) ? (int) $row['reference_id'] : null,
    'expiresAt'     => $exp_ts ? gmdate('c', $exp_ts) : null,
    'createdAt'     => $ts ? gmdate('c', $ts) : gmdate('c'),
  );
}

function zabilo_loyalty_get_transactions($user_id, $limit = 100, $offset = 0, $type_filter = '') {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) {
    return array();
  }
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $safe_limit = max(1, min(500, (int) $limit));
  $safe_offset = max(0, (int) $offset);
  $clean_type = sanitize_key((string) $type_filter);
  $allowed_types = array('earn', 'redeem', 'revoke', 'restore', 'expire', 'adjust', 'mission', 'campaign', 'reward', 'tier_bonus');

  $cols = 'tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, reference_type, reference_id, expires_at, created_at';
  if ($clean_type === 'earned') {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT {$cols} FROM {$tables['txs']} WHERE user_id = %d AND points > 0 ORDER BY id DESC LIMIT %d OFFSET %d",
      $uid, $safe_limit, $safe_offset
    ), ARRAY_A);
  } elseif ($clean_type === 'spent') {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT {$cols} FROM {$tables['txs']} WHERE user_id = %d AND type IN ('redeem','reward') ORDER BY id DESC LIMIT %d OFFSET %d",
      $uid, $safe_limit, $safe_offset
    ), ARRAY_A);
  } elseif ($clean_type === 'revoked') {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT {$cols} FROM {$tables['txs']} WHERE user_id = %d AND type IN ('revoke','expire','adjust') ORDER BY id DESC LIMIT %d OFFSET %d",
      $uid, $safe_limit, $safe_offset
    ), ARRAY_A);
  } elseif ($clean_type !== '' && in_array($clean_type, $allowed_types, true)) {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT {$cols} FROM {$tables['txs']} WHERE user_id = %d AND type = %s ORDER BY id DESC LIMIT %d OFFSET %d",
      $uid, $clean_type, $safe_limit, $safe_offset
    ), ARRAY_A);
  } else {
    $rows = $wpdb->get_results($wpdb->prepare(
      "SELECT {$cols} FROM {$tables['txs']} WHERE user_id = %d ORDER BY id DESC LIMIT %d OFFSET %d",
      $uid, $safe_limit, $safe_offset
    ), ARRAY_A);
  }

  $out = array();
  foreach ((array) $rows as $row) {
    if (is_array($row)) {
      $out[] = zabilo_loyalty_format_tx_row($row);
    }
  }
  return $out;
}

/**
 * Atomically credit points (earn, restore, adjust, mission, campaign, tier_bonus, reward)
 * with GET_LOCK + SQL transaction + idempotency.
 */
function zabilo_loyalty_credit_points($user_id, $points, $reason, $type = 'earn', $args = array()) {
  global $wpdb;
  $uid = absint($user_id);
  $pts = max(0, (int) $points);
  if ($uid <= 0 || $pts <= 0) {
    return zabilo_loyalty_get_balance($uid);
  }

  $allowed = array('earn', 'restore', 'adjust', 'mission', 'campaign', 'tier_bonus', 'reward');
  $clean_type = in_array($type, $allowed, true) ? $type : 'earn';
  $source = sanitize_key((string) ($args['source'] ?? ($clean_type === 'earn' ? 'order' : 'system'))) ?: 'system';
  $order_id = !empty($args['order_id']) ? absint($args['order_id']) : null;
  $refund_id = !empty($args['refund_id']) ? absint($args['refund_id']) : null;
  $ref_type = !empty($args['reference_type']) ? sanitize_key((string) $args['reference_type']) : null;
  $ref_id = !empty($args['reference_id']) ? absint($args['reference_id']) : null;
  $clean_idem = trim(sanitize_text_field((string) ($args['idempotency_key'] ?? '')));
  $clean_idem = $clean_idem !== '' ? mb_substr($clean_idem, 0, 96) : '';
  $expiry_days = isset($args['expiry_days']) ? max(0, (int) $args['expiry_days']) : 0;
  $add_qualifying_spent = max(0, (int) ($args['qualifying_spent'] ?? 0));
  $add_qualifying_orders = max(0, (int) ($args['qualifying_orders'] ?? 0));
  $touch_last_order = !empty($args['touch_last_order']);
  $meta_json = !empty($args['meta']) ? wp_json_encode($args['meta'], JSON_UNESCAPED_UNICODE) : null;

  zabilo_loyalty_ensure_account($uid);
  $tables = zabilo_loyalty_tables();
  $lock_name = !empty($args['skip_lock']) ? null : zabilo_loyalty_acquire_lock($uid, 5);
  if (empty($args['skip_lock']) && $lock_name === false) {
    return new WP_Error('loyalty_busy', 'سیستم امتیازدهی موقتاً مشغول است. لطفاً دوباره تلاش کنید.', array('status' => 429));
  }

  try {
    if (empty($args['skip_transaction'])) {
      $wpdb->query('START TRANSACTION');
    }

    if ($clean_idem !== '') {
      $dup_id = $wpdb->get_var($wpdb->prepare(
        "SELECT id FROM {$tables['txs']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid,
        $clean_idem
      ));
      if ($dup_id) {
        $existing_bal = max(0, (int) $wpdb->get_var($wpdb->prepare(
          "SELECT points_balance FROM {$tables['accounts']} WHERE user_id = %d FOR UPDATE",
          $uid
        )));
        if (empty($args['skip_transaction'])) {
          $wpdb->query('COMMIT');
        }
        return $existing_bal;
      }
    }

    $now_mysql = current_time('mysql', true);
    $expires_mysql = (in_array($clean_type, array('earn', 'campaign', 'tier_bonus', 'mission'), true) && $expiry_days > 0)
      ? gmdate('Y-m-d H:i:s', time() + ($expiry_days * DAY_IN_SECONDS))
      : null;

    $add_lifetime_earned = ($clean_type !== 'restore') ? $pts : 0;
    $sub_lifetime_spent = ($clean_type === 'restore') ? $pts : 0;
    $last_order_sql = $touch_last_order ? $wpdb->prepare(', last_order_at = %s', $now_mysql) : '';

    $updated = $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['accounts']} SET
        points_balance = points_balance + %d,
        lifetime_earned = lifetime_earned + %d,
        lifetime_spent = GREATEST(0, CAST(lifetime_spent AS SIGNED) - %d),
        qualifying_spent = qualifying_spent + %d,
        qualifying_orders = qualifying_orders + %d,
        tier_period_spent = tier_period_spent + %d,
        tier_period_orders = tier_period_orders + %d,
        tier_period_points = tier_period_points + %d,
        updated_at = %s
        {$last_order_sql}
      WHERE user_id = %d",
      $pts,
      $add_lifetime_earned,
      $sub_lifetime_spent,
      $add_qualifying_spent,
      $add_qualifying_orders,
      $add_qualifying_spent,
      $add_qualifying_orders,
      $add_lifetime_earned,
      $now_mysql,
      $uid
    ));
    if ($updated === false || (int) $wpdb->rows_affected !== 1) {
      if (empty($args['skip_transaction'])) {
        $wpdb->query('ROLLBACK');
      }
      return new WP_Error('loyalty_credit_failed', 'خطا در به‌روزرسانی حساب امتیاز مشتری.', array('status' => 500));
    }

    $next = max(0, (int) $wpdb->get_var($wpdb->prepare(
      "SELECT points_balance FROM {$tables['accounts']} WHERE user_id = %d LIMIT 1",
      $uid
    )));

    $tx_uid = 'loy_' . wp_generate_password(12, false, false);
    $clean_reason = mb_substr(sanitize_text_field((string) $reason) ?: 'افزایش امتیاز باشگاه مشتریان', 0, 250);

    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$tables['txs']} (tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, reference_type, reference_id, idempotency_key, expires_at, expired_flag, meta_json, created_at)
       VALUES (%s, %d, %s, %d, %d, 0, %s, %s, %s, %s, %s, %s, %s, %s, 0, %s, %s)",
      $tx_uid,
      $uid,
      $clean_type,
      $pts,
      $next,
      $clean_reason,
      $source,
      $order_id ? (string) $order_id : null,
      $refund_id ? (string) $refund_id : null,
      $ref_type,
      $ref_id ? (string) $ref_id : null,
      $clean_idem !== '' ? $clean_idem : null,
      $expires_mysql,
      $meta_json,
      $now_mysql
    ));

    if ($inserted === false) {
      if (empty($args['skip_transaction'])) {
        $wpdb->query('ROLLBACK');
      }
      return new WP_Error('loyalty_tx_failed', 'خطا در ثبت تراکنش امتیاز.', array('status' => 500));
    }

    if (empty($args['skip_transaction'])) {
      $wpdb->query('COMMIT');
    }
    return $next;
  } finally {
    if (!empty($lock_name)) {
      zabilo_loyalty_release_lock($lock_name);
    }
  }
}

/**
 * Atomically debit points strictly (fails if insufficient balance) for order redemption or rewards store.
 */
function zabilo_loyalty_debit_points($user_id, $points, $reason, $args = array()) {
  global $wpdb;
  $uid = absint($user_id);
  $pts = max(0, (int) $points);
  if ($uid <= 0 || $pts <= 0) {
    return new WP_Error('invalid_loyalty_debit', 'تعداد امتیاز برای کسر نامعتبر است.', array('status' => 400));
  }

  $clean_type = in_array($args['type'] ?? 'redeem', array('redeem', 'reward', 'adjust'), true) ? (string) ($args['type'] ?? 'redeem') : 'redeem';
  $source = sanitize_key((string) ($args['source'] ?? 'order')) ?: 'order';
  $order_id = !empty($args['order_id']) ? absint($args['order_id']) : null;
  $ref_type = !empty($args['reference_type']) ? sanitize_key((string) $args['reference_type']) : null;
  $ref_id = !empty($args['reference_id']) ? absint($args['reference_id']) : null;
  $discount_toman = max(0, (int) ($args['discount_toman'] ?? 0));
  $clean_idem = trim(sanitize_text_field((string) ($args['idempotency_key'] ?? '')));
  $clean_idem = $clean_idem !== '' ? mb_substr($clean_idem, 0, 96) : '';
  $meta_json = !empty($args['meta']) ? wp_json_encode($args['meta'], JSON_UNESCAPED_UNICODE) : null;

  zabilo_loyalty_ensure_account($uid);
  $tables = zabilo_loyalty_tables();
  $lock_name = !empty($args['skip_lock']) ? null : zabilo_loyalty_acquire_lock($uid, 5);
  if (empty($args['skip_lock']) && $lock_name === false) {
    return new WP_Error('loyalty_busy', 'تراکنش دیگری روی حساب امتیاز شما در حال انجام است.', array('status' => 429));
  }

  try {
    if (empty($args['skip_transaction'])) {
      $wpdb->query('START TRANSACTION');
    }

    if ($clean_idem !== '') {
      $dup_id = $wpdb->get_var($wpdb->prepare(
        "SELECT id FROM {$tables['txs']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid,
        $clean_idem
      ));
      if ($dup_id) {
        if (empty($args['skip_transaction'])) {
          $wpdb->query('ROLLBACK');
        }
        return new WP_Error('duplicate_loyalty_debit', 'این تراکنش کسر امتیاز قبلاً ثبت شده است.', array('status' => 409));
      }
    }

    $now_mysql = current_time('mysql', true);
    $add_lifetime_spent = in_array($clean_type, array('redeem', 'reward'), true) ? $pts : 0;

    $updated = $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['accounts']} SET
        points_balance = points_balance - %d,
        lifetime_spent = lifetime_spent + %d,
        updated_at = %s
      WHERE user_id = %d AND points_balance >= %d",
      $pts,
      $add_lifetime_spent,
      $now_mysql,
      $uid,
      $pts
    ));

    if ($updated === false || (int) $wpdb->rows_affected !== 1) {
      if (empty($args['skip_transaction'])) {
        $wpdb->query('ROLLBACK');
      }
      return new WP_Error('insufficient_loyalty_points', 'موجودی امتیاز شما برای این مقدار کافی نیست.', array('status' => 409));
    }

    $next = max(0, (int) $wpdb->get_var($wpdb->prepare(
      "SELECT points_balance FROM {$tables['accounts']} WHERE user_id = %d LIMIT 1",
      $uid
    )));

    $tx_uid = 'loy_' . wp_generate_password(12, false, false);
    $clean_reason = mb_substr(sanitize_text_field((string) $reason) ?: 'مصرف امتیاز در سفارش', 0, 250);

    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$tables['txs']} (tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, reference_type, reference_id, idempotency_key, expires_at, expired_flag, meta_json, created_at)
       VALUES (%s, %d, %s, %d, %d, %d, %s, %s, %s, NULL, %s, %s, %s, NULL, 0, %s, %s)",
      $tx_uid,
      $uid,
      $clean_type,
      -$pts,
      $next,
      $discount_toman,
      $clean_reason,
      $source,
      $order_id ? (string) $order_id : null,
      $ref_type,
      $ref_id ? (string) $ref_id : null,
      $clean_idem !== '' ? $clean_idem : null,
      $meta_json,
      $now_mysql
    ));

    if ($inserted === false) {
      if (empty($args['skip_transaction'])) {
        $wpdb->query('ROLLBACK');
      }
      return new WP_Error('loyalty_tx_failed', 'خطا در ثبت تراکنش کسر امتیاز.', array('status' => 500));
    }

    if (empty($args['skip_transaction'])) {
      $wpdb->query('COMMIT');
    }
    return $next;
  } finally {
    if (!empty($lock_name)) {
      zabilo_loyalty_release_lock($lock_name);
    }
  }
}

/**
 * Atomically revoke points on refund/cancel/expiry/admin negative adjustment.
 * Clamps balance >= 0 while recording exact deducted amount and full reason.
 */
function zabilo_loyalty_revoke_points($user_id, $points, $reason, $type = 'revoke', $args = array()) {
  global $wpdb;
  $uid = absint($user_id);
  $requested = max(0, (int) $points);
  if ($uid <= 0 || $requested <= 0) {
    return array('ok' => true, 'revoked' => 0, 'balance' => zabilo_loyalty_get_balance($uid));
  }

  $clean_type = in_array($type, array('revoke', 'expire', 'adjust'), true) ? $type : 'revoke';
  $source = sanitize_key((string) ($args['source'] ?? 'refund')) ?: 'refund';
  $order_id = !empty($args['order_id']) ? absint($args['order_id']) : null;
  $refund_id = !empty($args['refund_id']) ? absint($args['refund_id']) : null;
  $ref_type = !empty($args['reference_type']) ? sanitize_key((string) $args['reference_type']) : null;
  $ref_id = !empty($args['reference_id']) ? absint($args['reference_id']) : null;
  $clean_idem = trim(sanitize_text_field((string) ($args['idempotency_key'] ?? '')));
  $clean_idem = $clean_idem !== '' ? mb_substr($clean_idem, 0, 96) : '';
  $sub_qualifying_spent = max(0, (int) ($args['qualifying_spent_sub'] ?? 0));
  $sub_qualifying_orders = max(0, (int) ($args['qualifying_orders_sub'] ?? 0));
  $meta_json = !empty($args['meta']) ? wp_json_encode($args['meta'], JSON_UNESCAPED_UNICODE) : null;

  zabilo_loyalty_ensure_account($uid);
  $tables = zabilo_loyalty_tables();
  $lock_name = zabilo_loyalty_acquire_lock($uid, 5);
  if ($lock_name === false) {
    return new WP_Error('loyalty_busy', 'سیستم امتیازدهی موقتاً مشغول است.', array('status' => 429));
  }

  try {
    $wpdb->query('START TRANSACTION');

    if ($clean_idem !== '') {
      $dup_id = $wpdb->get_var($wpdb->prepare(
        "SELECT id FROM {$tables['txs']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid,
        $clean_idem
      ));
      if ($dup_id) {
        $existing_bal = max(0, (int) $wpdb->get_var($wpdb->prepare(
          "SELECT points_balance FROM {$tables['accounts']} WHERE user_id = %d FOR UPDATE",
          $uid
        )));
        $wpdb->query('COMMIT');
        return array('ok' => true, 'revoked' => 0, 'duplicate' => true, 'balance' => $existing_bal);
      }
    }

    $current_bal = max(0, (int) $wpdb->get_var($wpdb->prepare(
      "SELECT points_balance FROM {$tables['accounts']} WHERE user_id = %d FOR UPDATE",
      $uid
    )));
    $actual_deduct = min($current_bal, $requested);
    $next = max(0, $current_bal - $actual_deduct);
    $now_mysql = current_time('mysql', true);

    $updated = $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['accounts']} SET
        points_balance = %d,
        qualifying_spent = GREATEST(0, CAST(qualifying_spent AS SIGNED) - %d),
        qualifying_orders = GREATEST(0, CAST(qualifying_orders AS SIGNED) - %d),
        tier_period_spent = GREATEST(0, CAST(tier_period_spent AS SIGNED) - %d),
        tier_period_orders = GREATEST(0, CAST(tier_period_orders AS SIGNED) - %d),
        updated_at = %s
      WHERE user_id = %d",
      $next,
      $sub_qualifying_spent,
      $sub_qualifying_orders,
      $sub_qualifying_spent,
      $sub_qualifying_orders,
      $now_mysql,
      $uid
    ));
    if ($updated === false) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('loyalty_revoke_failed', 'خطا در اصلاح حساب امتیاز مشتری.', array('status' => 500));
    }

    $tx_uid = 'loy_' . wp_generate_password(12, false, false);
    $final_reason = sanitize_text_field((string) $reason) ?: 'اصلاح/کسر امتیاز';
    if ($actual_deduct < $requested && $clean_type === 'revoke') {
      $final_reason .= sprintf(' (مقدار محاسبه‌شده %d امتیاز؛ به دلیل موجودی فعلی %d امتیاز کسر شد)', $requested, $actual_deduct);
    }
    $final_reason = mb_substr($final_reason, 0, 250);

    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$tables['txs']} (tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, reference_type, reference_id, idempotency_key, expires_at, expired_flag, meta_json, created_at)
       VALUES (%s, %d, %s, %d, %d, 0, %s, %s, %s, %s, %s, %s, %s, NULL, 0, %s, %s)",
      $tx_uid,
      $uid,
      $clean_type,
      -$actual_deduct,
      $next,
      $final_reason,
      $source,
      $order_id ? (string) $order_id : null,
      $refund_id ? (string) $refund_id : null,
      $ref_type,
      $ref_id ? (string) $ref_id : null,
      $clean_idem !== '' ? $clean_idem : null,
      $meta_json,
      $now_mysql
    ));

    if ($inserted === false) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('loyalty_tx_failed', 'خطا در ثبت تراکنش ابطال امتیاز.', array('status' => 500));
    }

    $wpdb->query('COMMIT');
    return array('ok' => true, 'revoked' => $actual_deduct, 'balance' => $next);
  } finally {
    zabilo_loyalty_release_lock($lock_name);
  }
}

/**
 * Expire overdue earned points conservatively: only expire up to current available balance.
 */
function zabilo_loyalty_expire_due_points($limit = 100) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $now_mysql = current_time('mysql', true);
  $safe_limit = max(1, min(200, (int) $limit));

  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT id, user_id, points, order_id FROM {$tables['txs']}
     WHERE type IN ('earn','campaign','tier_bonus','mission') AND expired_flag = 0 AND expires_at IS NOT NULL AND expires_at <= %s AND points > 0
     ORDER BY id ASC LIMIT %d",
    $now_mysql,
    $safe_limit
  ), ARRAY_A);

  $processed = 0;
  foreach ((array) $rows as $row) {
    if (!is_array($row)) continue;
    $tx_id = absint($row['id'] ?? 0);
    $uid = absint($row['user_id'] ?? 0);
    $pts = max(0, (int) ($row['points'] ?? 0));
    $oid = !empty($row['order_id']) ? absint($row['order_id']) : 0;
    if ($tx_id <= 0 || $uid <= 0 || $pts <= 0) continue;

    $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['txs']} SET expired_flag = 1 WHERE id = %d AND expired_flag = 0",
      $tx_id
    ));
    if ((int) $wpdb->rows_affected !== 1) {
      continue;
    }

    $acct = zabilo_loyalty_get_account($uid);
    $to_expire = min($pts, max(0, (int) $acct['pointsBalance']));
    if ($to_expire > 0) {
      $reason = $oid > 0
        ? sprintf('انقضای مهلت اعتبار امتیاز سفارش #%d', $oid)
        : 'انقضای مهلت اعتبار امتیاز باشگاه مشتریان';
      $exp_res = zabilo_loyalty_revoke_points($uid, $to_expire, $reason, 'expire', array(
        'source'          => 'expiry',
        'order_id'        => $oid,
        'idempotency_key' => 'expire_tx_' . $tx_id,
      ));
      if (is_wp_error($exp_res)) {
        $wpdb->update($tables['txs'], array('expired_flag' => 0), array('id' => $tx_id), array('%d'), array('%d'));
        continue;
      }
    }
    $processed++;
  }
  return $processed;
}

/**
 * Date-range aware reports summary including Phase 2 KPIs.
 */
function zabilo_loyalty_get_reports_summary($date_from = '', $date_to = '') {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();

  $acct_stats = $wpdb->get_row(
    "SELECT
      COUNT(*) AS total_members,
      SUM(CASE WHEN points_balance > 0 THEN 1 ELSE 0 END) AS active_members,
      COALESCE(SUM(points_balance), 0) AS total_balance,
      COALESCE(SUM(lifetime_earned), 0) AS total_earned,
      COALESCE(SUM(lifetime_spent), 0) AS total_spent,
      COALESCE(SUM(qualifying_spent), 0) AS total_qualifying_spent,
      COALESCE(SUM(qualifying_orders), 0) AS total_qualifying_orders
    FROM {$tables['accounts']}",
    ARRAY_A
  );

  $where_parts = array('1=1');
  $params = array();
  if (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $date_from)) {
    $where_parts[] = 'created_at >= %s';
    $params[] = $date_from . ' 00:00:00';
  }
  if (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $date_to)) {
    $where_parts[] = 'created_at <= %s';
    $params[] = $date_to . ' 23:59:59';
  }
  $where_sql = implode(' AND ', $where_parts);

  $tx_sql = "SELECT
      COALESCE(SUM(CASE WHEN points > 0 AND type NOT IN ('restore') THEN points ELSE 0 END), 0) AS period_earned,
      COALESCE(SUM(CASE WHEN type IN ('redeem','reward') THEN ABS(points) ELSE 0 END), 0) AS period_spent,
      COALESCE(SUM(CASE WHEN type = 'revoke' THEN ABS(points) ELSE 0 END), 0) AS revoked_pts,
      COALESCE(SUM(CASE WHEN type = 'expire' THEN ABS(points) ELSE 0 END), 0) AS expired_pts,
      COALESCE(SUM(CASE WHEN type = 'redeem' THEN discount_toman ELSE 0 END), 0) AS discount_total,
      COALESCE(SUM(CASE WHEN type = 'campaign' AND points > 0 THEN points ELSE 0 END), 0) AS campaign_points,
      COUNT(DISTINCT CASE WHEN type = 'campaign' THEN user_id ELSE NULL END) AS campaign_participants
    FROM {$tables['txs']} WHERE {$where_sql}";

  $tx_stats = !empty($params)
    ? $wpdb->get_row($wpdb->prepare($tx_sql, $params), ARRAY_A)
    : $wpdb->get_row($tx_sql, ARRAY_A);

  $red_where = implode(' AND ', $where_parts);
  $red_sql = "SELECT COUNT(*) FROM {$tables['redemptions']} WHERE {$red_where}";
  $rewards_redeemed = (int) (!empty($params)
    ? $wpdb->get_var($wpdb->prepare($red_sql, $params))
    : $wpdb->get_var($red_sql));

  $mp_where_parts = array('is_completed = 1');
  $mp_params = array();
  if (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $date_from)) {
    $mp_where_parts[] = 'completed_at >= %s';
    $mp_params[] = $date_from . ' 00:00:00';
  }
  if (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $date_to)) {
    $mp_where_parts[] = 'completed_at <= %s';
    $mp_params[] = $date_to . ' 23:59:59';
  }
  $mp_sql = "SELECT COALESCE(SUM(completions_count), 0) FROM {$tables['mission_progress']} WHERE " . implode(' AND ', $mp_where_parts);
  $missions_completed = (int) (!empty($mp_params)
    ? $wpdb->get_var($wpdb->prepare($mp_sql, $mp_params))
    : $wpdb->get_var($mp_sql));

  $tier_dist_rows = $wpdb->get_results(
    "SELECT tier_slug, COUNT(*) AS cnt FROM {$tables['accounts']} GROUP BY tier_slug",
    ARRAY_A
  );
  $tier_distribution = array();
  foreach ((array) $tier_dist_rows as $r) {
    if (!is_array($r)) continue;
    $slug = (string) ($r['tier_slug'] ?? 'bronze');
    if ($slug === 'member' || $slug === '') $slug = 'bronze';
    $tier_distribution[$slug] = ($tier_distribution[$slug] ?? 0) + (int) ($r['cnt'] ?? 0);
  }

  $campaign_rows = $wpdb->get_results(
    "SELECT id, name, usage_count, usage_limit, is_active FROM {$tables['campaigns']} ORDER BY usage_count DESC, id DESC LIMIT 10",
    ARRAY_A
  );

  return array(
    'totalMembers'          => (int) ($acct_stats['total_members'] ?? 0),
    'activeMembers'         => (int) ($acct_stats['active_members'] ?? 0),
    'totalBalance'          => (int) ($acct_stats['total_balance'] ?? 0),
    'totalEarned'           => (int) ($acct_stats['total_earned'] ?? 0),
    'totalSpent'            => (int) ($acct_stats['total_spent'] ?? 0),
    'periodEarned'          => (int) ($tx_stats['period_earned'] ?? 0),
    'periodSpent'           => (int) ($tx_stats['period_spent'] ?? 0),
    'totalRevoked'          => max(0, (int) ($tx_stats['revoked_pts'] ?? 0)),
    'totalExpired'          => max(0, (int) ($tx_stats['expired_pts'] ?? 0)),
    'totalDiscountToman'    => max(0, (int) ($tx_stats['discount_total'] ?? 0)),
    'totalQualifyingSpent'  => (int) ($acct_stats['total_qualifying_spent'] ?? 0),
    'totalQualifyingOrders' => (int) ($acct_stats['total_qualifying_orders'] ?? 0),
    'rewardsRedeemedCount'  => $rewards_redeemed,
    'missionsCompletedCount'=> $missions_completed,
    'campaignPointsIssued'  => (int) ($tx_stats['campaign_points'] ?? 0),
    'campaignParticipants'  => (int) ($tx_stats['campaign_participants'] ?? 0),
    'tierDistribution'      => $tier_distribution,
    'topCampaigns'          => is_array($campaign_rows) ? $campaign_rows : array(),
  );
}

function zabilo_loyalty_search_members($query = '', $limit = 40) {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $safe_limit = max(1, min(100, (int) $limit));
  $clean_q = trim(sanitize_text_field((string) $query));

  if ($clean_q !== '') {
    $like = '%' . $wpdb->esc_like($clean_q) . '%';
    $user_ids = $wpdb->get_col($wpdb->prepare(
      "SELECT DISTINCT u.ID FROM {$wpdb->users} u
       LEFT JOIN {$wpdb->usermeta} m ON (m.user_id = u.ID AND m.meta_key IN ('billing_phone','first_name','last_name'))
       WHERE u.user_login LIKE %s OR u.display_name LIKE %s OR u.user_email LIKE %s OR m.meta_value LIKE %s
       ORDER BY u.ID DESC LIMIT %d",
      $like, $like, $like, $like, $safe_limit
    ));
    if (empty($user_ids)) {
      return array();
    }
    $results = array();
    foreach ($user_ids as $uid_raw) {
      $uid = absint($uid_raw);
      if ($uid <= 0) continue;
      $user = get_userdata($uid);
      if (!($user instanceof WP_User)) continue;
      $acct = zabilo_loyalty_get_account($uid);
      $phone = (string) get_user_meta($uid, 'billing_phone', true);
      $results[] = array_merge($acct, array(
        'displayName' => (string) ($user->display_name ?: $user->user_login),
        'phone'       => $phone,
        'email'       => (string) $user->user_email,
      ));
    }
    return $results;
  }

  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT user_id, points_balance, lifetime_earned, lifetime_spent, qualifying_spent, qualifying_orders, tier_slug, tier_expires_at, updated_at
     FROM {$tables['accounts']} ORDER BY updated_at DESC LIMIT %d",
    $safe_limit
  ), ARRAY_A);

  $results = array();
  foreach ((array) $rows as $row) {
    if (!is_array($row)) continue;
    $uid = absint($row['user_id'] ?? 0);
    if ($uid <= 0) continue;
    $user = get_userdata($uid);
    $phone = (string) get_user_meta($uid, 'billing_phone', true);
    $slug = (string) ($row['tier_slug'] ?? 'bronze');
    if ($slug === 'member' || $slug === '') $slug = 'bronze';
    $results[] = array(
      'userId'           => $uid,
      'displayName'      => ($user instanceof WP_User) ? (string) ($user->display_name ?: $user->user_login) : ('کاربر #' . $uid),
      'phone'            => $phone,
      'email'            => ($user instanceof WP_User) ? (string) $user->user_email : '',
      'pointsBalance'    => max(0, (int) ($row['points_balance'] ?? 0)),
      'lifetimeEarned'   => max(0, (int) ($row['lifetime_earned'] ?? 0)),
      'lifetimeSpent'    => max(0, (int) ($row['lifetime_spent'] ?? 0)),
      'qualifyingSpent'  => max(0, (int) ($row['qualifying_spent'] ?? 0)),
      'qualifyingOrders' => max(0, (int) ($row['qualifying_orders'] ?? 0)),
      'tierSlug'         => $slug,
      'tierExpiresAt'    => !empty($row['tier_expires_at']) ? (string) $row['tier_expires_at'] : null,
    );
  }
  return $results;
}

function zabilo_loyalty_get_recent_transactions($limit = 80, $type_filter = '', $date_from = '', $date_to = '') {
  global $wpdb;
  zabilo_ensure_loyalty_tables();
  $tables = zabilo_loyalty_tables();
  $safe_limit = max(1, min(300, (int) $limit));
  $clean_type = sanitize_key((string) $type_filter);
  $allowed = array('earn', 'redeem', 'revoke', 'restore', 'expire', 'adjust', 'mission', 'campaign', 'reward', 'tier_bonus');

  $where = array('1=1');
  $params = array();
  if ($clean_type !== '' && in_array($clean_type, $allowed, true)) {
    $where[] = 'type = %s';
    $params[] = $clean_type;
  }
  if (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $date_from)) {
    $where[] = 'created_at >= %s';
    $params[] = $date_from . ' 00:00:00';
  }
  if (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $date_to)) {
    $where[] = 'created_at <= %s';
    $params[] = $date_to . ' 23:59:59';
  }
  $params[] = $safe_limit;
  $cols = 'tx_uid, user_id, type, points, balance_after, discount_toman, reason, source, order_id, refund_id, reference_type, reference_id, expires_at, created_at';
  $sql = "SELECT {$cols} FROM {$tables['txs']} WHERE " . implode(' AND ', $where) . ' ORDER BY id DESC LIMIT %d';
  $rows = $wpdb->get_results($wpdb->prepare($sql, $params), ARRAY_A);

  $out = array();
  foreach ((array) $rows as $row) {
    if (!is_array($row)) continue;
    $formatted = zabilo_loyalty_format_tx_row($row);
    $uid = $formatted['userId'];
    $u = $uid > 0 ? get_userdata($uid) : null;
    $formatted['customerName'] = ($u instanceof WP_User) ? (string) ($u->display_name ?: $u->user_login) : ('کاربر #' . $uid);
    $formatted['phone'] = $uid > 0 ? (string) get_user_meta($uid, 'billing_phone', true) : '';
    $out[] = $formatted;
  }
  return $out;
}
