<?php
/**
 * Zabilo Phase 3 — Smart CRM & Marketing Automation Schema & Settings
 * Completely modular and strictly isolated from wp_zabilo_wallets* and loyalty balances.
 * All features default to disabled until enabled by administrator in WP Admin.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_crm_tables() {
  global $wpdb;
  return array(
    'profiles'            => $wpdb->prefix . 'zabilo_crm_profiles',
    'segments'            => $wpdb->prefix . 'zabilo_crm_segments',
    'segment_members'     => $wpdb->prefix . 'zabilo_crm_segment_members',
    'automations'         => $wpdb->prefix . 'zabilo_crm_automations',
    'automation_logs'     => $wpdb->prefix . 'zabilo_crm_automation_logs',
    'winback_campaigns'   => $wpdb->prefix . 'zabilo_crm_winback_campaigns',
    'winback_enrollments' => $wpdb->prefix . 'zabilo_crm_winback_enrollments',
    'notifications'       => $wpdb->prefix . 'zabilo_crm_notifications',
    'notification_reads'  => $wpdb->prefix . 'zabilo_crm_notification_reads',
  );
}

function zabilo_crm_default_settings() {
  return array(
    'enabled'                  => false,
    'intelligence_enabled'     => false,
    'segments_enabled'         => false,
    'rfm_enabled'              => false,
    'churn_enabled'            => false,
    'automations_enabled'      => false,
    'recommendations_enabled'  => false,
    'winback_enabled'          => false,
    'notifications_enabled'    => false,
    // Placement toggles for Smart Product Recommendations
    'rec_home'                 => true,
    'rec_product'              => true,
    'rec_cart'                 => true,
    'rec_loyalty'              => true,
    'rec_notifications'        => true,
    // Configurable RFM thresholds (days for R, orders for F, Toman for M)
    'rfm_r_days'               => array(14, 30, 60, 120),
    'rfm_f_orders'             => array(10, 6, 3, 2),
    'rfm_m_toman'              => array(10000000, 5000000, 2000000, 500000),
    // Configurable rule-based Churn Detection thresholds
    'churn_cooling_days'       => 30,
    'churn_inactive_days'      => 60,
    'churn_critical_days'      => 120,
    'churn_interval_multiplier'=> 2.0,
    'churn_regular_min_orders' => 3,
    'churn_missed_campaigns'   => 2,
    // Safety limits
    'sync_batch_size'          => 100,
    'automation_batch_size'    => 50,
    'points_expiry_warn_days'  => 7,
  );
}

function zabilo_crm_sanitize_int_array_4($raw, $fallback, $min = 1) {
  $src = is_array($raw) ? array_values($raw) : preg_split('/[\s,،;|]+/', (string) $raw);
  $out = array();
  for ($i = 0; $i < 4; $i++) {
    $val = isset($src[$i]) && is_numeric($src[$i]) ? (int) $src[$i] : (int) $fallback[$i];
    $out[] = max($min, $val);
  }
  return $out;
}

function zabilo_crm_sanitize_settings($raw) {
  $d = zabilo_crm_default_settings();
  $s = is_array($raw) ? $raw : array();

  return array(
    'enabled'                  => !empty($s['enabled']),
    'intelligence_enabled'     => !empty($s['intelligence_enabled']),
    'segments_enabled'         => !empty($s['segments_enabled']),
    'rfm_enabled'              => !empty($s['rfm_enabled']),
    'churn_enabled'            => !empty($s['churn_enabled']),
    'automations_enabled'      => !empty($s['automations_enabled']),
    'recommendations_enabled'  => !empty($s['recommendations_enabled']),
    'winback_enabled'          => !empty($s['winback_enabled']),
    'notifications_enabled'    => !empty($s['notifications_enabled']),
    'rec_home'                 => !empty($s['rec_home']),
    'rec_product'              => !empty($s['rec_product']),
    'rec_cart'                 => !empty($s['rec_cart']),
    'rec_loyalty'              => !empty($s['rec_loyalty']),
    'rec_notifications'        => !empty($s['rec_notifications']),
    'rfm_r_days'               => zabilo_crm_sanitize_int_array_4($s['rfm_r_days'] ?? $d['rfm_r_days'], $d['rfm_r_days'], 1),
    'rfm_f_orders'             => zabilo_crm_sanitize_int_array_4($s['rfm_f_orders'] ?? $d['rfm_f_orders'], $d['rfm_f_orders'], 1),
    'rfm_m_toman'              => zabilo_crm_sanitize_int_array_4($s['rfm_m_toman'] ?? $d['rfm_m_toman'], $d['rfm_m_toman'], 1000),
    'churn_cooling_days'       => max(7, min(365, (int) ($s['churn_cooling_days'] ?? $d['churn_cooling_days']))),
    'churn_inactive_days'      => max(14, min(730, (int) ($s['churn_inactive_days'] ?? $d['churn_inactive_days']))),
    'churn_critical_days'      => max(30, min(1095, (int) ($s['churn_critical_days'] ?? $d['churn_critical_days']))),
    'churn_interval_multiplier'=> round(max(1.2, min(10.0, (float) ($s['churn_interval_multiplier'] ?? $d['churn_interval_multiplier']))), 2),
    'churn_regular_min_orders' => max(2, min(50, (int) ($s['churn_regular_min_orders'] ?? $d['churn_regular_min_orders']))),
    'churn_missed_campaigns'   => max(1, min(20, (int) ($s['churn_missed_campaigns'] ?? $d['churn_missed_campaigns']))),
    'sync_batch_size'          => max(10, min(500, (int) ($s['sync_batch_size'] ?? $d['sync_batch_size']))),
    'automation_batch_size'    => max(10, min(200, (int) ($s['automation_batch_size'] ?? $d['automation_batch_size']))),
    'points_expiry_warn_days'  => max(1, min(60, (int) ($s['points_expiry_warn_days'] ?? $d['points_expiry_warn_days']))),
  );
}

function zabilo_get_crm_settings() {
  $saved = get_option(ZABILO_CRM_SETTINGS_OPTION, array());
  if (!is_array($saved)) {
    $saved = array();
  }
  return zabilo_crm_sanitize_settings(array_merge(zabilo_crm_default_settings(), $saved));
}

function zabilo_build_crm_public_config($settings = null) {
  $s = is_array($settings) ? zabilo_crm_sanitize_settings($settings) : zabilo_get_crm_settings();
  $master = !empty($s['enabled']);
  return array(
    'enabled'                => $master,
    'recommendationsEnabled' => $master && !empty($s['recommendations_enabled']),
    'notificationsEnabled'   => $master && !empty($s['notifications_enabled']),
    'winbackEnabled'         => $master && !empty($s['winback_enabled']),
    'placements'             => array(
      'home'          => $master && !empty($s['recommendations_enabled']) && !empty($s['rec_home']),
      'product'       => $master && !empty($s['recommendations_enabled']) && !empty($s['rec_product']),
      'cart'          => $master && !empty($s['recommendations_enabled']) && !empty($s['rec_cart']),
      'loyalty'       => $master && !empty($s['recommendations_enabled']) && !empty($s['rec_loyalty']),
      'notifications' => $master && !empty($s['recommendations_enabled']) && !empty($s['rec_notifications']),
    ),
  );
}

function zabilo_crm_acquire_lock($suffix, $timeout_sec = 5) {
  global $wpdb;
  $safe = preg_replace('/[^a-zA-Z0-9_]/', '_', (string) $suffix);
  $lock_name = mb_substr('zabilo_crm_' . $safe, 0, 60);
  $acquired = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, %d)', $lock_name, max(1, (int) $timeout_sec)));
  return (string) $acquired === '1' ? $lock_name : false;
}

function zabilo_crm_release_lock($lock_name) {
  if (!$lock_name) {
    return;
  }
  global $wpdb;
  $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
}

function zabilo_ensure_crm_tables($force = false) {
  static $verified = false;
  if ($verified && !$force) {
    return;
  }
  $installed = (string) get_option(ZABILO_CRM_DB_VERSION_OPTION, '');
  if (!$force && $installed === ZABILO_CRM_DB_VERSION) {
    $verified = true;
    return;
  }

  global $wpdb;
  $tables = zabilo_crm_tables();
  $charset_collate = $wpdb->get_charset_collate();

  if (!function_exists('dbDelta')) {
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
  }

  $sql_profiles = "CREATE TABLE {$tables['profiles']} (
    user_id BIGINT(20) UNSIGNED NOT NULL,
    total_orders INT(10) UNSIGNED NOT NULL DEFAULT 0,
    successful_orders INT(10) UNSIGNED NOT NULL DEFAULT 0,
    cancelled_orders INT(10) UNSIGNED NOT NULL DEFAULT 0,
    total_spent BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    avg_order_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    first_order_at DATETIME NULL,
    last_order_at DATETIME NULL,
    days_since_last_order INT(10) UNSIGNED NOT NULL DEFAULT 0,
    avg_order_interval_days DECIMAL(8,2) NOT NULL DEFAULT 0.00,
    orders_30d INT(10) UNSIGNED NOT NULL DEFAULT 0,
    orders_90d INT(10) UNSIGNED NOT NULL DEFAULT 0,
    orders_180d INT(10) UNSIGNED NOT NULL DEFAULT 0,
    favorite_category_ids_json TEXT NULL,
    frequent_product_ids_json TEXT NULL,
    discount_usage_count INT(10) UNSIGNED NOT NULL DEFAULT 0,
    discount_total_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    loyalty_points_used BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    campaign_interactions INT(10) UNSIGNED NOT NULL DEFAULT 0,
    missed_campaigns_count INT(10) UNSIGNED NOT NULL DEFAULT 0,
    rfm_r TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    rfm_f TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    rfm_m TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    rfm_score VARCHAR(8) NOT NULL DEFAULT '111',
    rfm_segment VARCHAR(40) NOT NULL DEFAULT 'new_customers',
    activity_status VARCHAR(24) NOT NULL DEFAULT 'new',
    churn_risk_level VARCHAR(16) NOT NULL DEFAULT 'low',
    churn_risk_score TINYINT(3) UNSIGNED NOT NULL DEFAULT 0,
    churn_reason VARCHAR(255) NOT NULL DEFAULT '',
    recommended_action VARCHAR(255) NOT NULL DEFAULT '',
    tier_slug VARCHAR(32) NOT NULL DEFAULT 'bronze',
    points_balance BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    marketing_opt_in TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    synced_at DATETIME NOT NULL,
    PRIMARY KEY  (user_id),
    KEY idx_crm_rfm (rfm_segment),
    KEY idx_crm_activity (activity_status),
    KEY idx_crm_churn (churn_risk_level, churn_risk_score),
    KEY idx_crm_last_order (last_order_at),
    KEY idx_crm_test (is_test)
  ) {$charset_collate};";

  $sql_segments = "CREATE TABLE {$tables['segments']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    slug VARCHAR(64) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(255) NOT NULL DEFAULT '',
    segment_type VARCHAR(16) NOT NULL DEFAULT 'custom',
    rules_logic VARCHAR(8) NOT NULL DEFAULT 'AND',
    rules_json LONGTEXT NULL,
    member_count INT(10) UNSIGNED NOT NULL DEFAULT 0,
    is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_crm_seg_slug (slug),
    KEY idx_crm_seg_active (is_active)
  ) {$charset_collate};";

  $sql_seg_members = "CREATE TABLE {$tables['segment_members']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    segment_id BIGINT(20) UNSIGNED NOT NULL,
    user_id BIGINT(20) UNSIGNED NOT NULL,
    is_current TINYINT(1) UNSIGNED NOT NULL DEFAULT 1,
    joined_at DATETIME NOT NULL,
    left_at DATETIME NULL,
    is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY  (id),
    KEY idx_crm_sm_seg_curr (segment_id, is_current),
    KEY idx_crm_sm_user_curr (user_id, is_current),
    KEY idx_crm_sm_test (is_test)
  ) {$charset_collate};";

  $sql_automations = "CREATE TABLE {$tables['automations']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(120) NOT NULL,
    description TEXT NULL,
    trigger_event VARCHAR(40) NOT NULL,
    conditions_json LONGTEXT NULL,
    delay_minutes INT(10) UNSIGNED NOT NULL DEFAULT 0,
    action_type VARCHAR(40) NOT NULL,
    action_config_json LONGTEXT NULL,
    max_per_user INT(10) UNSIGNED NOT NULL DEFAULT 1,
    executions_count INT(10) UNSIGNED NOT NULL DEFAULT 0,
    is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    KEY idx_crm_auto_trig (trigger_event, is_active)
  ) {$charset_collate};";

  $sql_auto_logs = "CREATE TABLE {$tables['automation_logs']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    automation_id BIGINT(20) UNSIGNED NOT NULL,
    user_id BIGINT(20) UNSIGNED NOT NULL,
    event_key VARCHAR(96) NOT NULL,
    trigger_event VARCHAR(40) NOT NULL,
    action_type VARCHAR(40) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    result_note VARCHAR(255) NOT NULL DEFAULT '',
    scheduled_for DATETIME NOT NULL,
    executed_at DATETIME NULL,
    is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_crm_auto_idem (automation_id, user_id, event_key),
    KEY idx_crm_auto_due (status, scheduled_for),
    KEY idx_crm_auto_user (user_id, id),
    KEY idx_crm_auto_test (is_test)
  ) {$charset_collate};";

  $sql_winback = "CREATE TABLE {$tables['winback_campaigns']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(120) NOT NULL,
    description TEXT NULL,
    target_segment_slug VARCHAR(64) NOT NULL DEFAULT 'churn_risk',
    inactivity_days INT(10) UNSIGNED NOT NULL DEFAULT 60,
    reward_type VARCHAR(32) NOT NULL DEFAULT 'coupon_percent',
    reward_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 10,
    bonus_points INT(10) UNSIGNED NOT NULL DEFAULT 0,
    min_order_amount BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    coupon_expiry_days INT(10) UNSIGNED NOT NULL DEFAULT 14,
    max_rewards INT(10) UNSIGNED NOT NULL DEFAULT 0,
    budget_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    per_user_limit INT(10) UNSIGNED NOT NULL DEFAULT 1,
    sent_count INT(10) UNSIGNED NOT NULL DEFAULT 0,
    converted_count INT(10) UNSIGNED NOT NULL DEFAULT 0,
    revenue_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    starts_at DATETIME NULL,
    ends_at DATETIME NULL,
    is_active TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    KEY idx_crm_wb_active (is_active, starts_at, ends_at)
  ) {$charset_collate};";

  $sql_wb_enroll = "CREATE TABLE {$tables['winback_enrollments']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    campaign_id BIGINT(20) UNSIGNED NOT NULL,
    user_id BIGINT(20) UNSIGNED NOT NULL,
    coupon_code VARCHAR(64) NULL,
    points_awarded INT(10) UNSIGNED NOT NULL DEFAULT 0,
    status VARCHAR(24) NOT NULL DEFAULT 'sent',
    converted_order_id BIGINT(20) UNSIGNED NULL,
    converted_revenue BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    enrolled_at DATETIME NOT NULL,
    converted_at DATETIME NULL,
    is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_crm_wbe_unique (campaign_id, user_id),
    KEY idx_crm_wbe_user (user_id, status),
    KEY idx_crm_wbe_test (is_test)
  ) {$charset_collate};";

  $sql_notifs = "CREATE TABLE {$tables['notifications']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT(20) UNSIGNED NULL,
    notif_type VARCHAR(32) NOT NULL DEFAULT 'offer',
    title VARCHAR(160) NOT NULL,
    body TEXT NOT NULL,
    image_url VARCHAR(255) NOT NULL DEFAULT '',
    target_url VARCHAR(255) NOT NULL DEFAULT '',
    target_segment_slug VARCHAR(64) NOT NULL DEFAULT '',
    priority TINYINT(3) UNSIGNED NOT NULL DEFAULT 5,
    is_essential TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'published',
    publish_at DATETIME NULL,
    expires_at DATETIME NULL,
    is_test TINYINT(1) UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    KEY idx_crm_notif_user (user_id, status),
    KEY idx_crm_notif_seg (target_segment_slug, status),
    KEY idx_crm_notif_dates (status, publish_at, expires_at),
    KEY idx_crm_notif_test (is_test)
  ) {$charset_collate};";

  $sql_notif_reads = "CREATE TABLE {$tables['notification_reads']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    notification_id BIGINT(20) UNSIGNED NOT NULL,
    user_id BIGINT(20) UNSIGNED NOT NULL,
    read_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_crm_nr_unique (notification_id, user_id)
  ) {$charset_collate};";

  dbDelta($sql_profiles);
  dbDelta($sql_segments);
  dbDelta($sql_seg_members);
  dbDelta($sql_automations);
  dbDelta($sql_auto_logs);
  dbDelta($sql_winback);
  dbDelta($sql_wb_enroll);
  dbDelta($sql_notifs);
  dbDelta($sql_notif_reads);

  if (function_exists('zabilo_crm_seed_default_segments')) {
    zabilo_crm_seed_default_segments();
  }

  update_option(ZABILO_CRM_DB_VERSION_OPTION, ZABILO_CRM_DB_VERSION, true);
  $verified = true;
}

function zabilo_crm_normalize_dt($raw) {
  $s = trim((string) $raw);
  if ($s === '') {
    return null;
  }
  $s = str_replace('T', ' ', $s);
  $ts = strtotime($s . ' UTC');
  return $ts !== false ? gmdate('Y-m-d H:i:s', $ts) : null;
}
