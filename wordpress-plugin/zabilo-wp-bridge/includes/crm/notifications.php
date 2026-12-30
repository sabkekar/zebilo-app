<?php
/**
 * Zabilo Phase 3 — Extended In-App Notifications Engine
 * Supports types: welcome, offer, winback, new_product, campaign, tier_upgrade, points_expiry, reward, order, security.
 * Respects user marketing_opt_in for promotional notifications while NEVER suppressing essential order/security alerts.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_crm_essential_notif_types() {
  return array('order', 'security');
}

function zabilo_crm_notif_type_labels() {
  return array(
    'welcome'       => 'خوشامدگویی',
    'offer'         => 'پیشنهاد خرید',
    'winback'       => 'یادآوری بازگشت',
    'new_product'   => 'معرفی محصول جدید',
    'campaign'      => 'کمپین مناسبتی',
    'tier_upgrade'  => 'ارتقای سطح عضویت',
    'points_expiry' => 'نزدیک‌شدن به انقضای امتیاز',
    'reward'        => 'پاداش اختصاصی',
    'order'         => 'اطلاعیه ضروری سفارش',
    'security'      => 'اطلاعیه امنیتی حساب',
  );
}

function zabilo_crm_get_marketing_opt_in($user_id) {
  $uid = absint($user_id);
  if ($uid <= 0) return true;
  $val = get_user_meta($uid, '_zabilo_marketing_opt_in', true);
  return $val !== '0';
}

function zabilo_crm_set_marketing_opt_in($user_id, $opt_in) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) return false;
  $flag = $opt_in ? '1' : '0';
  update_user_meta($uid, '_zabilo_marketing_opt_in', $flag);
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $wpdb->update(
    $tables['profiles'],
    array('marketing_opt_in' => $opt_in ? 1 : 0),
    array('user_id' => $uid),
    array('%d'),
    array('%d')
  );
  return true;
}

function zabilo_crm_create_notification($raw) {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();

  $title = sanitize_text_field((string) ($raw['title'] ?? ''));
  $body = sanitize_textarea_field((string) ($raw['body'] ?? ''));
  if ($title === '' || $body === '') {
    return new WP_Error('invalid_notif', 'عنوان و متن اعلان الزامی است.');
  }

  $labels = zabilo_crm_notif_type_labels();
  $type = sanitize_key((string) ($raw['notif_type'] ?? 'offer'));
  if (!isset($labels[$type])) {
    $type = 'offer';
  }
  $is_essential = in_array($type, zabilo_crm_essential_notif_types(), true) || !empty($raw['is_essential']) ? 1 : 0;
  $user_id = !empty($raw['user_id']) ? absint($raw['user_id']) : null;

  // Enforce promotional opt-in strictly for targeted non-essential notifications
  if ($user_id && !$is_essential && !zabilo_crm_get_marketing_opt_in($user_id)) {
    return array('ok' => false, 'skipped' => 'marketing_opt_out');
  }

  $now = current_time('mysql', true);
  $status = in_array(($raw['status'] ?? 'published'), array('draft', 'scheduled', 'published', 'expired'), true)
    ? (string) $raw['status']
    : 'published';

  $ok = $wpdb->insert($tables['notifications'], array(
    'user_id'             => $user_id,
    'notif_type'          => $type,
    'title'               => mb_substr($title, 0, 160),
    'body'                => $body,
    'image_url'           => esc_url_raw((string) ($raw['image_url'] ?? '')),
    'target_url'          => esc_url_raw((string) ($raw['target_url'] ?? '')),
    'target_segment_slug' => sanitize_key((string) ($raw['target_segment_slug'] ?? '')),
    'priority'            => max(1, min(10, (int) ($raw['priority'] ?? 5))),
    'is_essential'        => $is_essential,
    'status'              => $status,
    'publish_at'          => zabilo_crm_normalize_dt($raw['publish_at'] ?? '') ?: $now,
    'expires_at'          => zabilo_crm_normalize_dt($raw['expires_at'] ?? ''),
    'is_test'             => !empty($raw['is_test']) ? 1 : 0,
    'created_at'          => $now,
  ));

  if ($ok === false) {
    return new WP_Error('notif_insert_failed', 'خطا در ثبت اعلان.');
  }
  $nid = (int) $wpdb->insert_id;

  // Graceful hook for optional external push service integration
  if ($status === 'published' && $user_id) {
    do_action('zabilo_crm_dispatch_push', $user_id, array(
      'id'        => $nid,
      'type'      => $type,
      'title'     => $title,
      'body'      => $body,
      'targetUrl' => (string) ($raw['target_url'] ?? ''),
    ));
  }

  return $nid;
}

function zabilo_crm_get_user_notifications($user_id, $limit = 40) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) return array();
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $now = current_time('mysql', true);
  $safe_limit = max(1, min(100, (int) $limit));
  $opt_in = zabilo_crm_get_marketing_opt_in($uid);
  $user_segments = function_exists('zabilo_crm_get_user_segment_slugs') ? zabilo_crm_get_user_segment_slugs($uid) : array();

  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT n.*, (CASE WHEN r.id IS NULL THEN 0 ELSE 1 END) AS is_read
     FROM {$tables['notifications']} n
     LEFT JOIN {$tables['notification_reads']} r ON (r.notification_id = n.id AND r.user_id = %d)
     WHERE n.status = 'published'
       AND (n.publish_at IS NULL OR n.publish_at <= %s)
       AND (n.expires_at IS NULL OR n.expires_at >= %s)
       AND (n.user_id = %d OR n.user_id IS NULL OR n.user_id = 0)
     ORDER BY n.priority DESC, n.id DESC
     LIMIT %d",
    $uid, $now, $now, $uid, $safe_limit * 2
  ), ARRAY_A);

  $out = array();
  foreach ((array) $rows as $r) {
    if (!is_array($r)) continue;
    $is_essential = !empty($r['is_essential']) || in_array((string) $r['notif_type'], zabilo_crm_essential_notif_types(), true);
    if (!$is_essential && !$opt_in) {
      continue;
    }
    $target_seg = (string) ($r['target_segment_slug'] ?? '');
    if (empty($r['user_id']) && $target_seg !== '' && !in_array($target_seg, $user_segments, true)) {
      continue;
    }
    $out[] = array(
      'id'          => (int) $r['id'],
      'type'        => (string) $r['notif_type'],
      'title'       => (string) $r['title'],
      'body'        => (string) $r['body'],
      'imageUrl'    => (string) ($r['image_url'] ?? ''),
      'targetUrl'   => (string) ($r['target_url'] ?? ''),
      'priority'    => (int) ($r['priority'] ?? 5),
      'isEssential' => $is_essential,
      'isRead'      => !empty($r['is_read']),
      'expiresAt'   => !empty($r['expires_at']) ? gmdate('c', strtotime((string) $r['expires_at'] . ' UTC')) : null,
      'createdAt'   => !empty($r['created_at']) ? gmdate('c', strtotime((string) $r['created_at'] . ' UTC')) : gmdate('c'),
    );
    if (count($out) >= $safe_limit) {
      break;
    }
  }
  return $out;
}

function zabilo_crm_mark_notification_read($user_id, $notification_id) {
  global $wpdb;
  $uid = absint($user_id);
  $nid = absint($notification_id);
  if ($uid <= 0 || $nid <= 0) return false;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $wpdb->query($wpdb->prepare(
    "INSERT IGNORE INTO {$tables['notification_reads']} (notification_id, user_id, read_at) VALUES (%d, %d, %s)",
    $nid, $uid, current_time('mysql', true)
  ));
  return true;
}
