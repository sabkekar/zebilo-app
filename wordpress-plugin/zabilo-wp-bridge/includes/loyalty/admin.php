<?php
/**
 * Zabilo Loyalty Club — WordPress Admin Management & Reports Page (9 Independent Tabs)
 * Independent section inside the existing Zabilo App Bridge plugin.
 */

if (!defined('ABSPATH')) {
  exit;
}

add_action('admin_menu', function () {
  add_submenu_page(
    'zabilo-app-bridge',
    'باشگاه مشتریان زبیلو',
    'باشگاه مشتریان',
    'manage_options',
    'zabilo-loyalty-club',
    'zabilo_render_loyalty_club_admin_page'
  );
}, 20);

function zabilo_loyalty_tx_label_fa($type) {
  $map = array(
    'earn'       => 'دریافت امتیاز خرید',
    'redeem'     => 'مصرف امتیاز (تخفیف)',
    'revoke'     => 'ابطال/اصلاح (مرجوعی یا لغو)',
    'restore'    => 'بازگشت امتیاز مصرف‌شده',
    'expire'     => 'انقضای اعتبار',
    'adjust'     => 'تعدیل دستی مدیر',
    'mission'    => 'پاداش مأموریت',
    'campaign'   => 'پاداش کمپین تشویقی',
    'reward'     => 'دریافت/هدیه جایزه',
    'tier_bonus' => 'مزایای سطح عضویت',
  );
  return $map[$type] ?? (string) $type;
}

function zabilo_render_loyalty_club_admin_page() {
  if (!current_user_can('manage_options')) {
    return;
  }

  zabilo_ensure_loyalty_tables();
  $notice = '';
  $notice_type = 'success';

  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (isset($_POST['zabilo_loyalty_save_settings'])) {
      check_admin_referer('zabilo_loyalty_settings_nonce');
      $raw = array(
        'enabled'                     => !empty($_POST['enabled']),
        'club_title'                  => wp_unslash($_POST['club_title'] ?? ''),
        'club_description'            => wp_unslash($_POST['club_description'] ?? ''),
        'earn_amount_step_toman'      => wp_unslash($_POST['earn_amount_step_toman'] ?? 100000),
        'earn_points_per_step'        => wp_unslash($_POST['earn_points_per_step'] ?? 10),
        'min_order_amount_toman'      => wp_unslash($_POST['min_order_amount_toman'] ?? 0),
        'max_points_per_order'        => wp_unslash($_POST['max_points_per_order'] ?? 0),
        'included_category_ids'       => wp_unslash($_POST['included_category_ids'] ?? ''),
        'excluded_category_ids'       => wp_unslash($_POST['excluded_category_ids'] ?? ''),
        'included_product_ids'        => wp_unslash($_POST['included_product_ids'] ?? ''),
        'excluded_product_ids'        => wp_unslash($_POST['excluded_product_ids'] ?? ''),
        'points_expiry_days'          => wp_unslash($_POST['points_expiry_days'] ?? 180),
        'redeem_points_step'          => wp_unslash($_POST['redeem_points_step'] ?? 100),
        'redeem_toman_per_step'       => wp_unslash($_POST['redeem_toman_per_step'] ?? 10000),
        'min_redeem_points'           => wp_unslash($_POST['min_redeem_points'] ?? 100),
        'max_redeem_points_per_order' => wp_unslash($_POST['max_redeem_points_per_order'] ?? 0),
        'max_redeem_percent_of_order' => wp_unslash($_POST['max_redeem_percent_of_order'] ?? 30),
        'max_redeem_toman_per_order'  => wp_unslash($_POST['max_redeem_toman_per_order'] ?? 0),
        'tiers_enabled'               => !empty($_POST['tiers_enabled']),
        'tier_evaluation_metric'      => wp_unslash($_POST['tier_evaluation_metric'] ?? 'qualifying_spent'),
        'tier_validity_days'          => wp_unslash($_POST['tier_validity_days'] ?? 365),
        'campaigns_enabled'           => !empty($_POST['campaigns_enabled']),
        'campaign_stacking_mode'      => wp_unslash($_POST['campaign_stacking_mode'] ?? 'best_only'),
        'missions_enabled'            => !empty($_POST['missions_enabled']),
        'rewards_enabled'             => !empty($_POST['rewards_enabled']),
        'profile_completion_enabled'  => !empty($_POST['profile_completion_enabled']),
        'profile_completion_points'   => wp_unslash($_POST['profile_completion_points'] ?? 50),
      );
      $clean = zabilo_loyalty_sanitize_settings($raw);
      update_option(ZABILO_LOYALTY_SETTINGS_OPTION, $clean, true);
      $notice = 'تنظیمات باشگاه مشتریان با موفقیت ذخیره شد. تنظیمات کش‌بک کیف پول مستقل باقی مانده است.';
    } elseif (isset($_POST['zabilo_loyalty_save_tier'])) {
      check_admin_referer('zabilo_loyalty_tier_nonce');
      $res = zabilo_loyalty_save_tier(wp_unslash($_POST));
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'سطح عضویت با موفقیت ذخیره شد.'; }
    } elseif (isset($_POST['zabilo_loyalty_delete_tier'])) {
      check_admin_referer('zabilo_loyalty_tier_delete_nonce');
      $res = zabilo_loyalty_delete_tier(absint($_POST['tier_id'] ?? 0));
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'سطح عضویت حذف شد.'; }
    } elseif (isset($_POST['zabilo_loyalty_save_mission'])) {
      check_admin_referer('zabilo_loyalty_mission_nonce');
      $res = zabilo_loyalty_save_mission(wp_unslash($_POST));
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'مأموریت جدید با موفقیت ثبت شد.'; }
    } elseif (isset($_POST['zabilo_loyalty_delete_mission'])) {
      check_admin_referer('zabilo_loyalty_mission_delete_nonce');
      $res = zabilo_loyalty_delete_mission(absint($_POST['mission_id'] ?? 0));
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'مأموریت حذف شد.'; }
    } elseif (isset($_POST['zabilo_loyalty_save_reward'])) {
      check_admin_referer('zabilo_loyalty_reward_nonce');
      $res = zabilo_loyalty_save_reward(wp_unslash($_POST));
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'جایزه جدید به فروشگاه جوایز اضافه شد.'; }
    } elseif (isset($_POST['zabilo_loyalty_delete_reward'])) {
      check_admin_referer('zabilo_loyalty_reward_delete_nonce');
      $res = zabilo_loyalty_delete_reward(absint($_POST['reward_id'] ?? 0));
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'جایزه حذف شد.'; }
    } elseif (isset($_POST['zabilo_loyalty_save_campaign'])) {
      check_admin_referer('zabilo_loyalty_campaign_nonce');
      $res = zabilo_loyalty_save_campaign(wp_unslash($_POST));
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'کمپین تشویقی با موفقیت ایجاد شد.'; }
    } elseif (isset($_POST['zabilo_loyalty_delete_campaign'])) {
      check_admin_referer('zabilo_loyalty_campaign_delete_nonce');
      $res = zabilo_loyalty_delete_campaign(absint($_POST['campaign_id'] ?? 0));
      if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
      else { $notice = 'کمپین حذف شد.'; }
    } elseif (isset($_POST['zabilo_loyalty_manual_adjust'])) {
      check_admin_referer('zabilo_loyalty_adjust_nonce');
      $target_uid = absint($_POST['target_user_id'] ?? 0);
      $direction = (string) ($_POST['adjust_direction'] ?? 'add') === 'sub' ? 'sub' : 'add';
      $points = absint($_POST['adjust_points'] ?? 0);
      $reason = sanitize_text_field((string) wp_unslash($_POST['adjust_reason'] ?? ''));

      if ($target_uid <= 0 || $points <= 0 || $reason === '') {
        $notice = 'برای تعدیل دستی امتیاز، شناسه کاربر، تعداد امتیاز و علت الزامی است.';
        $notice_type = 'error';
      } elseif ($direction === 'add') {
        $res = zabilo_loyalty_credit_points($target_uid, $points, 'تعدیل دستی مدیر: ' . $reason, 'adjust', array('source' => 'admin'));
        if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
        else { $notice = sprintf('تعداد %s امتیاز به حساب کاربر #%d اضافه شد.', number_format($points), $target_uid); }
      } else {
        $res = zabilo_loyalty_revoke_points($target_uid, $points, 'کسر دستی مدیر: ' . $reason, 'adjust', array('source' => 'admin'));
        if (is_wp_error($res)) { $notice = $res->get_error_message(); $notice_type = 'error'; }
        else { $notice = sprintf('تعداد %s امتیاز از حساب کاربر #%d کسر شد.', number_format((int) ($res['revoked'] ?? 0)), $target_uid); }
      }
    } elseif (isset($_POST['zabilo_loyalty_run_cron_now'])) {
      check_admin_referer('zabilo_loyalty_cron_nonce');
      $allowed_hooks = array(
        'expiry' => 'zabilo_cron_loyalty_expiry',
        'tiers'  => 'zabilo_cron_loyalty_tiers',
        'phase3' => 'zabilo_cron_loyalty_phase3',
      );
      $target_key = sanitize_key((string) ($_POST['cron_target'] ?? ''));
      if (!isset($allowed_hooks[$target_key])) {
        $notice = 'وظیفه زمان‌بندی‌شده نامعتبر است.';
        $notice_type = 'error';
      } else {
        do_action($allowed_hooks[$target_key]);
        $notice = sprintf('وظیفه %s با موفقیت اجرا و در گزارش کرون ثبت شد.', $allowed_hooks[$target_key]);
      }
    } elseif (isset($_POST['zabilo_loyalty_fulfill_redemption'])) {
      check_admin_referer('zabilo_loyalty_fulfill_nonce');
      $red_id = absint($_POST['redemption_id'] ?? 0);
      $note = sanitize_text_field((string) wp_unslash($_POST['fulfillment_note'] ?? ''));
      if ($red_id <= 0) {
        $notice = 'شناسه جایزه نامعتبر است.';
        $notice_type = 'error';
      } else {
        global $wpdb;
        $tables = zabilo_loyalty_tables();
        $row = $wpdb->get_row($wpdb->prepare(
          "SELECT id, status, meta_json FROM {$tables['redemptions']} WHERE id = %d LIMIT 1",
          $red_id
        ), ARRAY_A);
        if (!is_array($row)) {
          $notice = 'رکورد جایزه یافت نشد.';
          $notice_type = 'error';
        } elseif ((string) ($row['status'] ?? '') !== 'pending_fulfillment') {
          $notice = 'این جایزه قبلاً تحویل شده یا در وضعیت انتظار نیست.';
          $notice_type = 'warning';
        } else {
          $meta = json_decode((string) ($row['meta_json'] ?? '{}'), true);
          if (!is_array($meta)) {
            $meta = array();
          }
          $meta['fulfilledAt'] = current_time('mysql', true);
          $meta['fulfilledBy'] = function_exists('get_current_user_id') ? (int) get_current_user_id() : 0;
          if ($note !== '') {
            $meta['fulfillmentNote'] = $note;
          }
          $updated = $wpdb->update(
            $tables['redemptions'],
            array(
              'status'    => 'fulfilled',
              'meta_json' => wp_json_encode($meta, JSON_UNESCAPED_UNICODE),
            ),
            array('id' => $red_id, 'status' => 'pending_fulfillment'),
            array('%s', '%s'),
            array('%d', '%s')
          );
          if ($updated === false || (int) $updated !== 1) {
            $notice = 'تغییر وضعیت تحویل جایزه انجام نشد.';
            $notice_type = 'error';
          } else {
            $notice = sprintf('تحویل جایزه #%d با موفقیت ثبت شد (بدون تغییر در دفتر کل امتیاز).', $red_id);
          }
        }
      }
    }
  }

  $p3_post = function_exists('zabilo_loyalty_p3_handle_admin_post')
    ? zabilo_loyalty_p3_handle_admin_post()
    : array('handled' => false, 'notice' => '', 'type' => 'success');
  if (!empty($p3_post['handled'])) {
    $notice = (string) ($p3_post['notice'] ?? '');
    $notice_type = (string) ($p3_post['type'] ?? 'success');
  }

  $tabs = array(
    'dashboard'    => 'داشبورد',
    'settings'     => 'تنظیمات امتیازدهی',
    'tiers'        => 'سطح‌بندی مشتریان',
    'missions'     => 'مأموریت‌ها',
    'rewards'      => 'جوایز',
    'campaigns'    => 'کمپین‌ها',
    'members'      => 'اعضا',
    'transactions' => 'تراکنش‌ها',
    'reports'      => 'گزارش‌ها',
  );
  $p3_tabs = function_exists('zabilo_loyalty_p3_tabs_map') ? zabilo_loyalty_p3_tabs_map() : array();
  $tabs = array_merge($tabs, $p3_tabs);
  $active_tab = sanitize_key((string) ($_GET['tab'] ?? 'dashboard'));
  if (!isset($tabs[$active_tab])) {
    $active_tab = 'dashboard';
  }

  $s = zabilo_get_loyalty_settings();
  $cb_cfg = function_exists('zabilo_build_cashback_config') ? zabilo_build_cashback_config() : array('enabled' => false);
  $base_url = admin_url('admin.php?page=zabilo-loyalty-club');
  ?>
  <div class="wrap" dir="rtl" style="max-width:1240px;">
    <h1 style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
      <span class="dashicons dashicons-awards" style="font-size:28px;color:#059669;"></span>
      باشگاه مشتریان زبیلو (Zebilo Loyalty Club)
    </h1>
    <p style="color:#475569;margin-top:0;">
      مدیریت امتیازدهی، سطوح عضویت، مأموریت‌ها، فروشگاه جوایز، کمپین‌های تشویقی و گزارش‌ها — کاملاً مستقل از کیف پول تومانی و کش‌بک.
    </p>

    <div class="notice notice-info inline" style="margin:12px 0;padding:10px 14px;border-right-color:#059669;">
      <strong>وضعیت استقلال سیستم‌ها:</strong>
      باشگاه مشتریان: <strong><?php echo !empty($s['enabled']) ? 'فعال' : 'غیرفعال'; ?></strong> |
      کش‌بک تومانی کیف پول: <strong><?php echo !empty($cb_cfg['enabled']) ? 'فعال (' . esc_html((string) ($cb_cfg['percent'] ?? 0)) . '٪)' : 'غیرفعال'; ?></strong>
      — برای تنظیم کش‌بک به <a href="<?php echo esc_url(admin_url('admin.php?page=zabilo-wallet-referrals')); ?>">کیف پول و دعوت دوستان</a> بروید.
    </div>

    <?php if ($notice !== ''): ?>
      <div class="notice notice-<?php echo esc_attr($notice_type); ?> is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
    <?php endif; ?>

    <h2 class="nav-tab-wrapper" style="margin-bottom:18px;display:flex;flex-wrap:wrap;gap:2px;">
      <?php foreach ($tabs as $slug => $label): ?>
        <a href="<?php echo esc_url($base_url . '&tab=' . $slug); ?>" class="nav-tab <?php echo $active_tab === $slug ? 'nav-tab-active' : ''; ?>"><?php echo esc_html($label); ?></a>
      <?php endforeach; ?>
    </h2>

    <?php if ($active_tab === 'dashboard'):
      zabilo_loyalty_render_tab_dashboard($base_url, $s);
    elseif ($active_tab === 'tiers'):
      zabilo_loyalty_render_tab_tiers($base_url);
    elseif ($active_tab === 'missions'):
      zabilo_loyalty_render_tab_missions($base_url);
    elseif ($active_tab === 'rewards'):
      zabilo_loyalty_render_tab_rewards($base_url);
    elseif ($active_tab === 'campaigns'):
      zabilo_loyalty_render_tab_campaigns($base_url);
    elseif ($active_tab === 'reports'):
      zabilo_loyalty_render_tab_reports($base_url);
    elseif (isset($p3_tabs[$active_tab]) && function_exists('zabilo_loyalty_p3_render_tab')):
      zabilo_loyalty_p3_render_tab($active_tab);
    elseif ($active_tab === 'settings'): ?>
      <form method="post" style="background:#fff;padding:20px;border:1px solid #cbd5e1;border-radius:10px;">
        <?php wp_nonce_field('zabilo_loyalty_settings_nonce'); ?>
        <input type="hidden" name="zabilo_loyalty_save_settings" value="1" />

        <h3 style="margin-top:0;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">وضعیت کلی و معرفی</h3>
        <table class="form-table">
          <tr>
            <th><label for="loy_enabled">فعال‌سازی باشگاه مشتریان</label></th>
            <td><label><input id="loy_enabled" type="checkbox" name="enabled" value="1" <?php checked(!empty($s['enabled'])); ?> /> محاسبه امتیاز برای سفارش‌های تکمیل‌شده (Completed)</label></td>
          </tr>
          <tr><th><label for="loy_title">عنوان باشگاه</label></th><td><input id="loy_title" type="text" name="club_title" class="regular-text" value="<?php echo esc_attr($s['club_title']); ?>" /></td></tr>
          <tr><th><label for="loy_desc">توضیح کوتاه</label></th><td><textarea id="loy_desc" name="club_description" rows="2" class="large-text"><?php echo esc_textarea($s['club_description']); ?></textarea></td></tr>
        </table>

        <h3 style="color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">ماژول‌های فاز دوم (سطح‌بندی، مأموریت‌ها، جوایز، کمپین‌ها)</h3>
        <table class="form-table">
          <tr>
            <th>سطح‌بندی مشتریان</th>
            <td>
              <label><input type="checkbox" name="tiers_enabled" value="1" <?php checked(!empty($s['tiers_enabled'])); ?> /> فعال‌سازی سیستم سطوح عضویت</label>
              <br/><br/>
              معیار ارزیابی سطح:
              <select name="tier_evaluation_metric">
                <option value="qualifying_spent" <?php selected($s['tier_evaluation_metric'], 'qualifying_spent'); ?>>مجموع خرید واجد شرایط (تومان)</option>
                <option value="lifetime_earned" <?php selected($s['tier_evaluation_metric'], 'lifetime_earned'); ?>>مجموع امتیاز کسب‌شده</option>
                <option value="qualifying_orders" <?php selected($s['tier_evaluation_metric'], 'qualifying_orders'); ?>>تعداد سفارش‌های تکمیل‌شده</option>
              </select>
              | مدت اعتبار پیش‌فرض: <input type="number" name="tier_validity_days" min="0" style="width:80px;" value="<?php echo esc_attr((string) $s['tier_validity_days']); ?>" /> روز
            </td>
          </tr>
          <tr>
            <th>کمپین‌های تشویقی</th>
            <td>
              <label><input type="checkbox" name="campaigns_enabled" value="1" <?php checked(!empty($s['campaigns_enabled'])); ?> /> فعال‌سازی کمپین‌های بونوس</label>
              | نحوه ترکیب کمپین‌ها:
              <select name="campaign_stacking_mode">
                <option value="best_only" <?php selected($s['campaign_stacking_mode'], 'best_only'); ?>>فقط بهترین کمپین (best_only)</option>
                <option value="stack_all" <?php selected($s['campaign_stacking_mode'], 'stack_all'); ?>>جمع همه کمپین‌های واجد شرایط (stack_all)</option>
                <option value="stack_marked" <?php selected($s['campaign_stacking_mode'], 'stack_marked'); ?>>فقط کمپین‌های قابل ترکیب (stack_marked)</option>
              </select>
            </td>
          </tr>
          <tr><th>مأموریت‌ها و چالش‌ها</th><td><label><input type="checkbox" name="missions_enabled" value="1" <?php checked(!empty($s['missions_enabled'])); ?> /> فعال‌سازی مأموریت‌ها (ارزیابی کاملاً سمت سرور)</label></td></tr>
          <tr><th>فروشگاه جوایز</th><td><label><input type="checkbox" name="rewards_enabled" value="1" <?php checked(!empty($s['rewards_enabled'])); ?> /> فعال‌سازی تبدیل امتیاز به جوایز و کد تخفیف</label></td></tr>
        </table>

        <h3 style="color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">قوانین دریافت امتیاز (Earning Rules)</h3>
        <table class="form-table">
          <tr>
            <th>نرخ امتیازدهی</th>
            <td>به ازای هر <input type="number" min="1000" step="1000" name="earn_amount_step_toman" style="width:130px;" value="<?php echo esc_attr((string) $s['earn_amount_step_toman']); ?>" /> تومان خرید، <input type="number" min="0" step="1" name="earn_points_per_step" style="width:90px;" value="<?php echo esc_attr((string) $s['earn_points_per_step']); ?>" /> امتیاز.</td>
          </tr>
          <tr><th>حداقل مبلغ سفارش</th><td><input type="number" min="0" step="1000" name="min_order_amount_toman" value="<?php echo esc_attr((string) $s['min_order_amount_toman']); ?>" /> تومان</td></tr>
          <tr><th>حداکثر امتیاز از هر سفارش</th><td><input type="number" min="0" step="1" name="max_points_per_order" value="<?php echo esc_attr((string) $s['max_points_per_order']); ?>" /> امتیاز</td></tr>
          <tr><th>مدت اعتبار امتیازها</th><td><input type="number" min="0" max="3650" name="points_expiry_days" value="<?php echo esc_attr((string) $s['points_expiry_days']); ?>" /> روز</td></tr>
          <tr><th>دسته‌های مشمول</th><td><input type="text" name="included_category_ids" class="regular-text" value="<?php echo esc_attr(implode(', ', $s['included_category_ids'])); ?>" /></td></tr>
          <tr><th>دسته‌های مستثنا</th><td><input type="text" name="excluded_category_ids" class="regular-text" value="<?php echo esc_attr(implode(', ', $s['excluded_category_ids'])); ?>" /></td></tr>
          <tr><th>محصولات مشمول</th><td><input type="text" name="included_product_ids" class="regular-text" value="<?php echo esc_attr(implode(', ', $s['included_product_ids'])); ?>" /></td></tr>
          <tr><th>محصولات مستثنا</th><td><input type="text" name="excluded_product_ids" class="regular-text" value="<?php echo esc_attr(implode(', ', $s['excluded_product_ids'])); ?>" /></td></tr>
        </table>

        <h3 style="color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">قوانین تبدیل امتیاز به تخفیف نقدی (Redemption Rules)</h3>
        <table class="form-table">
          <tr>
            <th>نرخ تبدیل امتیاز</th>
            <td>هر <input type="number" min="1" step="1" name="redeem_points_step" style="width:100px;" value="<?php echo esc_attr((string) $s['redeem_points_step']); ?>" /> امتیاز معادل <input type="number" min="0" step="500" name="redeem_toman_per_step" style="width:130px;" value="<?php echo esc_attr((string) $s['redeem_toman_per_step']); ?>" /> تومان تخفیف.</td>
          </tr>
          <tr><th>حداقل امتیاز قابل مصرف</th><td><input type="number" min="1" step="1" name="min_redeem_points" value="<?php echo esc_attr((string) $s['min_redeem_points']); ?>" /> امتیاز</td></tr>
          <tr><th>حداکثر امتیاز مصرفی</th><td><input type="number" min="0" step="1" name="max_redeem_points_per_order" value="<?php echo esc_attr((string) $s['max_redeem_points_per_order']); ?>" /> امتیاز</td></tr>
          <tr><th>سقف درصدی از سفارش</th><td><input type="number" min="0" max="100" step="1" name="max_redeem_percent_of_order" value="<?php echo esc_attr((string) $s['max_redeem_percent_of_order']); ?>" /> درصد</td></tr>
          <tr><th>سقف ریالی تخفیف</th><td><input type="number" min="0" step="1000" name="max_redeem_toman_per_order" value="<?php echo esc_attr((string) $s['max_redeem_toman_per_order']); ?>" /> تومان</td></tr>
        </table>

        <h3 style="color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">امتیاز تکمیل پروفایل</h3>
        <table class="form-table">
          <tr>
            <th><label for="loy_prof_enabled">پاداش تکمیل ۱۰۰٪ پروفایل</label></th>
            <td>
              <label><input id="loy_prof_enabled" type="checkbox" name="profile_completion_enabled" value="1" <?php checked(!empty($s['profile_completion_enabled'])); ?> /> فعال‌سازی امتیاز خودکار تکمیل پروفایل (فقط یک‌بار برای هر کاربر)</label>
              <p class="description">زمانی که کاربر اطلاعات اختیاری پروفایل (نام، تاریخ تولد شمسی، آدرس روی نقشه، ایمیل، جنسیت، تعداد نفرات خانوار و علاقه‌مندی‌ها) را به ۱۰۰٪ برساند، امتیاز به‌صورت خودکار ثبت می‌شود.</p>
            </td>
          </tr>
          <tr>
            <th><label for="loy_prof_points">مقدار امتیاز هدیه</label></th>
            <td><input id="loy_prof_points" type="number" min="0" max="100000" step="1" name="profile_completion_points" style="width:110px;" value="<?php echo esc_attr((string) ($s['profile_completion_points'] ?? 50)); ?>" /> امتیاز</td>
          </tr>
        </table>

        <p class="submit"><button type="submit" class="button button-primary button-large" style="background:#059669;border-color:#047857;">ذخیره تنظیمات باشگاه مشتریان</button></p>
      </form>

    <?php elseif ($active_tab === 'members'):
      $search_q = sanitize_text_field((string) ($_GET['s'] ?? ''));
      $members = zabilo_loyalty_search_members($search_q, 50);
    ?>
      <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;margin-bottom:16px;">
        <form method="get" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <input type="hidden" name="page" value="zabilo-loyalty-club" />
          <input type="hidden" name="tab" value="members" />
          <input type="search" name="s" value="<?php echo esc_attr($search_q); ?>" placeholder="جستجو با شماره موبایل، نام یا ایمیل..." style="min-width:280px;" />
          <button type="submit" class="button">جستجو</button>
        </form>
      </div>
      <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;">
        <h3 style="margin-top:0;">فهرست اعضای باشگاه مشتریان</h3>
        <table class="widefat striped">
          <thead><tr><th>شناسه</th><th>نام مشتری</th><th>سطح</th><th>موبایل</th><th>موجودی امتیاز</th><th>دریافتی / مصرف</th><th>خرید واجد شرایط</th><th>تعدیل دستی</th></tr></thead>
          <tbody>
          <?php if (empty($members)): ?>
            <tr><td colspan="8" style="text-align:center;color:#64748b;padding:20px;">عضوی یافت نشد.</td></tr>
          <?php else: foreach ($members as $m): ?>
            <tr>
              <td>#<?php echo (int) $m['userId']; ?></td>
              <td><strong><?php echo esc_html($m['displayName']); ?></strong></td>
              <td><strong><?php echo esc_html($m['tierSlug'] ?? 'bronze'); ?></strong></td>
              <td dir="ltr"><?php echo esc_html($m['phone'] ?: '—'); ?></td>
              <td><strong style="color:#059669;"><?php echo esc_html(number_format((int) $m['pointsBalance'])); ?></strong></td>
              <td><?php echo esc_html(number_format((int) $m['lifetimeEarned'])); ?> / <?php echo esc_html(number_format((int) $m['lifetimeSpent'])); ?></td>
              <td><?php echo esc_html(number_format((int) $m['qualifyingSpent'])); ?> ت (<?php echo (int) $m['qualifyingOrders']; ?> سفارش)</td>
              <td>
                <form method="post" style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
                  <?php wp_nonce_field('zabilo_loyalty_adjust_nonce'); ?>
                  <input type="hidden" name="zabilo_loyalty_manual_adjust" value="1" />
                  <input type="hidden" name="target_user_id" value="<?php echo (int) $m['userId']; ?>" />
                  <select name="adjust_direction" style="height:28px;"><option value="add">+</option><option value="sub">-</option></select>
                  <input type="number" name="adjust_points" min="1" placeholder="امتیاز" style="width:74px;" required />
                  <input type="text" name="adjust_reason" placeholder="علت" style="width:110px;" required />
                  <button type="submit" class="button button-small">ثبت</button>
                </form>
              </td>
            </tr>
          <?php endforeach; endif; ?>
          </tbody>
        </table>
      </div>

    <?php else: // transactions
      $filter_type = sanitize_key((string) ($_GET['tx_type'] ?? ''));
      $txs = zabilo_loyalty_get_recent_transactions(100, $filter_type);
    ?>
      <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
          <h3 style="margin:0;">دفتر کل تراکنش‌های امتیاز</h3>
          <form method="get" style="display:flex;gap:6px;align-items:center;">
            <input type="hidden" name="page" value="zabilo-loyalty-club" />
            <input type="hidden" name="tab" value="transactions" />
            <select name="tx_type">
              <option value="">همه انواع تراکنش</option>
              <?php foreach (array('earn', 'redeem', 'revoke', 'restore', 'expire', 'adjust', 'mission', 'campaign', 'reward', 'tier_bonus') as $tk): ?>
                <option value="<?php echo esc_attr($tk); ?>" <?php selected($filter_type, $tk); ?>><?php echo esc_html(zabilo_loyalty_tx_label_fa($tk)); ?></option>
              <?php endforeach; ?>
            </select>
            <button type="submit" class="button">فیلتر</button>
          </form>
        </div>
        <table class="widefat striped">
          <thead><tr><th>مشتری</th><th>نوع</th><th>امتیاز</th><th>مانده</th><th>علت</th><th>سفارش</th><th>تاریخ</th></tr></thead>
          <tbody>
          <?php if (empty($txs)): ?>
            <tr><td colspan="7" style="text-align:center;color:#64748b;padding:20px;">تراکنشی ثبت نشده است.</td></tr>
          <?php else: foreach ($txs as $t): ?>
            <tr>
              <td><strong><?php echo esc_html($t['customerName']); ?></strong><br/><small dir="ltr" style="color:#64748b;"><?php echo esc_html($t['phone']); ?></small></td>
              <td><?php echo esc_html(zabilo_loyalty_tx_label_fa($t['type'])); ?></td>
              <td dir="ltr" style="font-weight:700;color:<?php echo (int) $t['points'] >= 0 ? '#059669' : '#dc2626'; ?>;"><?php echo ((int) $t['points'] >= 0 ? '+' : '') . esc_html(number_format((int) $t['points'])); ?></td>
              <td><?php echo esc_html(number_format((int) $t['balanceAfter'])); ?></td>
              <td><?php echo esc_html($t['reason']); ?></td>
              <td><?php echo !empty($t['orderId']) ? '#' . (int) $t['orderId'] : '—'; ?></td>
              <td dir="ltr"><?php echo esc_html(substr((string) $t['createdAt'], 0, 16)); ?></td>
            </tr>
          <?php endforeach; endif; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
  <?php
}
