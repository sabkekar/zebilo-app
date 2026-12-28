<?php
/**
 * Zabilo Loyalty Club — Customer REST API Endpoints (zabilo/v1/loyalty*)
 * Strictly authenticated via customer token and scoped to the caller's own account.
 * NO client-side mission completion or points adjustment endpoints are exposed.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_resolve_rest_user_id(WP_REST_Request $req) {
  $verified_phone = zabilo_verify_customer_token_from_request($req);
  $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
  return $wp_user instanceof WP_User ? (int) $wp_user->ID : 0;
}

add_action('rest_api_init', function () {
  register_rest_route('zabilo/v1', '/loyalty', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $filter = sanitize_key((string) ($req->get_param('type') ?: ''));
      $limit = max(1, min(200, absint($req->get_param('limit') ?: 100)));
      $offset = max(0, absint($req->get_param('offset') ?: 0));

      $settings = zabilo_get_loyalty_settings();
      $config = zabilo_build_loyalty_public_config($settings);
      $account = zabilo_loyalty_get_account($uid);
      $wallet_balance = function_exists('zabilo_get_user_wallet_balance') ? zabilo_get_user_wallet_balance($uid) : 0;

      $tier_info = function_exists('zabilo_loyalty_get_user_tier_info')
        ? zabilo_loyalty_get_user_tier_info($uid)
        : null;
      $campaigns = function_exists('zabilo_loyalty_get_active_campaigns_for_user')
        ? zabilo_loyalty_get_active_campaigns_for_user($uid)
        : array();
      $missions = function_exists('zabilo_loyalty_get_user_missions')
        ? zabilo_loyalty_get_user_missions($uid)
        : array();
      $rewards = (!empty($settings['rewards_enabled']) && function_exists('zabilo_loyalty_get_rewards'))
        ? array_slice(zabilo_loyalty_get_rewards(true), 0, 6)
        : array();

      $completed_missions = 0;
      foreach ($missions as $m) {
        if (!empty($m['isCompleted'])) {
          $completed_missions++;
        }
      }

      return rest_ensure_response(array(
        'ok'                     => true,
        'account'                => $account,
        'estimatedDiscountToman' => zabilo_loyalty_points_to_toman($account['pointsBalance'], $settings),
        'walletBalanceSeparate'  => $wallet_balance,
        'transactions'           => zabilo_loyalty_get_transactions($uid, $limit, $offset, $filter),
        'config'                 => $config,
        'tier'                   => $tier_info,
        'activeCampaigns'        => $campaigns,
        'missionsSummary'        => array(
          'enabled'   => !empty($settings['missions_enabled']),
          'total'     => count($missions),
          'completed' => $completed_missions,
        ),
        'rewardsPreview'         => $rewards,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/preview-redemption', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $requested_points = max(0, (int) floor((float) $req->get_param('points')));
      $subtotal = max(0, (int) round((float) $req->get_param('subtotal')));
      $settings = zabilo_get_loyalty_settings();
      $balance = zabilo_loyalty_get_balance($uid);

      $eval = zabilo_loyalty_evaluate_redemption($requested_points, $balance, $subtotal, $settings);
      return rest_ensure_response(array_merge($eval, array(
        'pointsBalance' => $balance,
      )));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/tiers', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $info = zabilo_loyalty_get_user_tier_info($uid);
      return rest_ensure_response(array_merge(array('ok' => true), $info));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/missions', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $settings = zabilo_get_loyalty_settings();
      return rest_ensure_response(array(
        'ok'       => true,
        'enabled'  => !empty($settings['missions_enabled']),
        'missions' => zabilo_loyalty_get_user_missions($uid),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/rewards', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $settings = zabilo_get_loyalty_settings();
      $tier_info = zabilo_loyalty_get_user_tier_info($uid);
      $user_rank = (int) ($tier_info['currentTier']['rankOrder'] ?? 1);
      $balance = zabilo_loyalty_get_balance($uid);
      $rewards = !empty($settings['rewards_enabled']) ? zabilo_loyalty_get_rewards(true) : array();

      foreach ($rewards as &$r) {
        $r['canAfford'] = $balance >= (int) $r['pointsCost'];
        $r['tierEligible'] = $user_rank >= (int) $r['minTierRank'];
      }
      unset($r);

      return rest_ensure_response(array(
        'ok'            => true,
        'enabled'       => !empty($settings['rewards_enabled']),
        'pointsBalance' => $balance,
        'userTierRank'  => $user_rank,
        'rewards'       => $rewards,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/rewards/(?P<id>\d+)', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $rid = absint($req->get_param('id'));
      $reward = zabilo_loyalty_get_reward($rid);
      if (!$reward || empty($reward['isActive'])) {
        return new WP_Error('reward_not_found', 'جایزه موردنظر یافت نشد.', array('status' => 404));
      }
      $balance = zabilo_loyalty_get_balance($uid);
      $tier_info = zabilo_loyalty_get_user_tier_info($uid);
      $user_rank = (int) ($tier_info['currentTier']['rankOrder'] ?? 1);
      $reward['canAfford'] = $balance >= (int) $reward['pointsCost'];
      $reward['tierEligible'] = $user_rank >= (int) $reward['minTierRank'];

      return rest_ensure_response(array(
        'ok'            => true,
        'pointsBalance' => $balance,
        'reward'        => $reward,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/rewards/(?P<id>\d+)/redeem', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $rid = absint($req->get_param('id'));
      $idem = sanitize_text_field((string) ($req->get_param('idempotencyKey') ?: $req->get_header('x-idempotency-key') ?: ''));
      $res = zabilo_loyalty_redeem_reward($uid, $rid, $idem);
      if (is_wp_error($res)) {
        return $res;
      }
      return rest_ensure_response($res);
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/my-rewards', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      return rest_ensure_response(array(
        'ok'          => true,
        'redemptions' => zabilo_loyalty_get_user_redemptions($uid, 100),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/campaigns', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $settings = zabilo_get_loyalty_settings();
      return rest_ensure_response(array(
        'ok'           => true,
        'enabled'      => !empty($settings['campaigns_enabled']),
        'stackingMode' => (string) ($settings['campaign_stacking_mode'] ?? 'best_only'),
        'campaigns'    => zabilo_loyalty_get_active_campaigns_for_user($uid),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/benefits', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_loyalty_resolve_rest_user_id($req);
      $settings = zabilo_get_loyalty_settings();
      $tier_info = zabilo_loyalty_get_user_tier_info($uid);
      $current = $tier_info['currentTier'] ?? null;
      return rest_ensure_response(array(
        'ok'                       => true,
        'tiersEnabled'             => !empty($settings['tiers_enabled']),
        'tierSlug'                 => $current ? $current['slug'] : 'bronze',
        'tierName'                 => $current ? $current['name'] : 'برنزی',
        'earnBonusPercent'         => $current ? (float) $current['earnBonusPercent'] : 0.0,
        'exclusiveDiscountPercent' => $current ? (float) $current['exclusiveDiscountPercent'] : 0.0,
        'minOrderForBenefits'      => $current ? (int) $current['minOrderForBenefits'] : 0,
        'hasExclusiveCampaigns'    => $current ? !empty($current['hasExclusiveCampaigns']) : false,
        'specialOffersNote'        => $current ? (string) $current['specialOffersNote'] : '',
        'expiresAt'                => $tier_info['expiresAt'] ?? null,
        'activeCampaignsCount'     => count(zabilo_loyalty_get_active_campaigns_for_user($uid)),
      ));
    },
  ));
});
