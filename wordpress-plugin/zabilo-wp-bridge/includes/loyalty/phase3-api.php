<?php
/**
 * Zabilo Loyalty Club — Phase 3 REST API Routes (zabilo/v1/loyalty/phase3/*)
 * Every customer endpoint uses zabilo_rest_require_customer_token and caller ownership.
 * Client NEVER picks wheel winners, sets points, or marks missions complete.
 */

if (!defined('ABSPATH')) {
  exit;
}

add_action('rest_api_init', function () {
  register_rest_route('zabilo/v1', '/loyalty/phase3/hub', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $settings = zabilo_get_loyalty_p3_settings();
      $tier_info = function_exists('zabilo_loyalty_get_user_tier_info') ? zabilo_loyalty_get_user_tier_info($uid) : null;
      $tier_slug = (string) ($tier_info['currentTier']['slug'] ?? 'bronze');

      global $wpdb;
      $t = zabilo_loyalty_p3_tables();
      $dob = $wpdb->get_row($wpdb->prepare("SELECT birth_year, birth_month, birth_day, calendar_type, changes_count FROM {$t['birthdays']} WHERE user_id = %d LIMIT 1", $uid), ARRAY_A);

      return rest_ensure_response(array(
        'ok'            => true,
        'config'        => zabilo_build_loyalty_p3_public_config($settings),
        'pointsBalance' => zabilo_loyalty_get_balance($uid),
        'wheels'        => !empty($settings['wheel_enabled']) ? zabilo_loyalty_get_wheels_for_user($uid) : array(),
        'spinHistory'   => !empty($settings['wheel_enabled']) ? zabilo_loyalty_get_user_spin_history($uid, 20) : array(),
        'birthday'      => is_array($dob) ? $dob : null,
        'occasions'     => !empty($settings['occasions_enabled']) ? zabilo_loyalty_get_active_occasions_for_user($uid) : array(),
        'chainMissions' => !empty($settings['chain_missions_enabled']) ? zabilo_loyalty_get_user_chain_missions($uid) : array(),
        'challenges'    => !empty($settings['challenges_enabled']) ? zabilo_loyalty_get_challenges_for_user($uid) : array(),
        'referral'      => !empty($settings['adv_referral_enabled']) ? zabilo_loyalty_get_user_referral_summary($uid) : null,
        'vipBenefits'   => !empty($settings['vip_enabled']) ? zabilo_loyalty_get_vip_benefits_for_tier($tier_slug) : null,
        'allVipTiers'   => !empty($settings['vip_enabled']) ? zabilo_loyalty_get_all_vip_benefits() : array(),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/phase3/wheel/(?P<id>\d+)/spin', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $wid = absint($req->get_param('id'));
      $params = $req->get_json_params();
      if (!is_array($params)) $params = $req->get_params();
      $idem = sanitize_text_field((string) ($params['idempotencyKey'] ?? ''));
      $use_points = !empty($params['usePoints']);
      $res = zabilo_loyalty_spin_wheel($uid, $wid, $idem, $use_points);
      if (is_wp_error($res)) return $res;
      return rest_ensure_response($res);
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/phase3/birthday', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $params = $req->get_json_params();
      if (!is_array($params)) $params = $req->get_params();
      $res = zabilo_loyalty_save_user_birthday(
        $uid,
        $params['year'] ?? 0,
        $params['month'] ?? 0,
        $params['day'] ?? 0,
        (string) ($params['calendarType'] ?? 'jalali')
      );
      if (is_wp_error($res)) return $res;
      return rest_ensure_response($res);
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/phase3/occasions/(?P<id>\d+)/claim', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $res = zabilo_loyalty_claim_occasion_reward($uid, absint($req->get_param('id')));
      if (is_wp_error($res)) return $res;
      return rest_ensure_response($res);
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/phase3/challenges/(?P<id>\d+)/claim', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $res = zabilo_loyalty_claim_challenge_reward($uid, absint($req->get_param('id')));
      if (is_wp_error($res)) return $res;
      return rest_ensure_response($res);
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/phase3/achievements', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $settings = zabilo_get_loyalty_p3_settings();
      if (empty($settings['achievements_enabled'])) {
        return rest_ensure_response(array('ok' => true, 'enabled' => false, 'items' => array()));
      }
      if (function_exists('zabilo_loyalty_evaluate_achievements')) {
        zabilo_loyalty_evaluate_achievements($uid, 0);
      }
      return rest_ensure_response(array(
        'ok'      => true,
        'enabled' => true,
        'items'   => function_exists('zabilo_loyalty_get_user_achievements') ? zabilo_loyalty_get_user_achievements($uid) : array(),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/phase3/badges', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $settings = zabilo_get_loyalty_p3_settings();
      if (empty($settings['badges_enabled'])) {
        return rest_ensure_response(array('ok' => true, 'enabled' => false, 'items' => array()));
      }
      if (function_exists('zabilo_loyalty_evaluate_badges')) {
        zabilo_loyalty_evaluate_badges($uid, 0);
      }
      return rest_ensure_response(array(
        'ok'      => true,
        'enabled' => true,
        'items'   => function_exists('zabilo_loyalty_get_user_badges') ? zabilo_loyalty_get_user_badges($uid) : array(),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/phase3/calendar', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $settings = zabilo_get_loyalty_p3_settings();
      if (empty($settings['calendar_enabled'])) {
        return rest_ensure_response(array('ok' => true, 'enabled' => false, 'events' => array()));
      }
      return rest_ensure_response(array(
        'ok'      => true,
        'enabled' => true,
        'events'  => function_exists('zabilo_loyalty_get_calendar_events') ? zabilo_loyalty_get_calendar_events($uid) : array(),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/phase3/history', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $cat = sanitize_key((string) ($req->get_param('category') ?? 'all'));
      $limit = max(1, min(100, (int) ($req->get_param('limit') ?? 50)));
      return rest_ensure_response(array(
        'ok'       => true,
        'category' => $cat ?: 'all',
        'items'    => function_exists('zabilo_loyalty_get_unified_history') ? zabilo_loyalty_get_unified_history($uid, $cat ?: 'all', $limit) : array(),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/phase3/rules', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function () {
      return rest_ensure_response(array(
        'ok'    => true,
        'rules' => function_exists('zabilo_loyalty_get_rules_center') ? zabilo_loyalty_get_rules_center() : array(),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/phase3/admin/reports', array(
    'methods'             => 'GET',
    'permission_callback' => function () {
      return current_user_can('manage_options');
    },
    'callback'            => function (WP_REST_Request $req) {
      $from = sanitize_text_field((string) ($req->get_param('date_from') ?? ''));
      $to = sanitize_text_field((string) ($req->get_param('date_to') ?? ''));
      $rtype = sanitize_key((string) ($req->get_param('reward_type') ?? ''));
      return rest_ensure_response(zabilo_loyalty_p3_get_reports($from, $to, $rtype));
    },
  ));
});

function zabilo_loyalty_p3_get_reports($date_from = '', $date_to = '', $reward_type = '') {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $where = array('1=1');
  $params = array();
  if (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $date_from)) {
    $where[] = 'created_at >= %s';
    $params[] = $date_from . ' 00:00:00';
  }
  if (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $date_to)) {
    $where[] = 'created_at <= %s';
    $params[] = $date_to . ' 23:59:59';
  }
  $w_sql = implode(' AND ', $where);
  $spin_where = $w_sql . ($reward_type !== '' ? $wpdb->prepare(' AND prize_type = %s', $reward_type) : '');
  $spin_sql = "SELECT COUNT(*) AS spins, COALESCE(SUM(points_spent),0) AS spent, COALESCE(SUM(discount_estimate_toman),0) AS disc FROM {$t['wheel_spins']} WHERE {$spin_where}";
  $spin_row = !empty($params) ? $wpdb->get_row($wpdb->prepare($spin_sql, $params), ARRAY_A) : $wpdb->get_row($spin_sql, ARRAY_A);

  $bday_sql = "SELECT COUNT(*) FROM {$t['birthday_grants']} WHERE {$w_sql}";
  $occ_sql = "SELECT COUNT(*) FROM {$t['occasion_grants']} WHERE {$w_sql}";
  $pers_sql = "SELECT COUNT(*) FROM {$t['personalized_grants']} WHERE {$w_sql}";
  $ref_sql = "SELECT COUNT(*) FROM {$t['referral_events']} WHERE status = 'rewarded' AND {$w_sql}";
  $ch_part = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$t['challenge_members']}");
  $chain_done = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$t['chain_progress']} WHERE is_completed = 1");
  $ach_unlocked = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$t['user_achievements']}");
  $badges_earned = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$t['user_badges']}");

  return array(
    'ok'                   => true,
    'totalSpins'           => (int) ($spin_row['spins'] ?? 0),
    'pointsSpentOnWheel'   => (int) ($spin_row['spent'] ?? 0),
    'discountIssuedToman'  => (int) ($spin_row['disc'] ?? 0),
    'birthdayGrants'       => (int) (!empty($params) ? $wpdb->get_var($wpdb->prepare($bday_sql, $params)) : $wpdb->get_var($bday_sql)),
    'occasionGrants'       => (int) (!empty($params) ? $wpdb->get_var($wpdb->prepare($occ_sql, $params)) : $wpdb->get_var($occ_sql)),
    'personalizedGrants'   => (int) (!empty($params) ? $wpdb->get_var($wpdb->prepare($pers_sql, $params)) : $wpdb->get_var($pers_sql)),
    'successfulReferrals'  => (int) (!empty($params) ? $wpdb->get_var($wpdb->prepare($ref_sql, $params)) : $wpdb->get_var($ref_sql)),
    'challengeJoins'       => $ch_part,
    'chainMissionsDone'    => $chain_done,
    'achievementsUnlocked' => $ach_unlocked,
    'badgesEarned'         => $badges_earned,
  );
}
