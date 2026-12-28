<?php
/**
 * Zabilo Loyalty Club — Phase 2 WP Admin Tab Renderers
 * Cleanly separated renderers for: dashboard, tiers, missions, rewards, campaigns, reports.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_loyalty_render_tab_dashboard($base_url, $settings) {
  $summary = zabilo_loyalty_get_reports_summary();
  $tiers = zabilo_loyalty_get_tiers(false);
  $missions = zabilo_loyalty_get_missions(false);
  $rewards = zabilo_loyalty_get_rewards(false);
  $campaigns = zabilo_loyalty_get_campaigns(false);
  $active_missions = count(array_filter($missions, function ($m) { return !empty($m['isActive']); }));
  $active_rewards = count(array_filter($rewards, function ($r) { return !empty($r['isActive']); }));
  $active_campaigns = count(array_filter($campaigns, function ($c) { return !empty($c['isActive']); }));
  ?>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:18px;">
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;">
      <div style="color:#64748b;font-size:12px;">اعضای باشگاه (فعال)</div>
      <div style="font-size:24px;font-weight:700;color:#0f172a;"><?php echo esc_html(number_format($summary['totalMembers'])); ?> <small style="font-size:13px;color:#059669;">(<?php echo esc_html(number_format($summary['activeMembers'])); ?>)</small></div>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;">
      <div style="color:#64748b;font-size:12px;">مجموع امتیاز صادرشده</div>
      <div style="font-size:24px;font-weight:700;color:#059669;"><?php echo esc_html(number_format($summary['totalEarned'])); ?></div>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;">
      <div style="color:#64748b;font-size:12px;">مجموع امتیاز مصرف‌شده</div>
      <div style="font-size:24px;font-weight:700;color:#0284c7;"><?php echo esc_html(number_format($summary['totalSpent'])); ?></div>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;">
      <div style="color:#64748b;font-size:12px;">مأموریت‌های تکمیل‌شده</div>
      <div style="font-size:24px;font-weight:700;color:#7c3aed;"><?php echo esc_html(number_format($summary['missionsCompletedCount'])); ?></div>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;">
      <div style="color:#64748b;font-size:12px;">جوایز دریافت‌شده</div>
      <div style="font-size:24px;font-weight:700;color:#d97706;"><?php echo esc_html(number_format($summary['rewardsRedeemedCount'])); ?></div>
    </div>
  </div>

  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;">
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:18px;">
      <h3 style="margin-top:0;">وضعیت ماژول‌های فاز دوم</h3>
      <ul style="line-height:2;margin:0;padding-right:18px;">
        <li>امتیازدهی خرید: <strong><?php echo !empty($settings['enabled']) ? '✅ فعال' : '⚪ غیرفعال'; ?></strong></li>
        <li>سطح‌بندی مشتریان: <strong><?php echo !empty($settings['tiers_enabled']) ? '✅ فعال' : '⚪ غیرفعال'; ?></strong> (<?php echo count($tiers); ?> سطح)</li>
        <li>مأموریت‌ها و چالش‌ها: <strong><?php echo !empty($settings['missions_enabled']) ? '✅ فعال' : '⚪ غیرفعال'; ?></strong> (<?php echo $active_missions; ?> فعال)</li>
        <li>فروشگاه جوایز: <strong><?php echo !empty($settings['rewards_enabled']) ? '✅ فعال' : '⚪ غیرفعال'; ?></strong> (<?php echo $active_rewards; ?> فعال)</li>
        <li>کمپین‌های تشویقی: <strong><?php echo !empty($settings['campaigns_enabled']) ? '✅ فعال' : '⚪ غیرفعال'; ?></strong> (<?php echo $active_campaigns; ?> فعال)</li>
      </ul>
      <p style="margin-bottom:0;"><a href="<?php echo esc_url($base_url . '&tab=settings'); ?>" class="button button-primary" style="background:#059669;border-color:#047857;">مدیریت تنظیمات و فعال‌سازی</a></p>
    </div>

    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:18px;">
      <h3 style="margin-top:0;">توزیع اعضا در سطوح عضویت</h3>
      <?php if (empty($summary['tierDistribution'])): ?>
        <p style="color:#64748b;">هنوز عضوی ثبت نشده است.</p>
      <?php else: ?>
        <table class="widefat striped">
          <thead><tr><th>سطح</th><th>تعداد عضو</th></tr></thead>
          <tbody>
          <?php foreach ($summary['tierDistribution'] as $slug => $cnt): ?>
            <tr><td><strong><?php echo esc_html($slug); ?></strong></td><td><?php echo esc_html(number_format((int) $cnt)); ?></td></tr>
          <?php endforeach; ?>
          </tbody>
        </table>
      <?php endif; ?>
    </div>
  </div>
  <?php
}

function zabilo_loyalty_render_tab_tiers($base_url) {
  $tiers = zabilo_loyalty_get_tiers(false);
  $edit_id = absint($_GET['edit_tier'] ?? 0);
  $editing = $edit_id > 0 ? zabilo_loyalty_get_tier_by_id($edit_id) : null;
  ?>
  <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;margin-bottom:16px;">
    <h3 style="margin-top:0;"><?php echo $editing ? 'ویرایش سطح عضویت' : 'افزودن سطح عضویت جدید'; ?></h3>
    <form method="post">
      <?php wp_nonce_field('zabilo_loyalty_tier_nonce'); ?>
      <input type="hidden" name="zabilo_loyalty_save_tier" value="1" />
      <input type="hidden" name="tier_id" value="<?php echo (int) ($editing['id'] ?? 0); ?>" />
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
        <label>نام سطح *<br/><input type="text" name="name" class="regular-text" style="width:100%;" value="<?php echo esc_attr($editing['name'] ?? ''); ?>" required /></label>
        <label>شناسه یکتا (slug) *<br/><input type="text" name="slug" dir="ltr" class="regular-text" style="width:100%;" value="<?php echo esc_attr($editing['slug'] ?? ''); ?>" placeholder="bronze, silver, gold" required /></label>
        <label>ترتیب رتبه<br/><input type="number" name="rank_order" min="1" style="width:100%;" value="<?php echo esc_attr((string) ($editing['rankOrder'] ?? 1)); ?>" /></label>
        <label>رنگ (HEX)<br/><input type="text" name="color_hex" dir="ltr" style="width:100%;" value="<?php echo esc_attr($editing['colorHex'] ?? '#059669'); ?>" /></label>
        <label>آیکن<br/><select name="icon" style="width:100%;">
          <?php foreach (array('shield', 'award', 'crown', 'gem', 'star') as $ic): ?>
            <option value="<?php echo esc_attr($ic); ?>" <?php selected($editing['icon'] ?? 'award', $ic); ?>><?php echo esc_html($ic); ?></option>
          <?php endforeach; ?>
        </select></label>
        <label>حداقل امتیاز کل<br/><input type="number" name="min_points" min="0" style="width:100%;" value="<?php echo esc_attr((string) ($editing['minPoints'] ?? 0)); ?>" /></label>
        <label>حداقل خرید (تومان)<br/><input type="number" name="min_spent" min="0" step="10000" style="width:100%;" value="<?php echo esc_attr((string) ($editing['minSpent'] ?? 0)); ?>" /></label>
        <label>حداقل تعداد سفارش<br/><input type="number" name="min_orders" min="0" style="width:100%;" value="<?php echo esc_attr((string) ($editing['minOrders'] ?? 0)); ?>" /></label>
        <label>امتیاز بیشتر خرید (%)<br/><input type="number" name="earn_bonus_percent" min="0" step="0.5" style="width:100%;" value="<?php echo esc_attr((string) ($editing['earnBonusPercent'] ?? 0)); ?>" /></label>
        <label>تخفیف اختصاصی (%)<br/><input type="number" name="exclusive_discount_percent" min="0" step="0.5" style="width:100%;" value="<?php echo esc_attr((string) ($editing['exclusiveDiscountPercent'] ?? 0)); ?>" /></label>
        <label>حداقل سفارش مزایا (تومان)<br/><input type="number" name="min_order_for_benefits" min="0" step="10000" style="width:100%;" value="<?php echo esc_attr((string) ($editing['minOrderForBenefits'] ?? 0)); ?>" /></label>
        <label>پاداش ارتقا/مناسبت<br/><input type="number" name="occasion_bonus_points" min="0" style="width:100%;" value="<?php echo esc_attr((string) ($editing['occasionBonusPoints'] ?? 0)); ?>" /></label>
        <label>پاداش تمدید سطح<br/><input type="number" name="renewal_bonus_points" min="0" style="width:100%;" value="<?php echo esc_attr((string) ($editing['renewalBonusPoints'] ?? 0)); ?>" /></label>
        <label>مدت اعتبار (روز)<br/><input type="number" name="validity_days" min="0" style="width:100%;" value="<?php echo esc_attr((string) ($editing['validityDays'] ?? 365)); ?>" /></label>
      </div>
      <div style="margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <label>توضیحات<br/><input type="text" name="description" style="width:100%;" value="<?php echo esc_attr($editing['description'] ?? ''); ?>" /></label>
        <label>یادداشت مزایای ویژه<br/><input type="text" name="special_offers_note" style="width:100%;" value="<?php echo esc_attr($editing['specialOffersNote'] ?? ''); ?>" /></label>
      </div>
      <div style="margin-top:10px;display:flex;gap:18px;align-items:center;">
        <label><input type="checkbox" name="has_exclusive_campaigns" value="1" <?php checked(!empty($editing['hasExclusiveCampaigns'])); ?> /> دسترسی به کمپین‌های اختصاصی</label>
        <label><input type="checkbox" name="is_active" value="1" <?php checked($editing ? !empty($editing['isActive']) : true); ?> /> فعال</label>
        <button type="submit" class="button button-primary" style="background:#059669;border-color:#047857;"><?php echo $editing ? 'ذخیره تغییرات سطح' : 'ایجاد سطح جدید'; ?></button>
        <?php if ($editing): ?><a href="<?php echo esc_url($base_url . '&tab=tiers'); ?>" class="button">انصراف</a><?php endif; ?>
      </div>
    </form>
  </div>

  <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;">
    <h3 style="margin-top:0;">سطوح عضویت ثبت‌شده</h3>
    <table class="widefat striped">
      <thead>
        <tr>
          <th>رتبه</th><th>نام (slug)</th><th>آستانه خرید / امتیاز / سفارش</th><th>بونوس امتیاز</th><th>اعتبار</th><th>وضعیت</th><th>عملیات</th>
        </tr>
      </thead>
      <tbody>
      <?php foreach ($tiers as $t): ?>
        <tr>
          <td><?php echo (int) $t['rankOrder']; ?></td>
          <td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:<?php echo esc_attr($t['colorHex']); ?>;margin-left:6px;"></span><strong><?php echo esc_html($t['name']); ?></strong> <small dir="ltr">(<?php echo esc_html($t['slug']); ?>)</small></td>
          <td><?php echo esc_html(number_format($t['minSpent'])); ?> ت / <?php echo esc_html(number_format($t['minPoints'])); ?> امت / <?php echo (int) $t['minOrders']; ?> سفارش</td>
          <td>+<?php echo esc_html((string) $t['earnBonusPercent']); ?>٪</td>
          <td><?php echo (int) $t['validityDays']; ?> روز</td>
          <td><?php echo !empty($t['isActive']) ? 'فعال' : 'غیرفعال'; ?></td>
          <td style="display:flex;gap:6px;">
            <a class="button button-small" href="<?php echo esc_url($base_url . '&tab=tiers&edit_tier=' . (int) $t['id']); ?>">ویرایش</a>
            <?php if ($t['slug'] !== 'bronze'): ?>
              <form method="post" onsubmit="return confirm('آیا از حذف این سطح مطمئن هستید؟');">
                <?php wp_nonce_field('zabilo_loyalty_tier_delete_nonce'); ?>
                <input type="hidden" name="zabilo_loyalty_delete_tier" value="1" />
                <input type="hidden" name="tier_id" value="<?php echo (int) $t['id']; ?>" />
                <button type="submit" class="button button-small button-link-delete">حذف</button>
              </form>
            <?php endif; ?>
          </td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table>
  </div>
  <?php
}

function zabilo_loyalty_render_tab_missions($base_url) {
  $missions = zabilo_loyalty_get_missions(false);
  $type_labels = array(
    'first_order'       => 'اولین خرید',
    'second_order'      => 'دومین خرید',
    'order_count'       => 'تعداد سفارش',
    'order_amount'      => 'مبلغ خرید تجمعی (تومان)',
    'category_purchase' => 'خرید از دسته‌بندی خاص',
    'campaign_order'    => 'خرید در کمپین',
    'comeback'          => 'بازگشت مشتری غیرفعال',
    'referral'          => 'معرفی دوست موفق',
  );
  $cat_labels = array('once' => 'یک‌باره', 'daily' => 'روزانه', 'weekly' => 'هفتگی', 'monthly' => 'ماهانه', 'seasonal' => 'فصلی', 'exclusive' => 'ویژه');
  ?>
  <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;margin-bottom:16px;">
    <h3 style="margin-top:0;">ایجاد مأموریت / چالش جدید</h3>
    <form method="post">
      <?php wp_nonce_field('zabilo_loyalty_mission_nonce'); ?>
      <input type="hidden" name="zabilo_loyalty_save_mission" value="1" />
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
        <label>عنوان مأموریت *<br/><input type="text" name="title" style="width:100%;" required /></label>
        <label>دسته‌بندی دوره<br/><select name="category" style="width:100%;">
          <?php foreach ($cat_labels as $k => $v): ?><option value="<?php echo esc_attr($k); ?>"><?php echo esc_html($v); ?></option><?php endforeach; ?>
        </select></label>
        <label>نوع مأموریت<br/><select name="mission_type" style="width:100%;">
          <?php foreach ($type_labels as $k => $v): ?><option value="<?php echo esc_attr($k); ?>"><?php echo esc_html($v); ?></option><?php endforeach; ?>
        </select></label>
        <label>مقدار هدف<br/><input type="number" name="target_value" min="1" value="1" style="width:100%;" /></label>
        <label>پاداش (امتیاز)<br/><input type="number" name="reward_points" min="0" value="50" style="width:100%;" /></label>
        <label>حداکثر تکمیل در دوره<br/><input type="number" name="max_completions" min="1" value="1" style="width:100%;" /></label>
        <label>حداقل سفارش (تومان)<br/><input type="number" name="min_order_amount" min="0" value="0" style="width:100%;" /></label>
        <label>شناسه دسته‌ها (اختیاری)<br/><input type="text" name="category_ids" placeholder="12, 18" style="width:100%;" /></label>
        <label>روز عدم فعالیت (comeback)<br/><input type="number" name="inactivity_days" min="0" value="0" style="width:100%;" /></label>
        <label>سطوح مجاز (slug)<br/><input type="text" name="eligible_tiers" placeholder="gold, platinum" style="width:100%;" /></label>
        <label>شروع (UTC)<br/><input type="datetime-local" name="starts_at" style="width:100%;" /></label>
        <label>پایان (UTC)<br/><input type="datetime-local" name="ends_at" style="width:100%;" /></label>
      </div>
      <div style="margin-top:10px;">
        <label>توضیحات<br/><input type="text" name="description" style="width:100%;" /></label>
      </div>
      <div style="margin-top:10px;display:flex;gap:14px;align-items:center;">
        <label><input type="checkbox" name="is_active" value="1" checked /> فعال</label>
        <button type="submit" class="button button-primary" style="background:#059669;border-color:#047857;">ایجاد مأموریت</button>
      </div>
    </form>
  </div>

  <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;">
    <h3 style="margin-top:0;">فهرست مأموریت‌ها</h3>
    <table class="widefat striped">
      <thead><tr><th>عنوان</th><th>دوره</th><th>نوع</th><th>هدف</th><th>پاداش</th><th>وضعیت</th><th>عملیات</th></tr></thead>
      <tbody>
      <?php if (empty($missions)): ?>
        <tr><td colspan="7" style="text-align:center;color:#64748b;padding:18px;">مأموریتی ثبت نشده است.</td></tr>
      <?php else: foreach ($missions as $m): ?>
        <tr>
          <td><strong><?php echo esc_html($m['title']); ?></strong><br/><small style="color:#64748b;"><?php echo esc_html($m['description']); ?></small></td>
          <td><?php echo esc_html($cat_labels[$m['category']] ?? $m['category']); ?></td>
          <td><?php echo esc_html($type_labels[$m['missionType']] ?? $m['missionType']); ?></td>
          <td><?php echo esc_html(number_format($m['targetValue'])); ?></td>
          <td><strong style="color:#059669;">+<?php echo esc_html(number_format($m['rewardPoints'])); ?></strong></td>
          <td><?php echo !empty($m['isActive']) ? 'فعال' : 'غیرفعال'; ?></td>
          <td>
            <form method="post" onsubmit="return confirm('آیا از حذف این مأموریت مطمئن هستید؟');">
              <?php wp_nonce_field('zabilo_loyalty_mission_delete_nonce'); ?>
              <input type="hidden" name="zabilo_loyalty_delete_mission" value="1" />
              <input type="hidden" name="mission_id" value="<?php echo (int) $m['id']; ?>" />
              <button type="submit" class="button button-small button-link-delete">حذف</button>
            </form>
          </td>
        </tr>
      <?php endforeach; endif; ?>
      </tbody>
    </table>
  </div>
  <?php
}

function zabilo_loyalty_render_tab_rewards($base_url) {
  $rewards = zabilo_loyalty_get_rewards(false);
  $type_labels = array(
    'coupon_fixed'   => 'کد تخفیف مبلغ ثابت (تومان)',
    'coupon_percent' => 'کد تخفیف درصدی (%)',
    'free_shipping'  => 'ارسال رایگان',
    'gift_product'   => 'محصول هدیه',
    'bonus_points'   => 'امتیاز هدیه',
    'vip_offer'      => 'پیشنهاد ویژه VIP',
  );
  ?>
  <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;margin-bottom:16px;">
    <h3 style="margin-top:0;">افزودن جایزه جدید به فروشگاه جوایز</h3>
    <form method="post">
      <?php wp_nonce_field('zabilo_loyalty_reward_nonce'); ?>
      <input type="hidden" name="zabilo_loyalty_save_reward" value="1" />
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
        <label>عنوان جایزه *<br/><input type="text" name="title" style="width:100%;" required /></label>
        <label>نوع جایزه<br/><select name="reward_type" style="width:100%;">
          <?php foreach ($type_labels as $k => $v): ?><option value="<?php echo esc_attr($k); ?>"><?php echo esc_html($v); ?></option><?php endforeach; ?>
        </select></label>
        <label>هزینه (امتیاز) *<br/><input type="number" name="points_cost" min="1" value="100" style="width:100%;" required /></label>
        <label>مبلغ/امتیاز جایزه<br/><input type="number" name="value_amount" min="0" value="50000" style="width:100%;" /></label>
        <label>درصد تخفیف (%)<br/><input type="number" name="value_percent" min="0" max="100" step="0.5" value="0" style="width:100%;" /></label>
        <label>موجودی کل (۱- نامحدود)<br/><input type="number" name="stock_total" value="-1" style="width:100%;" /></label>
        <label>سقف برای هر کاربر (۰ نامحدود)<br/><input type="number" name="per_user_limit" min="0" value="0" style="width:100%;" /></label>
        <label>حداقل رتبه سطح<br/><input type="number" name="min_tier_rank" min="0" value="0" style="width:100%;" /></label>
        <label>حداقل مبلغ سبد (تومان)<br/><input type="number" name="min_order_amount" min="0" value="0" style="width:100%;" /></label>
        <label>اعتبار کد تخفیف (روز)<br/><input type="number" name="coupon_expiry_days" min="1" value="30" style="width:100%;" /></label>
        <label>لینک تصویر (اختیاری)<br/><input type="url" name="image_url" dir="ltr" style="width:100%;" /></label>
        <label>شناسه محصول هدیه<br/><input type="number" name="gift_product_id" min="0" style="width:100%;" /></label>
      </div>
      <div style="margin-top:10px;">
        <label>توضیحات<br/><input type="text" name="description" style="width:100%;" /></label>
      </div>
      <div style="margin-top:10px;display:flex;gap:14px;align-items:center;">
        <label><input type="checkbox" name="is_active" value="1" checked /> فعال</label>
        <button type="submit" class="button button-primary" style="background:#059669;border-color:#047857;">ایجاد جایزه</button>
      </div>
    </form>
  </div>

  <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;">
    <h3 style="margin-top:0;">فهرست جوایز</h3>
    <table class="widefat striped">
      <thead><tr><th>عنوان</th><th>نوع</th><th>هزینه (امتیاز)</th><th>ارزش</th><th>موجودی</th><th>حداقل رتبه</th><th>وضعیت</th><th>عملیات</th></tr></thead>
      <tbody>
      <?php if (empty($rewards)): ?>
        <tr><td colspan="8" style="text-align:center;color:#64748b;padding:18px;">جایزه‌ای ثبت نشده است.</td></tr>
      <?php else: foreach ($rewards as $r): ?>
        <tr>
          <td><strong><?php echo esc_html($r['title']); ?></strong><br/><small style="color:#64748b;"><?php echo esc_html($r['description']); ?></small></td>
          <td><?php echo esc_html($type_labels[$r['rewardType']] ?? $r['rewardType']); ?></td>
          <td><strong style="color:#0284c7;"><?php echo esc_html(number_format($r['pointsCost'])); ?></strong></td>
          <td><?php echo $r['rewardType'] === 'coupon_percent' ? esc_html((string) $r['valuePercent']) . '٪' : esc_html(number_format($r['valueAmount'])); ?></td>
          <td><?php echo $r['isUnlimitedStock'] ? 'نامحدود' : esc_html(number_format($r['stockRemaining']) . ' / ' . number_format($r['stockTotal'])); ?></td>
          <td><?php echo (int) $r['minTierRank']; ?></td>
          <td><?php echo !empty($r['isActive']) ? 'فعال' : 'غیرفعال'; ?></td>
          <td>
            <form method="post" onsubmit="return confirm('آیا از حذف این جایزه مطمئن هستید؟');">
              <?php wp_nonce_field('zabilo_loyalty_reward_delete_nonce'); ?>
              <input type="hidden" name="zabilo_loyalty_delete_reward" value="1" />
              <input type="hidden" name="reward_id" value="<?php echo (int) $r['id']; ?>" />
              <button type="submit" class="button button-small button-link-delete">حذف</button>
            </form>
          </td>
        </tr>
      <?php endforeach; endif; ?>
      </tbody>
    </table>
  </div>
  <?php
}

function zabilo_loyalty_render_tab_campaigns($base_url) {
  $campaigns = zabilo_loyalty_get_campaigns(false);
  ?>
  <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;margin-bottom:16px;">
    <h3 style="margin-top:0;">ایجاد کمپین تشویقی جدید</h3>
    <form method="post">
      <?php wp_nonce_field('zabilo_loyalty_campaign_nonce'); ?>
      <input type="hidden" name="zabilo_loyalty_save_campaign" value="1" />
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
        <label>نام کمپین *<br/><input type="text" name="name" style="width:100%;" required /></label>
        <label>نوع کمپین<br/><select name="campaign_type" style="width:100%;">
          <option value="multiplier">ضریب امتیاز (مثلاً ۲ برابر)</option>
          <option value="fixed">امتیاز ثابت هدیه</option>
          <option value="hybrid">ترکیبی (ضریب + ثابت)</option>
          <option value="category">دسته‌بندی خاص</option>
          <option value="product">محصول خاص</option>
          <option value="comeback">بازگشت مشتری</option>
          <option value="tier_exclusive">اختصاصی سطح عضویت</option>
        </select></label>
        <label>ضریب امتیاز (1.0 = بدون ضریب)<br/><input type="number" name="bonus_multiplier" min="1" step="0.1" value="1.5" style="width:100%;" /></label>
        <label>امتیاز ثابت اضافه<br/><input type="number" name="bonus_fixed_points" min="0" value="0" style="width:100%;" /></label>
        <label>سقف امتیاز جایزه (۰ نامحدود)<br/><input type="number" name="max_bonus_points" min="0" value="0" style="width:100%;" /></label>
        <label>حداقل سفارش (تومان)<br/><input type="number" name="min_order_amount" min="0" value="0" style="width:100%;" /></label>
        <label>روز عدم فعالیت<br/><input type="number" name="inactivity_days" min="0" value="0" style="width:100%;" /></label>
        <label>سقف کل استفاده (۰ نامحدود)<br/><input type="number" name="usage_limit" min="0" value="0" style="width:100%;" /></label>
        <label>اولویت (عدد کمتر = بالاتر)<br/><input type="number" name="priority" min="1" value="10" style="width:100%;" /></label>
        <label>شناسه محصولات<br/><input type="text" name="product_ids" placeholder="101, 102" style="width:100%;" /></label>
        <label>شناسه دسته‌ها<br/><input type="text" name="category_ids" placeholder="15, 22" style="width:100%;" /></label>
        <label>سطوح مجاز (slug)<br/><input type="text" name="eligible_tiers" placeholder="gold, platinum" style="width:100%;" /></label>
        <label>شروع (UTC)<br/><input type="datetime-local" name="starts_at" style="width:100%;" /></label>
        <label>پایان (UTC)<br/><input type="datetime-local" name="ends_at" style="width:100%;" /></label>
      </div>
      <div style="margin-top:10px;">
        <label>توضیحات<br/><input type="text" name="description" style="width:100%;" /></label>
      </div>
      <div style="margin-top:10px;display:flex;gap:18px;align-items:center;">
        <label><input type="checkbox" name="is_stackable" value="1" /> قابل ترکیب با کمپین‌های دیگر (Stackable)</label>
        <label><input type="checkbox" name="is_active" value="1" checked /> فعال</label>
        <button type="submit" class="button button-primary" style="background:#059669;border-color:#047857;">ایجاد کمپین</button>
      </div>
    </form>
  </div>

  <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;">
    <h3 style="margin-top:0;">کمپین‌های ثبت‌شده</h3>
    <table class="widefat striped">
      <thead><tr><th>نام</th><th>نوع</th><th>ضریب / ثابت</th><th>مصرف / سقف</th><th>ترکیب‌پذیری</th><th>وضعیت</th><th>عملیات</th></tr></thead>
      <tbody>
      <?php if (empty($campaigns)): ?>
        <tr><td colspan="7" style="text-align:center;color:#64748b;padding:18px;">کمپینی ثبت نشده است.</td></tr>
      <?php else: foreach ($campaigns as $c): ?>
        <tr>
          <td><strong><?php echo esc_html($c['name']); ?></strong><br/><small style="color:#64748b;"><?php echo esc_html($c['description']); ?></small></td>
          <td><?php echo esc_html($c['campaignType']); ?></td>
          <td>×<?php echo esc_html((string) $c['bonusMultiplier']); ?> / +<?php echo esc_html(number_format($c['bonusFixedPoints'])); ?></td>
          <td><?php echo (int) $c['usageCount']; ?> / <?php echo (int) $c['usageLimit'] > 0 ? (int) $c['usageLimit'] : '∞'; ?></td>
          <td><?php echo !empty($c['isStackable']) ? 'بله' : 'خیر'; ?></td>
          <td><?php echo !empty($c['isActive']) ? 'فعال' : 'غیرفعال'; ?></td>
          <td>
            <form method="post" onsubmit="return confirm('آیا از حذف این کمپین مطمئن هستید؟');">
              <?php wp_nonce_field('zabilo_loyalty_campaign_delete_nonce'); ?>
              <input type="hidden" name="zabilo_loyalty_delete_campaign" value="1" />
              <input type="hidden" name="campaign_id" value="<?php echo (int) $c['id']; ?>" />
              <button type="submit" class="button button-small button-link-delete">حذف</button>
            </form>
          </td>
        </tr>
      <?php endforeach; endif; ?>
      </tbody>
    </table>
  </div>
  <?php
}

function zabilo_loyalty_render_tab_reports($base_url) {
  $date_from = sanitize_text_field((string) ($_GET['date_from'] ?? ''));
  $date_to = sanitize_text_field((string) ($_GET['date_to'] ?? ''));
  $summary = zabilo_loyalty_get_reports_summary($date_from, $date_to);
  ?>
  <div style="background:#fff;padding:16px;border:1px solid #cbd5e1;border-radius:10px;margin-bottom:16px;">
    <form method="get" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
      <input type="hidden" name="page" value="zabilo-loyalty-club" />
      <input type="hidden" name="tab" value="reports" />
      <label>از تاریخ: <input type="date" name="date_from" value="<?php echo esc_attr($date_from); ?>" /></label>
      <label>تا تاریخ: <input type="date" name="date_to" value="<?php echo esc_attr($date_to); ?>" /></label>
      <button type="submit" class="button button-primary" style="background:#059669;border-color:#047857;">اعمال فیلتر بازه</button>
      <a href="<?php echo esc_url($base_url . '&tab=reports'); ?>" class="button">حذف فیلتر</a>
    </form>
  </div>

  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:18px;">
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
      <div style="color:#64748b;font-size:12px;">امتیاز صادرشده (بازه)</div>
      <div style="font-size:22px;font-weight:700;color:#059669;"><?php echo esc_html(number_format($summary['periodEarned'])); ?></div>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
      <div style="color:#64748b;font-size:12px;">امتیاز مصرف‌شده (بازه)</div>
      <div style="font-size:22px;font-weight:700;color:#0284c7;"><?php echo esc_html(number_format($summary['periodSpent'])); ?></div>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
      <div style="color:#64748b;font-size:12px;">امتیاز کمپین / شرکت‌کنندگان</div>
      <div style="font-size:20px;font-weight:700;color:#7c3aed;"><?php echo esc_html(number_format($summary['campaignPointsIssued'])); ?> / <?php echo esc_html(number_format($summary['campaignParticipants'])); ?></div>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
      <div style="color:#64748b;font-size:12px;">مأموریت تکمیل‌شده</div>
      <div style="font-size:22px;font-weight:700;color:#0f172a;"><?php echo esc_html(number_format($summary['missionsCompletedCount'])); ?></div>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
      <div style="color:#64748b;font-size:12px;">جوایز دریافت‌شده</div>
      <div style="font-size:22px;font-weight:700;color:#d97706;"><?php echo esc_html(number_format($summary['rewardsRedeemedCount'])); ?></div>
    </div>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
      <div style="color:#64748b;font-size:12px;">تخفیف‌های مصرف‌شده</div>
      <div style="font-size:20px;font-weight:700;color:#0f172a;"><?php echo esc_html(number_format($summary['totalDiscountToman'])); ?> <small>تومان</small></div>
    </div>
  </div>

  <div style="background:#fff;padding:18px;border:1px solid #cbd5e1;border-radius:10px;">
    <h3 style="margin-top:0;">عملکرد کمپین‌های برتر</h3>
    <table class="widefat striped">
      <thead><tr><th>نام کمپین</th><th>تعداد استفاده</th><th>سقف استفاده</th><th>وضعیت</th></tr></thead>
      <tbody>
      <?php if (empty($summary['topCampaigns'])): ?>
        <tr><td colspan="4" style="text-align:center;color:#64748b;padding:18px;">کمپینی ثبت نشده است.</td></tr>
      <?php else: foreach ($summary['topCampaigns'] as $tc): ?>
        <tr>
          <td><strong><?php echo esc_html($tc['name'] ?? ''); ?></strong></td>
          <td><?php echo esc_html(number_format((int) ($tc['usage_count'] ?? 0))); ?></td>
          <td><?php echo (int) ($tc['usage_limit'] ?? 0) > 0 ? esc_html(number_format((int) $tc['usage_limit'])) : 'نامحدود'; ?></td>
          <td><?php echo !empty($tc['is_active']) ? 'فعال' : 'غیرفعال'; ?></td>
        </tr>
      <?php endforeach; endif; ?>
      </tbody>
    </table>
  </div>
  <?php
}
