<?php
/**
 * Zabilo Phase 3 — Smart CRM & Marketing Automation REST API Routes (zabilo/v1/crm/*)
 * Customer routes enforce customer token authentication and strict caller ownership.
 * Admin routes enforce manage_options capability.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_crm_require_customer_auth($req) {
  if (function_exists('zabilo_rest_require_customer_token')) {
    $res = zabilo_rest_require_customer_token($req);
    if (is_wp_error($res)) {
      return $res;
    }
    if (is_array($res) && !empty($res['user_id'])) {
      return absint($res['user_id']);
    }
    if (is_numeric($res) && (int) $res > 0) {
      return absint($res);
    }
  }
  $uid = get_current_user_id();
  if ($uid > 0) {
    return absint($uid);
  }
  return new WP_Error('unauthorized', 'احراز هویت الزامی است.', array('status' => 401));
}

function zabilo_crm_get_dashboard_metrics($days = 30, $include_test = false) {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $safe_days = max(7, min(365, (int) $days));
  $test_clause = $include_test ? '' : 'WHERE is_test = 0';
  $test_and = $include_test ? '' : 'AND is_test = 0';
  $since = gmdate('Y-m-d H:i:s', time() - ($safe_days * DAY_IN_SECONDS));

  $row = $wpdb->get_row(
    "SELECT
       COUNT(*) AS total_customers,
       SUM(CASE WHEN activity_status = 'active' THEN 1 ELSE 0 END) AS active_customers,
       SUM(CASE WHEN activity_status = 'new' OR (successful_orders = 1 AND days_since_last_order <= {$safe_days}) THEN 1 ELSE 0 END) AS new_customers,
       SUM(CASE WHEN activity_status = 'inactive' THEN 1 ELSE 0 END) AS inactive_customers,
       SUM(CASE WHEN activity_status = 'churn_risk' OR churn_risk_level IN ('high','critical') THEN 1 ELSE 0 END) AS churn_risk_customers,
       SUM(CASE WHEN successful_orders >= 2 THEN 1 ELSE 0 END) AS repeat_customers,
       SUM(CASE WHEN successful_orders >= 1 THEN 1 ELSE 0 END) AS buying_customers,
       COALESCE(AVG(NULLIF(avg_order_value, 0)), 0) AS avg_aov,
       COALESCE(AVG(NULLIF(total_spent, 0)), 0) AS avg_ltv
     FROM {$tables['profiles']} {$test_clause}",
    ARRAY_A
  );

  $wb = $wpdb->get_row($wpdb->prepare(
    "SELECT
       COALESCE(SUM(sent_count), 0) AS total_sent,
       COALESCE(SUM(converted_count), 0) AS total_converted,
       COALESCE(SUM(revenue_toman), 0) AS total_revenue
     FROM {$tables['winback_campaigns']}
     WHERE created_at >= %s {$test_and}",
    $since
  ), ARRAY_A);

  $auto_exec = (int) $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM {$tables['automation_logs']}
     WHERE status = 'executed' AND created_at >= %s {$test_and}",
    $since
  ));

  $buying = max(0, (int) ($row['buying_customers'] ?? 0));
  $repeat = max(0, (int) ($row['repeat_customers'] ?? 0));
  $wb_sent = max(0, (int) ($wb['total_sent'] ?? 0));
  $wb_conv = max(0, (int) ($wb['total_converted'] ?? 0));

  return array(
    'windowDays'         => $safe_days,
    'includeTest'        => (bool) $include_test,
    'totalCustomers'     => (int) ($row['total_customers'] ?? 0),
    'activeCustomers'    => (int) ($row['active_customers'] ?? 0),
    'newCustomers'       => (int) ($row['new_customers'] ?? 0),
    'inactiveCustomers'  => (int) ($row['inactive_customers'] ?? 0),
    'churnRiskCustomers' => (int) ($row['churn_risk_customers'] ?? 0),
    'retentionRate'      => $buying > 0 ? round(($repeat / $buying) * 100, 1) : 0.0,
    'avgOrderValue'      => (int) round((float) ($row['avg_aov'] ?? 0)),
    'avgCustomerLtv'     => (int) round((float) ($row['avg_ltv'] ?? 0)),
    'winbackSent'        => $wb_sent,
    'winbackConverted'   => $wb_conv,
    'winbackRevenue'     => (int) ($wb['total_revenue'] ?? 0),
    'winbackConvRate'    => $wb_sent > 0 ? round(($wb_conv / $wb_sent) * 100, 1) : 0.0,
    'automationsExecuted'=> $auto_exec,
  );
}

add_action('rest_api_init', function () {
  // Public or authenticated recommendations (personalizes strictly if valid token provided)
  register_rest_route('zabilo/v1', '/crm/recommendations', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $uid = 0;
      if (function_exists('zabilo_rest_require_customer_token')) {
        $auth = zabilo_rest_require_customer_token($req);
        if (!is_wp_error($auth)) {
          $uid = is_array($auth) ? absint($auth['user_id'] ?? 0) : absint($auth);
        }
      }
      if ($uid <= 0) {
        $uid = absint(get_current_user_id());
      }
      $placement = sanitize_key((string) ($req->get_param('placement') ?: 'home'));
      $product_id = absint($req->get_param('product_id') ?: 0);
      $limit = max(1, min(16, absint($req->get_param('limit') ?: 8)));
      return rest_ensure_response(zabilo_crm_get_recommendations($uid, $placement, $product_id, $limit));
    },
  ));

  register_rest_route('zabilo/v1', '/crm/notifications', array(
    'methods'             => 'GET',
    'permission_callback' => function ($req) {
      $auth = zabilo_crm_require_customer_auth($req);
      return is_wp_error($auth) ? $auth : true;
    },
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_crm_require_customer_auth($req);
      if (is_wp_error($uid)) return $uid;
      $settings = zabilo_get_crm_settings();
      if (empty($settings['enabled']) || empty($settings['notifications_enabled'])) {
        return rest_ensure_response(array('ok' => true, 'enabled' => false, 'items' => array(), 'marketingOptIn' => zabilo_crm_get_marketing_opt_in($uid)));
      }
      $limit = max(1, min(80, absint($req->get_param('limit') ?: 40)));
      return rest_ensure_response(array(
        'ok'             => true,
        'enabled'        => true,
        'marketingOptIn' => zabilo_crm_get_marketing_opt_in($uid),
        'items'          => zabilo_crm_get_user_notifications($uid, $limit),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/crm/notifications/(?P<id>\d+)/read', array(
    'methods'             => 'POST',
    'permission_callback' => function ($req) {
      $auth = zabilo_crm_require_customer_auth($req);
      return is_wp_error($auth) ? $auth : true;
    },
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_crm_require_customer_auth($req);
      if (is_wp_error($uid)) return $uid;
      $nid = absint($req->get_param('id'));
      if ($nid <= 0) {
        return new WP_Error('invalid_id', 'شناسه اعلان نامعتبر است.', array('status' => 400));
      }
      $ok = zabilo_crm_mark_notification_read($uid, $nid);
      return rest_ensure_response(array('ok' => (bool) $ok, 'id' => $nid));
    },
  ));

  register_rest_route('zabilo/v1', '/crm/notification-preferences', array(
    'methods'             => 'GET',
    'permission_callback' => function ($req) {
      $auth = zabilo_crm_require_customer_auth($req);
      return is_wp_error($auth) ? $auth : true;
    },
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_crm_require_customer_auth($req);
      if (is_wp_error($uid)) return $uid;
      return rest_ensure_response(array(
        'ok'                 => true,
        'marketingOptIn'     => zabilo_crm_get_marketing_opt_in($uid),
        'essentialLockedOn'  => true,
        'essentialTypes'     => zabilo_crm_essential_notif_types(),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/crm/notification-preferences', array(
    'methods'             => 'POST',
    'permission_callback' => function ($req) {
      $auth = zabilo_crm_require_customer_auth($req);
      return is_wp_error($auth) ? $auth : true;
    },
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_crm_require_customer_auth($req);
      if (is_wp_error($uid)) return $uid;
      $params = $req->get_json_params();
      if (!is_array($params)) $params = $req->get_params();
      $opt_in = !empty($params['marketingOptIn']);
      zabilo_crm_set_marketing_opt_in($uid, $opt_in);
      return rest_ensure_response(array(
        'ok'                => true,
        'marketingOptIn'    => $opt_in,
        'essentialLockedOn' => true,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/crm/my-offers', array(
    'methods'             => 'GET',
    'permission_callback' => function ($req) {
      $auth = zabilo_crm_require_customer_auth($req);
      return is_wp_error($auth) ? $auth : true;
    },
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_crm_require_customer_auth($req);
      if (is_wp_error($uid)) return $uid;
      $settings = zabilo_get_crm_settings();
      if (empty($settings['enabled']) || empty($settings['winback_enabled'])) {
        return rest_ensure_response(array('ok' => true, 'enabled' => false, 'offers' => array()));
      }
      return rest_ensure_response(array(
        'ok'      => true,
        'enabled' => true,
        'offers'  => zabilo_crm_get_user_active_offers($uid),
      ));
    },
  ));

  // Admin-only routes (manage_options)
  register_rest_route('zabilo/v1', '/crm/admin/dashboard', array(
    'methods'             => 'GET',
    'permission_callback' => function () {
      return current_user_can('manage_options');
    },
    'callback'            => function (WP_REST_Request $req) {
      $days = absint($req->get_param('days') ?: 30);
      $include_test = $req->get_param('include_test') === '1';
      return rest_ensure_response(array(
        'ok'      => true,
        'metrics' => zabilo_crm_get_dashboard_metrics($days, $include_test),
        'rfm'     => zabilo_crm_get_rfm_distribution(),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/crm/admin/sync', array(
    'methods'             => 'POST',
    'permission_callback' => function () {
      return current_user_can('manage_options');
    },
    'callback'            => function (WP_REST_Request $req) {
      $limit = max(10, min(500, absint($req->get_param('limit') ?: 100)));
      $count = zabilo_crm_sync_batch_profiles($limit);
      return rest_ensure_response(array('ok' => true, 'syncedProfiles' => $count));
    },
  ));

  register_rest_route('zabilo/v1', '/crm/admin/privacy/(?P<user_id>\d+)', array(
    'methods'             => 'DELETE',
    'permission_callback' => function () {
      return current_user_can('manage_options');
    },
    'callback'            => function (WP_REST_Request $req) {
      $uid = absint($req->get_param('user_id'));
      $res = zabilo_crm_anonymize_user_data($uid);
      if (is_wp_error($res)) return $res;
      return rest_ensure_response($res);
    },
  ));
});
