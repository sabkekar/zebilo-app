<?php
/**
 * Zabilo Loyalty Club — WordPress Admin Management & Reports Page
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
    'earn'    => 'دریافت امتیاز خرید',
    'redeem'  => 'مصرف امتیاز (تخفیف)',
    'revoke'  => 'ابطال/اصلاح (مرجوعی یا لغو)',
    'restore' => 'بازگشت امتیاز مصرف‌شده',
    'expire'  => 'انقضای اعتبار',
    'adjust'  => 'تعدیل دستی مدیر',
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

  // Save Loyalty Settings
  if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['zabilo_loyalty_save_settings'])) {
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
    );
    // Explicitly do NOT touch wallet/cashback settings — strict independence!
    $clean = zabilo_loyalty_sanitize_settings($raw);
    update_option(ZABILO_LOYALTY_SETTINGS_OPTION, $clean, true);
    $notice = 'تنظیمات باشگاه مشتریان با موفقیت ذخیره شد. توجه: تنظیمات کش‌بک کیف پول مستقل باقی مانده است.';
  }

  // Manual Admin Points Adjustment
  if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['zabilo_loyalty_manual_adjust'])) {
    check_admin_referer('zabilo_loyalty_adjust_nonce');
    $target_uid = absint($_POST['target_user_id'] ?? 0);
    $direction = (string) ($_POST['adjust_direction'] ?? 'add') === 'sub' ? 'sub' : 'add';
    $points = absint($_POST['adjust_points'] ?? 0);
    $reason = sanitize_text_field((string) wp_unslash($_POST['adjust_reason'] ?? ''));

    if ($target_uid <= 0 || $points <= 0 || $reason === '') {
      $notice = 'برای تعدیل دستی امتیاز، شناسه کاربر، تعداد امتیاز و علت الزامی است.';
      $notice_type = 'error';
    } elseif ($direction === 'add') {
      $res = zabilo_loyalty_credit_points($target_uid, $points, 'تعدیل دستی مدیر: ' . $reason, 'adjust', array(
        'source' => 'admin',
      ));
      if (is_wp_error($res)) {
        $notice = $res->get_error_message();
        $notice_type = 'error';
      } else {
        $notice = sprintf('تعداد %s امتیاز به حساب کاربر #%d اضافه شد.', number_format($points), $target_uid);
      }
    } else {
      $res = zabilo_loyalty_revoke_points($target_uid, $points, 'کسر دستی مدیر: ' . $reason, 'adjust', array(
        'source' => 'admin',
      ));
      if (is_wp_error($res)) {
        $notice = $res->get_error_message();
        $notice_type = 'error';
      } else {
        $notice = sprintf('تعداد %s امتیاز از حساب کاربر #%d کسر شد.', number_format((int) ($res['revoked'] ?? 0)), $target_uid);
      }
    }
  }

  $active_tab = sanitize_key((string) ($_GET['tab'] ?? 'settings'));
  if (!in_array($active_tab, array('settings', 'members', 'reports'), true)) {
    $active_tab = 'settings';
  }

  $s = zabilo_get_loyalty_settings();
  $cb_cfg = function_exists('zabilo_build_cashback_config') ? zabilo_build_cashback_config() : array('enabled' => false);
  $base_url = admin_url('admin.php?page=zabilo-loyalty-club');
  ?>
  <div class="wrap" dir="rtl" style="max-width:1180px;">
    <h1 style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
      <span class="dashicons dashicons-awards" style="font-size:28px;color:#059669;"></span>
      باشگاه مشتریان زبیلو (Zebilo Loyalty Club)
    </h1>
    <p style="color:#475569;margin-top:0;">
      سیستم امتیازدهی، تبدیل امتیاز به تخفیف و گزارش‌ها کاملاً مستقل از موجودی کیف پول تومانی و کش‌بک است.
    </p>

    <div class="notice notice-info inline" style="margin:12px 0;padding:10px 14px;border-right-color:#059669;">
      <strong>وضعیت استقلال سیستم‌ها:</strong>
      باشگاه مشتریان: <strong><?php echo !empty($s['enabled']) ? 'فعال' : 'غیرفعال'; ?></strong> |
      کش‌بک تومانی کیف پول: <strong><?php echo !empty($cb_cfg['enabled']) ? 'فعال (' . esc_html((string) ($cb_cfg['percent'] ?? 0)) . '٪)' : 'غیرفعال'; ?></strong>
      — فعال‌سازی باشگاه مشتریان به‌صورت خودکار کش‌بک را فعال نمی‌کند. برای تنظیم کش‌بک به بخش
      <a href="<?php echo esc_url(admin_url('admin.php?page=zabilo-wallet-referrals')); ?>">کیف پول و دعوت دوستان</a> بروید.
    </div>

    <?php if ($notice !== ''): ?>
      <div class="notice notice-<?php echo esc_attr($notice_type); ?> is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
    <?php endif; ?>

    <h2 class="nav-tab-wrapper" style="margin-bottom:18px;">
      <a href="<?php echo esc_url($base_url . '&tab=settings'); ?>" class="nav-tab <?php echo $active_tab === 'settings' ? 'nav-tab-active' : ''; ?>">تنظیمات امتیازدهی و تبدیل</a>
      <a href="<?php echo esc_url($base_url . '&tab=members'); ?>" class="nav-tab <?php echo $active_tab === 'members' ? 'nav-tab-active' : ''; ?>">اعضا و تعدیل دستی</a>
      <a href="<?php echo esc_url($base_url . '&tab=reports'); ?>" class="nav-tab <?php echo $active_tab === 'reports' ? 'nav-tab-active' : ''; ?>">تراکنش‌ها و گزارش‌ها</a>
    </h2>

    <?php if ($active_tab === 'settings'): ?>
      <form method="post" style="background:#fff;padding:20px;border:1px solid #cbd5e1;border-radius:10px;">
        <?php wp_nonce_field('zabilo_loyalty_settings_nonce'); ?>
        <input type="hidden" name="zabilo_loyalty_save_settings" value="1" />

        <h3 style="margin-top:0;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">وضعیت کلی و معرفی</h3>
        <table class="form-table">
          <tr>
            <th><label for="loy_enabled">فعال‌سازی باشگاه مشتریان</label></th>
            <td>
              <label>
                <input id="loy_enabled" type="checkbox" name="enabled" value="1" <?php checked(!empty($s['enabled'])); ?> />
                نمایش و محاسبه امتیاز برای سفارش‌های تکمیل‌شده (Completed)
              </label>
            </td>
          </tr>
          <tr>
            <th><label for="loy_title">عنوان باشگاه</label></th>
            <td><input id="loy_title" type="text" name="club_title" class="regular-text" value="<?php echo esc_attr($s['club_title']); ?>" /></td>
          </tr>
          <tr>
            <th><label for="loy_desc">توضیح کوتاه</label></th>
            <td><textarea id="loy_desc" name="club_description" rows="2" class="large-text"><?php echo esc_textarea($s['club_description']); ?></textarea></td>
          </tr>
        </table>

        <h3 style="color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">قوانین دریافت امتیاز (Earning Rules)</h3>
        <table class="form-table">
          <tr>
            <th>نرخ امتیازدهی</th>
            <td>
              به ازای هر
              <input type="number" min="1000" step="1000" name="earn_amount_step_toman" style="width:130px;" value="<?php echo esc_attr((string) $s['earn_amount_step_toman']); ?>" />
              تومان خرید واجد شرایط،
              <input type="number" min="0" step="1" name="earn_points_per_step" style="width:90px;" value="<?php echo esc_attr((string) $s['earn_points_per_step']); ?>" />
              امتیاز اعطا شود.
            </td>
          </tr>
          <tr>
            <th>حداقل مبلغ سفارش برای امتیاز</th>
            <td><input type="number" min="0" step="1000" name="min_order_amount_toman" value="<?php echo esc_attr((string) $s['min_order_amount_toman']); ?>" /> تومان <span class="description">(۰ = بدون حداقل)</span></td>
          </tr>
          <tr>
            <th>حداکثر امتیاز از هر سفارش</th>
            <td><input type="number" min="0" step="1" name="max_points_per_order" value="<?php echo esc_attr((string) $s['max_points_per_order']); ?>" /> امتیاز <span class="description">(۰ = بدون سقف)</span></td>
          </tr>
          <tr>
            <th>مدت اعتبار امتیازها</th>
            <td><input type="number" min="0" max="3650" name="points_expiry_days" value="<?php echo esc_attr((string) $s['points_expiry_days']); ?>" /> روز <span class="description">(۰ = بدون انقضا)</span></td>
          </tr>
          <tr>
            <th>دسته‌بندی‌های مشمول (اختیاری)</th>
            <td><input type="text" name="included_category_ids" class="regular-text" placeholder="مثال: 15, 24" value="<?php echo esc_attr(implode(', ', $s['included_category_ids'])); ?>" /> <span class="description">شناسه عددی دسته‌ها با کاما؛ خالی = همه دسته‌ها</span></td>
          </tr>
          <tr>
            <th>دسته‌بندی‌های مستثنا</th>
            <td><input type="text" name="excluded_category_ids" class="regular-text" placeholder="مثال: 32, 41" value="<?php echo esc_attr(implode(', ', $s['excluded_category_ids'])); ?>" /> <span class="description">اولویت استثنا بالاتر از شمول است</span></td>
          </tr>
          <tr>
            <th>محصولات مشمول (اختیاری)</th>
            <td><input type="text" name="included_product_ids" class="regular-text" placeholder="مثال: 102, 205" value="<?php echo esc_attr(implode(', ', $s['included_product_ids'])); ?>" /></td>
          </tr>
          <tr>
            <th>محصولات مستثنا</th>
            <td><input type="text" name="excluded_product_ids" class="regular-text" placeholder="مثال: 501, 502" value="<?php echo esc_attr(implode(', ', $s['excluded_product_ids'])); ?>" /></td>
          </tr>
        </table>

        <h3 style="color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">قوانین تبدیل امتیاز به تخفیف (Redemption Rules)</h3>
        <table class="form-table">
          <tr>
            <th>نرخ تبدیل امتیاز به تومان</th>
            <td>
              هر
              <input type="number" min="1" step="1" name="redeem_points_step" style="width:100px;" value="<?php echo esc_attr((string) $s['redeem_points_step']); ?>" />
              امتیاز معادل
              <input type="number" min="0" step="500" name="redeem_toman_per_step" style="width:130px;" value="<?php echo esc_attr((string) $s['redeem_toman_per_step']); ?>" />
              تومان تخفیف باشد.
            </td>
          </tr>
          <tr>
            <th>حداقل امتیاز قابل مصرف</th>
            <td><input type="number" min="1" step="1" name="min_redeem_points" value="<?php echo esc_attr((string) $s['min_redeem_points']); ?>" /> امتیاز</td>
          </tr>
          <tr>
            <th>حداکثر امتیاز قابل مصرف در هر سفارش</th>
            <td><input type="number" min="0" step="1" name="max_redeem_points_per_order" value="<?php echo esc_attr((string) $s['max_redeem_points_per_order']); ?>" /> امتیاز <span class="description">(۰ = بدون سقف عددی)</span></td>
          </tr>
          <tr>
            <th>سقف درصدی تخفیف از مبلغ سفارش</th>
            <td><input type="number" min="0" max="100" step="1" name="max_redeem_percent_of_order" value="<?php echo esc_attr((string) $s['max_redeem_percent_of_order']); ?>" /> درصد</td>
          </tr>
          <tr>
            <th>سقف ریالی تخفیف در هر سفارش</th>
            <td><input type="number" min="0" step="1000" name="max_redeem_toman_per_order" value="<?php echo esc_attr((string) $s['max_redeem_toman_per_order']); ?>" /> تومان <span class="description">(۰ = بدون سقف تومانی)</span></td>
          </tr>
        </table>

        <p class="submit">
          <button type="submit" class="button button-primary button-large" style="background:#059669;border-color:#047857;">ذخیره تنظیمات باشگاه مشتریان</button>
        </p>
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
          <thead>
            <tr>
              <th>شناسه</th>
              <th>نام مشتری</th>
              <th>موبایل</th>
              <th>موجودی امتیاز</th>
              <th>مجموع دریافتی</th>
              <th>مجموع مصرف</th>
              <th>سفارش‌های واجد شرایط</th>
              <th>مبلغ خرید واجد شرایط</th>
              <th>تعدیل دستی</th>
            </tr>
          </thead>
          <tbody>
          <?php if (empty($members)): ?>
            <tr><td colspan="9" style="text-align:center;color:#64748b;padding:20px;">عضوی یافت نشد.</td></tr>
          <?php else: foreach ($members as $m): ?>
            <tr>
              <td>#<?php echo (int) $m['userId']; ?></td>
              <td><strong><?php echo esc_html($m['displayName']); ?></strong></td>
              <td dir="ltr"><?php echo esc_html($m['phone'] ?: '—'); ?></td>
              <td><strong style="color:#059669;"><?php echo esc_html(number_format((int) $m['pointsBalance'])); ?></strong></td>
              <td><?php echo esc_html(number_format((int) $m['lifetimeEarned'])); ?></td>
              <td><?php echo esc_html(number_format((int) $m['lifetimeSpent'])); ?></td>
              <td><?php echo esc_html(number_format((int) $m['qualifyingOrders'])); ?></td>
              <td><?php echo esc_html(number_format((int) $m['qualifyingSpent'])); ?> تومان</td>
              <td>
                <form method="post" style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
                  <?php wp_nonce_field('zabilo_loyalty_adjust_nonce'); ?>
                  <input type="hidden" name="zabilo_loyalty_manual_adjust" value="1" />
                  <input type="hidden" name="target_user_id" value="<?php echo (int) $m['userId']; ?>" />
                  <select name="adjust_direction" style="height:28px;">
                    <option value="add">افزایش (+)</option>
                    <option value="sub">کاهش (-)</option>
                  </select>
                  <input type="number" name="adjust_points" min="1" placeholder="امتیاز" style="width:74px;" required />
                  <input type="text" name="adjust_reason" placeholder="علت تعدیل" style="width:120px;" required />
                  <button type="submit" class="button button-small">ثبت</button>
                </form>
              </td>
            </tr>
          <?php endforeach; endif; ?>
          </tbody>
        </table>
      </div>

    <?php else:
      $summary = zabilo_loyalty_get_reports_summary();
      $filter_type = sanitize_key((string) ($_GET['tx_type'] ?? ''));
      $txs = zabilo_loyalty_get_recent_transactions(80, $filter_type);
    ?>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:18px;">
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
          <div style="color:#64748b;font-size:12px;">تعداد اعضا (فعال)</div>
          <div style="font-size:22px;font-weight:700;color:#0f172a;"><?php echo esc_html(number_format($summary['totalMembers'])); ?> <small style="font-size:13px;color:#059669;">(<?php echo esc_html(number_format($summary['activeMembers'])); ?>)</small></div>
        </div>
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
          <div style="color:#64748b;font-size:12px;">امتیاز صادرشده</div>
          <div style="font-size:22px;font-weight:700;color:#059669;"><?php echo esc_html(number_format($summary['totalEarned'])); ?></div>
        </div>
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
          <div style="color:#64748b;font-size:12px;">امتیاز مصرف‌شده</div>
          <div style="font-size:22px;font-weight:700;color:#0284c7;"><?php echo esc_html(number_format($summary['totalSpent'])); ?></div>
        </div>
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
          <div style="color:#64748b;font-size:12px;">امتیاز ابطال‌شده / منقضی</div>
          <div style="font-size:22px;font-weight:700;color:#dc2626;"><?php echo esc_html(number_format($summary['totalRevoked'])); ?> / <?php echo esc_html(number_format($summary['totalExpired'])); ?></div>
        </div>
        <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
          <div style="color:#64748b;font-size:12px;">ارزش تخفیف‌های مصرف‌شده</div>
          <div style="font-size:20px;font-weight:700;color:#0f172a;"><?php echo esc_html(number_format($summary['totalDiscountToman'])); ?> <small style="font-size:12px;">تومان</small></div>
        </div>
      </div>

      <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
          <h3 style="margin:0;">دفتر کل تراکنش‌های امتیاز</h3>
          <form method="get" style="display:flex;gap:6px;align-items:center;">
            <input type="hidden" name="page" value="zabilo-loyalty-club" />
            <input type="hidden" name="tab" value="reports" />
            <select name="tx_type">
              <option value="">همه تراکنش‌ها</option>
              <option value="earn" <?php selected($filter_type, 'earn'); ?>>دریافت خرید</option>
              <option value="redeem" <?php selected($filter_type, 'redeem'); ?>>مصرف در سفارش</option>
              <option value="revoke" <?php selected($filter_type, 'revoke'); ?>>ابطال/مرجوعی</option>
              <option value="restore" <?php selected($filter_type, 'restore'); ?>>بازگشت مصرف</option>
              <option value="expire" <?php selected($filter_type, 'expire'); ?>>انقضای اعتبار</option>
              <option value="adjust" <?php selected($filter_type, 'adjust'); ?>>تعدیل دستی</option>
            </select>
            <button type="submit" class="button">فیلتر</button>
          </form>
        </div>
        <table class="widefat striped">
          <thead>
            <tr>
              <th>مشتری</th>
              <th>نوع</th>
              <th>امتیاز</th>
              <th>مانده پس از تراکنش</th>
              <th>تخفیف (تومان)</th>
              <th>علت</th>
              <th>سفارش</th>
              <th>تاریخ</th>
            </tr>
          </thead>
          <tbody>
          <?php if (empty($txs)): ?>
            <tr><td colspan="8" style="text-align:center;color:#64748b;padding:20px;">تراکنشی ثبت نشده است.</td></tr>
          <?php else: foreach ($txs as $t): ?>
            <tr>
              <td>
                <strong><?php echo esc_html($t['customerName']); ?></strong><br/>
                <small dir="ltr" style="color:#64748b;"><?php echo esc_html($t['phone']); ?></small>
              </td>
              <td><?php echo esc_html(zabilo_loyalty_tx_label_fa($t['type'])); ?></td>
              <td dir="ltr" style="font-weight:700;color:<?php echo (int) $t['points'] >= 0 ? '#059669' : '#dc2626'; ?>;">
                <?php echo ((int) $t['points'] >= 0 ? '+' : '') . esc_html(number_format((int) $t['points'])); ?>
              </td>
              <td><?php echo esc_html(number_format((int) $t['balanceAfter'])); ?></td>
              <td><?php echo (int) $t['discountToman'] > 0 ? esc_html(number_format((int) $t['discountToman'])) : '—'; ?></td>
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
