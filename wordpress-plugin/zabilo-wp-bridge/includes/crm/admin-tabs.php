<?php
/**
 * Zabilo Phase 3 — WP Admin Tab Renderers for Smart CRM & Marketing Automation
 * Renders all 9 independent tabs: dashboard, customers, segments, rfm, churn,
 * automations, winback, recommendations, reports (with isolated test sandbox controls).
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_crm_render_tab_dashboard($settings, $days = 30, $include_test = false) {
  $m = zabilo_crm_get_dashboard_metrics($days, $include_test);
  ?>
  <form method="get" class="zabilo-crm-filterbar">
    <input type="hidden" name="page" value="zabilo-smart-crm">
    <input type="hidden" name="tab" value="dashboard">
    <label style="font-size:13px;font-weight:600;">بازه گزارش:
      <select name="days" style="margin-right:6px;">
        <option value="7" <?php selected($days, 7); ?>>۷ روز اخیر</option>
        <option value="30" <?php selected($days, 30); ?>>۳۰ روز اخیر</option>
        <option value="90" <?php selected($days, 90); ?>>۹۰ روز اخیر</option>
        <option value="180" <?php selected($days, 180); ?>>۱۸۰ روز اخیر</option>
      </select>
    </label>
    <label style="font-size:13px;"><input type="checkbox" name="include_test" value="1" <?php checked($include_test); ?>> نمایش داده‌های آزمایشی</label>
    <button type="submit" class="button">اعمال فیلتر</button>
  </form>

  <div class="zabilo-crm-kpis">
    <?php
    $cards = array(
      array('کل مشتریان', number_format($m['totalCustomers']), '#0f172a'),
      array('مشتریان فعال', number_format($m['activeCustomers']), '#059669'),
      array('مشتریان جدید', number_format($m['newCustomers']), '#2563eb'),
      array('مشتریان غیرفعال', number_format($m['inactiveCustomers']), '#d97706'),
      array('در معرض ریزش', number_format($m['churnRiskCustomers']), '#dc2626'),
      array('نرخ بازگشت مشتری', $m['retentionRate'] . '%', '#047857'),
      array('میانگین سفارش', number_format($m['avgOrderValue']) . ' ت', '#334155'),
      array('ارزش طول عمر مشتری', number_format($m['avgCustomerLtv']) . ' ت', '#1d4ed8'),
      array('درآمد کمپین بازگشت', number_format($m['winbackRevenue']) . ' ت', '#7c3aed'),
      array('نرخ تبدیل بازگشت', $m['winbackConvRate'] . '%', '#6d28d9'),
    );
    foreach ($cards as $c) : ?>
      <div class="zabilo-crm-kpi" style="border-top-color:<?php echo esc_attr($c[2]); ?>;">
        <div class="zabilo-crm-kpi-label"><?php echo esc_html($c[0]); ?></div>
        <div class="zabilo-crm-kpi-value" style="color:<?php echo esc_attr($c[2]); ?>;"><?php echo esc_html($c[1]); ?></div>
      </div>
    <?php endforeach; ?>
  </div>

  <div class="zabilo-crm-card">
    <h3>تنظیمات بخش‌های بازاریابی هوشمند</h3>
    <p class="zabilo-crm-card-sub">امکانات مورد نیاز را فعال یا غیرفعال کرده و ذخیره کنید.</p>
    <form method="post">
      <?php wp_nonce_field('zabilo_crm_settings_nonce'); ?>
      <div class="zabilo-crm-toggle-grid">
        <label class="zabilo-crm-toggle"><input type="checkbox" name="enabled" value="1" <?php checked(!empty($settings['enabled'])); ?>> فعال‌سازی بازاریابی هوشمند</label>
        <label class="zabilo-crm-toggle"><input type="checkbox" name="intelligence_enabled" value="1" <?php checked(!empty($settings['intelligence_enabled'])); ?>> تحلیل رفتار مشتری</label>
        <label class="zabilo-crm-toggle"><input type="checkbox" name="segments_enabled" value="1" <?php checked(!empty($settings['segments_enabled'])); ?>> گروه‌بندی مشتریان</label>
        <label class="zabilo-crm-toggle"><input type="checkbox" name="rfm_enabled" value="1" <?php checked(!empty($settings['rfm_enabled'])); ?>> تحلیل RFM</label>
        <label class="zabilo-crm-toggle"><input type="checkbox" name="churn_enabled" value="1" <?php checked(!empty($settings['churn_enabled'])); ?>> تشخیص ریزش</label>
        <label class="zabilo-crm-toggle"><input type="checkbox" name="automations_enabled" value="1" <?php checked(!empty($settings['automations_enabled'])); ?>> اتوماسیون بازاریابی</label>
        <label class="zabilo-crm-toggle"><input type="checkbox" name="recommendations_enabled" value="1" <?php checked(!empty($settings['recommendations_enabled'])); ?>> پیشنهاد هوشمند محصول</label>
        <label class="zabilo-crm-toggle"><input type="checkbox" name="winback_enabled" value="1" <?php checked(!empty($settings['winback_enabled'])); ?>> کمپین بازگشت مشتری</label>
        <label class="zabilo-crm-toggle"><input type="checkbox" name="notifications_enabled" value="1" <?php checked(!empty($settings['notifications_enabled'])); ?>> اعلان‌های درون‌برنامه‌ای</label>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <button type="submit" name="zabilo_crm_save_settings" class="button button-primary">ذخیره تنظیمات</button>
      </div>
    </form>
    <hr style="border:0;border-top:1px solid #f1f5f9;margin:16px 0;">
    <form method="post" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
      <?php wp_nonce_field('zabilo_crm_sync_nonce'); ?>
      <button type="submit" name="zabilo_crm_run_sync" class="button">همگام‌سازی دستی اطلاعات مشتریان</button>
      <span style="font-size:12px;color:#64748b;">در هر اجرا تا ۱۰۰ پروفایل به‌روزرسانی می‌شود.</span>
    </form>
  </div>
  <?php
}

function zabilo_crm_render_tab_customers() {
  global $wpdb;
  $tables = zabilo_crm_tables();
  $search = sanitize_text_field((string) ($_GET['s_uid'] ?? ''));
  $rows = $search !== '' && ctype_digit($search)
    ? $wpdb->get_results($wpdb->prepare("SELECT * FROM {$tables['profiles']} WHERE user_id = %d LIMIT 50", absint($search)), ARRAY_A)
    : $wpdb->get_results("SELECT * FROM {$tables['profiles']} ORDER BY synced_at DESC LIMIT 60", ARRAY_A);
  ?>
  <form method="get" style="margin-bottom:12px;">
    <input type="hidden" name="page" value="zabilo-smart-crm">
    <input type="hidden" name="tab" value="customers">
    <input type="text" name="s_uid" value="<?php echo esc_attr($search); ?>" placeholder="شناسه کاربر...">
    <button type="submit" class="button">جستجو</button>
  </form>
  <table class="widefat striped">
    <thead>
      <tr>
        <th>کاربر</th><th>سفارش موفق / لغو</th><th>مجموع خرید</th><th>AOV</th><th>آخرین خرید</th><th>RFM</th><th>ریسک ریزش</th><th>حالت</th><th>حریم خصوصی</th>
      </tr>
    </thead>
    <tbody>
    <?php if (empty($rows)) : ?>
      <tr><td colspan="9">هنوز پروفایلی ثبت نشده است. همگام‌سازی را اجرا کنید یا از تب گزارش‌ها داده تست بسازید.</td></tr>
    <?php else : foreach ($rows as $r) : ?>
      <tr>
        <td>#<?php echo (int) $r['user_id']; ?></td>
        <td><?php echo (int) $r['successful_orders']; ?> / <?php echo (int) $r['cancelled_orders']; ?></td>
        <td><?php echo esc_html(number_format((int) $r['total_spent'])); ?> ت</td>
        <td><?php echo esc_html(number_format((int) $r['avg_order_value'])); ?> ت</td>
        <td><?php echo (int) $r['days_since_last_order']; ?> روز پیش</td>
        <td><strong><?php echo esc_html($r['rfm_score']); ?></strong> (<?php echo esc_html($r['rfm_segment']); ?>)</td>
        <td><?php echo esc_html($r['churn_risk_level']); ?> (<?php echo (int) $r['churn_risk_score']; ?>)</td>
        <td><?php echo !empty($r['is_test']) ? '<span style="color:#7c3aed;font-weight:700;">تستی</span>' : 'واقعی'; ?></td>
        <td>
          <form method="post" onsubmit="return confirm('آیا تمام داده‌های CRM این کاربر حذف/ناشناس شود؟ سفارش‌ها، کیف پول و امتیاز باشگاه دست‌نخورده می‌مانند.');">
            <?php wp_nonce_field('zabilo_crm_privacy_nonce'); ?>
            <input type="hidden" name="privacy_user_id" value="<?php echo (int) $r['user_id']; ?>">
            <button type="submit" name="zabilo_crm_anonymize_user" class="button button-small">حذف CRM</button>
          </form>
        </td>
      </tr>
    <?php endforeach; endif; ?>
    </tbody>
  </table>
  <?php
}

function zabilo_crm_render_tab_segments() {
  $segments = zabilo_crm_get_segments(false);
  $selected_sid = absint($_GET['segment_id'] ?? 0);
  $member_q = sanitize_text_field((string) ($_GET['member_q'] ?? ''));
  ?>
  <div class="zabilo-crm-card">
    <h3>ایجاد گروه مشتریان جدید</h3>
    <form method="post" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;align-items:end;">
      <?php wp_nonce_field('zabilo_crm_segment_nonce'); ?>
      <label>نام گروه<br><input type="text" name="name" required class="regular-text" style="width:100%;"></label>
      <label>توضیحات<br><input type="text" name="description" style="width:100%;"></label>
      <label>منطق ترکیب<br><select name="rules_logic"><option value="AND">AND (همه شروط)</option><option value="OR">OR (حداقل یک شرط)</option></select></label>
      <label>قواعد (JSON)<br><input type="text" name="rules_json" value='[{"field":"successful_orders","op":"gte","value":2}]' style="width:100%;direction:ltr;"></label>
      <label><input type="checkbox" name="is_active" value="1" checked> فعال</label>
      <button type="submit" name="zabilo_crm_save_segment" class="button button-primary">ذخیره گروه</button>
    </form>
  </div>
  <form method="post" style="margin-bottom:12px;">
    <?php wp_nonce_field('zabilo_crm_refresh_segments_nonce'); ?>
    <button type="submit" name="zabilo_crm_refresh_segments" class="button">بازمحاسبه عضویت تمام گروه‌ها (با حفظ تاریخچه)</button>
  </form>
  <table class="widefat striped">
    <thead><tr><th>نام گروه</th><th>نوع</th><th>منطق</th><th>اعضا</th><th>وضعیت</th><th>عملیات</th></tr></thead>
    <tbody>
    <?php foreach ($segments as $seg) : ?>
      <tr>
        <td><strong><?php echo esc_html($seg['name']); ?></strong><br><small style="color:#64748b;"><?php echo esc_html($seg['description']); ?></small></td>
        <td><?php echo $seg['segment_type'] === 'system' ? 'سیستمی' : 'سفارشی'; ?></td>
        <td><?php echo esc_html($seg['rules_logic']); ?></td>
        <td><?php echo (int) $seg['member_count']; ?></td>
        <td><?php echo !empty($seg['is_active']) ? 'فعال' : 'غیرفعال'; ?></td>
        <td>
          <a class="button button-small" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-smart-crm&tab=segments&segment_id=' . (int) $seg['id'])); ?>">مشاهده اعضا</a>
          <?php if ($seg['segment_type'] !== 'system') : ?>
            <form method="post" style="display:inline;">
              <?php wp_nonce_field('zabilo_crm_segment_del_nonce'); ?>
              <input type="hidden" name="segment_id" value="<?php echo (int) $seg['id']; ?>">
              <button type="submit" name="zabilo_crm_delete_segment" class="button button-small">حذف</button>
            </form>
          <?php endif; ?>
        </td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table>
  <?php if ($selected_sid > 0) : $members = zabilo_crm_search_segment_members($selected_sid, $member_q, 60); ?>
    <div style="margin-top:16px;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:16px;">
      <h4 style="margin-top:0;">اعضای گروه #<?php echo (int) $selected_sid; ?></h4>
      <form method="get" style="margin-bottom:10px;">
        <input type="hidden" name="page" value="zabilo-smart-crm">
        <input type="hidden" name="tab" value="segments">
        <input type="hidden" name="segment_id" value="<?php echo (int) $selected_sid; ?>">
        <input type="text" name="member_q" value="<?php echo esc_attr($member_q); ?>" placeholder="نام، موبایل یا شناسه...">
        <button type="submit" class="button">فیلتر</button>
      </form>
      <table class="widefat striped">
        <thead><tr><th>کاربر</th><th>موبایل</th><th>سفارش موفق</th><th>مجموع خرید</th><th>RFM</th></tr></thead>
        <tbody>
          <?php foreach ($members as $mb) : ?>
            <tr>
              <td>#<?php echo (int) $mb['user_id']; ?> — <?php echo esc_html($mb['displayName']); ?></td>
              <td><?php echo esc_html($mb['phone'] ?: '-'); ?></td>
              <td><?php echo (int) $mb['successful_orders']; ?></td>
              <td><?php echo esc_html(number_format((int) $mb['total_spent'])); ?> ت</td>
              <td><?php echo esc_html($mb['rfm_score']); ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif;
}

function zabilo_crm_render_tab_rfm($settings) {
  $dist = zabilo_crm_get_rfm_distribution();
  $max_cnt = 1;
  foreach ($dist as $d) {
    if ((int) $d['count'] > $max_cnt) $max_cnt = (int) $d['count'];
  }
  ?>
  <div class="zabilo-crm-card">
    <h3>نمودار توزیع RFM مشتریان</h3>
    <?php foreach ($dist as $d) : $pct = round(((int) $d['count'] / $max_cnt) * 100); ?>
      <div style="display:grid;grid-template-columns:230px 1fr 60px;gap:10px;align-items:center;margin-bottom:8px;">
        <div style="font-size:13px;"><?php echo esc_html($d['label']); ?></div>
        <div style="background:#f1f5f9;border-radius:6px;height:18px;overflow:hidden;">
          <div style="background:#0f7b33;height:100%;width:<?php echo (int) $pct; ?>%;border-radius:6px;"></div>
        </div>
        <div style="font-weight:700;text-align:left;"><?php echo (int) $d['count']; ?></div>
      </div>
    <?php endforeach; ?>
  </div>
  <div class="zabilo-crm-card">
    <h3>تنظیم آستانه‌های امتیازدهی</h3>
    <form method="post" style="display:grid;gap:10px;max-width:520px;">
      <?php wp_nonce_field('zabilo_crm_rfm_nonce'); ?>
      <label>آستانه Recency (روز — نزولی، مثال: 14,30,60,120)<br>
        <input type="text" name="rfm_r_days" value="<?php echo esc_attr(implode(',', $settings['rfm_r_days'])); ?>" style="width:100%;direction:ltr;">
      </label>
      <label>آستانه Frequency (تعداد سفارش — مثال: 10,6,3,2)<br>
        <input type="text" name="rfm_f_orders" value="<?php echo esc_attr(implode(',', $settings['rfm_f_orders'])); ?>" style="width:100%;direction:ltr;">
      </label>
      <label>آستانه Monetary (تومان — مثال: 10000000,5000000,2000000,500000)<br>
        <input type="text" name="rfm_m_toman" value="<?php echo esc_attr(implode(',', $settings['rfm_m_toman'])); ?>" style="width:100%;direction:ltr;">
      </label>
      <button type="submit" name="zabilo_crm_save_rfm" class="button button-primary">ذخیره آستانه‌های RFM</button>
    </form>
  </div>
  <?php
}

function zabilo_crm_render_tab_churn($settings) {
  global $wpdb;
  $tables = zabilo_crm_tables();
  $rows = $wpdb->get_results("SELECT * FROM {$tables['profiles']} WHERE churn_risk_level IN ('medium','high','critical') ORDER BY churn_risk_score DESC LIMIT 60", ARRAY_A);
  $camps = zabilo_crm_get_winback_campaigns(true);
  ?>
  <div class="zabilo-crm-card">
    <h3>تنظیمات آستانه تشخیص ریزش</h3>
    <p class="zabilo-crm-card-sub">بر اساس فاصله زمانی از آخرین خرید و الگوی سفارش هر مشتری محاسبه می‌شود.</p>
    <form method="post" style="display:flex;gap:12px;flex-wrap:wrap;align-items:end;">
      <?php wp_nonce_field('zabilo_crm_churn_nonce'); ?>
      <label><span class="zabilo-crm-field-label">در حال سردشدن (روز)</span><input type="number" name="churn_cooling_days" value="<?php echo (int) $settings['churn_cooling_days']; ?>" style="width:100px;"></label>
      <label><span class="zabilo-crm-field-label">غیرفعال (روز)</span><input type="number" name="churn_inactive_days" value="<?php echo (int) $settings['churn_inactive_days']; ?>" style="width:100px;"></label>
      <label><span class="zabilo-crm-field-label">بحرانی (روز)</span><input type="number" name="churn_critical_days" value="<?php echo (int) $settings['churn_critical_days']; ?>" style="width:100px;"></label>
      <label><span class="zabilo-crm-field-label">ضریب فاصله خرید</span><input type="number" step="0.1" name="churn_interval_multiplier" value="<?php echo esc_attr($settings['churn_interval_multiplier']); ?>" style="width:100px;"></label>
      <button type="submit" name="zabilo_crm_save_churn" class="button button-primary">ذخیره آستانه‌ها</button>
    </form>
  </div>
  <table class="widefat striped">
    <thead><tr><th>کاربر</th><th>امتیاز ریسک</th><th>سطح</th><th>دلیل شناسایی</th><th>اقدام پیشنهادی</th><th>ارسال به Win-Back</th></tr></thead>
    <tbody>
    <?php if (empty($rows)) : ?>
      <tr><td colspan="6">در حال حاضر مشتری پرریسکی ثبت نشده است.</td></tr>
    <?php else : foreach ($rows as $r) : ?>
      <tr>
        <td>#<?php echo (int) $r['user_id']; ?></td>
        <td><strong><?php echo (int) $r['churn_risk_score']; ?></strong>/100</td>
        <td><?php echo esc_html($r['churn_risk_level']); ?></td>
        <td><?php echo esc_html($r['churn_reason']); ?></td>
        <td><?php echo esc_html($r['recommended_action']); ?></td>
        <td>
          <?php if (!empty($camps)) : ?>
            <form method="post" style="display:flex;gap:4px;">
              <?php wp_nonce_field('zabilo_crm_wb_enroll_nonce'); ?>
              <input type="hidden" name="user_id" value="<?php echo (int) $r['user_id']; ?>">
              <select name="campaign_id">
                <?php foreach ($camps as $cp) : ?>
                  <option value="<?php echo (int) $cp['id']; ?>"><?php echo esc_html($cp['name']); ?></option>
                <?php endforeach; ?>
              </select>
              <button type="submit" name="zabilo_crm_enroll_winback" class="button button-small">ثبت</button>
            </form>
          <?php else : ?>
            <small style="color:#64748b;">ابتدا کمپین فعال بسازید</small>
          <?php endif; ?>
        </td>
      </tr>
    <?php endforeach; endif; ?>
    </tbody>
  </table>
  <?php
}

function zabilo_crm_render_tab_automations() {
  global $wpdb;
  $tables = zabilo_crm_tables();
  $autos = zabilo_crm_get_automations(false);
  $logs = $wpdb->get_results("SELECT * FROM {$tables['automation_logs']} ORDER BY id DESC LIMIT 40", ARRAY_A);
  $triggers = zabilo_crm_automation_triggers();
  $actions = zabilo_crm_automation_actions();
  $segments = function_exists('zabilo_crm_get_segments') ? zabilo_crm_get_segments(false) : array();

  $edit_id = absint($_GET['edit_id'] ?? 0);
  $editing = null;
  if ($edit_id > 0) {
    foreach ($autos as $row) {
      if ((int) ($row['id'] ?? 0) === $edit_id) {
        $editing = $row;
        break;
      }
    }
  }
  $e_cond = $editing ? json_decode((string) ($editing['conditions_json'] ?? '{}'), true) : array();
  if (!is_array($e_cond)) $e_cond = array();
  $e_cfg = $editing ? json_decode((string) ($editing['action_config_json'] ?? '{}'), true) : array();
  if (!is_array($e_cfg)) $e_cfg = array();

  $val_name = (string) ($editing['name'] ?? '');
  $val_trigger = (string) ($editing['trigger_event'] ?? 'inactivity');
  $val_action = (string) ($editing['action_type'] ?? 'in_app_notification');
  $val_delay = (int) ($editing['delay_minutes'] ?? 0);
  $val_max = (int) ($editing['max_per_user'] ?? 1);
  $val_active = $editing ? !empty($editing['is_active']) : true;
  $val_inact_days = (int) ($e_cond['inactivity_days'] ?? 30);
  $val_min_order = (int) ($e_cond['min_order_amount'] ?? 0);
  $val_bday_offset = (int) ($e_cond['birthday_offset_days'] ?? 0);
  $val_exp_warn = (int) ($e_cond['expiry_warn_days'] ?? 7);
  $val_seg = (string) ($e_cond['segment_slug'] ?? '');
  $val_title = (string) ($e_cfg['title'] ?? '');
  $val_body = (string) ($e_cfg['body'] ?? '');
  $val_target_url = (string) ($e_cfg['target_url'] ?? '');
  $val_coupon_type = (string) ($e_cfg['coupon_type'] ?? 'percent');
  $val_coupon_amt = (float) ($e_cfg['coupon_amount'] ?? 10);
  $val_coupon_days = (int) ($e_cfg['coupon_expiry_days'] ?? 14);
  $val_points = (int) ($e_cfg['points_amount'] ?? 50);
  $val_assign_seg = (string) ($e_cfg['assign_segment_slug'] ?? '');

  $base_auto_url = admin_url('admin.php?page=zabilo-smart-crm&tab=automations');
  ?>
  <style>
    .zabilo-auto-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:14px 16px; }
    .zabilo-auto-full { grid-column: 1 / -1; }
    .zabilo-auto-section { background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px; }
    .zabilo-auto-section-title { font-size:12.5px; font-weight:700; color:#0f7b33; margin:0 0 10px; }
    .zabilo-auto-hidden { display:none !important; }
    @media (max-width: 780px) { .zabilo-auto-grid { grid-template-columns:1fr; } }
  </style>
  <div class="zabilo-crm-card">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
      <h3 style="margin:0;"><?php echo $editing ? ('ویرایش گردش‌کار #' . (int) $editing['id']) : 'ایجاد گردش‌کار اتوماسیون بازاریابی'; ?></h3>
      <?php if ($editing) : ?>
        <a href="<?php echo esc_url($base_auto_url); ?>" class="button">انصراف از ویرایش</a>
      <?php endif; ?>
    </div>
    <p class="zabilo-crm-card-sub">بر اساس رویداد محرک و اقدام انتخابی، فقط فیلدهای مرتبط نمایش داده می‌شوند.</p>
    <form method="post" id="zabilo-auto-form">
      <?php wp_nonce_field('zabilo_crm_auto_nonce'); ?>
      <input type="hidden" name="id" value="<?php echo $editing ? (int) $editing['id'] : 0; ?>">
      <div class="zabilo-auto-grid">
        <label>
          <span class="zabilo-crm-field-label">نام گردش‌کار</span>
          <input type="text" name="name" value="<?php echo esc_attr($val_name); ?>" placeholder="مثلاً: هدیه تولد یا یادآوری ۳۰ روزه" required style="width:100%;">
        </label>
        <label>
          <span class="zabilo-crm-field-label">گروه هدف (اختیاری)</span>
          <select name="segment_slug" style="width:100%;">
            <option value="">همه مشتریان</option>
            <?php foreach ($segments as $sg) : ?>
              <option value="<?php echo esc_attr((string) $sg['slug']); ?>" <?php selected($val_seg, (string) $sg['slug']); ?>><?php echo esc_html((string) $sg['name']); ?></option>
            <?php endforeach; ?>
          </select>
        </label>

        <div class="zabilo-auto-section">
          <p class="zabilo-auto-section-title">۱. شرط اجرا (رویداد محرک)</p>
          <div style="display:grid;gap:10px;">
            <label>
              <span class="zabilo-crm-field-label">رویداد محرک</span>
              <select name="trigger_event" id="zabilo-auto-trigger" style="width:100%;">
                <?php foreach ($triggers as $k => $v) : ?>
                  <option value="<?php echo esc_attr($k); ?>" <?php selected($val_trigger, $k); ?>><?php echo esc_html($v); ?></option>
                <?php endforeach; ?>
              </select>
            </label>
            <label data-trigger-field="inactivity">
              <span class="zabilo-crm-field-label">تعداد روز عدم خرید</span>
              <input type="number" name="inactivity_days" value="<?php echo esc_attr((string) max(1, $val_inact_days)); ?>" min="1" max="365" style="width:100%;">
            </label>
            <label data-trigger-field="order_amount">
              <span class="zabilo-crm-field-label">حداقل مبلغ سفارش (تومان، ۰ = بدون محدودیت)</span>
              <input type="number" name="min_order_amount" value="<?php echo esc_attr((string) $val_min_order); ?>" min="0" step="10000" style="width:100%;">
            </label>
            <label data-trigger-field="birthday">
              <span class="zabilo-crm-field-label">زمان اجرا نسبت به تاریخ تولد (۰ = روز تولد، ۱ تا ۳۰ = روز قبل)</span>
              <input type="number" name="birthday_offset_days" value="<?php echo esc_attr((string) $val_bday_offset); ?>" min="0" max="30" style="width:100%;">
            </label>
            <label data-trigger-field="points_expiring">
              <span class="zabilo-crm-field-label">چند روز قبل از انقضای امتیاز؟</span>
              <input type="number" name="expiry_warn_days" value="<?php echo esc_attr((string) max(1, $val_exp_warn)); ?>" min="1" max="60" style="width:100%;">
            </label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <label>
                <span class="zabilo-crm-field-label">تأخیر اجرا (دقیقه)</span>
                <input type="number" name="delay_minutes" value="<?php echo esc_attr((string) $val_delay); ?>" min="0" max="43200" style="width:100%;">
              </label>
              <label>
                <span class="zabilo-crm-field-label">سقف اجرا برای هر کاربر</span>
                <input type="number" name="max_per_user" value="<?php echo esc_attr((string) max(1, $val_max)); ?>" min="1" max="100" style="width:100%;">
              </label>
            </div>
          </div>
        </div>

        <div class="zabilo-auto-section">
          <p class="zabilo-auto-section-title">۲. اقدام خودکار</p>
          <div style="display:grid;gap:10px;">
            <label>
              <span class="zabilo-crm-field-label">نوع اقدام</span>
              <select name="action_type" id="zabilo-auto-action" style="width:100%;">
                <?php foreach ($actions as $k => $v) : ?>
                  <option value="<?php echo esc_attr($k); ?>" <?php selected($val_action, $k); ?>><?php echo esc_html($v); ?></option>
                <?php endforeach; ?>
              </select>
            </label>
            <div data-action-field="message" style="display:grid;gap:10px;">
              <label>
                <span class="zabilo-crm-field-label">عنوان پیام</span>
                <input type="text" name="action_title" value="<?php echo esc_attr($val_title); ?>" placeholder="مثلاً: تولدت مبارک! هدیه ویژه شما آماده است" style="width:100%;">
              </label>
              <label>
                <span class="zabilo-crm-field-label">متن پیام</span>
                <textarea name="action_body" rows="2" placeholder="متن کامل اعلان یا ایمیل..." style="width:100%;"><?php echo esc_textarea($val_body); ?></textarea>
              </label>
              <label>
                <span class="zabilo-crm-field-label">لینک مقصد (اختیاری)</span>
                <input type="text" name="action_target_url" dir="ltr" value="<?php echo esc_attr($val_target_url); ?>" placeholder="https://zebilo.ir/..." style="width:100%;">
              </label>
            </div>
            <div data-action-field="coupon" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
              <label>
                <span class="zabilo-crm-field-label">نوع تخفیف</span>
                <select name="coupon_type" style="width:100%;">
                  <option value="percent" <?php selected($val_coupon_type, 'percent'); ?>>درصدی</option>
                  <option value="fixed_cart" <?php selected($val_coupon_type, 'fixed_cart'); ?>>مبلغی (تومان)</option>
                </select>
              </label>
              <label>
                <span class="zabilo-crm-field-label">مقدار</span>
                <input type="number" name="coupon_amount" value="<?php echo esc_attr((string) $val_coupon_amt); ?>" min="0" style="width:100%;">
              </label>
              <label>
                <span class="zabilo-crm-field-label">اعتبار (روز)</span>
                <input type="number" name="coupon_expiry_days" value="<?php echo esc_attr((string) max(1, $val_coupon_days)); ?>" min="1" style="width:100%;">
              </label>
            </div>
            <label data-action-field="points">
              <span class="zabilo-crm-field-label">مقدار امتیاز هدیه باشگاه مشتریان</span>
              <input type="number" name="points_amount" value="<?php echo esc_attr((string) $val_points); ?>" min="0" style="width:100%;">
            </label>
            <label data-action-field="segment">
              <span class="zabilo-crm-field-label">افزودن به گروه مشتریان</span>
              <select name="assign_segment_slug" style="width:100%;">
                <option value="">انتخاب گروه...</option>
                <?php foreach ($segments as $sg) : ?>
                  <option value="<?php echo esc_attr((string) $sg['slug']); ?>" <?php selected($val_assign_seg, (string) $sg['slug']); ?>><?php echo esc_html((string) $sg['name']); ?></option>
                <?php endforeach; ?>
              </select>
            </label>
          </div>
        </div>

        <div class="zabilo-auto-full" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-top:4px;">
          <label class="zabilo-crm-toggle" style="margin:0;">
            <input type="checkbox" name="is_active" value="1" <?php checked($val_active); ?>>
            این گردش‌کار بلافاصله فعال باشد
          </label>
          <button type="submit" name="zabilo_crm_save_automation" class="button button-primary button-large">
            <?php echo $editing ? 'ذخیره تغییرات گردش‌کار' : 'ثبت گردش‌کار'; ?>
          </button>
        </div>
      </div>
    </form>
  </div>
  <script>
    (function () {
      var trigEl = document.getElementById('zabilo-auto-trigger');
      var actEl = document.getElementById('zabilo-auto-action');
      function syncAutoFields() {
        var t = trigEl ? trigEl.value : '';
        var a = actEl ? actEl.value : '';
        var showTrig = {
          inactivity: t === 'inactivity',
          order_amount: t === 'first_order' || t === 'order_completed',
          birthday: t === 'birthday',
          points_expiring: t === 'points_expiring'
        };
        document.querySelectorAll('[data-trigger-field]').forEach(function (el) {
          var key = el.getAttribute('data-trigger-field');
          el.classList.toggle('zabilo-auto-hidden', !showTrig[key]);
        });
        var showAct = {
          message: a === 'in_app_notification' || a === 'push_notification' || a === 'email' || a === 'issue_coupon',
          coupon: a === 'issue_coupon',
          points: a === 'award_points',
          segment: a === 'assign_segment'
        };
        document.querySelectorAll('[data-action-field]').forEach(function (el) {
          var key = el.getAttribute('data-action-field');
          el.classList.toggle('zabilo-auto-hidden', !showAct[key]);
        });
      }
      if (trigEl) trigEl.addEventListener('change', syncAutoFields);
      if (actEl) actEl.addEventListener('change', syncAutoFields);
      syncAutoFields();
    })();
  </script>

  <div class="zabilo-crm-table-scroll" style="margin-bottom:16px;">
  <table class="widefat striped">
    <thead><tr><th>نام</th><th>محرک</th><th>شرط</th><th>اقدام</th><th>تأخیر</th><th>اجرا</th><th>وضعیت</th><th>عملیات</th></tr></thead>
    <tbody>
    <?php if (empty($autos)) : ?>
      <tr><td colspan="8" style="text-align:center;color:#64748b;padding:18px;">هنوز گردش‌کاری ثبت نشده است.</td></tr>
    <?php else : foreach ($autos as $a) :
      $ac = json_decode((string) ($a['conditions_json'] ?? '{}'), true);
      if (!is_array($ac)) $ac = array();
      $af = json_decode((string) ($a['action_config_json'] ?? '{}'), true);
      if (!is_array($af)) $af = array();
      $cond_parts = array();
      if ($a['trigger_event'] === 'inactivity' && !empty($ac['inactivity_days'])) {
        $cond_parts[] = 'عدم خرید ' . (int) $ac['inactivity_days'] . ' روز';
      } elseif ($a['trigger_event'] === 'birthday') {
        $off = (int) ($ac['birthday_offset_days'] ?? 0);
        $cond_parts[] = $off > 0 ? ($off . ' روز قبل از تولد') : 'در روز تولد';
      } elseif ($a['trigger_event'] === 'points_expiring') {
        $cond_parts[] = max(1, (int) ($ac['expiry_warn_days'] ?? 7)) . ' روز قبل انقضا';
      } elseif (($a['trigger_event'] === 'first_order' || $a['trigger_event'] === 'order_completed') && !empty($ac['min_order_amount'])) {
        $cond_parts[] = 'حداقل ' . number_format((int) $ac['min_order_amount']) . ' ت';
      }
      if (!empty($ac['segment_slug'])) {
        $cond_parts[] = 'گروه: ' . $ac['segment_slug'];
      }
      $act_summary = $actions[$a['action_type']] ?? $a['action_type'];
      if ($a['action_type'] === 'award_points' && !empty($af['points_amount'])) {
        $act_summary .= ' (' . (int) $af['points_amount'] . ')';
      } elseif ($a['action_type'] === 'issue_coupon' && !empty($af['coupon_amount'])) {
        $act_summary .= ' (' . (float) $af['coupon_amount'] . (($af['coupon_type'] ?? 'percent') === 'fixed_cart' ? ' ت' : '٪') . ')';
      }
    ?>
      <tr>
        <td><strong><?php echo esc_html($a['name']); ?></strong></td>
        <td><?php echo esc_html($triggers[$a['trigger_event']] ?? $a['trigger_event']); ?></td>
        <td><?php echo !empty($cond_parts) ? esc_html(implode(' | ', $cond_parts)) : '—'; ?></td>
        <td><?php echo esc_html($act_summary); ?></td>
        <td><?php echo (int) $a['delay_minutes']; ?> دقیقه</td>
        <td><?php echo (int) $a['executions_count']; ?></td>
        <td>
          <span class="zabilo-crm-badge <?php echo !empty($a['is_active']) ? 'zabilo-crm-badge-ok' : 'zabilo-crm-badge-warn'; ?>">
            <?php echo !empty($a['is_active']) ? 'فعال' : 'غیرفعال'; ?>
          </span>
        </td>
        <td style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <a href="<?php echo esc_url($base_auto_url . '&edit_id=' . (int) $a['id']); ?>" class="button button-small">ویرایش</a>
          <form method="post" style="display:inline;">
            <?php wp_nonce_field('zabilo_crm_auto_toggle_nonce'); ?>
            <input type="hidden" name="automation_id" value="<?php echo (int) $a['id']; ?>">
            <button type="submit" name="zabilo_crm_toggle_automation" class="button button-small">
              <?php echo !empty($a['is_active']) ? 'توقف' : 'فعال‌سازی'; ?>
            </button>
          </form>
          <form method="post" style="display:inline;">
            <?php wp_nonce_field('zabilo_crm_auto_del_nonce'); ?>
            <input type="hidden" name="automation_id" value="<?php echo (int) $a['id']; ?>">
            <button type="submit" name="zabilo_crm_delete_automation" class="button button-small">حذف</button>
          </form>
        </td>
      </tr>
    <?php endforeach; endif; ?>
    </tbody>
  </table>
  </div>

  <div class="zabilo-crm-card">
    <h3>آخرین گزارش‌های اجرای اتوماسیون</h3>
    <div class="zabilo-crm-table-scroll">
    <table class="widefat striped">
      <thead><tr><th>گردش‌کار</th><th>کاربر</th><th>کلید یکتا</th><th>وضعیت</th><th>توضیح</th><th>زمان</th></tr></thead>
      <tbody>
      <?php if (empty($logs)) : ?>
        <tr><td colspan="6" style="text-align:center;color:#64748b;padding:16px;">هنوز گزارشی ثبت نشده است.</td></tr>
      <?php else : foreach ((array) $logs as $lg) : ?>
        <tr>
          <td>#<?php echo (int) $lg['automation_id']; ?></td>
          <td>#<?php echo (int) $lg['user_id']; ?></td>
          <td><small dir="ltr"><?php echo esc_html($lg['event_key']); ?></small></td>
          <td><?php echo esc_html($lg['status']); ?></td>
          <td><?php echo esc_html($lg['result_note']); ?></td>
          <td dir="ltr"><?php echo esc_html($lg['scheduled_for']); ?></td>
        </tr>
      <?php endforeach; endif; ?>
      </tbody>
    </table>
    </div>
  </div>
  <?php
}

function zabilo_crm_render_tab_winback() {
  $camps = zabilo_crm_get_winback_campaigns(false);
  ?>
  <div class="zabilo-crm-card">
    <h3>ایجاد کمپین بازگشت مشتری</h3>
    <form method="post" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;align-items:end;">
      <?php wp_nonce_field('zabilo_crm_wb_nonce'); ?>
      <label><span class="zabilo-crm-field-label">نام کمپین</span><input type="text" name="name" required style="width:100%;"></label>
      <label><span class="zabilo-crm-field-label">گروه هدف</span><input type="text" name="target_segment_slug" value="churn_risk" style="width:100%;"></label>
      <label><span class="zabilo-crm-field-label">حداقل عدم خرید (روز)</span><input type="number" name="inactivity_days" value="60" min="7" style="width:100%;"></label>
      <label>نوع پاداش<br><select name="reward_type" style="width:100%;"><option value="coupon_percent">تخفیف درصدی</option><option value="coupon_fixed">تخفیف مبلغی</option><option value="bonus_points">امتیاز هدیه</option><option value="notification_only">فقط اعلان</option></select></label>
      <label>مقدار تخفیف<br><input type="number" name="reward_value" value="10" min="0" style="width:100%;"></label>
      <label>امتیاز تشویقی<br><input type="number" name="bonus_points" value="0" min="0" style="width:100%;"></label>
      <label>سقف تعداد پاداش<br><input type="number" name="max_rewards" value="100" min="0" style="width:100%;"></label>
      <label><input type="checkbox" name="is_active" value="1"> فعال</label>
      <button type="submit" name="zabilo_crm_save_winback" class="button button-primary">ذخیره کمپین</button>
    </form>
  </div>
  <table class="widefat striped">
    <thead><tr><th>نام کمپین</th><th>هدف</th><th>نوع/مقدار</th><th>ارسال‌شده</th><th>تبدیل‌شده</th><th>درآمد</th><th>وضعیت</th><th>حذف</th></tr></thead>
    <tbody>
    <?php foreach ($camps as $c) : ?>
      <tr>
        <td><strong><?php echo esc_html($c['name']); ?></strong></td>
        <td><?php echo esc_html($c['target_segment_slug']); ?> (<?php echo (int) $c['inactivity_days']; ?> روز)</td>
        <td><?php echo esc_html($c['reward_type']); ?>: <?php echo (int) $c['reward_value']; ?> / +<?php echo (int) $c['bonus_points']; ?> امتیاز</td>
        <td><?php echo (int) $c['sent_count']; ?></td>
        <td><?php echo (int) $c['converted_count']; ?></td>
        <td><?php echo esc_html(number_format((int) $c['revenue_toman'])); ?> ت</td>
        <td><?php echo !empty($c['is_active']) ? 'فعال' : 'غیرفعال'; ?></td>
        <td>
          <form method="post">
            <?php wp_nonce_field('zabilo_crm_wb_del_nonce'); ?>
            <input type="hidden" name="campaign_id" value="<?php echo (int) $c['id']; ?>">
            <button type="submit" name="zabilo_crm_delete_winback" class="button button-small">حذف</button>
          </form>
        </td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table>
  <?php
}

function zabilo_crm_render_tab_recommendations($settings) {
  ?>
  <div class="zabilo-crm-card">
    <h3>محل نمایش پیشنهادهای هوشمند محصول</h3>
    <p class="zabilo-crm-card-sub">محصولات پیشنهادی فقط از کالاهای موجود فروشگاه انتخاب می‌شوند.</p>
    <form method="post" style="display:grid;gap:10px;max-width:420px;">
      <?php wp_nonce_field('zabilo_crm_rec_nonce'); ?>
      <label class="zabilo-crm-toggle"><input type="checkbox" name="rec_home" value="1" <?php checked(!empty($settings['rec_home'])); ?>> صفحه اصلی</label>
      <label class="zabilo-crm-toggle"><input type="checkbox" name="rec_product" value="1" <?php checked(!empty($settings['rec_product'])); ?>> صفحه محصول (محصولات مشابه)</label>
      <label class="zabilo-crm-toggle"><input type="checkbox" name="rec_cart" value="1" <?php checked(!empty($settings['rec_cart'])); ?>> سبد خرید (پیشنهاد مکمل)</label>
      <label class="zabilo-crm-toggle"><input type="checkbox" name="rec_loyalty" value="1" <?php checked(!empty($settings['rec_loyalty'])); ?>> باشگاه مشتریان</label>
      <label class="zabilo-crm-toggle"><input type="checkbox" name="rec_notifications" value="1" <?php checked(!empty($settings['rec_notifications'])); ?>> اعلان‌ها و کمپین‌ها</label>
      <div><button type="submit" name="zabilo_crm_save_rec_placements" class="button button-primary">ذخیره محل‌های نمایش</button></div>
    </form>
  </div>
  <?php
}

function zabilo_crm_render_tab_reports() {
  global $wpdb;
  $tables = zabilo_crm_tables();
  $test_profiles = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$tables['profiles']} WHERE is_test = 1");
  ?>
  <div class="zabilo-crm-card">
    <h3>ارسال اعلان دستی</h3>
    <?php
      $crm_cfg = function_exists('zabilo_get_crm_settings') ? zabilo_get_crm_settings() : array();
      $inbox_ready = !empty($crm_cfg['enabled']) && !empty($crm_cfg['notifications_enabled']);
      if (!$inbox_ready) :
    ?>
      <div style="background:#fffbeb;border:1px solid #f59e0b;border-radius:8px;padding:10px 12px;margin-bottom:14px;color:#92400e;font-size:13px;">
        <strong>توجه:</strong>
        <?php if (empty($crm_cfg['enabled'])) : ?>
          بخش «بازاریابی هوشمند» در تب <a href="<?php echo esc_url(admin_url('admin.php?page=zabilo-smart-crm&tab=dashboard')); ?>">داشبورد</a> غیرفعال است.
        <?php else : ?>
          گزینه «اعلان‌های درون‌برنامه‌ای» در تب <a href="<?php echo esc_url(admin_url('admin.php?page=zabilo-smart-crm&tab=dashboard')); ?>">داشبورد</a> غیرفعال است.
        <?php endif; ?>
        تا وقتی فعال نشود، اعلان‌های ثبت‌شده در صندوق زنگ اپلیکیشن نمایش داده نمی‌شوند.
      </div>
    <?php endif; ?>
    <form method="post" style="display:grid;gap:14px;max-width:560px;" id="zabilo-crm-notif-form">
      <?php wp_nonce_field('zabilo_crm_notif_nonce'); ?>
      <input type="hidden" name="user_id" id="zabilo-crm-notif-user-id" value="">
      <div style="position:relative;">
        <label for="zabilo-crm-notif-user-search" class="zabilo-crm-field-label">انتخاب کاربر (خالی = ارسال به همه یا گروه)</label>
        <div id="zabilo-crm-selected-user" style="display:none;align-items:center;justify-content:space-between;gap:8px;background:#eff7f1;border:1px solid #86efac;border-radius:8px;padding:8px 12px;margin-bottom:6px;font-size:13px;">
          <span id="zabilo-crm-selected-user-label" style="font-weight:600;color:#0f7b33;"></span>
          <button type="button" id="zabilo-crm-clear-user" class="button button-small" style="min-height:26px;">حذف انتخاب</button>
        </div>
        <input
          type="text"
          id="zabilo-crm-notif-user-search"
          autocomplete="off"
          placeholder="شماره موبایل، نام یا شناسه کاربر را بنویسید..."
          style="width:100%;"
        >
        <div
          id="zabilo-crm-user-search-status"
          style="font-size:12px;color:#64748b;margin-top:4px;min-height:16px;"
        ></div>
        <div
          id="zabilo-crm-user-search-results"
          style="display:none;position:absolute;left:0;right:0;top:100%;z-index:50;background:#fff;border:1px solid #cbd5e1;border-radius:8px;box-shadow:0 8px 24px rgba(15,23,42,0.12);max-height:240px;overflow-y:auto;margin-top:2px;"
        ></div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
        <label><span class="zabilo-crm-field-label">گروه هدف (اختیاری)</span><input type="text" name="target_segment_slug" placeholder="مثلاً: vip" style="width:100%;"></label>
        <label><span class="zabilo-crm-field-label">نوع اعلان</span>
          <select name="notif_type" style="width:100%;">
            <?php foreach (zabilo_crm_notif_type_labels() as $k => $v) echo '<option value="' . esc_attr($k) . '">' . esc_html($v) . '</option>'; ?>
          </select>
        </label>
      </div>
      <label><span class="zabilo-crm-field-label">عنوان</span><input type="text" name="title" required style="width:100%;"></label>
      <label><span class="zabilo-crm-field-label">متن پیام</span><textarea name="body" required rows="3" style="width:100%;"></textarea></label>
      <?php $push_ready = function_exists('zabilo_crm_push_plugin_available') && zabilo_crm_push_plugin_available(); ?>
      <label style="display:flex;align-items:center;gap:10px;padding:11px 12px;border:1px solid <?php echo $push_ready ? '#86efac' : '#cbd5e1'; ?>;border-radius:8px;background:<?php echo $push_ready ? '#f0fdf4' : '#f8fafc'; ?>;">
        <input type="hidden" name="zabilo_send_push_flag" id="zabilo-crm-send-push-flag" value="0">
        <input type="checkbox" name="send_push" id="zabilo-crm-send-push-cb" value="1" autocomplete="off" <?php disabled(!$push_ready); ?>>
        <span>
          <strong style="font-size:13px;">ارسال هم‌زمان به پوش نوتیفیکیشن اندروید (FCM)</strong><br>
          <small style="color:<?php echo $push_ready ? '#15803d' : '#64748b'; ?>;">
            <?php echo $push_ready
              ? 'در صورت خالی بودن کاربر و گروه، اعلان به همه دستگاه‌های فعال ارسال می‌شود.'
              : 'افزونه پوش فعال نیست و فعلاً فقط داخل زنگ اپلیکیشن ثبت می‌شود.'; ?>
          </small>
        </span>
      </label>
      <div>
        <button type="submit" name="zabilo_crm_send_notif" class="button button-primary">ارسال و انتشار اعلان</button>
      </div>
    </form>
  </div>
  <?php
    $recent_notifs = $wpdb->get_results(
      "SELECT id, user_id, notif_type, title, body, target_segment_slug, status, is_essential, is_test, created_at
       FROM {$tables['notifications']}
       ORDER BY id DESC
       LIMIT 15",
      ARRAY_A
    );
    $push_logs = function_exists('zabilo_crm_get_push_log') ? zabilo_crm_get_push_log(0) : array();
    $type_labels = zabilo_crm_notif_type_labels();
  ?>
  <div class="zabilo-crm-card">
    <h3>آخرین اعلان‌های ثبت‌شده</h3>
    <?php if (empty($recent_notifs)) : ?>
      <p style="color:#64748b;font-size:13px;margin:0;">هنوز اعلانی ثبت نشده است.</p>
    <?php else : ?>
      <div class="zabilo-crm-table-scroll">
        <table class="widefat striped" style="font-size:12.5px;">
          <thead>
            <tr>
              <th style="width:60px;">شناسه</th>
              <th>عنوان</th>
              <th>نوع</th>
              <th>گیرنده</th>
              <th>وضعیت پوش اندروید</th>
              <th style="width:140px;">زمان ثبت</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($recent_notifs as $rn) :
              $rid = (int) ($rn['id'] ?? 0);
              $ruid = (int) ($rn['user_id'] ?? 0);
              $rseg = (string) ($rn['target_segment_slug'] ?? '');
              $rtype = (string) ($rn['notif_type'] ?? 'offer');
              $plog = isset($push_logs[(string) $rid]) && is_array($push_logs[(string) $rid]) ? $push_logs[(string) $rid] : null;
              if ($ruid > 0) {
                $ruser = get_userdata($ruid);
                $rtarget = 'کاربر #' . $ruid . ($ruser && !empty($ruser->user_login) ? ' (' . $ruser->user_login . ')' : '');
              } elseif ($rseg !== '') {
                $rtarget = 'گروه: ' . $rseg;
              } else {
                $rtarget = 'همه کاربران';
              }
              $badge_cls = 'zabilo-crm-badge';
              if (!$plog) {
                $pstatus = 'فقط درون‌برنامه‌ای';
              } elseif (!empty($plog['success'])) {
                $pstatus = sprintf('ارسال شد (%d موفق، %d ناموفق)', (int) ($plog['sent'] ?? 0), (int) ($plog['failed'] ?? 0));
                $badge_cls .= ' zabilo-crm-badge-ok';
              } elseif (($plog['skipped'] ?? '') === 'unchecked') {
                $pstatus = 'بدون پوش (تیک نخورده بود)';
                $badge_cls .= ' zabilo-crm-badge-warn';
              } elseif (!empty($plog['skipped'])) {
                $pstatus = 'ارسال نشد: ' . (string) ($plog['message'] ?? $plog['skipped']);
                $badge_cls .= ' zabilo-crm-badge-warn';
              } else {
                $pstatus = 'ناموفق: ' . (string) ($plog['message'] ?? 'بدون دستگاه فعال');
                $badge_cls .= ' zabilo-crm-badge-err';
              }
              $rcreated = !empty($rn['created_at']) ? wp_date('Y/m/d H:i', strtotime((string) $rn['created_at'] . ' UTC')) : '—';
            ?>
              <tr>
                <td>#<?php echo (int) $rid; ?></td>
                <td>
                  <strong><?php echo esc_html((string) ($rn['title'] ?? '')); ?></strong>
                  <?php if (!empty($rn['is_test'])) : ?>
                    <span class="zabilo-crm-badge zabilo-crm-badge-warn" style="margin-right:4px;">آزمایشی</span>
                  <?php endif; ?>
                </td>
                <td><?php echo esc_html($type_labels[$rtype] ?? $rtype); ?></td>
                <td><?php echo esc_html($rtarget); ?></td>
                <td><span class="<?php echo esc_attr($badge_cls); ?>"><?php echo esc_html($pstatus); ?></span></td>
                <td dir="ltr" style="text-align:right;"><?php echo esc_html($rcreated); ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
  <div class="zabilo-crm-card">
    <h3>داده‌های آزمایشی</h3>
    <p class="zabilo-crm-card-sub">برای بررسی گروه‌بندی و گزارش‌ها می‌توانید پروفایل آزمایشی بسازید و پس از بررسی پاک کنید. هیچ تغییری روی اطلاعات واقعی مشتریان اعمال نمی‌شود.</p>
    <p style="font-size:13px;margin:0 0 12px;">تعداد پروفایل‌های آزمایشی فعلی: <strong><?php echo (int) $test_profiles; ?></strong></p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;">
      <form method="post">
        <?php wp_nonce_field('zabilo_crm_sandbox_nonce'); ?>
        <button type="submit" name="zabilo_crm_generate_sandbox" class="button">ساخت ۳۰ پروفایل آزمایشی</button>
      </form>
      <form method="post" onsubmit="return confirm('آیا تمام داده‌های آزمایشی پاک‌سازی شوند؟');">
        <?php wp_nonce_field('zabilo_crm_sandbox_nonce'); ?>
        <button type="submit" name="zabilo_crm_purge_sandbox" class="button">پاک‌سازی داده‌های آزمایشی</button>
      </form>
    </div>
  </div>
  <script>
  (function () {
    var searchInput = document.getElementById('zabilo-crm-notif-user-search');
    var hiddenId = document.getElementById('zabilo-crm-notif-user-id');
    var selectedBox = document.getElementById('zabilo-crm-selected-user');
    var selectedLabel = document.getElementById('zabilo-crm-selected-user-label');
    var clearBtn = document.getElementById('zabilo-crm-clear-user');
    var statusEl = document.getElementById('zabilo-crm-user-search-status');
    var resultsEl = document.getElementById('zabilo-crm-user-search-results');
    if (!searchInput || !hiddenId || !resultsEl) return;

    var ajaxUrl = <?php echo wp_json_encode(admin_url('admin-ajax.php')); ?>;
    var nonce = <?php echo wp_json_encode(wp_create_nonce('zabilo_crm_user_search_nonce')); ?>;
    var timer = null;
    var reqSeq = 0;

    function clearResults() {
      while (resultsEl.firstChild) resultsEl.removeChild(resultsEl.firstChild);
      resultsEl.style.display = 'none';
    }

    function selectUser(user) {
      hiddenId.value = String(user.id);
      var meta = user.phone || user.username || '';
      var text = user.name + (meta ? ' (' + meta + ')' : '') + ' — شناسه #' + user.id;
      if (!user.marketingOptIn) text += ' [اعلان تبلیغاتی غیرفعال]';
      selectedLabel.textContent = text;
      selectedBox.style.display = 'flex';
      searchInput.value = '';
      statusEl.textContent = '';
      clearResults();
    }

    clearBtn.addEventListener('click', function () {
      hiddenId.value = '';
      selectedLabel.textContent = '';
      selectedBox.style.display = 'none';
      statusEl.style.color = '#64748b';
      statusEl.textContent = 'در حالت خالی، اعلان به همه کاربران یا گروه هدف ارسال می‌شود.';
      searchInput.focus();
    });

    function renderResults(users) {
      while (resultsEl.firstChild) resultsEl.removeChild(resultsEl.firstChild);
      if (!users || !users.length) {
        statusEl.textContent = 'کاربری با این مشخصات پیدا نشد.';
        resultsEl.style.display = 'none';
        return;
      }
      statusEl.textContent = users.length + ' کاربر پیدا شد. روی کاربر مورد نظر کلیک کنید.';
      users.forEach(function (u) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.style.cssText = 'display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px;text-align:right;padding:9px 12px;border:0;border-bottom:1px solid #f1f5f9;background:#fff;cursor:pointer;font-size:13px;';
        btn.addEventListener('mouseenter', function () { btn.style.background = '#eff7f1'; });
        btn.addEventListener('mouseleave', function () { btn.style.background = '#fff'; });

        var rightWrap = document.createElement('span');
        rightWrap.style.cssText = 'display:flex;flex-direction:column;gap:2px;min-width:0;';

        var nameSpan = document.createElement('strong');
        nameSpan.textContent = u.name;
        nameSpan.style.color = '#0f172a';
        rightWrap.appendChild(nameSpan);

        var subSpan = document.createElement('span');
        subSpan.dir = 'ltr';
        subSpan.style.cssText = 'font-size:12px;color:#475569;text-align:right;';
        subSpan.textContent = (u.phone || u.username || '') + (u.username && u.phone && u.username !== u.phone ? ' · ' + u.username : '');
        rightWrap.appendChild(subSpan);

        var leftWrap = document.createElement('span');
        leftWrap.style.cssText = 'display:flex;flex-direction:column;align-items:flex-end;gap:2px;flex-shrink:0;';

        var idSpan = document.createElement('span');
        idSpan.textContent = '#' + u.id;
        idSpan.style.cssText = 'font-size:11px;font-weight:700;color:#0f7b33;background:#eff7f1;padding:2px 6px;border-radius:4px;';
        leftWrap.appendChild(idSpan);

        if (!u.marketingOptIn) {
          var optSpan = document.createElement('span');
          optSpan.textContent = 'لغو تبلیغات';
          optSpan.style.cssText = 'font-size:10px;color:#b45309;background:#fef3c7;padding:1px 5px;border-radius:4px;';
          leftWrap.appendChild(optSpan);
        }

        btn.appendChild(rightWrap);
        btn.appendChild(leftWrap);
        btn.addEventListener('click', function () { selectUser(u); });
        resultsEl.appendChild(btn);
      });
      resultsEl.style.display = 'block';
    }

    searchInput.addEventListener('input', function () {
      var q = searchInput.value.trim();
      if (timer) window.clearTimeout(timer);
      if (!q || (q.length < 2 && !/^\d+$/.test(q))) {
        clearResults();
        statusEl.textContent = '';
        return;
      }
      statusEl.style.color = '#64748b';
      statusEl.textContent = 'در حال جستجو...';
      var mySeq = ++reqSeq;
      timer = window.setTimeout(function () {
        var body = new URLSearchParams();
        body.set('action', 'zabilo_crm_search_users');
        body.set('nonce', nonce);
        body.set('q', q);

        fetch(ajaxUrl, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
          body: body.toString(),
        })
          .then(function (r) { return r.json(); })
          .then(function (json) {
            if (mySeq !== reqSeq) return;
            if (json && json.success && json.data && Array.isArray(json.data.users)) {
              renderResults(json.data.users);
            } else {
              clearResults();
              statusEl.textContent = 'خطا در جستجوی کاربر. لطفاً دوباره تلاش کنید.';
            }
          })
          .catch(function () {
            if (mySeq !== reqSeq) return;
            clearResults();
            statusEl.textContent = 'ارتباط با سرور برای جستجوی کاربر برقرار نشد.';
          });
      }, 250);
    });

    document.addEventListener('click', function (ev) {
      if (!resultsEl.contains(ev.target) && ev.target !== searchInput) {
        resultsEl.style.display = 'none';
      }
    });
    searchInput.addEventListener('focus', function () {
      if (resultsEl.childNodes.length > 0) resultsEl.style.display = 'block';
    });

    var pushCb = document.getElementById('zabilo-crm-send-push-cb');
    var pushFlag = document.getElementById('zabilo-crm-send-push-flag');
    function syncPushFlag() {
      if (pushFlag && pushCb) {
        pushFlag.value = (pushCb.checked && !pushCb.disabled) ? '1' : '0';
      }
    }
    if (pushCb) {
      pushCb.addEventListener('change', syncPushFlag);
      syncPushFlag();
    }

    var formEl = document.getElementById('zabilo-crm-notif-form');
    if (formEl) {
      formEl.addEventListener('submit', function (ev) {
        syncPushFlag();
        if (!hiddenId.value && searchInput.value.trim() !== '') {
          ev.preventDefault();
          statusEl.style.color = '#b91c1c';
          statusEl.textContent = 'ابتدا کاربر مورد نظر را از لیست نتایج انتخاب کنید، یا کادر جستجو را خالی بگذارید تا اعلان برای همه/گروه ارسال شود.';
          searchInput.focus();
        }
      });
    }
  })();
  </script>
  <?php
}
