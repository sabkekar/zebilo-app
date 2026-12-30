<?php
/**
 * Zabilo Loyalty Club — Phase 3 Schema, Settings & Table Helpers
 * Extends existing zabilo-wp-bridge plugin without parallel point balance storage.
 * ALL point mutations MUST pass through zabilo_loyalty_credit_points / zabilo_loyalty_debit_points.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_p3_tables() {
  global $wpdb;
  return array(
    'wheels'              => $wpdb->prefix . 'zabilo_loyalty_wheels',
    'wheel_prizes'        => $wpdb->prefix . 'zabilo_loyalty_wheel_prizes',
    'wheel_tickets'       => $wpdb->prefix . 'zabilo_loyalty_wheel_tickets',
    'wheel_spins'         => $wpdb->prefix . 'zabilo_loyalty_wheel_spins',
    'birthdays'           => $wpdb->prefix . 'zabilo_loyalty_birthdays',
    'birthday_grants'     => $wpdb->prefix . 'zabilo_loyalty_birthday_grants',
    'occasions'           => $wpdb->prefix . 'zabilo_loyalty_occasions',
    'occasion_grants'     => $wpdb->prefix . 'zabilo_loyalty_occasion_grants',
    'chain_missions'      => $wpdb->prefix . 'zabilo_loyalty_chain_missions',
    'chain_steps'         => $wpdb->prefix . 'zabilo_loyalty_chain_steps',
    'chain_progress'      => $wpdb->prefix . 'zabilo_loyalty_chain_progress',
    'challenges'          => $wpdb->prefix . 'zabilo_loyalty_challenges',
    'challenge_members'   => $wpdb->prefix . 'zabilo_loyalty_challenge_members',
    'referral_events'     => $wpdb->prefix . 'zabilo_loyalty_referral_events',
    'personalized_grants' => $wpdb->prefix . 'zabilo_loyalty_personalized_grants',
    'vip_benefits'        => $wpdb->prefix . 'zabilo_loyalty_vip_benefits',
    'achievements'        => $wpdb->prefix . 'zabilo_loyalty_achievements',
    'user_achievements'   => $wpdb->prefix . 'zabilo_loyalty_user_achievements',
    'badges'              => $wpdb->prefix . 'zabilo_loyalty_badges',
    'user_badges'         => $wpdb->prefix . 'zabilo_loyalty_user_badges',
  );
}

function zabilo_loyalty_p3_default_settings() {
  return array(
    // All Phase 3 features default disabled until admin enables & configures them
    'wheel_enabled'              => false,
    'birthday_enabled'           => false,
    'occasions_enabled'          => false,
    'chain_missions_enabled'     => false,
    'challenges_enabled'         => false,
    'adv_referral_enabled'       => false,
    'personalized_enabled'       => false,
    'vip_enabled'                => false,
    'achievements_enabled'       => false,
    'badges_enabled'             => false,
    'calendar_enabled'           => false,
    // Birthday defaults
    'birthday_bonus_points'      => 100,
    'birthday_reward_type'       => 'points', // points|coupon_percent|coupon_fixed|free_shipping|free_spin|tier_special
    'birthday_coupon_value'      => 10,
    'birthday_expiry_days'       => 14,
    'birthday_min_tier_rank'     => 1,
    'birthday_allow_change_days' => 180,
    'birthday_max_changes'       => 1,
    'birthday_tier_map'          => array(
      'bronze'   => 100,
      'silver'   => 150,
      'gold'     => 250,
      'platinum' => 500,
    ),
    // Advanced referral defaults
    'ref_trigger_stage'          => 'completed', // registered|first_paid|min_amount|completed
    'ref_referrer_points'        => 150,
    'ref_referee_points'         => 75,
    'ref_min_order_amount'       => 200000,
    'ref_max_successful_per_user'=> 20,
    'ref_min_tier_rank'          => 1,
    'ref_starts_at'              => '',
    'ref_ends_at'                => '',
  );
}

function zabilo_loyalty_p3_sanitize_settings($raw) {
  $d = zabilo_loyalty_p3_default_settings();
  $s = is_array($raw) ? $raw : array();

  $tier_map = $d['birthday_tier_map'];
  if (!empty($s['birthday_tier_map']) && is_array($s['birthday_tier_map'])) {
    foreach (array('bronze', 'silver', 'gold', 'platinum') as $slug) {
      if (isset($s['birthday_tier_map'][$slug])) {
        $tier_map[$slug] = max(0, min(100000, (int) $s['birthday_tier_map'][$slug]));
      }
    }
  }

  return array(
    'wheel_enabled'              => !empty($s['wheel_enabled']),
    'birthday_enabled'           => !empty($s['birthday_enabled']),
    'occasions_enabled'          => !empty($s['occasions_enabled']),
    'chain_missions_enabled'     => !empty($s['chain_missions_enabled']),
    'challenges_enabled'         => !empty($s['challenges_enabled']),
    'adv_referral_enabled'       => !empty($s['adv_referral_enabled']),
    'personalized_enabled'       => !empty($s['personalized_enabled']),
    'vip_enabled'                => !empty($s['vip_enabled']),
    'achievements_enabled'       => !empty($s['achievements_enabled']),
    'badges_enabled'             => !empty($s['badges_enabled']),
    'calendar_enabled'           => !empty($s['calendar_enabled']),
    'birthday_bonus_points'      => max(0, min(100000, (int) ($s['birthday_bonus_points'] ?? $d['birthday_bonus_points']))),
    'birthday_reward_type'       => in_array(($s['birthday_reward_type'] ?? ''), array('points', 'coupon_percent', 'coupon_fixed', 'free_shipping', 'free_spin', 'tier_special'), true) ? (string) $s['birthday_reward_type'] : 'points',
    'birthday_coupon_value'      => max(0, min(5000000, (int) ($s['birthday_coupon_value'] ?? $d['birthday_coupon_value']))),
    'birthday_expiry_days'       => max(1, min(180, (int) ($s['birthday_expiry_days'] ?? $d['birthday_expiry_days']))),
    'birthday_min_tier_rank'     => max(1, min(10, (int) ($s['birthday_min_tier_rank'] ?? $d['birthday_min_tier_rank']))),
    'birthday_allow_change_days' => max(30, min(3650, (int) ($s['birthday_allow_change_days'] ?? $d['birthday_allow_change_days']))),
    'birthday_max_changes'       => max(0, min(5, (int) ($s['birthday_max_changes'] ?? $d['birthday_max_changes']))),
    'birthday_tier_map'          => $tier_map,
    'ref_trigger_stage'          => in_array(($s['ref_trigger_stage'] ?? ''), array('registered', 'first_paid', 'min_amount', 'completed'), true) ? (string) $s['ref_trigger_stage'] : 'completed',
    'ref_referrer_points'        => max(0, min(100000, (int) ($s['ref_referrer_points'] ?? $d['ref_referrer_points']))),
    'ref_referee_points'         => max(0, min(100000, (int) ($s['ref_referee_points'] ?? $d['ref_referee_points']))),
    'ref_min_order_amount'       => max(0, min(100000000, (int) ($s['ref_min_order_amount'] ?? $d['ref_min_order_amount']))),
    'ref_max_successful_per_user'=> max(1, min(1000, (int) ($s['ref_max_successful_per_user'] ?? $d['ref_max_successful_per_user']))),
    'ref_min_tier_rank'          => max(1, min(10, (int) ($s['ref_min_tier_rank'] ?? $d['ref_min_tier_rank']))),
    'ref_starts_at'              => sanitize_text_field((string) ($s['ref_starts_at'] ?? '')),
    'ref_ends_at'                => sanitize_text_field((string) ($s['ref_ends_at'] ?? '')),
  );
}

function zabilo_get_loyalty_p3_settings() {
  $saved = get_option(ZABILO_LOYALTY_PHASE3_SETTINGS_OPTION, array());
  if (!is_array($saved)) {
    $saved = array();
  }
  return zabilo_loyalty_p3_sanitize_settings(array_merge(zabilo_loyalty_p3_default_settings(), $saved));
}

function zabilo_build_loyalty_p3_public_config($settings = null) {
  $s = is_array($settings) ? zabilo_loyalty_p3_sanitize_settings($settings) : zabilo_get_loyalty_p3_settings();
  return array(
    'wheelEnabled'         => !empty($s['wheel_enabled']),
    'birthdayEnabled'      => !empty($s['birthday_enabled']),
    'occasionsEnabled'     => !empty($s['occasions_enabled']),
    'chainMissionsEnabled' => !empty($s['chain_missions_enabled']),
    'challengesEnabled'    => !empty($s['challenges_enabled']),
    'advReferralEnabled'   => !empty($s['adv_referral_enabled']),
    'personalizedEnabled'  => !empty($s['personalized_enabled']),
    'vipEnabled'           => !empty($s['vip_enabled']),
    'achievementsEnabled'  => !empty($s['achievements_enabled']),
    'badgesEnabled'        => !empty($s['badges_enabled']),
    'calendarEnabled'      => !empty($s['calendar_enabled']),
  );
}

function zabilo_loyalty_p3_norm_dt($raw) {
  $str = trim((string) $raw);
  if ($str === '') return null;
  $str = str_replace('T', ' ', $str);
  $ts = strtotime($str . ' UTC');
  return $ts !== false ? gmdate('Y-m-d H:i:s', $ts) : null;
}

function zabilo_loyalty_p3_issue_wc_coupon($code_prefix, $discount_type, $amount, $expiry_days = 14, $min_order = 0, $description = '') {
  if (!class_exists('WC_Coupon')) {
    return null;
  }
  $code = strtoupper($code_prefix . '-' . wp_generate_password(7, false, false));
  $coupon = new WC_Coupon();
  $coupon->set_code($code);
  if ($discount_type === 'free_shipping') {
    $coupon->set_discount_type('fixed_cart');
    $coupon->set_amount(0);
    $coupon->set_free_shipping(true);
  } else {
    $coupon->set_discount_type($discount_type === 'coupon_percent' ? 'percent' : 'fixed_cart');
    $coupon->set_amount(max(0.0, (float) $amount));
  }
  $coupon->set_usage_limit(1);
  $coupon->set_usage_limit_per_user(1);
  if ($min_order > 0) {
    $coupon->set_minimum_amount((float) $min_order);
  }
  if ($description !== '') {
    $coupon->set_description(sanitize_text_field($description));
  }
  $coupon->set_date_expires(time() + (max(1, (int) $expiry_days) * DAY_IN_SECONDS));
  $coupon->save();
  return $code;
}

function zabilo_ensure_loyalty_phase3_tables($force = false) {
  static $verified = false;
  if ($verified && !$force) {
    return;
  }
  $installed = (string) get_option(ZABILO_LOYALTY_PHASE3_DB_VERSION_OPTION, '');
  if (!$force && $installed === ZABILO_LOYALTY_PHASE3_DB_VERSION) {
    $verified = true;
    return;
  }

  global $wpdb;
  $t = zabilo_loyalty_p3_tables();
  $charset = $wpdb->get_charset_collate();

  if (!function_exists('dbDelta')) {
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
  }

  $sqls = array(
    "CREATE TABLE {$t['wheels']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      slug VARCHAR(64) NOT NULL,
      title VARCHAR(120) NOT NULL,
      description TEXT NULL,
      bg_image_url VARCHAR(255) NOT NULL DEFAULT '',
      segments_count TINYINT(3) UNSIGNED NOT NULL DEFAULT 6,
      spin_cost_points INT(10) UNSIGNED NOT NULL DEFAULT 0,
      min_tier_rank INT(10) UNSIGNED NOT NULL DEFAULT 1,
      min_points_required INT(10) UNSIGNED NOT NULL DEFAULT 0,
      per_user_limit INT(10) UNSIGNED NOT NULL DEFAULT 0,
      ticket_sources_json TEXT NULL,
      min_order_for_ticket BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      is_vip_only TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      starts_at DATETIME NULL,
      ends_at DATETIME NULL,
      is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_wheel_slug (slug),
      KEY idx_loy3_wheel_active (is_active, starts_at, ends_at)
    ) {$charset};",

    "CREATE TABLE {$t['wheel_prizes']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      wheel_id BIGINT(20) UNSIGNED NOT NULL,
      position_index TINYINT(3) UNSIGNED NOT NULL DEFAULT 0,
      label VARCHAR(80) NOT NULL,
      color_hex VARCHAR(16) NOT NULL DEFAULT '#0F7B33',
      prize_type VARCHAR(32) NOT NULL DEFAULT 'points',
      prize_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      gift_product_id BIGINT(20) UNSIGNED NULL,
      probability_weight DECIMAL(8,2) NOT NULL DEFAULT 10.00,
      stock_total INT(11) NOT NULL DEFAULT -1,
      stock_remaining INT(11) NOT NULL DEFAULT -1,
      per_user_limit INT(10) UNSIGNED NOT NULL DEFAULT 0,
      coupon_expiry_days INT(10) UNSIGNED NOT NULL DEFAULT 14,
      is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      PRIMARY KEY  (id),
      KEY idx_loy3_wp_wheel (wheel_id, position_index)
    ) {$charset};",

    "CREATE TABLE {$t['wheel_tickets']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      wheel_id BIGINT(20) UNSIGNED NOT NULL,
      user_id BIGINT(20) UNSIGNED NOT NULL,
      source VARCHAR(32) NOT NULL DEFAULT 'signup',
      reference_key VARCHAR(96) NOT NULL,
      tickets_granted INT(10) UNSIGNED NOT NULL DEFAULT 1,
      tickets_remaining INT(10) UNSIGNED NOT NULL DEFAULT 1,
      expires_at DATETIME NULL,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_wt_ref (wheel_id, user_id, reference_key),
      KEY idx_loy3_wt_user (user_id, wheel_id, tickets_remaining)
    ) {$charset};",

    "CREATE TABLE {$t['wheel_spins']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      spin_uid VARCHAR(64) NOT NULL,
      wheel_id BIGINT(20) UNSIGNED NOT NULL,
      user_id BIGINT(20) UNSIGNED NOT NULL,
      prize_id BIGINT(20) UNSIGNED NULL,
      prize_index TINYINT(3) UNSIGNED NOT NULL DEFAULT 0,
      prize_label VARCHAR(80) NOT NULL,
      prize_type VARCHAR(32) NOT NULL,
      prize_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      cost_mode VARCHAR(16) NOT NULL DEFAULT 'ticket',
      points_spent INT(10) UNSIGNED NOT NULL DEFAULT 0,
      points_awarded INT(10) UNSIGNED NOT NULL DEFAULT 0,
      coupon_code VARCHAR(64) NULL,
      discount_estimate_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      idempotency_key VARCHAR(96) NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'completed',
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_spin_uid (spin_uid),
      UNIQUE KEY idx_loy3_spin_idem (user_id, idempotency_key),
      KEY idx_loy3_spin_user (user_id, id),
      KEY idx_loy3_spin_wheel (wheel_id, created_at)
    ) {$charset};",

    "CREATE TABLE {$t['birthdays']} (
      user_id BIGINT(20) UNSIGNED NOT NULL,
      birth_year SMALLINT(4) UNSIGNED NOT NULL,
      birth_month TINYINT(2) UNSIGNED NOT NULL,
      birth_day TINYINT(2) UNSIGNED NOT NULL,
      calendar_type VARCHAR(16) NOT NULL DEFAULT 'gregorian',
      changes_count TINYINT(3) UNSIGNED NOT NULL DEFAULT 0,
      last_changed_at DATETIME NULL,
      updated_at DATETIME NOT NULL,
      PRIMARY KEY  (user_id),
      KEY idx_loy3_bday_md (birth_month, birth_day)
    ) {$charset};",

    "CREATE TABLE {$t['birthday_grants']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id BIGINT(20) UNSIGNED NOT NULL,
      grant_year SMALLINT(4) UNSIGNED NOT NULL,
      reward_type VARCHAR(32) NOT NULL,
      points_awarded INT(10) UNSIGNED NOT NULL DEFAULT 0,
      coupon_code VARCHAR(64) NULL,
      discount_estimate_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_bg_year (user_id, grant_year)
    ) {$charset};",

    "CREATE TABLE {$t['occasions']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      slug VARCHAR(64) NOT NULL,
      title VARCHAR(120) NOT NULL,
      description TEXT NULL,
      image_url VARCHAR(255) NOT NULL DEFAULT '',
      occasion_kind VARCHAR(32) NOT NULL DEFAULT 'custom',
      target_segment_slug VARCHAR(64) NOT NULL DEFAULT '',
      min_tier_rank INT(10) UNSIGNED NOT NULL DEFAULT 1,
      reward_type VARCHAR(32) NOT NULL DEFAULT 'points',
      reward_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      max_claims INT(10) UNSIGNED NOT NULL DEFAULT 0,
      claims_count INT(10) UNSIGNED NOT NULL DEFAULT 0,
      budget_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      spent_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      coupon_expiry_days INT(10) UNSIGNED NOT NULL DEFAULT 14,
      starts_at DATETIME NULL,
      ends_at DATETIME NULL,
      is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_occ_slug (slug),
      KEY idx_loy3_occ_active (is_active, starts_at, ends_at)
    ) {$charset};",

    "CREATE TABLE {$t['occasion_grants']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      occasion_id BIGINT(20) UNSIGNED NOT NULL,
      user_id BIGINT(20) UNSIGNED NOT NULL,
      grant_year SMALLINT(4) UNSIGNED NOT NULL,
      reward_type VARCHAR(32) NOT NULL,
      points_awarded INT(10) UNSIGNED NOT NULL DEFAULT 0,
      coupon_code VARCHAR(64) NULL,
      discount_estimate_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_og_unique (occasion_id, user_id, grant_year)
    ) {$charset};",

    "CREATE TABLE {$t['chain_missions']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      slug VARCHAR(64) NOT NULL,
      title VARCHAR(120) NOT NULL,
      description TEXT NULL,
      final_reward_type VARCHAR(32) NOT NULL DEFAULT 'points',
      final_reward_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      min_tier_rank INT(10) UNSIGNED NOT NULL DEFAULT 1,
      max_completions INT(10) UNSIGNED NOT NULL DEFAULT 1,
      starts_at DATETIME NULL,
      ends_at DATETIME NULL,
      is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_cm_slug (slug)
    ) {$charset};",

    "CREATE TABLE {$t['chain_steps']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      chain_id BIGINT(20) UNSIGNED NOT NULL,
      step_order TINYINT(3) UNSIGNED NOT NULL DEFAULT 1,
      title VARCHAR(120) NOT NULL,
      step_type VARCHAR(40) NOT NULL,
      target_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 1,
      step_points INT(10) UNSIGNED NOT NULL DEFAULT 0,
      condition_json TEXT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_cs_order (chain_id, step_order)
    ) {$charset};",

    "CREATE TABLE {$t['chain_progress']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      chain_id BIGINT(20) UNSIGNED NOT NULL,
      user_id BIGINT(20) UNSIGNED NOT NULL,
      current_step_order TINYINT(3) UNSIGNED NOT NULL DEFAULT 1,
      step_progress_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      completed_steps_json TEXT NULL,
      is_completed TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      reward_paid TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      completed_at DATETIME NULL,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      updated_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_cp_user (chain_id, user_id)
    ) {$charset};",

    "CREATE TABLE {$t['challenges']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      slug VARCHAR(64) NOT NULL,
      title VARCHAR(120) NOT NULL,
      description TEXT NULL,
      image_url VARCHAR(255) NOT NULL DEFAULT '',
      metric_type VARCHAR(32) NOT NULL DEFAULT 'orders_count',
      target_category_id BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      goal_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 100,
      current_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      target_segment_slug VARCHAR(64) NOT NULL DEFAULT '',
      min_tier_rank INT(10) UNSIGNED NOT NULL DEFAULT 1,
      max_participants INT(10) UNSIGNED NOT NULL DEFAULT 0,
      participants_count INT(10) UNSIGNED NOT NULL DEFAULT 0,
      reward_type VARCHAR(32) NOT NULL DEFAULT 'points',
      reward_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 50,
      starts_at DATETIME NULL,
      ends_at DATETIME NULL,
      is_completed TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_ch_slug (slug)
    ) {$charset};",

    "CREATE TABLE {$t['challenge_members']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      challenge_id BIGINT(20) UNSIGNED NOT NULL,
      user_id BIGINT(20) UNSIGNED NOT NULL,
      contribution_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      reward_claimed TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      claimed_at DATETIME NULL,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      joined_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_chm_user (challenge_id, user_id)
    ) {$charset};",

    "CREATE TABLE {$t['referral_events']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      referrer_user_id BIGINT(20) UNSIGNED NOT NULL,
      referred_user_id BIGINT(20) UNSIGNED NOT NULL,
      referred_phone_hash VARCHAR(64) NOT NULL,
      referral_code VARCHAR(32) NOT NULL,
      stage VARCHAR(24) NOT NULL DEFAULT 'registered',
      qualifying_order_id BIGINT(20) UNSIGNED NULL,
      referrer_points_paid INT(10) UNSIGNED NOT NULL DEFAULT 0,
      referee_points_paid INT(10) UNSIGNED NOT NULL DEFAULT 0,
      status VARCHAR(24) NOT NULL DEFAULT 'pending',
      fraud_note VARCHAR(255) NOT NULL DEFAULT '',
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      rewarded_at DATETIME NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_ref_user (referred_user_id),
      UNIQUE KEY idx_loy3_ref_phone (referred_phone_hash),
      KEY idx_loy3_ref_owner (referrer_user_id, status)
    ) {$charset};",

    "CREATE TABLE {$t['personalized_grants']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      target_mode VARCHAR(24) NOT NULL DEFAULT 'user',
      target_ref VARCHAR(64) NOT NULL DEFAULT '',
      user_id BIGINT(20) UNSIGNED NOT NULL,
      rule_slug VARCHAR(48) NOT NULL DEFAULT 'manual',
      reward_type VARCHAR(32) NOT NULL DEFAULT 'points',
      points_awarded INT(10) UNSIGNED NOT NULL DEFAULT 0,
      coupon_code VARCHAR(64) NULL,
      discount_estimate_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      reason VARCHAR(255) NOT NULL DEFAULT '',
      idempotency_key VARCHAR(96) NOT NULL,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_pg_idem (user_id, idempotency_key),
      KEY idx_loy3_pg_rule (rule_slug, created_at)
    ) {$charset};",

    "CREATE TABLE {$t['vip_benefits']} (
      tier_slug VARCHAR(32) NOT NULL,
      exclusive_wheel_access TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      spin_weight_boost_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
      spin_boost_transparency_note VARCHAR(255) NOT NULL DEFAULT '',
      extra_earn_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
      special_discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
      early_campaign_hours INT(10) UNSIGNED NOT NULL DEFAULT 0,
      exclusive_occasions TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      loyal_reward_note VARCHAR(255) NOT NULL DEFAULT '',
      free_monthly_wheel_spins TINYINT(3) UNSIGNED NOT NULL DEFAULT 0,
      updated_at DATETIME NOT NULL,
      PRIMARY KEY  (tier_slug)
    ) {$charset};",

    "CREATE TABLE {$t['achievements']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      slug VARCHAR(64) NOT NULL,
      title VARCHAR(140) NOT NULL,
      description TEXT NULL,
      icon_key VARCHAR(32) NOT NULL DEFAULT 'trophy',
      image_url VARCHAR(255) NOT NULL DEFAULT '',
      condition_type VARCHAR(40) NOT NULL DEFAULT 'orders_count',
      target_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 1,
      reward_type VARCHAR(32) NOT NULL DEFAULT 'points',
      reward_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
      is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_ach_slug (slug),
      KEY idx_loy3_ach_active (is_active)
    ) {$charset};",

    "CREATE TABLE {$t['user_achievements']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      achievement_id BIGINT(20) UNSIGNED NOT NULL,
      user_id BIGINT(20) UNSIGNED NOT NULL,
      points_awarded INT(10) UNSIGNED NOT NULL DEFAULT 0,
      coupon_code VARCHAR(64) NULL,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      unlocked_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_uach_unique (achievement_id, user_id),
      KEY idx_loy3_uach_user (user_id, unlocked_at)
    ) {$charset};",

    "CREATE TABLE {$t['badges']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      slug VARCHAR(64) NOT NULL,
      title VARCHAR(120) NOT NULL,
      description TEXT NULL,
      icon_key VARCHAR(32) NOT NULL DEFAULT 'award',
      color_hex VARCHAR(16) NOT NULL DEFAULT '#0F7B33',
      condition_type VARCHAR(40) NOT NULL DEFAULT 'orders_count',
      target_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 1,
      is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_badge_slug (slug),
      KEY idx_loy3_badge_active (is_active)
    ) {$charset};",

    "CREATE TABLE {$t['user_badges']} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      badge_id BIGINT(20) UNSIGNED NOT NULL,
      user_id BIGINT(20) UNSIGNED NOT NULL,
      source VARCHAR(24) NOT NULL DEFAULT 'auto',
      is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
      earned_at DATETIME NOT NULL,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_loy3_ubadge_unique (badge_id, user_id),
      KEY idx_loy3_ubadge_user (user_id, earned_at)
    ) {$charset};",
  );

  foreach ($sqls as $sql) {
    dbDelta($sql);
  }

  // Seed transparent default VIP rows once if empty
  $vip_cnt = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$t['vip_benefits']}");
  if ($vip_cnt === 0) {
    $now = current_time('mysql', true);
    $seeds = array(
      array('tier_slug' => 'bronze', 'exclusive_wheel_access' => 0, 'spin_weight_boost_percent' => 0, 'spin_boost_transparency_note' => 'ضریب استاندارد گردونه برای همه اعضا', 'extra_earn_percent' => 0, 'special_discount_percent' => 0, 'early_campaign_hours' => 0, 'exclusive_occasions' => 0, 'loyal_reward_note' => 'مزایای پایه باشگاه مشتریان', 'free_monthly_wheel_spins' => 0),
      array('tier_slug' => 'silver', 'exclusive_wheel_access' => 0, 'spin_weight_boost_percent' => 5, 'spin_boost_transparency_note' => '+۵٪ وزن بیشتر روی جوایز امتیازی گردونه (شفاف و قابل مشاهده)', 'extra_earn_percent' => 10, 'special_discount_percent' => 0, 'early_campaign_hours' => 6, 'exclusive_occasions' => 0, 'loyal_reward_note' => 'دسترسی ۶ ساعت زودتر به کمپین‌ها', 'free_monthly_wheel_spins' => 1),
      array('tier_slug' => 'gold', 'exclusive_wheel_access' => 1, 'spin_weight_boost_percent' => 10, 'spin_boost_transparency_note' => '+۱۰٪ وزن بیشتر روی جوایز امتیازی + دسترسی به گردونه VIP', 'extra_earn_percent' => 25, 'special_discount_percent' => 3, 'early_campaign_hours' => 24, 'exclusive_occasions' => 1, 'loyal_reward_note' => 'گردونه اختصاصی VIP و جوایز مناسبتی طلایی', 'free_monthly_wheel_spins' => 2),
      array('tier_slug' => 'platinum', 'exclusive_wheel_access' => 1, 'spin_weight_boost_percent' => 15, 'spin_boost_transparency_note' => '+۱۵٪ وزن بیشتر روی جوایز امتیازی + گردونه VIP پلاتینیوم', 'extra_earn_percent' => 50, 'special_discount_percent' => 5, 'early_campaign_hours' => 48, 'exclusive_occasions' => 1, 'loyal_reward_note' => 'بیشترین امتیاز خرید، اولویت کمپین و جوایز اختصاصی پلاتینیوم', 'free_monthly_wheel_spins' => 3),
    );
    foreach ($seeds as $row) {
      $wpdb->insert($t['vip_benefits'], array_merge($row, array('updated_at' => $now)));
    }
  }

  update_option(ZABILO_LOYALTY_PHASE3_DB_VERSION_OPTION, ZABILO_LOYALTY_PHASE3_DB_VERSION, true);
  $verified = true;
}
