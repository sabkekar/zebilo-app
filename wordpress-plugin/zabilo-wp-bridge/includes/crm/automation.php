<?php
/**
 * Zabilo Phase 3 — Marketing Automation Workflows Engine
 * Supports delayed execution queue via Cron, max executions per user, full log history,
 * and strict idempotency via UNIQUE (automation_id, user_id, event_key).
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_crm_automation_triggers() {
  return array(
    'user_registered'   => 'ثبت‌نام کاربر',
    'first_order'       => 'اولین خرید موفق',
    'order_completed'   => 'تکمیل سفارش',
    'inactivity'        => 'عدم خرید برای مدت مشخص',
    'tier_upgrade'      => 'ارتقای سطح باشگاه مشتریان',
    'points_expiring'   => 'نزدیک‌شدن به انقضای امتیاز',
    'mission_completed' => 'تکمیل مأموریت باشگاه',
    'reward_redeemed'   => 'دریافت جایزه',
    'birthday'          => 'تولد کاربر',
  );
}

function zabilo_crm_automation_actions() {
  return array(
    'in_app_notification' => 'ایجاد اعلان داخل اپلیکیشن',
    'push_notification'   => 'ارسال اعلان پوش (در صورت اتصال)',
    'email'               => 'ارسال ایمیل',
    'issue_coupon'        => 'تخصیص کد تخفیف',
    'award_points'        => 'تخصیص امتیاز تشویقی باشگاه',
    'assign_segment'      => 'قرار دادن در گروه بازاریابی',
  );
}

function zabilo_crm_get_automations($only_active = false) {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $sql = $only_active
    ? "SELECT * FROM {$tables['automations']} WHERE is_active = 1 ORDER BY id DESC"
    : "SELECT * FROM {$tables['automations']} ORDER BY id DESC";
  $rows = $wpdb->get_results($sql, ARRAY_A);
  return is_array($rows) ? $rows : array();
}

function zabilo_crm_save_automation($raw) {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $id = absint($raw['id'] ?? 0);
  $name = sanitize_text_field((string) ($raw['name'] ?? ''));
  if ($name === '') {
    return new WP_Error('invalid_automation', 'نام گردش‌کار الزامی است.');
  }
  $triggers = zabilo_crm_automation_triggers();
  $actions = zabilo_crm_automation_actions();
  $trigger = sanitize_key((string) ($raw['trigger_event'] ?? 'user_registered'));
  $action = sanitize_key((string) ($raw['action_type'] ?? 'in_app_notification'));
  if (!isset($triggers[$trigger])) $trigger = 'user_registered';
  if (!isset($actions[$action])) $action = 'in_app_notification';

  $conditions = array(
    'min_order_amount'     => max(0, (int) ($raw['min_order_amount'] ?? 0)),
    'inactivity_days'      => max(0, min(365, (int) ($raw['inactivity_days'] ?? 0))),
    'birthday_offset_days' => max(0, min(30, (int) ($raw['birthday_offset_days'] ?? 0))),
    'expiry_warn_days'     => max(1, min(60, (int) ($raw['expiry_warn_days'] ?? 7))),
    'segment_slug'         => sanitize_key((string) ($raw['segment_slug'] ?? '')),
  );
  $action_cfg = array(
    'title'             => sanitize_text_field((string) ($raw['action_title'] ?? $name)),
    'body'              => sanitize_textarea_field((string) ($raw['action_body'] ?? '')),
    'target_url'        => esc_url_raw((string) ($raw['action_target_url'] ?? '')),
    'coupon_type'       => in_array(($raw['coupon_type'] ?? 'percent'), array('percent', 'fixed_cart'), true) ? (string) $raw['coupon_type'] : 'percent',
    'coupon_amount'     => max(0, (float) ($raw['coupon_amount'] ?? 0)),
    'coupon_expiry_days'=> max(1, (int) ($raw['coupon_expiry_days'] ?? 14)),
    'points_amount'     => max(0, (int) ($raw['points_amount'] ?? 0)),
    'assign_segment_slug' => sanitize_key((string) ($raw['assign_segment_slug'] ?? '')),
  );

  $now = current_time('mysql', true);
  $data = array(
    'name'               => mb_substr($name, 0, 120),
    'description'        => sanitize_textarea_field((string) ($raw['description'] ?? '')),
    'trigger_event'      => $trigger,
    'conditions_json'    => wp_json_encode($conditions, JSON_UNESCAPED_UNICODE),
    'delay_minutes'      => max(0, min(43200, (int) ($raw['delay_minutes'] ?? 0))),
    'action_type'        => $action,
    'action_config_json' => wp_json_encode($action_cfg, JSON_UNESCAPED_UNICODE),
    'max_per_user'       => max(1, min(100, (int) ($raw['max_per_user'] ?? 1))),
    'is_active'          => !empty($raw['is_active']) ? 1 : 0,
    'updated_at'         => $now,
  );

  if ($id > 0) {
    $wpdb->update($tables['automations'], $data, array('id' => $id));
    return $id;
  }
  $data['executions_count'] = 0;
  $data['is_test'] = !empty($raw['is_test']) ? 1 : 0;
  $data['created_at'] = $now;
  $ok = $wpdb->insert($tables['automations'], $data);
  if ($ok === false) {
    return new WP_Error('automation_insert_failed', 'خطا در ایجاد گردش‌کار.');
  }
  return (int) $wpdb->insert_id;
}

function zabilo_crm_delete_automation($id) {
  global $wpdb;
  $aid = absint($id);
  if ($aid <= 0) return false;
  $tables = zabilo_crm_tables();
  $wpdb->delete($tables['automation_logs'], array('automation_id' => $aid), array('%d'));
  $wpdb->delete($tables['automations'], array('id' => $aid), array('%d'));
  return true;
}

function zabilo_crm_toggle_automation($id) {
  global $wpdb;
  $aid = absint($id);
  if ($aid <= 0) return false;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $row = $wpdb->get_row($wpdb->prepare(
    "SELECT id, is_active FROM {$tables['automations']} WHERE id = %d LIMIT 1",
    $aid
  ), ARRAY_A);
  if (!is_array($row)) return false;
  $next = !empty($row['is_active']) ? 0 : 1;
  $wpdb->update($tables['automations'], array(
    'is_active'  => $next,
    'updated_at' => current_time('mysql', true),
  ), array('id' => $aid));
  return $next;
}

/**
 * Enqueue matching workflows idempotently for a trigger event.
 */
function zabilo_crm_trigger_event($trigger_event, $user_id, $event_key, $context = array()) {
  global $wpdb;
  $settings = zabilo_get_crm_settings();
  if (empty($settings['enabled']) || empty($settings['automations_enabled'])) {
    return 0;
  }
  $uid = absint($user_id);
  $clean_event = sanitize_key((string) $trigger_event);
  $clean_key = mb_substr(sanitize_text_field((string) $event_key), 0, 96);
  if ($uid <= 0 || $clean_event === '' || $clean_key === '') {
    return 0;
  }

  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $autos = $wpdb->get_results($wpdb->prepare(
    "SELECT * FROM {$tables['automations']} WHERE trigger_event = %s AND is_active = 1",
    $clean_event
  ), ARRAY_A);
  if (empty($autos)) {
    return 0;
  }

  $is_test = !empty($context['is_test']) || get_user_meta($uid, '_zabilo_crm_is_test', true) === '1' ? 1 : 0;
  $now_ts = time();
  $now_mysql = gmdate('Y-m-d H:i:s', $now_ts);
  $queued = 0;

  foreach ($autos as $auto) {
    $aid = (int) $auto['id'];
    $cond = json_decode((string) ($auto['conditions_json'] ?? '{}'), true);
    if (!is_array($cond)) $cond = array();

    if (!empty($cond['min_order_amount']) && isset($context['order_amount']) && (int) $context['order_amount'] < (int) $cond['min_order_amount']) {
      continue;
    }
    if (!empty($cond['segment_slug']) && function_exists('zabilo_crm_get_user_segment_slugs')) {
      $segs = zabilo_crm_get_user_segment_slugs($uid);
      if (!in_array((string) $cond['segment_slug'], $segs, true)) {
        continue;
      }
    }

    // Enforce max executions per user
    $max_per = max(1, (int) ($auto['max_per_user'] ?? 1));
    $already_cnt = (int) $wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(*) FROM {$tables['automation_logs']} WHERE automation_id = %d AND user_id = %d AND status IN ('pending','executed')",
      $aid, $uid
    ));
    if ($already_cnt >= $max_per) {
      continue;
    }

    $delay_min = max(0, (int) ($auto['delay_minutes'] ?? 0));
    $sched_mysql = gmdate('Y-m-d H:i:s', $now_ts + ($delay_min * 60));

    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT IGNORE INTO {$tables['automation_logs']} (automation_id, user_id, event_key, trigger_event, action_type, status, result_note, scheduled_for, is_test, created_at)
       VALUES (%d, %d, %s, %s, %s, 'pending', '', %s, %d, %s)",
      $aid, $uid, $clean_key, $clean_event, (string) $auto['action_type'], $sched_mysql, $is_test, $now_mysql
    ));
    if ($inserted && (int) $wpdb->rows_affected === 1) {
      $queued++;
      if ($delay_min === 0) {
        zabilo_crm_execute_automation_log((int) $wpdb->insert_id);
      }
    }
  }
  return $queued;
}

function zabilo_crm_execute_automation_log($log_id) {
  global $wpdb;
  $lid = absint($log_id);
  if ($lid <= 0) return false;
  $tables = zabilo_crm_tables();

  $lock = zabilo_crm_acquire_lock('autolog_' . $lid, 3);
  if ($lock === false) return false;

  try {
    $log = $wpdb->get_row($wpdb->prepare(
      "SELECT * FROM {$tables['automation_logs']} WHERE id = %d AND status = 'pending' LIMIT 1",
      $lid
    ), ARRAY_A);
    if (!is_array($log)) return false;

    $auto = $wpdb->get_row($wpdb->prepare(
      "SELECT * FROM {$tables['automations']} WHERE id = %d LIMIT 1",
      (int) $log['automation_id']
    ), ARRAY_A);
    if (!is_array($auto) || empty($auto['is_active'])) {
      $wpdb->update($tables['automation_logs'], array('status' => 'skipped', 'result_note' => 'گردش‌کار غیرفعال است', 'executed_at' => current_time('mysql', true)), array('id' => $lid));
      return false;
    }

    $uid = (int) $log['user_id'];
    $cfg = json_decode((string) ($auto['action_config_json'] ?? '{}'), true);
    if (!is_array($cfg)) $cfg = array();
    $action = (string) $log['action_type'];
    $status = 'executed';
    $note = 'اجرا شد';
    $is_test = !empty($log['is_test']) ? 1 : 0;

    if ($action === 'in_app_notification' || $action === 'push_notification') {
      $want_push = ($action === 'push_notification');
      $ev_type_map = array(
        'inactivity'      => 'winback',
        'tier_upgrade'    => 'tier_upgrade',
        'birthday'        => 'reward',
        'points_expiring' => 'points_expiry',
      );
      $notif_type_resolved = $ev_type_map[(string) $log['trigger_event']] ?? 'offer';
      $notif_res = zabilo_crm_create_notification(array(
        'user_id'    => $uid,
        'notif_type' => $notif_type_resolved,
        'title'      => (string) ($cfg['title'] ?? $auto['name']),
        'body'       => (string) ($cfg['body'] ?? 'پیشنهاد ویژه زبیلو برای شما آماده است.'),
        'target_url' => (string) ($cfg['target_url'] ?? ''),
        'send_push'  => $want_push,
        'is_test'    => $is_test,
      ));
      if (is_array($notif_res) && ($notif_res['skipped'] ?? '') === 'marketing_opt_out') {
        $status = 'skipped';
        $note = 'کاربر دریافت اعلان‌های تبلیغاتی را غیرفعال کرده است';
      } elseif (is_wp_error($notif_res)) {
        $status = 'failed';
        $note = $notif_res->get_error_message();
      } elseif ($want_push && function_exists('zabilo_crm_get_last_push_result')) {
        $pr = zabilo_crm_get_last_push_result();
        if (is_array($pr)) {
          if (!empty($pr['skipped'])) {
            $note = 'اعلان درون‌برنامه‌ای ثبت شد؛ پوش ارسال نشد: ' . ($pr['message'] ?? $pr['skipped']);
          } elseif (!empty($pr['success'])) {
            $note = sprintf('اجرا شد (پوش FCM: %d موفق / %d ناموفق)', (int) ($pr['sent'] ?? 0), (int) ($pr['failed'] ?? 0));
          } else {
            $note = 'اعلان درون‌برنامه‌ای ثبت شد؛ خطای پوش: ' . ($pr['message'] ?? 'نامشخص');
          }
        }
      }
    } elseif ($action === 'email') {
      $user = get_userdata($uid);
      if ($user instanceof WP_User && !empty($user->user_email) && zabilo_crm_get_marketing_opt_in($uid)) {
        $sent = $is_test ? true : wp_mail(
          (string) $user->user_email,
          (string) ($cfg['title'] ?? $auto['name']),
          (string) ($cfg['body'] ?? '')
        );
        if (!$sent) {
          $status = 'failed';
          $note = 'خطا در ارسال ایمیل';
        }
      } else {
        $status = 'skipped';
        $note = 'ایمیل معتبر نیست یا کاربر انصراف داده است';
      }
    } elseif ($action === 'issue_coupon') {
      if (class_exists('WC_Coupon') && !$is_test) {
        $code = 'AUTO-' . strtoupper(wp_generate_password(7, false, false));
        $coupon = new WC_Coupon();
        $coupon->set_code($code);
        $coupon->set_discount_type(($cfg['coupon_type'] ?? 'percent') === 'fixed_cart' ? 'fixed_cart' : 'percent');
        $coupon->set_amount(max(0.0, (float) ($cfg['coupon_amount'] ?? 0)));
        $coupon->set_usage_limit(1);
        $coupon->set_usage_limit_per_user(1);
        $coupon->set_date_expires(time() + (max(1, (int) ($cfg['coupon_expiry_days'] ?? 14)) * DAY_IN_SECONDS));
        $coupon->save();
        $note = 'کد تخفیف صادر شد: ' . $code;
        zabilo_crm_create_notification(array(
          'user_id'    => $uid,
          'notif_type' => 'reward',
          'title'      => (string) ($cfg['title'] ?? 'کد تخفیف اختصاصی شما'),
          'body'       => sprintf('کد تخفیف %s برای خرید بعدی شما فعال شد.', $code),
          'is_test'    => $is_test,
        ));
      } else {
        $note = $is_test ? 'شبیه‌سازی صدور کد تخفیف (حالت تست)' : 'ووکامرس در دسترس نیست';
        $status = $is_test ? 'executed' : 'failed';
      }
    } elseif ($action === 'award_points') {
      $pts = max(0, (int) ($cfg['points_amount'] ?? 0));
      if ($pts > 0 && function_exists('zabilo_loyalty_credit_points') && !$is_test) {
        $res = zabilo_loyalty_credit_points(
          $uid,
          $pts,
          sprintf('امتیاز هدیه اتوماسیون: %s', $auto['name']),
          'campaign',
          array(
            'source'          => 'crm_automation',
            'reference_type'  => 'automation',
            'reference_id'    => (int) $auto['id'],
            'idempotency_key' => 'crm_auto_' . $lid,
          )
        );
        if (is_wp_error($res)) {
          $status = 'failed';
          $note = $res->get_error_message();
        } else {
          $note = sprintf('%d امتیاز باشگاه مشتریان اعطا شد', $pts);
        }
      } else {
        $note = $is_test ? sprintf('شبیه‌سازی اعطای %d امتیاز (حالت تست)', $pts) : 'مقدار امتیاز ۰ است';
      }
    } elseif ($action === 'assign_segment') {
      $seg_slug = sanitize_key((string) ($cfg['assign_segment_slug'] ?? ''));
      if ($seg_slug !== '') {
        $sid = (int) $wpdb->get_var($wpdb->prepare("SELECT id FROM {$tables['segments']} WHERE slug = %s LIMIT 1", $seg_slug));
        if ($sid > 0) {
          $exists = $wpdb->get_var($wpdb->prepare("SELECT id FROM {$tables['segment_members']} WHERE segment_id = %d AND user_id = %d AND is_current = 1", $sid, $uid));
          if (!$exists) {
            $wpdb->insert($tables['segment_members'], array(
              'segment_id' => $sid,
              'user_id'    => $uid,
              'is_current' => 1,
              'joined_at'  => current_time('mysql', true),
              'is_test'    => $is_test,
            ));
          }
          $note = 'به گروه ' . $seg_slug . ' اضافه شد';
        }
      }
    }

    $wpdb->update($tables['automation_logs'], array(
      'status'      => $status,
      'result_note' => mb_substr($note, 0, 250),
      'executed_at' => current_time('mysql', true),
    ), array('id' => $lid));

    if ($status === 'executed') {
      $wpdb->query($wpdb->prepare(
        "UPDATE {$tables['automations']} SET executions_count = executions_count + 1 WHERE id = %d",
        (int) $auto['id']
      ));
    }
    return $status === 'executed';
  } finally {
    zabilo_crm_release_lock($lock);
  }
}

/**
 * Cron worker: execute due delayed workflows + scan inactivity/points_expiring/birthday triggers.
 */
function zabilo_crm_run_automation_cron() {
  global $wpdb;
  $settings = zabilo_get_crm_settings();
  if (empty($settings['enabled']) || empty($settings['automations_enabled'])) {
    return 0;
  }
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $now = current_time('mysql', true);
  $batch = max(10, min(200, (int) ($settings['automation_batch_size'] ?? 50)));

  $due_ids = $wpdb->get_col($wpdb->prepare(
    "SELECT id FROM {$tables['automation_logs']}
     WHERE status = 'pending' AND scheduled_for <= %s
     ORDER BY scheduled_for ASC LIMIT %d",
    $now, $batch
  ));
  $executed = 0;
  foreach ((array) $due_ids as $lid) {
    if (zabilo_crm_execute_automation_log(absint($lid))) {
      $executed++;
    }
  }

  // 1) Scan inactivity workflows idempotently per month window
  $inact_autos = $wpdb->get_results(
    "SELECT * FROM {$tables['automations']} WHERE trigger_event = 'inactivity' AND is_active = 1",
    ARRAY_A
  );
  $period_tag = gmdate('Y_m');
  foreach ((array) $inact_autos as $auto) {
    $cond = json_decode((string) ($auto['conditions_json'] ?? '{}'), true);
    $min_days = max(1, (int) ($cond['inactivity_days'] ?? 30));
    $uids = $wpdb->get_col($wpdb->prepare(
      "SELECT user_id FROM {$tables['profiles']}
       WHERE successful_orders >= 1 AND days_since_last_order >= %d
       LIMIT %d",
      $min_days, $batch
    ));
    foreach ((array) $uids as $uid_raw) {
      zabilo_crm_trigger_event('inactivity', absint($uid_raw), 'inactivity_' . $min_days . '_' . $period_tag);
    }
  }

  // 2) Scan birthday workflows using Loyalty birthdays table (supports Jalali + leap years + offset days)
  $bday_autos = $wpdb->get_results(
    "SELECT * FROM {$tables['automations']} WHERE trigger_event = 'birthday' AND is_active = 1",
    ARRAY_A
  );
  if (!empty($bday_autos) && function_exists('zabilo_loyalty_p3_tables') && function_exists('zabilo_gregorian_to_jalali')) {
    if (function_exists('zabilo_ensure_loyalty_phase3_tables')) {
      zabilo_ensure_loyalty_phase3_tables();
    }
    $lt_p3 = zabilo_loyalty_p3_tables();
    $base_ts = current_time('timestamp');
    foreach ((array) $bday_autos as $auto) {
      $cond = json_decode((string) ($auto['conditions_json'] ?? '{}'), true);
      $offset = max(0, min(30, (int) ($cond['birthday_offset_days'] ?? 0)));
      $target_ts = $base_ts + ($offset * DAY_IN_SECONDS);
      $ty = (int) gmdate('Y', $target_ts);
      $tm = (int) gmdate('n', $target_ts);
      $td = (int) gmdate('j', $target_ts);
      $tj = zabilo_gregorian_to_jalali($ty, $tm, $td);
      $tjy = (int) ($tj['year'] ?? 1405);
      $tjm = (int) ($tj['month'] ?? 1);
      $tjd = (int) ($tj['day'] ?? 1);
      $is_leap = function_exists('zabilo_is_jalali_leap_year') ? zabilo_is_jalali_leap_year($tjy) : false;

      $greg_uids = $wpdb->get_col($wpdb->prepare(
        "SELECT user_id FROM {$lt_p3['birthdays']} WHERE calendar_type = 'gregorian' AND birth_month = %d AND birth_day = %d LIMIT %d",
        $tm, $td, $batch
      ));
      if ($tjm === 12 && $tjd === 29 && !$is_leap) {
        $jal_uids = $wpdb->get_col($wpdb->prepare(
          "SELECT user_id FROM {$lt_p3['birthdays']} WHERE calendar_type = 'jalali' AND birth_month = 12 AND birth_day IN (29, 30) LIMIT %d",
          $batch
        ));
      } else {
        $jal_uids = $wpdb->get_col($wpdb->prepare(
          "SELECT user_id FROM {$lt_p3['birthdays']} WHERE calendar_type = 'jalali' AND birth_month = %d AND birth_day = %d LIMIT %d",
          $tjm, $tjd, $batch
        ));
      }
      $seen = array();
      foreach (array_merge((array) $greg_uids, (array) $jal_uids) as $uid_raw) {
        $uid_clean = absint($uid_raw);
        if ($uid_clean <= 0 || isset($seen[$uid_clean])) continue;
        $seen[$uid_clean] = true;
        zabilo_crm_trigger_event('birthday', $uid_clean, 'bday_' . $tjy . '_off' . $offset, array('birthday_offset_days' => $offset));
      }
    }
  }

  // 3) Scan points_expiring workflows using central Loyalty transactions table
  $exp_autos = $wpdb->get_results(
    "SELECT * FROM {$tables['automations']} WHERE trigger_event = 'points_expiring' AND is_active = 1",
    ARRAY_A
  );
  if (!empty($exp_autos) && function_exists('zabilo_loyalty_tables')) {
    $lt = zabilo_loyalty_tables();
    $week_tag = gmdate('o_W');
    $now_ts = time();
    foreach ((array) $exp_autos as $auto) {
      $cond = json_decode((string) ($auto['conditions_json'] ?? '{}'), true);
      $warn_days = max(1, min(60, (int) ($cond['expiry_warn_days'] ?? 7)));
      $warn_until = gmdate('Y-m-d H:i:s', $now_ts + ($warn_days * DAY_IN_SECONDS));
      $uids = $wpdb->get_col($wpdb->prepare(
        "SELECT DISTINCT t.user_id
         FROM {$lt['txs']} t
         INNER JOIN {$lt['accounts']} a ON a.user_id = t.user_id
         WHERE t.points > 0
           AND t.expired_flag = 0
           AND t.expires_at IS NOT NULL
           AND t.expires_at > %s
           AND t.expires_at <= %s
           AND a.points_balance > 0
         LIMIT %d",
        $now, $warn_until, $batch
      ));
      foreach ((array) $uids as $uid_raw) {
        zabilo_crm_trigger_event('points_expiring', absint($uid_raw), 'expwarn_' . $warn_days . '_' . $week_tag, array('expiry_warn_days' => $warn_days));
      }
    }
  }

  return $executed;
}
