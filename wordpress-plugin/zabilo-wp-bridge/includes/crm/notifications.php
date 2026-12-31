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

  // Graceful bridge to optional zabilo-push-notifications plugin (FCM HTTP v1)
  $send_push = !empty($raw['send_push']) || ((string) ($raw['zabilo_send_push_flag'] ?? '') === '1');
  $is_test_flag = !empty($raw['is_test']);
  $target_seg = sanitize_key((string) ($raw['target_segment_slug'] ?? ''));
  $push_payload = array(
    'id'          => $nid,
    'type'        => $type,
    'title'       => $title,
    'body'        => $body,
    'imageUrl'    => esc_url_raw((string) ($raw['image_url'] ?? '')),
    'targetUrl'   => esc_url_raw((string) ($raw['target_url'] ?? '')),
    'targetSeg'   => $target_seg,
    'isEssential' => (bool) $is_essential,
    'isTest'      => $is_test_flag,
    'sendPush'    => $send_push,
  );

  zabilo_crm_set_last_push_result(null);
  if ($status === 'published' && $send_push) {
    $push_res = zabilo_crm_dispatch_fcm_push($user_id ? (int) $user_id : 0, $push_payload);
    zabilo_crm_set_last_push_result($push_res);
    zabilo_crm_record_push_log($nid, $push_res);
  } elseif ($status === 'published') {
    zabilo_crm_record_push_log($nid, array(
      'success' => false,
      'sent'    => 0,
      'failed'  => 0,
      'skipped' => 'unchecked',
      'message' => 'گزینه ارسال پوش اندروید (FCM) تیک نخورده بود (فقط درون‌برنامه‌ای).',
    ));
  }
  if ($status === 'published' && $user_id) {
    do_action('zabilo_crm_dispatch_push', $user_id, $push_payload);
  }

  return $nid;
}

function zabilo_crm_push_plugin_available() {
  return class_exists('Zabilo_Push_FCM') && method_exists('Zabilo_Push_FCM', 'send');
}

function zabilo_crm_set_last_push_result($result) {
  $GLOBALS['zabilo_crm_last_push_result'] = $result;
}

function zabilo_crm_get_last_push_result() {
  return $GLOBALS['zabilo_crm_last_push_result'] ?? null;
}

function zabilo_crm_record_push_log($notification_id, $result) {
  $nid = absint($notification_id);
  if ($nid <= 0 || !is_array($result)) {
    return;
  }
  $logs = get_option('zabilo_crm_notif_push_log', array());
  if (!is_array($logs)) {
    $logs = array();
  }
  $logs[(string) $nid] = array(
    'success' => !empty($result['success']),
    'sent'    => max(0, (int) ($result['sent'] ?? 0)),
    'failed'  => max(0, (int) ($result['failed'] ?? 0)),
    'skipped' => sanitize_key((string) ($result['skipped'] ?? '')),
    'message' => mb_substr(sanitize_text_field((string) ($result['message'] ?? '')), 0, 220),
    'at'      => current_time('mysql', true),
  );
  if (count($logs) > 50) {
    $logs = array_slice($logs, -50, 50, true);
  }
  update_option('zabilo_crm_notif_push_log', $logs, false);
}

function zabilo_crm_get_push_log($notification_id = 0) {
  $logs = get_option('zabilo_crm_notif_push_log', array());
  if (!is_array($logs)) {
    return $notification_id > 0 ? null : array();
  }
  if ($notification_id > 0) {
    $key = (string) absint($notification_id);
    return isset($logs[$key]) && is_array($logs[$key]) ? $logs[$key] : null;
  }
  return $logs;
}

function zabilo_crm_resolve_user_push_phone($user_id) {
  $uid = absint($user_id);
  if ($uid <= 0) {
    return '';
  }
  $candidates = array();
  $billing = trim((string) get_user_meta($uid, 'billing_phone', true));
  if ($billing !== '') {
    $candidates[] = $billing;
  }
  $user = get_userdata($uid);
  if ($user && !empty($user->user_login)) {
    $candidates[] = trim((string) $user->user_login);
  }
  foreach ($candidates as $raw) {
    if (class_exists('Zabilo_Push_Plugin') && method_exists('Zabilo_Push_Plugin', 'normalize_phone')) {
      $norm = (string) Zabilo_Push_Plugin::normalize_phone($raw);
      if ($norm !== '') {
        return $norm;
      }
    }
    if (function_exists('zabilo_normalize_iran_phone')) {
      $norm = (string) zabilo_normalize_iran_phone($raw);
      if ($norm !== '') {
        return $norm;
      }
    }
  }
  return '';
}

/**
 * Safely send a real Android FCM push via the companion zabilo-push-notifications plugin.
 * Never sends for test records, respects marketing opt-in, and avoids segment->all accidental spam.
 */
function zabilo_crm_dispatch_fcm_push($user_id, $payload) {
  $uid = absint($user_id);
  $is_test = !empty($payload['isTest']);
  $is_essential = !empty($payload['isEssential']);
  $target_seg = sanitize_key((string) ($payload['targetSeg'] ?? ''));

  if ($is_test) {
    return array('success' => false, 'sent' => 0, 'failed' => 0, 'skipped' => 'test_mode', 'message' => 'در حالت آزمایشی (is_test=1) پوش واقعی ارسال نمی‌شود.');
  }
  if (!zabilo_crm_push_plugin_available()) {
    return array('success' => false, 'sent' => 0, 'failed' => 0, 'skipped' => 'plugin_inactive', 'message' => 'افزونه zabilo-push-notifications نصب یا فعال نیست.');
  }
  if ($uid > 0 && !$is_essential && !zabilo_crm_get_marketing_opt_in($uid)) {
    return array('success' => false, 'sent' => 0, 'failed' => 0, 'skipped' => 'marketing_opt_out', 'message' => 'کاربر اعلان‌های تبلیغاتی را غیرفعال کرده است.');
  }
  if ($uid <= 0 && $target_seg !== '') {
    return array('success' => false, 'sent' => 0, 'failed' => 0, 'skipped' => 'segment_broadcast', 'message' => 'ارسال پوش همگانی به یک گروه خاص (slug) هنوز پشتیبانی نمی‌شود؛ برای جلوگیری از ارسال اشتباه به همه کاربران متوقف شد.');
  }

  $args = array(
    'title'       => (string) ($payload['title'] ?? ''),
    'body'        => (string) ($payload['body'] ?? ''),
    'image'       => (string) ($payload['imageUrl'] ?? ''),
    'target_type' => $uid > 0 ? 'user' : 'all',
    'data'        => array(
      'type'      => (string) ($payload['type'] ?? 'offer'),
      'target_id' => (string) ((int) ($payload['id'] ?? 0)),
      'url'       => (string) ($payload['targetUrl'] ?? ''),
    ),
  );
  if ($uid > 0) {
    $args['target_value'] = (string) $uid;
  }

  try {
    $res = Zabilo_Push_FCM::send($args);
    if (!is_array($res)) {
      return array('success' => false, 'sent' => 0, 'failed' => 1, 'skipped' => '', 'message' => 'پاسخ نامعتبر از افزونه پوش.');
    }
    $sent = max(0, (int) ($res['sent'] ?? 0));
    $failed = max(0, (int) ($res['failed'] ?? 0));
    $msg = trim((string) ($res['message'] ?? ''));

    // Fallback: OTP users may have their mobile stored in user_login without billing_phone meta,
    // while their device token was registered by phone (user_id = 0).
    if ($uid > 0 && $sent === 0 && $failed === 0) {
      $fallback_phone = zabilo_crm_resolve_user_push_phone($uid);
      if ($fallback_phone !== '') {
        $retry_args = $args;
        $retry_args['target_type'] = 'phone';
        $retry_args['target_value'] = $fallback_phone;
        $retry_res = Zabilo_Push_FCM::send($retry_args);
        if (is_array($retry_res)) {
          $res = $retry_res;
          $sent = max(0, (int) ($res['sent'] ?? 0));
          $failed = max(0, (int) ($res['failed'] ?? 0));
          $msg = trim((string) ($res['message'] ?? ''));
        }
      }
    }

    // Zabilo_Push_FCM returns "ارسال با موفقیت انجام شد." even when 0 tokens matched; make it honest.
    if ($sent === 0 && $failed === 0) {
      $msg = $uid > 0
        ? 'هیچ دستگاه فعالی (توکن FCM) برای این کاربر در افزونه پوش ثبت نشده است.'
        : 'هیچ دستگاه فعالی (توکن FCM) در افزونه پوش ثبت نشده است.';
    }

    return array(
      'success' => !empty($res['success']) && $sent > 0,
      'sent'    => $sent,
      'failed'  => $failed,
      'skipped' => '',
      'message' => $msg,
    );
  } catch (Throwable $e) {
    return array('success' => false, 'sent' => 0, 'failed' => 1, 'skipped' => '', 'message' => $e->getMessage());
  }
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
       AND (n.publish_at IS NULL OR n.publish_at = '0000-00-00 00:00:00' OR n.publish_at <= %s)
       AND (n.expires_at IS NULL OR n.expires_at = '0000-00-00 00:00:00' OR n.expires_at >= %s)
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
    $raw_exp = (string) ($r['expires_at'] ?? '');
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
      'expiresAt'   => ($raw_exp !== '' && $raw_exp !== '0000-00-00 00:00:00') ? gmdate('c', strtotime($raw_exp . ' UTC')) : null,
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
