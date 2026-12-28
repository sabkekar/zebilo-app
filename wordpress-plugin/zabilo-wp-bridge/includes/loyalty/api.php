<?php
/**
 * Zabilo Loyalty Club — Customer REST API Endpoints (zabilo/v1/loyalty*)
 * Strictly authenticated via customer token and scoped to the caller's own account.
 */

if (!defined('ABSPATH')) {
  exit;
}

add_action('rest_api_init', function () {
  register_rest_route('zabilo/v1', '/loyalty', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      $uid = $wp_user instanceof WP_User ? (int) $wp_user->ID : 0;

      $filter = sanitize_key((string) ($req->get_param('type') ?: ''));
      $limit = max(1, min(200, absint($req->get_param('limit') ?: 100)));
      $offset = max(0, absint($req->get_param('offset') ?: 0));

      $settings = zabilo_get_loyalty_settings();
      $config = zabilo_build_loyalty_public_config($settings);
      $account = zabilo_loyalty_get_account($uid);
      $wallet_balance = function_exists('zabilo_get_user_wallet_balance') ? zabilo_get_user_wallet_balance($uid) : 0;

      return rest_ensure_response(array(
        'ok'                      => true,
        'account'                 => $account,
        'estimatedDiscountToman'  => zabilo_loyalty_points_to_toman($account['pointsBalance'], $settings),
        'walletBalanceSeparate'   => $wallet_balance,
        'transactions'            => zabilo_loyalty_get_transactions($uid, $limit, $offset, $filter),
        'config'                  => $config,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/loyalty/preview-redemption', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      $uid = $wp_user instanceof WP_User ? (int) $wp_user->ID : 0;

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
});
