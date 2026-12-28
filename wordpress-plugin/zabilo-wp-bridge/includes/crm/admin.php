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
      $notice = 'تنظیمات ماژول بازاریابی هوشمند با موفقیت ذخیره شد.';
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
      $res = zabilo_crm_save_automation($_POST);
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'گردش‌کار اتوماسیون ثبت شد.'; }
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
      $notice = sprintf('%d پروفایل آزمایشی ایزوله (is_test=1) ساخته شد.', (int) $cnt);
    } elseif (isset($_POST['zabilo_crm_purge_sandbox'])) {
      check_admin_referer('zabilo_crm_sandbox_nonce');
      $rem = zabilo_crm_purge_test_sandbox();
      $notice = sprintf('%d رکورد آزمایشی پاک‌سازی شد.', (int) $rem);
    } elseif (isset($_POST['zabilo_crm_send_notif'])) {
      check_admin_referer('zabilo_crm_notif_nonce');
      $res = zabilo_crm_create_notification($_POST);
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      elseif (is_array($res) && !empty($res['skipped'])) { $notice = 'کاربر دریافت اعلان تبلیغاتی را غیرفعال کرده است.'; $notice_type = 'warning'; }
      else { $notice = 'اعلان درون‌برنامه‌ای ثبت و منتشر شد.'; }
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
    'winback'         => 'کمپین Win-Back',
    'recommendations' => 'پیشنهاد محصول',
    'reports'         => 'گزارش‌ها و تست',
  );
  $active_tab = sanitize_key((string) ($_GET['tab'] ?? 'dashboard'));
  if (!isset($tabs[$active_tab])) $active_tab = 'dashboard';
  $days = max(7, min(365, absint($_GET['days'] ?? 30)));
  $include_test = !empty($_GET['include_test']);
  ?>
  <div class="wrap" dir="rtl">
    <h1>بازاریابی هوشمند زبیلو (Smart CRM — Phase 3)</h1>
    <?php if ($notice !== '') : ?>
      <div class="notice notice-<?php echo esc_attr($notice_type); ?> is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
    <?php endif; ?>
    <nav class="nav-tab-wrapper" style="margin-bottom:16px;">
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
