<?php
/**
 * Zabilo Loyalty Club — WooCommerce Order Lifecycle Hooks
 * Awards points strictly on Completed status; handles Cancel, Fail, Full Refund & Proportional Partial Refund.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_resolve_order_user_id(WC_Order $order) {
  $uid = (int) $order->get_customer_id();
  if ($uid > 0) {
    return $uid;
  }
  $phone = function_exists('zabilo_normalize_iran_phone')
    ? zabilo_normalize_iran_phone((string) $order->get_billing_phone())
    : '';
  if ($phone !== '' && preg_match('/^09\d{9}$/', $phone) && function_exists('zabilo_find_user_by_phone')) {
    $u = zabilo_find_user_by_phone($phone);
    if ($u instanceof WP_User) {
      return (int) $u->ID;
    }
  }
  return 0;
}

/**
 * Restore any redeemed points on an order (cancelled, failed, or fully refunded).
 * Strictly idempotent via _zabilo_loyalty_redeemed_restored meta + ledger idempotency_key.
 */
function zabilo_loyalty_restore_redeemed_points(WC_Order $order, $reason_suffix = '') {
  $redeemed = max(0, (int) $order->get_meta('_zabilo_loyalty_redeemed_points'));
  if ($redeemed <= 0 || $order->get_meta('_zabilo_loyalty_redeemed_restored') === '1') {
    return false;
  }
  $uid = zabilo_loyalty_resolve_order_user_id($order);
  if ($uid <= 0) {
    return false;
  }
  $oid = (int) $order->get_id();
  $reason = 'بازگشت امتیاز مصرف‌شده سفارش #' . $order->get_order_number();
  if ($reason_suffix !== '') {
    $reason .= ' (' . $reason_suffix . ')';
  }
  $res = zabilo_loyalty_credit_points($uid, $redeemed, $reason, 'restore', array(
    'source'          => 'refund',
    'order_id'        => $oid,
    'idempotency_key' => 'loyalty_restore_order_' . $oid,
  ));
  if (is_wp_error($res)) {
    return $res;
  }
  $order->update_meta_data('_zabilo_loyalty_redeemed_restored', '1');
  $order->add_order_note(sprintf('تعداد %s امتیاز مصرف‌شده به حساب باشگاه مشتریان بازگردانده شد.', number_format($redeemed)));
  $order->save();
  return true;
}

/**
 * Award points strictly when WooCommerce order status becomes COMPLETED.
 * Idempotent: records _zabilo_loyalty_earned_points & uses idempotency_key earn_order_{id}.
 */
function zabilo_loyalty_award_on_completed($order_or_id) {
  $order = $order_or_id instanceof WC_Order ? $order_or_id : (function_exists('wc_get_order') ? wc_get_order($order_or_id) : null);
  if (!($order instanceof WC_Order)) {
    return;
  }
  if ((string) $order->get_status() !== 'completed') {
    return;
  }
  if ($order->get_meta('_zabilo_loyalty_earn_processed') === '1') {
    return;
  }

  $settings = zabilo_get_loyalty_settings();
  if (empty($settings['enabled'])) {
    return;
  }

  $uid = zabilo_loyalty_resolve_order_user_id($order);
  if ($uid <= 0) {
    return;
  }

  $eligible_amount = zabilo_loyalty_calculate_wc_order_eligible_amount($order, $settings);
  $points = zabilo_loyalty_calculate_earn_points($eligible_amount, $settings);
  $oid = (int) $order->get_id();

  if ($points <= 0) {
    return;
  }

  $res = zabilo_loyalty_credit_points(
    $uid,
    $points,
    'امتیاز خرید تکمیل‌شده سفارش #' . $order->get_order_number(),
    'earn',
    array(
      'source'            => 'order',
      'order_id'          => $oid,
      'idempotency_key'   => 'earn_order_' . $oid,
      'expiry_days'       => (int) ($settings['points_expiry_days'] ?? 0),
      'qualifying_spent'  => $eligible_amount,
      'qualifying_orders' => 1,
    )
  );
  if (is_wp_error($res)) {
    return;
  }

  $order->update_meta_data('_zabilo_loyalty_earn_processed', '1');
  $order->update_meta_data('_zabilo_loyalty_earned_points', (string) $points);
  $order->update_meta_data('_zabilo_loyalty_eligible_amount', (string) $eligible_amount);
  $order->update_meta_data('_zabilo_loyalty_revoked_points', '0');
  $order->add_order_note(sprintf('تعداد %s امتیاز باشگاه مشتریان برای این سفارش ثبت شد.', number_format($points)));
  $order->save();
}
add_action('woocommerce_order_status_completed', 'zabilo_loyalty_award_on_completed', 15, 1);

/**
 * Revoke any remaining un-revoked earned points when order is cancelled/failed/fully refunded.
 */
function zabilo_loyalty_revoke_remaining_earned(WC_Order $order, $reason_label, $idem_suffix = 'full') {
  $earned = max(0, (int) $order->get_meta('_zabilo_loyalty_earned_points'));
  $already_revoked = max(0, (int) $order->get_meta('_zabilo_loyalty_revoked_points'));
  $remaining = max(0, $earned - $already_revoked);
  if ($earned <= 0 || $remaining <= 0) {
    return false;
  }
  $uid = zabilo_loyalty_resolve_order_user_id($order);
  if ($uid <= 0) {
    return false;
  }
  $oid = (int) $order->get_id();
  $eligible_amount = max(0, (int) $order->get_meta('_zabilo_loyalty_eligible_amount'));
  $already_spent_sub = max(0, (int) $order->get_meta('_zabilo_loyalty_revoked_spent'));
  $remaining_spent_sub = max(0, $eligible_amount - $already_spent_sub);
  $order_sub_flag = $already_revoked === 0 && $order->get_meta('_zabilo_loyalty_order_count_reverted') !== '1' ? 1 : 0;

  $res = zabilo_loyalty_revoke_points(
    $uid,
    $remaining,
    sprintf('ابطال امتیاز سفارش #%s (%s)', $order->get_order_number(), $reason_label),
    'revoke',
    array(
      'source'                => 'refund',
      'order_id'              => $oid,
      'idempotency_key'       => 'revoke_' . $idem_suffix . '_' . $oid,
      'qualifying_spent_sub'  => $remaining_spent_sub,
      'qualifying_orders_sub' => $order_sub_flag,
    )
  );
  if (is_wp_error($res)) {
    return false;
  }

  $order->update_meta_data('_zabilo_loyalty_revoked_points', (string) ($already_revoked + $remaining));
  $order->update_meta_data('_zabilo_loyalty_revoked_spent', (string) $eligible_amount);
  if ($order_sub_flag > 0) {
    $order->update_meta_data('_zabilo_loyalty_order_count_reverted', '1');
  }
  $order->add_order_note(sprintf('تعداد %s امتیاز سفارش به دلیل %s ابطال شد.', number_format($remaining), $reason_label));
  $order->save();
  return true;
}

function zabilo_loyalty_handle_order_cancelled($order_or_id) {
  $order = $order_or_id instanceof WC_Order ? $order_or_id : (function_exists('wc_get_order') ? wc_get_order($order_or_id) : null);
  if (!($order instanceof WC_Order)) {
    return;
  }
  zabilo_loyalty_restore_redeemed_points($order, 'لغو سفارش');
  zabilo_loyalty_revoke_remaining_earned($order, 'لغو سفارش', 'cancel');
}
add_action('woocommerce_order_status_cancelled', 'zabilo_loyalty_handle_order_cancelled', 15, 1);
add_action('woocommerce_order_status_failed', 'zabilo_loyalty_handle_order_cancelled', 15, 1);

function zabilo_loyalty_handle_full_refund($order_or_id) {
  $order = $order_or_id instanceof WC_Order ? $order_or_id : (function_exists('wc_get_order') ? wc_get_order($order_or_id) : null);
  if (!($order instanceof WC_Order)) {
    return;
  }
  zabilo_loyalty_restore_redeemed_points($order, 'بازپرداخت کامل');
  zabilo_loyalty_revoke_remaining_earned($order, 'بازپرداخت کامل', 'full_refund');
}
add_action('woocommerce_order_status_refunded', 'zabilo_loyalty_handle_full_refund', 15, 1);

/**
 * Proportional revocation on partial refund (woocommerce_order_refunded).
 * Never double-revokes if the order later becomes fully refunded.
 */
function zabilo_loyalty_handle_partial_refund($order_id, $refund_id) {
  if (!function_exists('wc_get_order')) {
    return;
  }
  $order = wc_get_order(absint($order_id));
  $refund = wc_get_order(absint($refund_id));
  if (!($order instanceof WC_Order) || !($refund instanceof WC_Order)) {
    return;
  }
  $earned = max(0, (int) $order->get_meta('_zabilo_loyalty_earned_points'));
  if ($earned <= 0) {
    return;
  }
  $already_revoked = max(0, (int) $order->get_meta('_zabilo_loyalty_revoked_points'));
  $remaining_to_revoke = max(0, $earned - $already_revoked);
  if ($remaining_to_revoke <= 0) {
    return;
  }
  $uid = zabilo_loyalty_resolve_order_user_id($order);
  if ($uid <= 0) {
    return;
  }

  $refund_amount = abs((float) $refund->get_amount());
  $order_total = max(1.0, (float) $order->get_total());
  $ratio = min(1.0, $refund_amount / $order_total);
  $proportional_pts = (int) round($earned * $ratio);
  $revoke_pts = min($remaining_to_revoke, max(0, $proportional_pts));
  if ($revoke_pts <= 0) {
    return;
  }

  $eligible_amount = max(0, (int) $order->get_meta('_zabilo_loyalty_eligible_amount'));
  $already_spent_sub = max(0, (int) $order->get_meta('_zabilo_loyalty_revoked_spent'));
  $spent_sub = min(max(0, $eligible_amount - $already_spent_sub), (int) round($eligible_amount * $ratio));

  $oid = (int) $order->get_id();
  $rid = (int) $refund->get_id();
  $res = zabilo_loyalty_revoke_points(
    $uid,
    $revoke_pts,
    sprintf('اصلاح متناسب امتیاز بابت بازپرداخت جزئی سفارش #%s (%s تومان)', $order->get_order_number(), number_format((int) round($refund_amount))),
    'revoke',
    array(
      'source'               => 'partial_refund',
      'order_id'             => $oid,
      'refund_id'            => $rid,
      'idempotency_key'      => 'revoke_partial_' . $rid,
      'qualifying_spent_sub' => $spent_sub,
    )
  );
  if (is_wp_error($res) || !empty($res['duplicate'])) {
    return;
  }

  $order->update_meta_data('_zabilo_loyalty_revoked_points', (string) ($already_revoked + $revoke_pts));
  $order->update_meta_data('_zabilo_loyalty_revoked_spent', (string) ($already_spent_sub + $spent_sub));
  $order->add_order_note(sprintf('بابت بازپرداخت جزئی، تعداد %s امتیاز به صورت متناسب اصلاح/ابطال شد.', number_format($revoke_pts)));
  $order->save();
}
add_action('woocommerce_order_refunded', 'zabilo_loyalty_handle_partial_refund', 15, 2);

add_action('zabilo_cron_loyalty_expiry', function () {
  zabilo_loyalty_expire_due_points(100);
});
