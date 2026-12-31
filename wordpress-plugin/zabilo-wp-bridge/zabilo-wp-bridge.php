<?php
/**
 * Plugin Name: Zabilo App & FarazSMS Bridge
 * Plugin URI: https://zebilo.ir
 * Description: مدیریت بنرها، زمان تحویل هوشمند، کنترل نسخه و آپدیت درون‌برنامه‌ای، کیف پول و دعوت از دوستان، تیکت پشتیبانی، سوالات متداول و ارسال پیامک تایید برای اپلیکیشن موبایل زبیلو.
 * Version: 2.2.9
 * Author: Zabilo
 * Text Domain: zabilo-wp-bridge
 */

if (!defined('ABSPATH')) {
  exit;
}

define('ZABILO_BRIDGE_OPTION', 'zabilo_bridge_settings_v1');
define('ZABILO_REQUESTS_OPTION', 'zabilo_product_requests_v1');
define('ZABILO_SECRET_OPTION', 'zabilo_bridge_secret_v1');
define('ZABILO_FAQS_OPTION', 'zabilo_faqs_v1');
define('ZABILO_TICKETS_OPTION', 'zabilo_support_tickets_v1');
define('ZABILO_REFERRALS_OPTION', 'zabilo_referrals_v1');
define('ZABILO_WALLET_SETTINGS_OPTION', 'zabilo_wallet_referral_settings_v1');
define('ZABILO_WALLET_DB_VERSION', '1');
define('ZABILO_WALLET_DB_VERSION_OPTION', 'zabilo_wallet_db_version');
define('ZABILO_RESTOCK_DEMAND_OPTION', 'zabilo_restock_demand_stats');
define('ZABILO_ABANDONED_CARTS_OPTION', 'zabilo_abandoned_carts');
define('ZABILO_ABANDONED_CART_NOTICES_OPTION', 'zabilo_abandoned_cart_notices');
define('ZABILO_AI_SETTINGS_OPTION', 'zabilo_ai_assistant_settings_v1');
define('ZABILO_LOYALTY_SETTINGS_OPTION', 'zabilo_loyalty_settings_v1');
define('ZABILO_LOYALTY_DB_VERSION', '2');
define('ZABILO_LOYALTY_DB_VERSION_OPTION', 'zabilo_loyalty_db_version');
define('ZABILO_LOYALTY_PHASE3_SETTINGS_OPTION', 'zabilo_loyalty_phase3_settings_v1');
define('ZABILO_LOYALTY_PHASE3_DB_VERSION', '2');
define('ZABILO_LOYALTY_PHASE3_DB_VERSION_OPTION', 'zabilo_loyalty_phase3_db_version');
define('ZABILO_CRM_SETTINGS_OPTION', 'zabilo_crm_settings_v1');
define('ZABILO_CRM_DB_VERSION', '1');
define('ZABILO_CRM_DB_VERSION_OPTION', 'zabilo_crm_db_version');

// Load modular domain files from includes/
require_once __DIR__ . '/includes/core-catalog.php';
require_once __DIR__ . '/includes/auth-customers.php';
require_once __DIR__ . '/includes/wallet-referrals.php';
if (file_exists(__DIR__ . '/includes/courier.php')) {
  require_once __DIR__ . '/includes/courier.php';
}
require_once __DIR__ . '/includes/orders-cron.php';
require_once __DIR__ . '/includes/payments.php';
require_once __DIR__ . '/includes/ai-assistant.php';
require_once __DIR__ . '/includes/loyalty.php';
require_once __DIR__ . '/includes/crm.php';
require_once __DIR__ . '/includes/ota-updates.php';
require_once __DIR__ . '/includes/rest-api.php';

// Load WordPress Admin UI & AJAX handlers only in admin/AJAX requests
if (is_admin()) {
  require_once __DIR__ . '/includes/admin-pages.php';
}

add_filter('cron_schedules', function ($schedules) {
  if (!is_array($schedules)) {
    $schedules = array();
  }
  if (!isset($schedules['zabilo_five_minutes'])) {
    $schedules['zabilo_five_minutes'] = array(
      'interval' => 300,
      'display'  => 'هر ۵ دقیقه (زبیلو)',
    );
  }
  return $schedules;
});

function zabilo_schedule_pending_cleanup_cron() {
  if (function_exists('wp_next_scheduled') && function_exists('wp_schedule_event') && !wp_next_scheduled('zabilo_cron_expire_pending_orders')) {
    wp_schedule_event(time() + 60, 'zabilo_five_minutes', 'zabilo_cron_expire_pending_orders');
  }
  if (function_exists('wp_next_scheduled') && function_exists('wp_schedule_event') && !wp_next_scheduled('zabilo_cron_abandoned_carts')) {
    wp_schedule_event(time() + 180, 'zabilo_five_minutes', 'zabilo_cron_abandoned_carts');
  }
  if (function_exists('wp_next_scheduled') && function_exists('wp_schedule_event') && !wp_next_scheduled('zabilo_cron_loyalty_expiry')) {
    wp_schedule_event(time() + 300, 'daily', 'zabilo_cron_loyalty_expiry');
  }
  if (function_exists('wp_next_scheduled') && function_exists('wp_schedule_event') && !wp_next_scheduled('zabilo_cron_loyalty_tiers')) {
    wp_schedule_event(time() + 600, 'daily', 'zabilo_cron_loyalty_tiers');
  }
  if (function_exists('wp_next_scheduled') && function_exists('wp_schedule_event') && !wp_next_scheduled('zabilo_cron_loyalty_phase3')) {
    wp_schedule_event(time() + 720, 'daily', 'zabilo_cron_loyalty_phase3');
  }
  if (function_exists('wp_next_scheduled') && function_exists('wp_schedule_event') && !wp_next_scheduled('zabilo_cron_crm_sync')) {
    wp_schedule_event(time() + 420, 'hourly', 'zabilo_cron_crm_sync');
  }
  if (function_exists('wp_next_scheduled') && function_exists('wp_schedule_event') && !wp_next_scheduled('zabilo_cron_crm_automations')) {
    wp_schedule_event(time() + 240, 'zabilo_five_minutes', 'zabilo_cron_crm_automations');
  }
}

function zabilo_activate_bridge_plugin() {
  zabilo_ensure_wallet_tables(true);
  if (function_exists('zabilo_ensure_loyalty_tables')) {
    zabilo_ensure_loyalty_tables(true);
  }
  if (function_exists('zabilo_ensure_loyalty_phase3_tables')) {
    zabilo_ensure_loyalty_phase3_tables(true);
  }
  if (function_exists('zabilo_ensure_crm_tables')) {
    zabilo_ensure_crm_tables(true);
  }
  if (function_exists('zabilo_register_courier_role')) {
    zabilo_register_courier_role();
  }
  if (function_exists('zabilo_ensure_courier_table')) {
    zabilo_ensure_courier_table(true);
  }
  zabilo_schedule_pending_cleanup_cron();
}

function zabilo_deactivate_bridge_plugin() {
  if (function_exists('wp_clear_scheduled_hook')) {
    wp_clear_scheduled_hook('zabilo_cron_expire_pending_orders');
    wp_clear_scheduled_hook('zabilo_cron_abandoned_carts');
    wp_clear_scheduled_hook('zabilo_cron_loyalty_expiry');
    wp_clear_scheduled_hook('zabilo_cron_loyalty_tiers');
    wp_clear_scheduled_hook('zabilo_cron_loyalty_phase3');
    wp_clear_scheduled_hook('zabilo_cron_crm_sync');
    wp_clear_scheduled_hook('zabilo_cron_crm_automations');
  }
}

register_activation_hook(__FILE__, 'zabilo_activate_bridge_plugin');
register_deactivation_hook(__FILE__, 'zabilo_deactivate_bridge_plugin');
add_action('init', 'zabilo_schedule_pending_cleanup_cron', 20);
add_action('plugins_loaded', 'zabilo_ensure_wallet_tables', 5);
if (function_exists('zabilo_ensure_loyalty_tables')) {
  add_action('plugins_loaded', 'zabilo_ensure_loyalty_tables', 7);
}
if (function_exists('zabilo_ensure_loyalty_phase3_tables')) {
  add_action('plugins_loaded', 'zabilo_ensure_loyalty_phase3_tables', 7);
}
if (function_exists('zabilo_ensure_crm_tables')) {
  add_action('plugins_loaded', 'zabilo_ensure_crm_tables', 8);
}
if (function_exists('zabilo_ensure_courier_table')) {
  add_action('plugins_loaded', 'zabilo_ensure_courier_table', 6);
}
