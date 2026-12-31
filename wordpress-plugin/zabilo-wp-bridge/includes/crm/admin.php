<?php
/**
 * Zabilo Phase 3 — WordPress Admin Submenu: بازاریابی هوشمند (slug: zabilo-smart-crm)
 * Lives strictly under the existing zabilo-app-bridge admin menu.
 */

if (!defined('ABSPATH')) {
  exit;
}

add_action('admin_menu', function () {
  add_submenu_page(
    'zabilo-app-bridge',
    'بازاریابی هوشمند زبیلو',
    'بازاریابی هوشمند',
    'manage_options',
    'zabilo-smart-crm',
    'zabilo_render_smart_crm_admin_page'
  );
}, 25);

add_action('wp_ajax_zabilo_crm_search_users', 'zabilo_crm_ajax_search_users');

function zabilo_crm_ajax_search_users() {
  if (!current_user_can('manage_options')) {
    wp_send_json_error(array('message' => 'دسترسی غیرمجاز.'), 403);
  }
  check_ajax_referer('zabilo_crm_user_search_nonce', 'nonce');

  $raw_q = trim(sanitize_text_field((string) wp_unslash($_POST['q'] ?? $_GET['q'] ?? '')));
  // Normalize Persian & Arabic digits to ASCII so pasting ۰۹۱۲... matches user_login/billing_phone
  $raw_q = strtr($raw_q, array(
    '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
    '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
    '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4',
    '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
  ));

  if (mb_strlen($raw_q) < 2 && !ctype_digit($raw_q)) {
    wp_send_json_success(array('users' => array()));
  }
  if ($raw_q === '') {
    wp_send_json_success(array('users' => array()));
  }

  global $wpdb;
  $like = '%' . $wpdb->esc_like($raw_q) . '%';
  $digits_only = preg_replace('/\D+/', '', $raw_q);
  $phone_variants = array($like);
  if ($digits_only !== '' && strlen($digits_only) >= 3) {
    $phone_variants[] = '%' . $wpdb->esc_like($digits_only) . '%';
    if (strpos($digits_only, '98') === 0 && strlen($digits_only) > 4) {
      $local_phone = '0' . substr($digits_only, 2);
      $phone_variants[] = '%' . $wpdb->esc_like($local_phone) . '%';
    } elseif (strpos($digits_only, '9') === 0 && strlen($digits_only) >= 9) {
      $phone_variants[] = '%' . $wpdb->esc_like('0' . $digits_only) . '%';
    }
  }
  $phone_variants = array_values(array_unique($phone_variants));

  $where_parts = array(
    'u.user_login LIKE %s',
    'u.display_name LIKE %s',
    'u.user_email LIKE %s',
    "(bp.meta_value IS NOT NULL AND bp.meta_value LIKE %s)",
    "(fn.meta_value IS NOT NULL AND fn.meta_value LIKE %s)",
    "(ln.meta_value IS NOT NULL AND ln.meta_value LIKE %s)",
  );
  $params = array($like, $like, $like, $like, $like, $like);

  foreach ($phone_variants as $pv) {
    if ($pv !== $like) {
      $where_parts[] = 'u.user_login LIKE %s';
      $params[] = $pv;
      $where_parts[] = '(bp.meta_value IS NOT NULL AND bp.meta_value LIKE %s)';
      $params[] = $pv;
    }
  }
  if (ctype_digit($raw_q) && strlen($raw_q) <= 9) {
    $where_parts[] = 'u.ID = %d';
    $params[] = absint($raw_q);
  }

  $sql = "SELECT DISTINCT u.ID, u.user_login, u.display_name, u.user_email,
                 bp.meta_value AS billing_phone,
                 fn.meta_value AS first_name,
                 ln.meta_value AS last_name
          FROM {$wpdb->users} u
          LEFT JOIN {$wpdb->usermeta} bp ON (bp.user_id = u.ID AND bp.meta_key = 'billing_phone')
          LEFT JOIN {$wpdb->usermeta} fn ON (fn.user_id = u.ID AND fn.meta_key = 'first_name')
          LEFT JOIN {$wpdb->usermeta} ln ON (ln.user_id = u.ID AND ln.meta_key = 'last_name')
          WHERE " . implode(' OR ', $where_parts) . "
          ORDER BY u.ID DESC
          LIMIT 15";

  $rows = $wpdb->get_results($wpdb->prepare($sql, $params), ARRAY_A);
  $users = array();
  foreach ((array) $rows as $row) {
    $uid = (int) ($row['ID'] ?? 0);
    if ($uid <= 0) continue;
    $full_name = trim(((string) ($row['first_name'] ?? '')) . ' ' . ((string) ($row['last_name'] ?? '')));
    if ($full_name === '') {
      $full_name = trim((string) ($row['display_name'] ?? ''));
    }
    $phone = trim((string) ($row['billing_phone'] ?? ''));
    if ($phone === '') {
      $phone = trim((string) ($row['user_login'] ?? ''));
    }
    if (function_exists('zabilo_normalize_iran_phone')) {
      $norm = zabilo_normalize_iran_phone($phone);
      if ($norm !== '') {
        $phone = $norm;
      }
    }
    $opt_in = function_exists('zabilo_crm_get_marketing_opt_in')
      ? zabilo_crm_get_marketing_opt_in($uid)
      : true;

    $users[] = array(
      'id'             => $uid,
      'username'       => (string) ($row['user_login'] ?? ''),
      'name'           => $full_name !== '' ? $full_name : 'کاربر بدون نام',
      'phone'          => $phone,
      'marketingOptIn' => (bool) $opt_in,
    );
  }

  wp_send_json_success(array('users' => $users));
}

function zabilo_render_smart_crm_admin_page() {
  if (!current_user_can('manage_options')) {
    return;
  }
  zabilo_ensure_crm_tables();
  $notice = '';
  $notice_type = 'success';

  if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    $current = zabilo_get_crm_settings();

    if (isset($_POST['zabilo_crm_save_settings'])) {
      check_admin_referer('zabilo_crm_settings_nonce');
      $updated = array_merge($current, array(
        'enabled'                 => !empty($_POST['enabled']),
        'intelligence_enabled'    => !empty($_POST['intelligence_enabled']),
        'segments_enabled'        => !empty($_POST['segments_enabled']),
        'rfm_enabled'             => !empty($_POST['rfm_enabled']),
        'churn_enabled'           => !empty($_POST['churn_enabled']),
        'automations_enabled'     => !empty($_POST['automations_enabled']),
        'recommendations_enabled' => !empty($_POST['recommendations_enabled']),
        'winback_enabled'         => !empty($_POST['winback_enabled']),
        'notifications_enabled'   => !empty($_POST['notifications_enabled']),
      ));
      update_option(ZABILO_CRM_SETTINGS_OPTION, zabilo_crm_sanitize_settings($updated), true);
      $notice = 'تنظیمات بازاریابی هوشمند با موفقیت ذخیره شد.';
    } elseif (isset($_POST['zabilo_crm_save_rfm'])) {
      check_admin_referer('zabilo_crm_rfm_nonce');
      $updated = array_merge($current, array(
        'rfm_r_days'   => wp_unslash($_POST['rfm_r_days'] ?? ''),
        'rfm_f_orders' => wp_unslash($_POST['rfm_f_orders'] ?? ''),
        'rfm_m_toman'  => wp_unslash($_POST['rfm_m_toman'] ?? ''),
      ));
      update_option(ZABILO_CRM_SETTINGS_OPTION, zabilo_crm_sanitize_settings($updated), true);
      $notice = 'آستانه‌های RFM به‌روزرسانی شدند.';
    } elseif (isset($_POST['zabilo_crm_save_churn'])) {
      check_admin_referer('zabilo_crm_churn_nonce');
      $updated = array_merge($current, array(
        'churn_cooling_days'        => wp_unslash($_POST['churn_cooling_days'] ?? 30),
        'churn_inactive_days'       => wp_unslash($_POST['churn_inactive_days'] ?? 60),
        'churn_critical_days'       => wp_unslash($_POST['churn_critical_days'] ?? 120),
        'churn_interval_multiplier' => wp_unslash($_POST['churn_interval_multiplier'] ?? 2.0),
      ));
      update_option(ZABILO_CRM_SETTINGS_OPTION, zabilo_crm_sanitize_settings($updated), true);
      $notice = 'آستانه‌های تشخیص ریزش ذخیره شد.';
    } elseif (isset($_POST['zabilo_crm_save_rec_placements'])) {
      check_admin_referer('zabilo_crm_rec_nonce');
      $updated = array_merge($current, array(
        'rec_home'          => !empty($_POST['rec_home']),
        'rec_product'       => !empty($_POST['rec_product']),
        'rec_cart'          => !empty($_POST['rec_cart']),
        'rec_loyalty'       => !empty($_POST['rec_loyalty']),
        'rec_notifications' => !empty($_POST['rec_notifications']),
      ));
      update_option(ZABILO_CRM_SETTINGS_OPTION, zabilo_crm_sanitize_settings($updated), true);
      $notice = 'محل‌های نمایش پیشنهادهای هوشمند محصول به‌روزرسانی شد.';
    } elseif (isset($_POST['zabilo_crm_run_sync'])) {
      check_admin_referer('zabilo_crm_sync_nonce');
      $synced = zabilo_crm_sync_batch_profiles(100);
      $notice = sprintf('همگام‌سازی دسته‌ای انجام شد (%d پروفایل بررسی شد).', (int) $synced);
    } elseif (isset($_POST['zabilo_crm_save_segment'])) {
      check_admin_referer('zabilo_crm_segment_nonce');
      $res = zabilo_crm_save_segment($_POST);
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'گروه مشتریان ذخیره شد.'; }
    } elseif (isset($_POST['zabilo_crm_delete_segment'])) {
      check_admin_referer('zabilo_crm_segment_del_nonce');
      $res = zabilo_crm_delete_segment($_POST['segment_id'] ?? 0);
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'گروه مشتریان حذف شد.'; }
    } elseif (isset($_POST['zabilo_crm_refresh_segments'])) {
      check_admin_referer('zabilo_crm_refresh_segments_nonce');
      $cnt = zabilo_crm_refresh_all_segments();
      $notice = sprintf('عضویت %d گروه مشتریان با حفظ تاریخچه بازمحاسبه شد.', (int) $cnt);
    } elseif (isset($_POST['zabilo_crm_save_automation'])) {
      check_admin_referer('zabilo_crm_auto_nonce');
      $is_editing_auto = !empty($_POST['id']) && absint($_POST['id']) > 0;
      $res = zabilo_crm_save_automation(wp_unslash($_POST));
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = $is_editing_auto ? 'گردش‌کار اتوماسیون ویرایش شد.' : 'گردش‌کار اتوماسیون ثبت شد.'; }
    } elseif (isset($_POST['zabilo_crm_toggle_automation'])) {
      check_admin_referer('zabilo_crm_auto_toggle_nonce');
      $next_state = zabilo_crm_toggle_automation($_POST['automation_id'] ?? 0);
      if ($next_state === false) { $notice = 'گردش‌کار یافت نشد.'; $notice_type = 'error'; }
      else { $notice = $next_state === 1 ? 'گردش‌کار فعال شد.' : 'گردش‌کار غیرفعال شد.'; }
    } elseif (isset($_POST['zabilo_crm_delete_automation'])) {
      check_admin_referer('zabilo_crm_auto_del_nonce');
      zabilo_crm_delete_automation($_POST['automation_id'] ?? 0);
      $notice = 'گردش‌کار حذف شد.';
    } elseif (isset($_POST['zabilo_crm_save_winback'])) {
      check_admin_referer('zabilo_crm_wb_nonce');
      $res = zabilo_crm_save_winback_campaign($_POST);
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'کمپین بازگشت مشتری ذخیره شد.'; }
    } elseif (isset($_POST['zabilo_crm_delete_winback'])) {
      check_admin_referer('zabilo_crm_wb_del_nonce');
      zabilo_crm_delete_winback_campaign($_POST['campaign_id'] ?? 0);
      $notice = 'کمپین بازگشت حذف شد.';
    } elseif (isset($_POST['zabilo_crm_enroll_winback'])) {
      check_admin_referer('zabilo_crm_wb_enroll_nonce');
      $res = zabilo_crm_enroll_user_in_winback($_POST['campaign_id'] ?? 0, $_POST['user_id'] ?? 0);
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = !empty($res['duplicate']) ? 'این کاربر قبلاً در این کمپین ثبت شده است.' : 'کاربر با موفقیت وارد کمپین Win-Back شد.'; }
    } elseif (isset($_POST['zabilo_crm_anonymize_user'])) {
      check_admin_referer('zabilo_crm_privacy_nonce');
      $res = zabilo_crm_anonymize_user_data($_POST['privacy_user_id'] ?? 0);
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'داده‌های CRM کاربر پاک‌سازی شد (سفارش‌ها، کیف پول و باشگاه مشتریان دست‌نخورده ماندند).'; }
    } elseif (isset($_POST['zabilo_crm_generate_sandbox'])) {
      check_admin_referer('zabilo_crm_sandbox_nonce');
      $cnt = zabilo_crm_generate_test_sandbox(30);
      $notice = sprintf('%d پروفایل آزمایشی ساخته شد.', (int) $cnt);
    } elseif (isset($_POST['zabilo_crm_purge_sandbox'])) {
      check_admin_referer('zabilo_crm_sandbox_nonce');
      $rem = zabilo_crm_purge_test_sandbox();
      $notice = sprintf('%d رکورد آزمایشی پاک‌سازی شد.', (int) $rem);
    } elseif (isset($_POST['zabilo_crm_send_notif'])) {
      check_admin_referer('zabilo_crm_notif_nonce');
      $want_push_post = !empty($_POST['send_push']) || ((string) ($_POST['zabilo_send_push_flag'] ?? '') === '1');
      $post_uid = !empty($_POST['user_id']) ? absint($_POST['user_id']) : 0;
      $res = zabilo_crm_create_notification($_POST);
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      elseif (is_array($res) && !empty($res['skipped'])) { $notice = 'کاربر دریافت اعلان تبلیغاتی را غیرفعال کرده است.'; $notice_type = 'warning'; }
      else {
        $nid_int = is_numeric($res) ? (int) $res : 0;
        $notice = 'اعلان درون‌برنامه‌ای ثبت و منتشر شد.';
        $pr = function_exists('zabilo_crm_get_last_push_result') ? zabilo_crm_get_last_push_result() : null;

        // Safety fallback: if checkbox was sent in POST but create_notification left last_push_result null
        // (e.g. stale notifications.php / OPcache mismatch), dispatch FCM directly once here.
        if ($want_push_post && !is_array($pr) && function_exists('zabilo_crm_dispatch_fcm_push')) {
          $notif_type_post = sanitize_key((string) ($_POST['notif_type'] ?? 'offer'));
          $essential_types = function_exists('zabilo_crm_essential_notif_types') ? zabilo_crm_essential_notif_types() : array('order', 'security');
          $pr = zabilo_crm_dispatch_fcm_push($post_uid, array(
            'id'          => $nid_int,
            'type'        => $notif_type_post,
            'title'       => sanitize_text_field((string) wp_unslash($_POST['title'] ?? '')),
            'body'        => sanitize_textarea_field((string) wp_unslash($_POST['body'] ?? '')),
            'imageUrl'    => esc_url_raw((string) ($_POST['image_url'] ?? '')),
            'targetUrl'   => esc_url_raw((string) ($_POST['target_url'] ?? '')),
            'targetSeg'   => sanitize_key((string) ($_POST['target_segment_slug'] ?? '')),
            'isEssential' => in_array($notif_type_post, $essential_types, true),
            'isTest'      => !empty($_POST['is_test']),
            'sendPush'    => true,
          ));
          if (function_exists('zabilo_crm_record_push_log') && $nid_int > 0) {
            zabilo_crm_record_push_log($nid_int, $pr);
          }
        }

        if (is_array($pr)) {
          if (!empty($pr['skipped'])) {
            $notice .= ' پوش ارسال نشد: ' . ($pr['message'] ?? '');
            $notice_type = 'warning';
          } elseif (!empty($pr['success'])) {
            $notice .= sprintf(' پوش اندروید ارسال شد (%d موفق، %d ناموفق).', (int) ($pr['sent'] ?? 0), (int) ($pr['failed'] ?? 0));
          } else {
            $notice .= ' خطا در ارسال پوش: ' . ($pr['message'] ?? 'نامشخص');
            $notice_type = 'warning';
          }
        } elseif ($want_push_post) {
          $notice .= ' خطا: تیک پوش ارسال شد اما تابع ارسال پوش (zabilo_crm_dispatch_fcm_push) در فایل includes/crm/notifications.php در دسترس نیست. لطفاً کش PHP/OPcache هاست را خالی کرده و افزونه را مجدداً جایگزین کنید.';
          $notice_type = 'error';
        } else {
          $push_ready_now = function_exists('zabilo_crm_push_plugin_available') && zabilo_crm_push_plugin_available();
          $notice .= $push_ready_now
            ? ' توجه: گزینه «ارسال هم‌زمان به پوش نوتیفیکیشن اندروید (FCM)» تیک نخورده بود؛ بنابراین فقط در صندوق اعلان‌های داخل اپلیکیشن (آیکون زنگ) ثبت شد و پوش اندروید ارسال نشد.'
            : ' توجه: افزونه zabilo-push-notifications فعال نیست؛ بنابراین پوش اندروید ارسال نشد.';
          $notice_type = 'warning';
        }
        $notice .= sprintf(
          ' [شناسه: #%d | کاربر: %s | send_push: %s | flag: %s]',
          $nid_int,
          $post_uid > 0 ? ('#' . $post_uid) : 'همه/گروه',
          !empty($_POST['send_push']) ? '1' : '0',
          ((string) ($_POST['zabilo_send_push_flag'] ?? '') === '1') ? '1' : '0'
        );
        $crm_cfg_now = zabilo_get_crm_settings();
        if (empty($crm_cfg_now['enabled']) || empty($crm_cfg_now['notifications_enabled'])) {
          $notice .= ' هشدار مهم: ماژول «بازاریابی هوشمند» یا «اعلان‌های درون‌برنامه‌ای» در تب داشبورد غیرفعال است؛ تا وقتی فعال نشوند، این اعلان در صندوق زنگ اپلیکیشن هم نمایش داده نمی‌شود.';
          $notice_type = 'warning';
        }
      }
    }
  }

  $settings = zabilo_get_crm_settings();
  $tabs = array(
    'dashboard'       => 'داشبورد',
    'customers'       => 'مشتریان',
    'segments'        => 'گروه‌بندی‌ها',
    'rfm'             => 'تحلیل RFM',
    'churn'           => 'تشخیص ریزش',
    'automations'     => 'اتوماسیون',
    'winback'         => 'کمپین بازگشت',
    'recommendations' => 'پیشنهاد محصول',
    'reports'         => 'اعلان‌ها و تست',
  );
  $active_tab = sanitize_key((string) ($_GET['tab'] ?? 'dashboard'));
  if (!isset($tabs[$active_tab])) $active_tab = 'dashboard';
  $days = max(7, min(365, absint($_GET['days'] ?? 30)));
  $include_test = !empty($_GET['include_test']);
  ?>
  <style>
    .zabilo-crm-wrap { max-width: 1240px; }
    .zabilo-crm-wrap .zabilo-crm-head { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; margin:10px 0 14px; }
    .zabilo-crm-wrap .zabilo-crm-head h1 { margin:0; padding:0; font-size:22px; font-weight:700; color:#0f172a; }
    .zabilo-crm-wrap .zabilo-crm-head p { margin:4px 0 0; color:#64748b; font-size:13px; }
    .zabilo-crm-wrap .nav-tab-wrapper { border-bottom:1px solid #dcdcde; margin-bottom:18px; display:flex; flex-wrap:wrap; gap:4px; padding:0; }
    .zabilo-crm-wrap .nav-tab { margin:0; border:1px solid transparent; border-bottom:2px solid transparent; border-radius:8px 8px 0 0; background:transparent; color:#475569; font-weight:500; padding:9px 14px; transition:all .15s ease; }
    .zabilo-crm-wrap .nav-tab:hover { background:#f1f5f9; color:#0f172a; }
    .zabilo-crm-wrap .nav-tab-active, .zabilo-crm-wrap .nav-tab-active:hover { background:#fff; color:#0f7b33; border-color:#dcdcde #dcdcde #fff; border-top:2px solid #0f7b33; font-weight:700; }
    .zabilo-crm-card { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:18px 20px; margin-bottom:16px; box-shadow:0 1px 2px rgba(15,23,42,.04); }
    .zabilo-crm-card h3 { margin:0 0 12px; font-size:15px; font-weight:700; color:#0f172a; }
    .zabilo-crm-card-sub { margin:-6px 0 14px; font-size:12.5px; color:#64748b; line-height:1.7; }
    .zabilo-crm-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(175px,1fr)); gap:12px; margin-bottom:18px; }
    .zabilo-crm-kpi { background:#fff; border:1px solid #e2e8f0; border-top:3px solid #cbd5e1; border-radius:10px; padding:14px 16px; box-shadow:0 1px 2px rgba(15,23,42,.03); }
    .zabilo-crm-kpi-label { font-size:12px; color:#64748b; margin-bottom:6px; }
    .zabilo-crm-kpi-value { font-size:20px; font-weight:700; color:#0f172a; }
    .zabilo-crm-toggle-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:10px; margin-bottom:16px; }
    .zabilo-crm-toggle { display:flex; align-items:center; gap:8px; padding:9px 12px; border:1px solid #e2e8f0; border-radius:8px; background:#f8fafc; font-size:13px; color:#1e293b; }
    .zabilo-crm-field-label { display:block; font-weight:600; font-size:13px; color:#1e293b; margin-bottom:4px; }
    .zabilo-crm-wrap input[type="text"], .zabilo-crm-wrap input[type="number"], .zabilo-crm-wrap select, .zabilo-crm-wrap textarea { border-color:#cbd5e1; border-radius:7px; padding:6px 10px; }
    .zabilo-crm-wrap .button-primary { background:#0f7b33; border-color:#0f7b33; border-radius:7px; padding:2px 16px; min-height:36px; font-weight:600; }
    .zabilo-crm-wrap .button-primary:hover, .zabilo-crm-wrap .button-primary:focus { background:#0c662a; border-color:#0c662a; }
    .zabilo-crm-wrap .widefat { border:1px solid #e2e8f0; border-radius:10px; overflow:hidden; }
    .zabilo-crm-wrap .widefat th { background:#f8fafc; font-weight:600; color:#334155; }
    .zabilo-crm-badge { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600; background:#f1f5f9; color:#475569; }
    .zabilo-crm-badge-ok { background:#ecfdf5; color:#047857; }
    .zabilo-crm-badge-warn { background:#fffbeb; color:#b45309; }
    .zabilo-crm-badge-err { background:#fef2f2; color:#b91c1c; }
    .zabilo-crm-filterbar { display:flex; gap:10px; align-items:center; flex-wrap:wrap; background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:10px 14px; margin-bottom:16px; }
    .zabilo-crm-table-scroll { overflow-x:auto; }
  </style>
  <div class="wrap zabilo-crm-wrap" dir="rtl">
    <div class="zabilo-crm-head">
      <div>
        <h1>بازاریابی هوشمند زبیلو</h1>
        <p>مدیریت مشتریان، گروه‌بندی، کمپین‌های بازگشت و ارسال اعلان‌ها</p>
      </div>
    </div>
    <?php if ($notice !== '') : ?>
      <div class="notice notice-<?php echo esc_attr($notice_type); ?> is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
    <?php endif; ?>
    <nav class="nav-tab-wrapper">
      <?php foreach ($tabs as $slug => $label) : ?>
        <a href="<?php echo esc_url(admin_url('admin.php?page=zabilo-smart-crm&tab=' . $slug)); ?>" class="nav-tab <?php echo $active_tab === $slug ? 'nav-tab-active' : ''; ?>"><?php echo esc_html($label); ?></a>
      <?php endforeach; ?>
    </nav>
    <?php
    switch ($active_tab) {
      case 'customers':       zabilo_crm_render_tab_customers(); break;
      case 'segments':        zabilo_crm_render_tab_segments(); break;
      case 'rfm':             zabilo_crm_render_tab_rfm($settings); break;
      case 'churn':           zabilo_crm_render_tab_churn($settings); break;
      case 'automations':     zabilo_crm_render_tab_automations(); break;
      case 'winback':         zabilo_crm_render_tab_winback(); break;
      case 'recommendations': zabilo_crm_render_tab_recommendations($settings); break;
      case 'reports':         zabilo_crm_render_tab_reports(); break;
      default:                zabilo_crm_render_tab_dashboard($settings, $days, $include_test); break;
    }
    ?>
  </div>
  <?php
}
