<?php
/**
 * Zabilo Loyalty Club — Phase 3 WordPress Admin Tabs (9 Independent Sections)
 * Tabs: wheel, birthday, occasions, chain_missions, challenges, adv_referral, personalized, vip, p3_reports.
 * Integrated directly inside the existing zabilo-loyalty-club admin menu.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_p3_tabs_map() {
  return array(
    'wheel'          => 'گردونه شانس',
    'birthday'       => 'پاداش تولد',
    'occasions'      => 'مناسبت‌ها',
    'chain_missions' => 'مأموریت زنجیره‌ای',
    'challenges'     => 'چالش گروهی',
    'adv_referral'   => 'دعوت پیشرفته',
    'personalized'   => 'پاداش اختصاصی',
    'vip'            => 'مزایای VIP',
    'p3_reports'     => 'گزارش فاز ۳',
  );
}

function zabilo_loyalty_p3_handle_admin_post() {
  if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST' || !current_user_can('manage_options')) {
    return array('handled' => false, 'notice' => '', 'type' => 'success');
  }
  $s = zabilo_get_loyalty_p3_settings();

  if (isset($_POST['zabilo_loy3_toggle_flags'])) {
    check_admin_referer('zabilo_loy3_flags_nonce');
    $s['wheel_enabled'] = !empty($_POST['wheel_enabled']);
    $s['birthday_enabled'] = !empty($_POST['birthday_enabled']);
    $s['occasions_enabled'] = !empty($_POST['occasions_enabled']);
    $s['chain_missions_enabled'] = !empty($_POST['chain_missions_enabled']);
    $s['challenges_enabled'] = !empty($_POST['challenges_enabled']);
    $s['adv_referral_enabled'] = !empty($_POST['adv_referral_enabled']);
    $s['personalized_enabled'] = !empty($_POST['personalized_enabled']);
    $s['vip_enabled'] = !empty($_POST['vip_enabled']);
    update_option(ZABILO_LOYALTY_PHASE3_SETTINGS_OPTION, zabilo_loyalty_p3_sanitize_settings($s), true);
    return array('handled' => true, 'notice' => 'وضعیت فعال‌سازی ماژول‌های فاز ۳ باشگاه مشتریان ذخیره شد.', 'type' => 'success');
  }
  if (isset($_POST['zabilo_loy3_save_wheel'])) {
    check_admin_referer('zabilo_loy3_wheel_nonce');
    $res = zabilo_loyalty_save_wheel($_POST);
    return array('handled' => true, 'notice' => is_wp_error($res) ? $res->get_error_message() : 'گردونه شانس ذخیره شد.', 'type' => is_wp_error($res) ? 'error' : 'success');
  }
  if (isset($_POST['zabilo_loy3_save_prize'])) {
    check_admin_referer('zabilo_loy3_prize_nonce');
    $res = zabilo_loyalty_save_wheel_prize($_POST);
    return array('handled' => true, 'notice' => is_wp_error($res) ? $res->get_error_message() : 'بخش جایزه گردونه ذخیره شد.', 'type' => is_wp_error($res) ? 'error' : 'success');
  }
  if (isset($_POST['zabilo_loy3_save_birthday'])) {
    check_admin_referer('zabilo_loy3_bday_nonce');
    $merged = array_merge($s, array(
      'birthday_enabled'           => !empty($_POST['birthday_enabled']),
      'birthday_bonus_points'      => wp_unslash($_POST['birthday_bonus_points'] ?? 100),
      'birthday_reward_type'       => wp_unslash($_POST['birthday_reward_type'] ?? 'points'),
      'birthday_coupon_value'      => wp_unslash($_POST['birthday_coupon_value'] ?? 10),
      'birthday_expiry_days'       => wp_unslash($_POST['birthday_expiry_days'] ?? 14),
      'birthday_min_tier_rank'     => wp_unslash($_POST['birthday_min_tier_rank'] ?? 1),
      'birthday_allow_change_days' => wp_unslash($_POST['birthday_allow_change_days'] ?? 180),
      'birthday_max_changes'       => wp_unslash($_POST['birthday_max_changes'] ?? 1),
      'birthday_tier_map'          => array(
        'bronze'   => wp_unslash($_POST['bday_bronze'] ?? 100),
        'silver'   => wp_unslash($_POST['bday_silver'] ?? 150),
        'gold'     => wp_unslash($_POST['bday_gold'] ?? 250),
        'platinum' => wp_unslash($_POST['bday_platinum'] ?? 500),
      ),
    ));
    update_option(ZABILO_LOYALTY_PHASE3_SETTINGS_OPTION, zabilo_loyalty_p3_sanitize_settings($merged), true);
    return array('handled' => true, 'notice' => 'تنظیمات پاداش تولد ذخیره شد.', 'type' => 'success');
  }
  if (isset($_POST['zabilo_loy3_save_occasion'])) {
    check_admin_referer('zabilo_loy3_occ_nonce');
    $res = zabilo_loyalty_save_occasion($_POST);
    return array('handled' => true, 'notice' => is_wp_error($res) ? $res->get_error_message() : 'مناسبت جدید ذخیره شد.', 'type' => is_wp_error($res) ? 'error' : 'success');
  }
  if (isset($_POST['zabilo_loy3_save_chain'])) {
    check_admin_referer('zabilo_loy3_chain_nonce');
    $res = zabilo_loyalty_save_chain_mission($_POST);
    return array('handled' => true, 'notice' => is_wp_error($res) ? $res->get_error_message() : 'مأموریت زنجیره‌ای ثبت شد.', 'type' => is_wp_error($res) ? 'error' : 'success');
  }
  if (isset($_POST['zabilo_loy3_save_challenge'])) {
    check_admin_referer('zabilo_loy3_challenge_nonce');
    $res = zabilo_loyalty_save_challenge($_POST);
    return array('handled' => true, 'notice' => is_wp_error($res) ? $res->get_error_message() : 'چالش گروهی ثبت شد.', 'type' => is_wp_error($res) ? 'error' : 'success');
  }
  if (isset($_POST['zabilo_loy3_save_referral'])) {
    check_admin_referer('zabilo_loy3_ref_nonce');
    $merged = array_merge($s, array(
      'adv_referral_enabled'        => !empty($_POST['adv_referral_enabled']),
      'ref_trigger_stage'           => wp_unslash($_POST['ref_trigger_stage'] ?? 'completed'),
      'ref_referrer_points'         => wp_unslash($_POST['ref_referrer_points'] ?? 150),
      'ref_referee_points'          => wp_unslash($_POST['ref_referee_points'] ?? 75),
      'ref_min_order_amount'        => wp_unslash($_POST['ref_min_order_amount'] ?? 200000),
      'ref_max_successful_per_user' => wp_unslash($_POST['ref_max_successful_per_user'] ?? 20),
    ));
    update_option(ZABILO_LOYALTY_PHASE3_SETTINGS_OPTION, zabilo_loyalty_p3_sanitize_settings($merged), true);
    return array('handled' => true, 'notice' => 'تنظیمات دعوت دوستان پیشرفته ذخیره شد.', 'type' => 'success');
  }
  if (isset($_POST['zabilo_loy3_grant_personalized'])) {
    check_admin_referer('zabilo_loy3_pers_nonce');
    $cnt = zabilo_loyalty_grant_personalized_bulk(
      sanitize_key((string) ($_POST['target_mode'] ?? 'user')),
      sanitize_text_field((string) ($_POST['target_value'] ?? '')),
      sanitize_key((string) ($_POST['reward_type'] ?? 'points')),
      max(1, (int) ($_POST['amount'] ?? 0)),
      sanitize_text_field((string) ($_POST['reason'] ?? 'پاداش اختصاصی باشگاه مشتریان'))
    );
    return array('handled' => true, 'notice' => sprintf('پاداش اختصاصی برای %d کاربر صادر و در Ledger ثبت شد.', (int) $cnt), 'type' => 'success');
  }
  if (isset($_POST['zabilo_loy3_save_vip'])) {
    check_admin_referer('zabilo_loy3_vip_nonce');
    zabilo_loyalty_save_vip_benefit($_POST);
    return array('handled' => true, 'notice' => 'مزایای VIP سطح موردنظر به‌روزرسانی شد.', 'type' => 'success');
  }
  if (isset($_POST['zabilo_loy3_gen_sandbox'])) {
    check_admin_referer('zabilo_loy3_sandbox_nonce');
    zabilo_loyalty_p3_generate_sandbox();
    return array('handled' => true, 'notice' => 'داده‌های آزمایشی ایزوله فاز ۳ (is_test=1) ساخته شد.', 'type' => 'success');
  }
  if (isset($_POST['zabilo_loy3_purge_sandbox'])) {
    check_admin_referer('zabilo_loy3_sandbox_nonce');
    $rem = zabilo_loyalty_p3_purge_sandbox();
    return array('handled' => true, 'notice' => sprintf('%d رکورد آزمایشی فاز ۳ پاک‌سازی شد.', (int) $rem), 'type' => 'success');
  }
  return array('handled' => false, 'notice' => '', 'type' => 'success');
}

function zabilo_loyalty_p3_render_tab($active_tab) {
  global $wpdb;
  zabilo_ensure_loyalty_phase3_tables();
  $t = zabilo_loyalty_p3_tables();
  $s = zabilo_get_loyalty_p3_settings();

  if ($active_tab === 'wheel') :
    $wheels = $wpdb->get_results("SELECT * FROM {$t['wheels']} ORDER BY id DESC", ARRAY_A);
    ?>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;margin-bottom:16px;">
      <h3 style="margin-top:0;">ایجاد گردونه شانس جدید</h3>
      <form method="post" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;align-items:end;">
        <?php wp_nonce_field('zabilo_loy3_wheel_nonce'); ?>
        <label>عنوان گردونه<br><input type="text" name="title" required style="width:100%;"></label>
        <label>تعداد بخش<br><input type="number" name="segments_count" value="6" min="2" max="12" style="width:100%;"></label>
        <label>هزینه چرخش (امتیاز)<br><input type="number" name="spin_cost_points" value="0" min="0" style="width:100%;"></label>
        <label>حداقل رتبه سطح<br><input type="number" name="min_tier_rank" value="1" min="1" style="width:100%;"></label>
        <label>حداقل مبلغ خرید برای شانس<br><input type="number" name="min_order_for_ticket" value="0" min="0" style="width:100%;"></label>
        <label><input type="checkbox" name="is_vip_only" value="1"> فقط VIP</label>
        <label><input type="checkbox" name="is_active" value="1"> فعال</label>
        <button type="submit" name="zabilo_loy3_save_wheel" class="button button-primary">ذخیره گردونه</button>
      </form>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;margin-bottom:16px;">
      <h3 style="margin-top:0;">افزودن بخش جایزه به گردونه</h3>
      <form method="post" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end;">
        <?php wp_nonce_field('zabilo_loy3_prize_nonce'); ?>
        <label>گردونه<br><select name="wheel_id" style="width:100%;"><?php foreach ((array) $wheels as $w) echo '<option value="' . (int) $w['id'] . '">' . esc_html($w['title']) . '</option>'; ?></select></label>
        <label>عنوان جایزه<br><input type="text" name="label" required style="width:100%;"></label>
        <label>نوع جایزه<br><select name="prize_type" style="width:100%;"><?php foreach (zabilo_loyalty_prize_types() as $k => $v) echo '<option value="' . esc_attr($k) . '">' . esc_html($v) . '</option>'; ?></select></label>
        <label>مقدار<br><input type="number" name="prize_value" value="50" min="0" style="width:100%;"></label>
        <label>وزن احتمال<br><input type="number" step="0.5" name="probability_weight" value="10" style="width:100%;"></label>
        <label>موجودی (-1=نامحدود)<br><input type="number" name="stock_total" value="-1" style="width:100%;"></label>
        <label>رنگ<br><input type="color" name="color_hex" value="#0F7B33"></label>
        <label><input type="checkbox" name="is_active" value="1" checked> فعال</label>
        <button type="submit" name="zabilo_loy3_save_prize" class="button">افزودن جایزه</button>
      </form>
    </div>
    <?php
  elseif ($active_tab === 'birthday') : ?>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;">
      <h3 style="margin-top:0;">تنظیمات پاداش تولد مشتری</h3>
      <form method="post" style="display:grid;gap:10px;max-width:520px;">
        <?php wp_nonce_field('zabilo_loy3_bday_nonce'); ?>
        <label><input type="checkbox" name="birthday_enabled" value="1" <?php checked(!empty($s['birthday_enabled'])); ?>> فعال‌سازی پاداش تولد</label>
        <label>نوع پاداش<br><select name="birthday_reward_type"><option value="points" <?php selected($s['birthday_reward_type'], 'points'); ?>>امتیاز هدیه</option><option value="coupon_percent" <?php selected($s['birthday_reward_type'], 'coupon_percent'); ?>>کد تخفیف درصدی</option><option value="coupon_fixed" <?php selected($s['birthday_reward_type'], 'coupon_fixed'); ?>>کد تخفیف مبلغی</option><option value="free_shipping" <?php selected($s['birthday_reward_type'], 'free_shipping'); ?>>ارسال رایگان</option><option value="free_spin" <?php selected($s['birthday_reward_type'], 'free_spin'); ?>>شانس گردونه</option><option value="tier_special" <?php selected($s['birthday_reward_type'], 'tier_special'); ?>>ویژه سطح عضویت</option></select></label>
        <label>امتیاز برنزی / نقره‌ای / طلایی / پلاتینیوم<br>
          <input type="number" name="bday_bronze" value="<?php echo (int) ($s['birthday_tier_map']['bronze'] ?? 100); ?>" style="width:90px;">
          <input type="number" name="bday_silver" value="<?php echo (int) ($s['birthday_tier_map']['silver'] ?? 150); ?>" style="width:90px;">
          <input type="number" name="bday_gold" value="<?php echo (int) ($s['birthday_tier_map']['gold'] ?? 250); ?>" style="width:90px;">
          <input type="number" name="bday_platinum" value="<?php echo (int) ($s['birthday_tier_map']['platinum'] ?? 500); ?>" style="width:90px;">
        </label>
        <label>حداکثر تغییر تاریخ تولد مجاز: <input type="number" name="birthday_max_changes" value="<?php echo (int) $s['birthday_max_changes']; ?>" style="width:70px;"></label>
        <button type="submit" name="zabilo_loy3_save_birthday" class="button button-primary">ذخیره تنظیمات تولد</button>
      </form>
    </div>
  <?php elseif ($active_tab === 'occasions') :
    $occs = $wpdb->get_results("SELECT * FROM {$t['occasions']} ORDER BY id DESC", ARRAY_A); ?>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;margin-bottom:16px;">
      <h3 style="margin-top:0;">ایجاد جایزه مناسبتی</h3>
      <form method="post" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;align-items:end;">
        <?php wp_nonce_field('zabilo_loy3_occ_nonce'); ?>
        <label>عنوان<br><input type="text" name="title" required style="width:100%;"></label>
        <label>مناسبت<br><select name="occasion_kind" style="width:100%;"><?php foreach (zabilo_loyalty_occasion_kinds() as $k => $v) echo '<option value="' . esc_attr($k) . '">' . esc_html($v) . '</option>'; ?></select></label>
        <label>نوع جایزه<br><select name="reward_type" style="width:100%;"><option value="points">امتیاز</option><option value="coupon_percent">تخفیف درصدی</option><option value="coupon_fixed">تخفیف مبلغی</option><option value="free_shipping">ارسال رایگان</option><option value="free_spin">شانس گردونه</option></select></label>
        <label>مقدار<br><input type="number" name="reward_value" value="100" style="width:100%;"></label>
        <label>سقف دریافت<br><input type="number" name="max_claims" value="0" style="width:100%;"></label>
        <label><input type="checkbox" name="is_active" value="1"> فعال</label>
        <button type="submit" name="zabilo_loy3_save_occasion" class="button button-primary">ثبت مناسبت</button>
      </form>
    </div>
    <table class="widefat striped"><thead><tr><th>عنوان</th><th>نوع</th><th>پاداش</th><th>دریافتی</th><th>وضعیت</th></tr></thead><tbody>
      <?php foreach ((array) $occs as $o) echo '<tr><td>' . esc_html($o['title']) . '</td><td>' . esc_html($o['occasion_kind']) . '</td><td>' . esc_html($o['reward_type'] . ': ' . $o['reward_value']) . '</td><td>' . (int) $o['claims_count'] . '</td><td>' . (!empty($o['is_active']) ? 'فعال' : 'غیرفعال') . '</td></tr>'; ?>
    </tbody></table>
  <?php elseif ($active_tab === 'chain_missions') : ?>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;">
      <h3 style="margin-top:0;">ایجاد مأموریت زنجیره‌ای (چندمرحله‌ای)</h3>
      <form method="post" style="display:grid;gap:10px;max-width:600px;">
        <?php wp_nonce_field('zabilo_loy3_chain_nonce'); ?>
        <label>عنوان مأموریت<br><input type="text" name="title" required style="width:100%;"></label>
        <label>مراحل (JSON)<br><textarea name="steps_json" rows="4" style="width:100%;direction:ltr;">[{"title":"اولین خرید","step_type":"order_count","target_value":1,"step_points":30},{"title":"شرکت در گردونه","step_type":"spin_wheel","target_value":1,"step_points":20}]</textarea></label>
        <label>پاداش نهایی (امتیاز): <input type="number" name="final_reward_value" value="150"></label>
        <label><input type="checkbox" name="is_active" value="1"> فعال</label>
        <button type="submit" name="zabilo_loy3_save_chain" class="button button-primary">ذخیره مأموریت زنجیره‌ای</button>
      </form>
    </div>
  <?php elseif ($active_tab === 'challenges') : ?>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;">
      <h3 style="margin-top:0;">ایجاد چالش گروهی و رقابتی</h3>
      <form method="post" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;align-items:end;">
        <?php wp_nonce_field('zabilo_loy3_challenge_nonce'); ?>
        <label>عنوان چالش<br><input type="text" name="title" required style="width:100%;"></label>
        <label>معیار<br><select name="metric_type" style="width:100%;"><option value="orders_count">تعداد سفارش موفق</option><option value="category_qty">خرید از دسته‌بندی</option><option value="missions_completed">مأموریت‌های تکمیل‌شده</option></select></label>
        <label>هدف نهایی<br><input type="number" name="goal_value" value="1000" min="1" style="width:100%;"></label>
        <label>پاداش هر کاربر (امتیاز)<br><input type="number" name="reward_value" value="80" min="0" style="width:100%;"></label>
        <label><input type="checkbox" name="is_active" value="1"> فعال</label>
        <button type="submit" name="zabilo_loy3_save_challenge" class="button button-primary">ثبت چالش</button>
      </form>
    </div>
  <?php elseif ($active_tab === 'adv_referral') : ?>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;">
      <h3 style="margin-top:0;">تنظیمات سیستم دعوت دوستان پیشرفته (ضدتقلب)</h3>
      <form method="post" style="display:grid;gap:10px;max-width:480px;">
        <?php wp_nonce_field('zabilo_loy3_ref_nonce'); ?>
        <label><input type="checkbox" name="adv_referral_enabled" value="1" <?php checked(!empty($s['adv_referral_enabled'])); ?>> فعال‌سازی دعوت پیشرفته</label>
        <label>شرط صدور پاداش<br><select name="ref_trigger_stage"><option value="registered" <?php selected($s['ref_trigger_stage'], 'registered'); ?>>ثبت‌نام دوست</option><option value="first_paid" <?php selected($s['ref_trigger_stage'], 'first_paid'); ?>>اولین خرید موفق</option><option value="min_amount" <?php selected($s['ref_trigger_stage'], 'min_amount'); ?>>رسیدن به حداقل مبلغ</option><option value="completed" <?php selected($s['ref_trigger_stage'], 'completed'); ?>>تکمیل اولین سفارش</option></select></label>
        <label>امتیاز معرف: <input type="number" name="ref_referrer_points" value="<?php echo (int) $s['ref_referrer_points']; ?>"></label>
        <label>امتیاز دوست جدید: <input type="number" name="ref_referee_points" value="<?php echo (int) $s['ref_referee_points']; ?>"></label>
        <label>سقف دعوت موفق هر کاربر: <input type="number" name="ref_max_successful_per_user" value="<?php echo (int) $s['ref_max_successful_per_user']; ?>"></label>
        <button type="submit" name="zabilo_loy3_save_referral" class="button button-primary">ذخیره قوانین دعوت</button>
      </form>
    </div>
  <?php elseif ($active_tab === 'personalized') : ?>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;">
      <h3 style="margin-top:0;">اعطای پاداش شخصی‌سازی‌شده (ثبت اتمیک در Ledger مرکزی)</h3>
      <form method="post" style="display:grid;gap:10px;max-width:480px;">
        <?php wp_nonce_field('zabilo_loy3_pers_nonce'); ?>
        <label>حالت هدف<br><select name="target_mode"><option value="user">یک کاربر</option><option value="users_list">لیست شناسه‌ها (با کاما)</option><option value="segment">گروه CRM (slug)</option><option value="tier">سطح عضویت</option></select></label>
        <label>مقدار هدف<br><input type="text" name="target_value" required placeholder="مثال: 12 یا gold یا churn_risk" style="width:100%;"></label>
        <label>نوع پاداش<br><select name="reward_type"><option value="points">امتیاز باشگاه</option><option value="coupon_fixed">کد تخفیف مبلغی</option><option value="coupon_percent">کد تخفیف درصدی</option><option value="free_spin">شانس گردونه</option></select></label>
        <label>مقدار<br><input type="number" name="amount" value="50" min="1" required></label>
        <label>علت<br><input type="text" name="reason" value="پاداش وفاداری اختصاصی" required style="width:100%;"></label>
        <button type="submit" name="zabilo_loy3_grant_personalized" class="button button-primary">صدور پاداش</button>
      </form>
    </div>
  <?php elseif ($active_tab === 'vip') :
    $vips = zabilo_loyalty_get_all_vip_benefits();
    foreach ($vips as $vp) : ?>
      <form method="post" style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;margin-bottom:10px;display:flex;gap:10px;flex-wrap:wrap;align-items:end;">
        <?php wp_nonce_field('zabilo_loy3_vip_nonce'); ?>
        <input type="hidden" name="tier_slug" value="<?php echo esc_attr($vp['tier_slug']); ?>">
        <strong style="min-width:90px;"><?php echo esc_html(strtoupper($vp['tier_slug'])); ?></strong>
        <label><input type="checkbox" name="exclusive_wheel_access" value="1" <?php checked(!empty($vp['exclusive_wheel_access'])); ?>> گردونه VIP</label>
        <label>افزایش شفاف وزن امتیاز (%)<br><input type="number" step="0.5" name="spin_weight_boost_percent" value="<?php echo esc_attr($vp['spin_weight_boost_percent']); ?>" style="width:80px;"></label>
        <label>توضیح شفاف برای کاربر<br><input type="text" name="spin_boost_transparency_note" value="<?php echo esc_attr($vp['spin_boost_transparency_note']); ?>" style="width:240px;"></label>
        <label>زودتر (ساعت)<br><input type="number" name="early_campaign_hours" value="<?php echo (int) $vp['early_campaign_hours']; ?>" style="width:70px;"></label>
        <button type="submit" name="zabilo_loy3_save_vip" class="button">ذخیره</button>
      </form>
    <?php endforeach;
  else : // p3_reports
    $from = sanitize_text_field((string) ($_GET['p3_from'] ?? ''));
    $to = sanitize_text_field((string) ($_GET['p3_to'] ?? ''));
    $rtype = sanitize_key((string) ($_GET['p3_rtype'] ?? ''));
    $rep = zabilo_loyalty_p3_get_reports($from, $to, $rtype);
    ?>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;margin-bottom:16px;">
      <h3 style="margin-top:0;">فعال‌سازی مستقل قابلیت‌های فاز ۳ (پیش‌فرض: غیرفعال)</h3>
      <form method="post" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;">
        <?php wp_nonce_field('zabilo_loy3_flags_nonce'); ?>
        <label><input type="checkbox" name="wheel_enabled" value="1" <?php checked(!empty($s['wheel_enabled'])); ?>> گردونه شانس</label>
        <label><input type="checkbox" name="birthday_enabled" value="1" <?php checked(!empty($s['birthday_enabled'])); ?>> پاداش تولد</label>
        <label><input type="checkbox" name="occasions_enabled" value="1" <?php checked(!empty($s['occasions_enabled'])); ?>> مناسبت‌ها</label>
        <label><input type="checkbox" name="chain_missions_enabled" value="1" <?php checked(!empty($s['chain_missions_enabled'])); ?>> مأموریت زنجیره‌ای</label>
        <label><input type="checkbox" name="challenges_enabled" value="1" <?php checked(!empty($s['challenges_enabled'])); ?>> چالش گروهی</label>
        <label><input type="checkbox" name="adv_referral_enabled" value="1" <?php checked(!empty($s['adv_referral_enabled'])); ?>> دعوت پیشرفته</label>
        <label><input type="checkbox" name="personalized_enabled" value="1" <?php checked(!empty($s['personalized_enabled'])); ?>> پاداش اختصاصی</label>
        <label><input type="checkbox" name="vip_enabled" value="1" <?php checked(!empty($s['vip_enabled'])); ?>> مزایای VIP</label>
        <button type="submit" name="zabilo_loy3_toggle_flags" class="button button-primary">ذخیره وضعیت</button>
      </form>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;margin-bottom:16px;">
      <h3 style="margin-top:0;">گزارش عملکرد فاز ۳</h3>
      <p>تعداد چرخش‌ها: <strong><?php echo (int) $rep['totalSpins']; ?></strong> | امتیاز مصرف‌شده: <strong><?php echo (int) $rep['pointsSpentOnWheel']; ?></strong> | تخفیف صادرشده: <strong><?php echo number_format((int) $rep['discountIssuedToman']); ?> ت</strong> | پاداش تولد: <strong><?php echo (int) $rep['birthdayGrants']; ?></strong> | مناسبتی: <strong><?php echo (int) $rep['occasionGrants']; ?></strong> | دعوت موفق: <strong><?php echo (int) $rep['successfulReferrals']; ?></strong> | مشارکت چالش: <strong><?php echo (int) $rep['challengeJoins']; ?></strong> | مأموریت زنجیره‌ای تکمیل‌شده: <strong><?php echo (int) $rep['chainMissionsDone']; ?></strong></p>
      <div style="display:flex;gap:10px;">
        <form method="post"><?php wp_nonce_field('zabilo_loy3_sandbox_nonce'); ?><button type="submit" name="zabilo_loy3_gen_sandbox" class="button button-primary">تولید داده آزمایشی فاز ۳ (is_test=1)</button></form>
        <form method="post"><?php wp_nonce_field('zabilo_loy3_sandbox_nonce'); ?><button type="submit" name="zabilo_loy3_purge_sandbox" class="button">پاک‌سازی داده‌های تست</button></form>
      </div>
    </div>
  <?php endif;
}
