<?php
/**
 * Zabilo WordPress Admin Pages, Product Search AJAX & WooCommerce Order Meta Panel
 * Loaded conditionally only when is_admin() is true.
 */

if (!defined('ABSPATH')) {
  exit;
}

add_action('wp_ajax_zabilo_search_wc_products', function () {
  if (!current_user_can('manage_options')) {
    wp_send_json_error(array('message' => 'دسترسی غیرمجاز.'), 403);
  }
  check_ajax_referer('zabilo_admin_bundle_search', 'nonce');
  if (!function_exists('wc_get_products') || !function_exists('wc_get_product')) {
    wp_send_json_success(array('products' => array()));
  }

  $q = sanitize_text_field(wp_unslash((string) ($_GET['q'] ?? '')));
  $found = array();
  $seen = array();

  $push_product = function ($prod) use (&$found, &$seen) {
    if (!$prod || !is_object($prod) || !method_exists($prod, 'get_id')) {
      return;
    }
    if ($prod->get_status() !== 'publish') {
      return;
    }
    $pid = (int) $prod->get_id();
    if ($pid <= 0 || isset($seen[$pid])) {
      return;
    }
    $seen[$pid] = true;
    $price = (int) round((float) $prod->get_price());
    $found[] = array(
      'id'             => $pid,
      'name'           => (string) $prod->get_name(),
      'price'          => max(0, $price),
      'priceFormatted' => number_format(max(0, $price)) . ' تومان',
      'inStock'        => (bool) $prod->is_in_stock(),
    );
  };

  if ($q !== '' && ctype_digit($q)) {
    $push_product(wc_get_product((int) $q));
  }

  $args = array(
    'status'  => 'publish',
    'limit'   => 25,
    'orderby' => 'title',
    'order'   => 'ASC',
  );
  if ($q !== '' && !ctype_digit($q)) {
    $args['s'] = $q;
  }
  $products = wc_get_products($args);
  foreach ((array) $products as $prod) {
    $push_product($prod);
    if (count($found) >= 25) {
      break;
    }
  }

  wp_send_json_success(array('products' => $found));
});

// 3. Show Zabilo Delivery Slot, Wallet Deduction & Courier Map Coordinates inside WooCommerce Admin Orders
add_action('woocommerce_admin_order_data_after_shipping_address', function ($order) {
  $window = $order->get_meta('_zabilo_delivery_window');
  $method = $order->get_meta('_zabilo_shipping_method');
  $j_label = (string) $order->get_meta('_zabilo_delivery_date_jalali_label');
  $j_date = (string) $order->get_meta('_zabilo_delivery_date_jalali');
  $delivery_code = zabilo_ensure_order_delivery_code($order);
  $assigned_cid = (int) $order->get_meta('_zabilo_assigned_courier_id');
  $wallet_used = (int) $order->get_meta('_zabilo_wallet_used');
  $lat = $order->get_meta('_zabilo_delivery_lat');
  $lng = $order->get_meta('_zabilo_delivery_lng');
  $map_url = $order->get_meta('_zabilo_map_url');
  if ($lat !== '' && $lng !== '' && !$map_url) {
    $map_url = 'https://maps.google.com/?q=' . $lat . ',' . $lng;
  }

  $couriers = function_exists('get_users') && defined('ZABILO_COURIER_ROLE')
    ? get_users(array('role' => ZABILO_COURIER_ROLE, 'orderby' => 'display_name', 'order' => 'ASC'))
    : array();

  echo '<div style="margin-top:10px;padding:10px 12px;background:#eef8f0;border:1px solid #cce7d2;border-radius:8px;">';
  if ($method) {
    echo '<p style="margin:0 0 4px;"><strong>روش ارسال زبیلو:</strong> ' . esc_html($method) . '</p>';
  }
  if ($j_label || $j_date) {
    echo '<p style="margin:0 0 4px;"><strong>تاریخ تحویل (شمسی):</strong> ' . esc_html($j_label ? ($j_label . ($j_date ? ' (' . $j_date . ')' : '')) : $j_date) . '</p>';
  }
  if ($window) {
    echo '<p style="margin:0 0 6px;"><strong>بازه زمانی تحویل:</strong> ' . esc_html($window) . '</p>';
  }
  if ($delivery_code !== '') {
    echo '<p style="margin:0 0 6px;"><strong>کد تحویل ۴ رقمی مشتری:</strong> <code dir="ltr" style="font-size:13px;font-weight:bold;">' . esc_html($delivery_code) . '</code> <span style="color:#646970;font-size:11px;">(فقط نزد مشتری نمایش داده می‌شود)</span></p>';
  }
  if ($wallet_used > 0) {
    echo '<p style="margin:0 0 6px;color:#0f7b33;"><strong>کسرشده از کیف پول زبیلو:</strong> ' . esc_html(number_format($wallet_used)) . ' تومان</p>';
  }
  $cashback_amount = (int) $order->get_meta('_zabilo_cashback_amount');
  if ($cashback_amount > 0) {
    $cashback_credited = $order->get_meta('_zabilo_cashback_credited') === '1';
    $cb_status_text = $cashback_credited ? 'واریز شده به کیف پول' : 'در انتظار تکمیل سفارش';
    echo '<p style="margin:0 0 6px;color:#0f7b33;"><strong>کش‌بک سفارش:</strong> ' . esc_html(number_format($cashback_amount)) . ' تومان <span style="color:#646970;font-size:11px;">(' . esc_html($cb_status_text) . ')</span></p>';
  }

  $existing_mission = function_exists('zabilo_get_mission_by_order') ? zabilo_get_mission_by_order($order->get_id()) : null;
  $mission_locked = ($order->get_status() === 'completed') || (is_array($existing_mission) && ($existing_mission['status'] ?? '') === 'delivered');

  echo '<div style="margin:8px 0;padding:8px 0;border-top:1px dashed #b7dfc0;">';
  wp_nonce_field('zabilo_assign_order_courier', 'zabilo_courier_nonce');
  echo '<input type="hidden" name="zabilo_prev_courier_user_id" value="' . (int) $assigned_cid . '" />';
  echo '<label for="zabilo_assigned_courier_id" style="display:block;font-weight:bold;margin-bottom:4px;">پیک مأمور تحویل:</label>';
  echo '<select id="zabilo_assigned_courier_id" name="zabilo_assigned_courier_id" style="width:100%;max-width:260px;"' . ($mission_locked ? ' disabled="disabled"' : '') . '>';
  echo '<option value="0">— بدون پیک —</option>';
  foreach ((array) $couriers as $cr) {
    if (get_user_meta($cr->ID, '_zabilo_courier_disabled', true) === '1' && (int) $cr->ID !== $assigned_cid) {
      continue;
    }
    echo '<option value="' . (int) $cr->ID . '" ' . selected($assigned_cid, (int) $cr->ID, false) . '>' . esc_html($cr->display_name . ' (' . $cr->user_login . ')') . '</option>';
  }
  echo '</select>';
  if ($mission_locked) {
    echo '<p style="margin:4px 0 0;font-size:11px;color:#0f7b33;">این سفارش تحویل داده شده است و وضعیت مأموریت پیک آن قفل می‌باشد.</p>';
  } else {
    echo '<p style="margin:4px 0 0;font-size:11px;color:#646970;">با ذخیره سفارش، مأموریت به‌صورت خودکار برای پیک انتخاب‌شده ارسال می‌شود.</p>';
  }
  echo '</div>';

  if ($lat !== '' && $lng !== '' && $map_url) {
    $neshan_url = 'https://neshan.org/maps/places/' . rawurlencode($lat . ',' . $lng) . '#c' . rawurlencode($lat . '-' . $lng . '-17z');
    echo '<div style="margin-top:6px;padding-top:6px;border-top:1px dashed #b7dfc0;">';
    echo '<p style="margin:0 0 6px;"><strong>موقعیت مکانی پیک (لوکیشن):</strong> <code dir="ltr">' . esc_html($lat . ', ' . $lng) . '</code></p>';
    echo '<p style="margin:0 0 6px;display:flex;gap:6px;flex-wrap:wrap;">';
    echo '<a class="button button-primary" target="_blank" rel="noopener noreferrer" href="' . esc_url($map_url) . '">باز کردن در گوگل‌مپ (ارسال به پیک)</a>';
    echo '<a class="button" target="_blank" rel="noopener noreferrer" href="' . esc_url($neshan_url) . '">مشاهده در نقشه نشان</a>';
    echo '</p>';
    echo '<input type="text" readonly dir="ltr" onclick="this.select();" value="' . esc_attr($map_url) . '" style="width:100%;font-size:11px;background:#fff;" />';
    echo '</div>';
  }
  echo '</div>';
});

// 4. WordPress Admin Menu & Submenu Pages for Zabilo App Management
add_action('admin_menu', function () {
  $requests = get_option(ZABILO_REQUESTS_OPTION, array());
  $new_count = 0;
  if (is_array($requests)) {
    foreach ($requests as $r) {
      if (is_array($r) && ($r['status'] ?? 'new') === 'new') {
        $new_count++;
      }
    }
  }

  $tickets = zabilo_get_tickets();
  $open_tickets = 0;
  foreach ($tickets as $t) {
    if (is_array($t) && ($t['status'] ?? 'open') === 'open') {
      $open_tickets++;
    }
  }

  $total_badge = $new_count + $open_tickets;
  $menu_badge = $total_badge > 0 ? ' <span class="awaiting-mod">' . (int) $total_badge . '</span>' : '';
  $req_badge = $new_count > 0 ? ' <span class="awaiting-mod">' . (int) $new_count . '</span>' : '';
  $tkt_badge = $open_tickets > 0 ? ' <span class="awaiting-mod">' . (int) $open_tickets . '</span>' : '';

  add_menu_page(
    'تنظیمات اپلیکیشن زبیلو',
    'اپلیکیشن زبیلو' . $menu_badge,
    'manage_options',
    'zabilo-app-bridge',
    'zabilo_render_admin_page',
    'dashicons-smartphone',
    56
  );

  add_submenu_page(
    'zabilo-app-bridge',
    'درخواست‌های محصول مشتریان',
    'درخواست‌های محصول' . $req_badge,
    'manage_options',
    'zabilo-product-requests',
    'zabilo_render_product_requests_page'
  );

  add_submenu_page(
    'zabilo-app-bridge',
    'سوالات متداول اپلیکیشن زبیلو',
    'سوالات متداول',
    'manage_options',
    'zabilo-faqs',
    'zabilo_render_faqs_page'
  );

  add_submenu_page(
    'zabilo-app-bridge',
    'تیکت‌های پشتیبانی مشتریان',
    'تیکت‌های پشتیبانی' . $tkt_badge,
    'manage_options',
    'zabilo-support-tickets',
    'zabilo_render_support_tickets_page'
  );

  add_submenu_page(
    'zabilo-app-bridge',
    'کیف پول و دعوت از دوستان',
    'کیف پول و دعوت دوستان',
    'manage_options',
    'zabilo-wallet-referrals',
    'zabilo_render_wallet_referrals_page'
  );

  add_submenu_page(
    'zabilo-app-bridge',
    'دستیار خرید هوشمند (Zebilo AI)',
    'دستیار هوشمند (AI)',
    'manage_options',
    'zabilo-ai-assistant',
    'zabilo_render_ai_assistant_page'
  );
});

add_action('admin_enqueue_scripts', function ($hook) {
  if ($hook === 'toplevel_page_zabilo-app-bridge') {
    wp_enqueue_media();
  }
});

function zabilo_request_status_label($status) {
  $map = array(
    'new'      => 'جدید',
    'reviewed' => 'در حال بررسی',
    'stocked'  => 'موجود شده',
    'rejected' => 'ناممکن',
  );
  return $map[$status] ?? 'جدید';
}

function zabilo_render_product_requests_page() {
  if (!current_user_can('manage_options')) {
    return;
  }

  $requests = get_option(ZABILO_REQUESTS_OPTION, array());
  if (!is_array($requests)) {
    $requests = array();
  }

  $notice = '';
  if (isset($_POST['zabilo_req_action'], $_POST['zabilo_req_idx']) && check_admin_referer('zabilo_manage_requests')) {
    $idx = absint($_POST['zabilo_req_idx']);
    $action = sanitize_key((string) $_POST['zabilo_req_action']);
    if (isset($requests[$idx]) && is_array($requests[$idx])) {
      if ($action === 'delete') {
        array_splice($requests, $idx, 1);
        update_option(ZABILO_REQUESTS_OPTION, $requests);
        $notice = 'درخواست مورد نظر حذف شد.';
      } elseif (in_array($action, array('new', 'reviewed', 'stocked', 'rejected'), true)) {
        $requests[$idx]['status'] = $action;
        update_option(ZABILO_REQUESTS_OPTION, $requests);
        $notice = 'وضعیت درخواست بروزرسانی شد.';
      }
    }
  }
  ?>
  <div class="wrap" style="direction:rtl;text-align:right;font-family:tahoma,sans-serif;">
    <h1 style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <span>درخواست‌های محصول ارسال‌شده از اپلیکیشن زبیلو</span>
      <a class="button" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-app-bridge')); ?>">بازگشت به تنظیمات زبیلو</a>
    </h1>

    <?php if ($notice): ?>
      <div class="notice notice-success is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
    <?php endif; ?>

    <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;margin-top:12px;">
      <?php if (empty($requests)): ?>
        <p style="margin:0;color:#646970;">هنوز درخواست محصولی از طرف مشتریان در اپلیکیشن ثبت نشده است.</p>
      <?php else: ?>
        <table class="widefat fixed striped">
          <thead>
            <tr>
              <th style="width:60px;">ردیف</th>
              <th>نام محصول درخواستی</th>
              <th>مشتری / شماره موبایل</th>
              <th style="width:170px;">تاریخ ثبت</th>
              <th style="width:130px;">وضعیت</th>
              <th style="width:260px;">مدیریت</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($requests as $idx => $item): ?>
              <?php
                $st = (string) ($item['status'] ?? 'new');
                $phone = (string) ($item['phone'] ?? '');
                $cname = (string) ($item['customerName'] ?? '');
                $created_raw = (string) ($item['createdAt'] ?? '');
                $ts = $created_raw ? strtotime($created_raw) : false;
                $created_fmt = $ts ? date_i18n('Y/m/d H:i', $ts) : $created_raw;
              ?>
              <tr>
                <td><?php echo (int) ($idx + 1); ?></td>
                <td><strong><?php echo esc_html($item['query'] ?? ''); ?></strong></td>
                <td>
                  <?php if ($cname): ?>
                    <span><?php echo esc_html($cname); ?></span><br />
                  <?php endif; ?>
                  <?php if ($phone): ?>
                    <code dir="ltr"><?php echo esc_html($phone); ?></code>
                  <?php elseif (!$cname): ?>
                    <span style="color:#888;">مهمان</span>
                  <?php endif; ?>
                </td>
                <td dir="ltr"><?php echo esc_html($created_fmt); ?></td>
                <td><strong><?php echo esc_html(zabilo_request_status_label($st)); ?></strong></td>
                <td>
                  <form method="post" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                    <?php wp_nonce_field('zabilo_manage_requests'); ?>
                    <input type="hidden" name="zabilo_req_idx" value="<?php echo (int) $idx; ?>" />
                    <select name="zabilo_req_action" onchange="this.form.submit()">
                      <option value="new" <?php selected($st, 'new'); ?>>جدید</option>
                      <option value="reviewed" <?php selected($st, 'reviewed'); ?>>در حال بررسی</option>
                      <option value="stocked" <?php selected($st, 'stocked'); ?>>موجود شده</option>
                      <option value="rejected" <?php selected($st, 'rejected'); ?>>ناممکن</option>
                    </select>
                    <button type="submit" name="zabilo_req_action" value="delete" class="button button-link-delete" onclick="return confirm('آیا از حذف این درخواست مطمئن هستید؟');">حذف</button>
                  </form>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      <?php endif; ?>
    </div>
  </div>
  <?php
}

function zabilo_render_faqs_page() {
  if (!current_user_can('manage_options')) {
    return;
  }

  $faqs = zabilo_get_faqs();
  $notice = '';
  $editing = null;

  if (isset($_POST['zabilo_faq_action']) && check_admin_referer('zabilo_manage_faqs')) {
    $action = sanitize_key((string) $_POST['zabilo_faq_action']);
    if ($action === 'save') {
      $faq_id = sanitize_text_field((string) ($_POST['faq_id'] ?? ''));
      $question = sanitize_text_field(wp_unslash((string) ($_POST['faq_question'] ?? '')));
      $answer = sanitize_textarea_field(wp_unslash((string) ($_POST['faq_answer'] ?? '')));
      $sort_order = (int) ($_POST['faq_sort'] ?? (count($faqs) + 1));

      if ($question !== '' && $answer !== '') {
        if ($faq_id !== '') {
          $found = false;
          foreach ($faqs as $idx => $item) {
            if (($item['id'] ?? '') === $faq_id) {
              $faqs[$idx]['question'] = $question;
              $faqs[$idx]['answer'] = $answer;
              $faqs[$idx]['sortOrder'] = $sort_order;
              $found = true;
              break;
            }
          }
          if (!$found) {
            $faqs[] = array(
              'id'        => 'faq_' . wp_generate_password(6, false, false),
              'question'  => $question,
              'answer'    => $answer,
              'sortOrder' => $sort_order,
            );
          }
        } else {
          $faqs[] = array(
            'id'        => 'faq_' . wp_generate_password(6, false, false),
            'question'  => $question,
            'answer'    => $answer,
            'sortOrder' => $sort_order,
          );
        }
        usort($faqs, function ($a, $b) {
          return ((int) ($a['sortOrder'] ?? 0)) - ((int) ($b['sortOrder'] ?? 0));
        });
        update_option(ZABILO_FAQS_OPTION, $faqs);
        $notice = 'سوال متداول با موفقیت ذخیره شد.';
      }
    } elseif ($action === 'delete' && isset($_POST['faq_idx'])) {
      $idx = absint($_POST['faq_idx']);
      if (isset($faqs[$idx])) {
        array_splice($faqs, $idx, 1);
        update_option(ZABILO_FAQS_OPTION, $faqs);
        $notice = 'سوال متداول حذف شد.';
      }
    }
  }

  if (isset($_GET['edit_faq'])) {
    $edit_id = sanitize_text_field((string) wp_unslash($_GET['edit_faq']));
    foreach ($faqs as $f) {
      if (($f['id'] ?? '') === $edit_id) {
        $editing = $f;
        break;
      }
    }
  }
  ?>
  <div class="wrap" style="direction:rtl;text-align:right;font-family:tahoma,sans-serif;">
    <h1 style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <span>مدیریت سوالات متداول اپلیکیشن زبیلو</span>
      <a class="button" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-app-bridge')); ?>">بازگشت به تنظیمات زبیلو</a>
    </h1>

    <?php if ($notice): ?>
      <div class="notice notice-success is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
    <?php endif; ?>

    <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;margin-top:12px;">
      <h2 style="margin-top:0;"><?php echo $editing ? 'ویرایش سوال متداول' : 'افزودن سوال متداول جدید'; ?></h2>
      <form method="post">
        <?php wp_nonce_field('zabilo_manage_faqs'); ?>
        <input type="hidden" name="zabilo_faq_action" value="save" />
        <input type="hidden" name="faq_id" value="<?php echo esc_attr($editing['id'] ?? ''); ?>" />
        <table class="form-table">
          <tr>
            <th>پرسش</th>
            <td><input type="text" class="large-text" required name="faq_question" value="<?php echo esc_attr($editing['question'] ?? ''); ?>" placeholder="مثلاً زمان ارسال سفارش چقدر است؟" /></td>
          </tr>
          <tr>
            <th>پاسخ کامل</th>
            <td><textarea class="large-text" rows="3" required name="faq_answer" placeholder="پاسخ شفاف برای نمایش به مشتری..."><?php echo esc_textarea($editing['answer'] ?? ''); ?></textarea></td>
          </tr>
          <tr>
            <th>ترتیب نمایش</th>
            <td><input type="number" dir="ltr" name="faq_sort" value="<?php echo esc_attr($editing['sortOrder'] ?? (count($faqs) + 1)); ?>" style="width:100px;" /></td>
          </tr>
        </table>
        <p>
          <button type="submit" class="button button-primary"><?php echo $editing ? 'ذخیره تغییرات سوال' : 'افزودن سوال متداول'; ?></button>
          <?php if ($editing): ?>
            <a class="button" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-faqs')); ?>">انصراف از ویرایش</a>
          <?php endif; ?>
        </p>
      </form>
    </div>

    <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;margin-top:16px;">
      <h2 style="margin-top:0;">فهرست سوالات متداول فعلی (<?php echo (int) count($faqs); ?>)</h2>
      <?php if (empty($faqs)): ?>
        <p style="color:#646970;">هنوز سوال متداولی ثبت نشده است.</p>
      <?php else: ?>
        <table class="widefat fixed striped">
          <thead>
            <tr>
              <th style="width:60px;">ترتیب</th>
              <th>پرسش</th>
              <th>پاسخ</th>
              <th style="width:180px;">مدیریت</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($faqs as $idx => $item): ?>
              <tr>
                <td><?php echo (int) ($item['sortOrder'] ?? ($idx + 1)); ?></td>
                <td><strong><?php echo esc_html($item['question'] ?? ''); ?></strong></td>
                <td><?php echo esc_html($item['answer'] ?? ''); ?></td>
                <td>
                  <div style="display:flex;gap:8px;align-items:center;">
                    <a class="button button-small" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-faqs&edit_faq=' . rawurlencode((string) ($item['id'] ?? '')))); ?>">ویرایش</a>
                    <form method="post" style="margin:0;">
                      <?php wp_nonce_field('zabilo_manage_faqs'); ?>
                      <input type="hidden" name="zabilo_faq_action" value="delete" />
                      <input type="hidden" name="faq_idx" value="<?php echo (int) $idx; ?>" />
                      <button type="submit" class="button button-small button-link-delete" onclick="return confirm('آیا از حذف این سوال مطمئن هستید؟');">حذف</button>
                    </form>
                  </div>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      <?php endif; ?>
    </div>
  </div>
  <?php
}

function zabilo_render_support_tickets_page() {
  if (!current_user_can('manage_options')) {
    return;
  }

  $tickets = zabilo_get_tickets();
  $notice = '';

  if (isset($_POST['zabilo_ticket_action'], $_POST['zabilo_ticket_idx']) && check_admin_referer('zabilo_manage_tickets')) {
    $idx = absint($_POST['zabilo_ticket_idx']);
    $action = sanitize_key((string) $_POST['zabilo_ticket_action']);
    if (isset($tickets[$idx]) && is_array($tickets[$idx])) {
      if ($action === 'delete') {
        array_splice($tickets, $idx, 1);
        update_option(ZABILO_TICKETS_OPTION, $tickets);
        $notice = 'تیکت پشتیبانی حذف شد.';
      } elseif ($action === 'reply') {
        $reply = sanitize_textarea_field(wp_unslash((string) ($_POST['admin_reply'] ?? '')));
        $new_status = sanitize_key((string) ($_POST['ticket_status'] ?? 'answered'));
        if (!in_array($new_status, array('open', 'answered', 'closed'), true)) {
          $new_status = 'answered';
        }
        $tickets[$idx]['adminReply'] = $reply;
        $tickets[$idx]['status'] = ($reply !== '' && $new_status === 'open') ? 'answered' : $new_status;
        $tickets[$idx]['updatedAt'] = gmdate('c');
        update_option(ZABILO_TICKETS_OPTION, $tickets);
        $notice = 'پاسخ و وضعیت تیکت با موفقیت ثبت شد.';
      }
    }
  }
  $status_labels = array(
    'open'     => 'در انتظار پاسخ',
    'answered' => 'پاسخ داده شده',
    'closed'   => 'بسته شده',
  );
  ?>
  <div class="wrap" style="direction:rtl;text-align:right;font-family:tahoma,sans-serif;">
    <h1 style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <span>تیکت‌های پشتیبانی مشتریان اپلیکیشن زبیلو</span>
      <a class="button" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-app-bridge')); ?>">بازگشت به تنظیمات زبیلو</a>
    </h1>

    <?php if ($notice): ?>
      <div class="notice notice-success is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
    <?php endif; ?>

    <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;margin-top:12px;">
      <?php if (empty($tickets)): ?>
        <p style="margin:0;color:#646970;">هنوز تیکت پشتیبانی از سمت مشتریان ثبت نشده است.</p>
      <?php else: ?>
        <table class="widefat fixed striped">
          <thead>
            <tr>
              <th style="width:150px;">مشتری / موبایل</th>
              <th>موضوع و متن تیکت</th>
              <th style="width:130px;">وضعیت</th>
              <th style="width:340px;">پاسخ پشتیبانی و مدیریت</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($tickets as $idx => $t): ?>
              <?php
                $st = (string) ($t['status'] ?? 'open');
                $created_raw = (string) ($t['createdAt'] ?? '');
                $ts = $created_raw ? strtotime($created_raw) : false;
                $created_fmt = $ts ? date_i18n('Y/m/d H:i', $ts) : $created_raw;
              ?>
              <tr>
                <td>
                  <strong><?php echo esc_html($t['customerName'] ?? 'کاربر زبیلو'); ?></strong><br />
                  <code dir="ltr"><?php echo esc_html($t['phone'] ?? ''); ?></code><br />
                  <small style="color:#666;" dir="ltr"><?php echo esc_html($created_fmt); ?></small>
                </td>
                <td>
                  <strong style="display:block;margin-bottom:4px;"><?php echo esc_html($t['subject'] ?? ''); ?></strong>
                  <div style="white-space:pre-line;color:#333;"><?php echo esc_html($t['message'] ?? ''); ?></div>
                </td>
                <td><strong><?php echo esc_html($status_labels[$st] ?? 'باز'); ?></strong></td>
                <td>
                  <form method="post" style="display:flex;flex-direction:column;gap:6px;">
                    <?php wp_nonce_field('zabilo_manage_tickets'); ?>
                    <input type="hidden" name="zabilo_ticket_idx" value="<?php echo (int) $idx; ?>" />
                    <textarea name="admin_reply" rows="2" placeholder="پاسخ تیم پشتیبانی زبیلو..."><?php echo esc_textarea($t['adminReply'] ?? ''); ?></textarea>
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                      <select name="ticket_status">
                        <option value="open" <?php selected($st, 'open'); ?>>در انتظار پاسخ</option>
                        <option value="answered" <?php selected($st, 'answered'); ?>>پاسخ داده شده</option>
                        <option value="closed" <?php selected($st, 'closed'); ?>>بسته شده</option>
                      </select>
                      <button type="submit" name="zabilo_ticket_action" value="reply" class="button button-primary button-small">ثبت پاسخ</button>
                      <button type="submit" name="zabilo_ticket_action" value="delete" class="button button-small button-link-delete" onclick="return confirm('آیا از حذف این تیکت مطمئن هستید؟');">حذف</button>
                    </div>
                  </form>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      <?php endif; ?>
    </div>
  </div>
  <?php
}

function zabilo_render_wallet_referrals_page() {
  if (!current_user_can('manage_options')) {
    return;
  }

  $notice = '';
  $err = '';

  if (isset($_POST['zabilo_save_ref_settings']) && check_admin_referer('zabilo_manage_wallet_settings')) {
    $existing_cfg = zabilo_get_wallet_referral_settings();
    $reward_amount = max(0, (int) ($_POST['reward_amount'] ?? 50000));
    $signup_gift_amount = max(0, (int) ($_POST['signup_gift_amount'] ?? 0));
    $download_url = esc_url_raw(wp_unslash((string) ($_POST['download_url'] ?? '')), array('http', 'https')) ?: home_url('/');
    $invite_template = sanitize_textarea_field(wp_unslash((string) ($_POST['invite_template'] ?? '')));
    update_option(ZABILO_WALLET_SETTINGS_OPTION, array_merge($existing_cfg, array(
      'reward_amount'      => $reward_amount,
      'signup_gift_amount' => $signup_gift_amount,
      'download_url'       => $download_url,
      'invite_template'    => $invite_template ?: "سلام! برای خرید آنلاین محصولات تازه، اپلیکیشن زبیلو را نصب کن:\n{link}",
    )));
    $notice = 'تنظیمات هدیه ثبت‌نام، پاداش دعوت از دوستان و لینک دانلود ذخیره شد.';
  }

  if (isset($_POST['zabilo_save_cashback_settings']) && check_admin_referer('zabilo_manage_cashback_settings')) {
    $existing_cfg = zabilo_get_wallet_referral_settings();
    $cb_enabled = !empty($_POST['cashback_enabled']);
    $cb_pct_raw = (float) wp_unslash((string) ($_POST['cashback_percent'] ?? '0'));
    if (!is_finite($cb_pct_raw)) {
      $cb_pct_raw = 0;
    }
    $cb_percent = round(max(0, min(50, $cb_pct_raw)), 2);
    $cb_min = max(0, (int) ($_POST['cashback_min_order_amount'] ?? 0));
    $cb_max = max(0, (int) ($_POST['cashback_max_per_order'] ?? 0));
    $cb_days = max(1, min(365, (int) ($_POST['cashback_expiry_days'] ?? 14)));
    update_option(ZABILO_WALLET_SETTINGS_OPTION, array_merge($existing_cfg, array(
      'cashback_enabled'          => $cb_enabled,
      'cashback_percent'          => $cb_percent,
      'cashback_min_order_amount' => $cb_min,
      'cashback_max_per_order'    => $cb_max,
      'cashback_expiry_days'      => $cb_days,
    )));
    $notice = 'تنظیمات کش‌بک سفارش‌ها با موفقیت ذخیره شد.';
  }

  if (isset($_POST['zabilo_adjust_wallet_btn']) && check_admin_referer('zabilo_manage_wallet_adjust')) {
    $target_phone = zabilo_normalize_iran_phone(wp_unslash((string) ($_POST['target_phone'] ?? '')));
    $target_user_id = absint($_POST['target_user_id'] ?? 0);
    $op = sanitize_key((string) ($_POST['wallet_op'] ?? 'credit'));
    $amount = max(0, (int) ($_POST['wallet_amount'] ?? 0));
    $reason = sanitize_text_field(wp_unslash((string) ($_POST['wallet_reason'] ?? '')));

    $user = null;
    if ($target_user_id > 0) {
      $user = get_userdata($target_user_id);
    } elseif ($target_phone !== '') {
      $user = zabilo_find_or_create_customer_by_phone($target_phone);
    }

    if (!($user instanceof WP_User)) {
      $err = 'کاربر مورد نظر یافت نشد. شماره موبایل معتبر یا کاربر را انتخاب کنید.';
    } elseif ($amount <= 0) {
      $err = 'مبلغ باید بیشتر از صفر باشد.';
    } elseif ($op === 'debit') {
      $res = zabilo_debit_user_wallet($user->ID, $amount, $reason ?: 'کسر از کیف پول توسط مدیریت');
      if (is_wp_error($res)) {
        $err = $res->get_error_message();
      } else {
        $notice = 'مبلغ ' . number_format($amount) . ' تومان از کیف پول کاربر کسر شد.';
      }
    } else {
      $credit_res = zabilo_credit_user_wallet($user->ID, $amount, $reason ?: 'پاداش هدیه مدیریت زبیلو', 'admin');
      if (is_wp_error($credit_res)) {
        $err = $credit_res->get_error_message();
      } else {
        $notice = 'مبلغ ' . number_format($amount) . ' تومان به کیف پول کاربر اضافه شد.';
      }
    }
  }

  $cfg = zabilo_get_wallet_referral_settings();
  $referrals = zabilo_get_referrals();
  $customers = get_users(array('number' => 100, 'orderby' => 'ID', 'order' => 'DESC'));
  $ref_status_labels = array(
    'invited'    => 'دعوت شده (در انتظار ثبت‌نام)',
    'registered' => 'ثبت‌نام کرده (در انتظار اولین خرید)',
    'rewarded'   => 'اولین خرید انجام شد · پاداش واریز شد',
  );
  ?>
  <div class="wrap" style="direction:rtl;text-align:right;font-family:tahoma,sans-serif;">
    <h1 style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <span>مدیریت کیف پول مشتریان و دعوت از دوستان</span>
      <a class="button" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-app-bridge')); ?>">بازگشت به تنظیمات زبیلو</a>
    </h1>

    <?php if ($notice): ?>
      <div class="notice notice-success is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
    <?php endif; ?>
    <?php if ($err): ?>
      <div class="notice notice-error is-dismissible"><p><?php echo esc_html($err); ?></p></div>
    <?php endif; ?>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:16px;margin-top:14px;">
      <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;">
        <h2 style="margin-top:0;">۱. تنظیمات هدیه ثبت‌نام و دعوت از دوستان</h2>
        <form method="post">
          <?php wp_nonce_field('zabilo_manage_wallet_settings'); ?>
          <table class="form-table">
            <tr>
              <th>مبلغ هدیه خوش‌آمدگویی ثبت‌نام جدید (تومان)</th>
              <td>
                <input type="number" dir="ltr" min="0" name="signup_gift_amount" value="<?php echo esc_attr($cfg['signup_gift_amount'] ?? 25000); ?>" />
                <p class="description">هنگام ثبت‌نام هر مشتری جدید با شماره موبایل در اپلیکیشن، این مبلغ یک‌بار به کیف پول او اضافه می‌شود (برای غیرفعال‌سازی عدد ۰ بگذارید).</p>
              </td>
            </tr>
            <tr>
              <th>مبلغ پاداش اولین خرید دوست (تومان)</th>
              <td><input type="number" dir="ltr" min="0" name="reward_amount" value="<?php echo esc_attr($cfg['reward_amount']); ?>" /></td>
            </tr>
            <tr>
              <th>لینک دانلود اپلیکیشن</th>
              <td><input type="url" dir="ltr" class="regular-text" name="download_url" value="<?php echo esc_attr($cfg['download_url']); ?>" /></td>
            </tr>
            <tr>
              <th>متن پیش‌فرض دعوتنامه</th>
              <td>
                <textarea name="invite_template" rows="3" class="large-text"><?php echo esc_textarea($cfg['invite_template']); ?></textarea>
                <p class="description">عبارت <code>{link}</code> به‌صورت خودکار با لینک دانلود اپلیکیشن جایگزین می‌شود.</p>
              </td>
            </tr>
          </table>
          <p><button type="submit" name="zabilo_save_ref_settings" class="button button-primary">ذخیره تنظیمات هدیه و دعوتنامه</button></p>
        </form>
      </div>

      <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;">
        <h2 style="margin-top:0;">۲. شارژ / پاداش کیف پول مشتری</h2>
        <form method="post">
          <?php wp_nonce_field('zabilo_manage_wallet_adjust'); ?>
          <table class="form-table">
            <tr>
              <th>انتخاب مشتری</th>
              <td>
                <select name="target_user_id" style="width:100%;max-width:300px;">
                  <option value="0">— بر اساس شماره موبایل زیر —</option>
                  <?php foreach ($customers as $cu): ?>
                    <?php $cphone = get_user_meta($cu->ID, 'billing_phone', true); ?>
                    <option value="<?php echo (int) $cu->ID; ?>">
                      <?php echo esc_html($cu->display_name . ($cphone ? ' (' . $cphone . ')' : '') . ' — موجودی: ' . number_format(zabilo_get_user_wallet_balance($cu->ID)) . ' ت'); ?>
                    </option>
                  <?php endforeach; ?>
                </select>
              </td>
            </tr>
            <tr>
              <th>یا شماره موبایل مشتری</th>
              <td><input type="text" dir="ltr" class="regular-text" name="target_phone" placeholder="09123456789" /></td>
            </tr>
            <tr>
              <th>نوع عملیات و مبلغ (تومان)</th>
              <td style="display:flex;gap:8px;flex-wrap:wrap;">
                <select name="wallet_op">
                  <option value="credit">افزایش موجودی / پاداش (+)</option>
                  <option value="debit">کسر از موجودی (-)</option>
                </select>
                <input type="number" dir="ltr" min="1000" required name="wallet_amount" placeholder="50000" style="width:140px;" />
              </td>
            </tr>
            <tr>
              <th>علت / عنوان پاداش (نمایش برای کاربر)</th>
              <td><input type="text" class="regular-text" name="wallet_reason" placeholder="مثلاً هدیه وفاداری / پاداش مناسبتی" /></td>
            </tr>
          </table>
          <p><button type="submit" name="zabilo_adjust_wallet_btn" class="button button-primary">اعمال تغییر در کیف پول مشتری</button></p>
        </form>
      </div>
    </div>

    <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;margin-top:16px;">
      <h2 style="margin-top:0;">۳. تنظیمات کش‌بک سفارش (پاداش خرید)</h2>
      <form method="post">
        <?php wp_nonce_field('zabilo_manage_cashback_settings'); ?>
        <table class="form-table">
          <tr>
            <th>وضعیت کش‌بک خودکار</th>
            <td>
              <label>
                <input type="checkbox" name="cashback_enabled" value="1" <?php checked(!empty($cfg['cashback_enabled'])); ?> />
                <strong>فعال‌سازی کش‌بک کیف پول برای سفارش‌های اپلیکیشن</strong>
              </label>
              <p class="description">کش‌بک به‌صورت سمت سرور هنگام ثبت سفارش محاسبه می‌شود و پس از تغییر وضعیت سفارش به <strong>«تکمیل‌شده / تحویل‌شده»</strong> با کلید یکتا (بدون امکان واریز تکراری) به کیف پول مشتری واریز می‌گردد.</p>
            </td>
          </tr>
          <tr>
            <th>درصد کش‌بک (٪)</th>
            <td>
              <input type="number" dir="ltr" step="0.5" min="0" max="50" name="cashback_percent" value="<?php echo esc_attr($cfg['cashback_percent'] ?? 3); ?>" style="width:120px;" />
              <p class="description">درصدی از جمع کل اقلام سفارش (بین ۰ تا ۵۰٪، مثلاً <code>3</code>).</p>
            </td>
          </tr>
          <tr>
            <th>حداقل مبلغ سفارش (تومان)</th>
            <td>
              <input type="number" dir="ltr" min="0" step="1000" name="cashback_min_order_amount" value="<?php echo esc_attr($cfg['cashback_min_order_amount'] ?? 250000); ?>" style="width:180px;" />
              <p class="description">برای سفارش‌های کمتر از این مبلغ، کش‌بک تعلق نمی‌گیرد (عدد ۰ = بدون حداقل).</p>
            </td>
          </tr>
          <tr>
            <th>سقف کش‌بک در هر سفارش (تومان)</th>
            <td>
              <input type="number" dir="ltr" min="0" step="1000" name="cashback_max_per_order" value="<?php echo esc_attr($cfg['cashback_max_per_order'] ?? 50000); ?>" style="width:180px;" />
              <p class="description">حداکثر پاداش کش‌بک برای یک سفارش (عدد ۰ = بدون سقف).</p>
            </td>
          </tr>
          <tr>
            <th>مدت اعتبار نمایشی کش‌بک (روز)</th>
            <td>
              <input type="number" dir="ltr" min="1" max="365" name="cashback_expiry_days" value="<?php echo esc_attr($cfg['cashback_expiry_days'] ?? 14); ?>" style="width:120px;" />
              <p class="description">در سبد خرید و جزئیات سفارش به مشتری نمایش داده می‌شود (مثلاً ۱۴ روز).</p>
            </td>
          </tr>
        </table>
        <p><button type="submit" name="zabilo_save_cashback_settings" class="button button-primary">ذخیره تنظیمات کش‌بک</button></p>
      </form>
    </div>

    <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;margin-top:16px;">
      <h2 style="margin-top:0;">موجودی کیف پول مشتریان</h2>
      <table class="widefat fixed striped">
        <thead>
          <tr>
            <th>نام مشتری</th>
            <th>شماره موبایل</th>
            <th>موجودی فعلی</th>
            <th>آخرین تراکنش</th>
          </tr>
        </thead>
        <tbody>
          <?php
          $wallet_rows = 0;
          foreach ($customers as $cu):
            $bal = zabilo_get_user_wallet_balance($cu->ID);
            $txs = zabilo_get_user_wallet_transactions($cu->ID);
            if ($bal <= 0 && empty($txs)) continue;
            $wallet_rows++;
            $cphone = get_user_meta($cu->ID, 'billing_phone', true);
            $last_tx = $txs[0] ?? null;
          ?>
            <tr>
              <td><strong><?php echo esc_html($cu->display_name); ?></strong></td>
              <td><code dir="ltr"><?php echo esc_html($cphone ?: '—'); ?></code></td>
              <td><strong><?php echo esc_html(number_format($bal)); ?> تومان</strong></td>
              <td>
                <?php if ($last_tx): ?>
                  <?php echo esc_html(($last_tx['type'] === 'debit' ? '- ' : '+ ') . number_format((int) $last_tx['amount']) . ' تومان — ' . ($last_tx['reason'] ?? '')); ?>
                <?php else: ?>
                  —
                <?php endif; ?>
              </td>
            </tr>
          <?php endforeach; ?>
          <?php if ($wallet_rows === 0): ?>
            <tr><td colspan="4" style="color:#646970;">هنوز کیف پول هیچ کاربری دارای موجودی یا تراکنش نیست.</td></tr>
          <?php endif; ?>
        </tbody>
      </table>
    </div>

    <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:16px;margin-top:16px;">
      <h2 style="margin-top:0;">فهرست دعوت‌های ثبت‌شده دوستان (<?php echo (int) count($referrals); ?>)</h2>
      <?php if (empty($referrals)): ?>
        <p style="margin:0;color:#646970;">هنوز دعوتی از طریق اپلیکیشن ثبت نشده است.</p>
      <?php else: ?>
        <table class="widefat fixed striped">
          <thead>
            <tr>
              <th>دعوت‌کننده</th>
              <th>شماره دوست دعوت‌شده</th>
              <th>وضعیت</th>
              <th>پاداش (تومان)</th>
              <th>تاریخ</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($referrals as $r): ?>
              <tr>
                <td><code dir="ltr"><?php echo esc_html($r['referrerPhone'] ?? ''); ?></code></td>
                <td><code dir="ltr"><?php echo esc_html($r['friendPhone'] ?? ''); ?></code></td>
                <td><strong><?php echo esc_html($ref_status_labels[$r['status'] ?? 'invited'] ?? 'دعوت شده'); ?></strong></td>
                <td><?php echo esc_html(number_format((int) ($r['rewardAmount'] ?? 0))); ?> تومان</td>
                <td dir="ltr"><?php echo esc_html($r['createdAt'] ?? ''); ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      <?php endif; ?>
    </div>
  </div>
  <?php
}

function zabilo_render_admin_page() {
  if (!current_user_can('manage_options')) {
    return;
  }

  $saved_notice = '';
  $ota_error_notice = '';
  if (isset($_POST['zabilo_clear_restock_demand']) && check_admin_referer('zabilo_clear_restock_demand')) {
    delete_option(ZABILO_RESTOCK_DEMAND_OPTION);
    $saved_notice = 'گزارش کالاهای ناموجودِ پرتقاضا با موفقیت پاک‌سازی شد.';
  }
  if (isset($_POST['zabilo_ota_rollback_version']) && check_admin_referer('zabilo_save_settings') && function_exists('zabilo_ota_handle_admin_post')) {
    $ota_res = zabilo_ota_handle_admin_post();
    if (is_wp_error($ota_res)) {
      $ota_error_notice = $ota_res->get_error_message();
    } elseif (is_string($ota_res) && $ota_res !== '') {
      $saved_notice = $ota_res;
    }
  }
  if (isset($_POST['zabilo_save_btn']) && check_admin_referer('zabilo_save_settings')) {
    $current = zabilo_get_settings();

    $clean_banners = isset($current['banners']) && is_array($current['banners']) ? array_values($current['banners']) : array();
    if (!empty($_POST['zabilo_banners_form_present'])) {
      $banners_raw = isset($_POST['banners']) && is_array($_POST['banners']) ? wp_unslash($_POST['banners']) : array();
      $clean_banners = array();
      $b_num = 0;
      foreach (array_values($banners_raw) as $b) {
        if (!is_array($b)) {
          continue;
        }
        $title = sanitize_text_field($b['title'] ?? '');
        if (!$title) {
          continue;
        }
        $link_type = sanitize_key($b['linkType'] ?? 'category');
        if (!in_array($link_type, array('category', 'product', 'url'), true)) {
          $link_type = 'category';
        }
        $b_num++;
        $raw_target_cat = trim((string) ($b['targetCategoryId'] ?? ''));
        $clean_target_cat = $raw_target_cat !== '' ? sanitize_text_field(rawurldecode($raw_target_cat)) : '';
        $clean_banners[] = array(
          'id'               => 'b' . $b_num,
          'title'            => $title,
          'highlight'        => sanitize_text_field($b['highlight'] ?? ''),
          'subtitle'         => sanitize_text_field($b['subtitle'] ?? ''),
          'ctaText'          => sanitize_text_field($b['ctaText'] ?? 'مشاهده'),
          'imageUrl'         => esc_url_raw($b['imageUrl'] ?? ''),
          'linkType'         => $link_type,
          'targetCategoryId' => $clean_target_cat,
          'targetProductId'  => absint($b['targetProductId'] ?? 0),
          'targetUrl'        => esc_url_raw($b['targetUrl'] ?? '', array('http', 'https')),
        );
      }
    }

    $slots_raw = isset($_POST['slots']) && is_array($_POST['slots']) ? $_POST['slots'] : array();
    $clean_slots = array();
    foreach ($slots_raw as $idx => $sl) {
      if (!is_array($sl)) continue;
      $day = sanitize_text_field($sl['dayLabel'] ?? '');
      $time = sanitize_text_field($sl['timeLabel'] ?? '');
      if (!$day || !$time) continue;
      $methods_str = sanitize_text_field($sl['allowedMethods'] ?? 'standard,cold_chain');
      $methods = array_values(array_filter(array_map('trim', explode(',', $methods_str))));
      $start_hour = min(23, max(0, (int) ($sl['startHour'] ?? 0)));
      $end_hour = min(24, max(1, (int) ($sl['endHour'] ?? 22)));
      if ($end_hour <= $start_hour) {
        $end_hour = min(24, $start_hour + 2);
      }
      $clean_slots[] = array(
        'id'                     => sanitize_key($sl['id'] ?? ('slot-' . ($idx + 1))),
        'dayLabel'               => $day,
        'timeLabel'              => $time,
        'startHour'              => $start_hour,
        'endHour'                => $end_hour,
        'maxOrders'              => max(0, (int) ($sl['maxOrders'] ?? 0)),
        'isExpress'              => !empty($sl['isExpress']),
        'isSameDay'              => !empty($sl['isSameDay']),
        'allowedShippingMethods' => !empty($methods) ? $methods : array('standard'),
        'extraFee'               => max(0, (int) ($sl['extraFee'] ?? 0)),
      );
    }

    $clean_bundles = isset($current['bundles']) && is_array($current['bundles']) ? $current['bundles'] : array();
    if (!empty($_POST['zabilo_bundles_form_present'])) {
      $bundles_raw = isset($_POST['bundles']) && is_array($_POST['bundles']) ? wp_unslash($_POST['bundles']) : array();
      $clean_bundles = array();
      $seen_bundle_ids = array();
      foreach (array_values($bundles_raw) as $idx => $bnd) {
        if (!is_array($bnd)) {
          continue;
        }
        $norm_bnd = zabilo_normalize_bundle_config($bnd, $idx);
        if (!$norm_bnd) {
          continue;
        }
        $base_id = $norm_bnd['id'];
        $candidate_id = $base_id;
        $suffix = 2;
        while (isset($seen_bundle_ids[$candidate_id])) {
          $candidate_id = $base_id . '-' . $suffix;
          $suffix++;
        }
        $seen_bundle_ids[$candidate_id] = true;
        $norm_bnd['id'] = $candidate_id;
        $clean_bundles[] = $norm_bnd;
      }
    }

    $new_key = preg_replace('/[\r\n\t\x00-\x1F\x7F]/', '', trim(wp_unslash((string) ($_POST['faraz_api_key'] ?? ''))));
    $new_ap_pin = preg_replace('/[\r\n\t\x00-\x1F\x7F]/', '', trim(wp_unslash((string) ($_POST['aqayepardakht_pin'] ?? ''))));
    $ap_title_raw = sanitize_text_field(wp_unslash((string) ($_POST['aqayepardakht_title'] ?? '')));
    $new_zp_merchant = preg_replace('/[\r\n\t\x00-\x1F\x7F]/', '', trim(wp_unslash((string) ($_POST['zarinpal_merchant_id'] ?? ''))));
    $zp_title_raw = sanitize_text_field(wp_unslash((string) ($_POST['zarinpal_title'] ?? '')));
    $new_bp_terminal = preg_replace('/[\r\n\t\x00-\x1F\x7F]/', '', trim(wp_unslash((string) ($_POST['behpardakht_terminal_id'] ?? ''))));
    $new_bp_username = preg_replace('/[\r\n\t\x00-\x1F\x7F]/', '', trim(wp_unslash((string) ($_POST['behpardakht_username'] ?? ''))));
    $new_bp_password = preg_replace('/[\r\n\t\x00-\x1F\x7F]/', '', trim(wp_unslash((string) ($_POST['behpardakht_password'] ?? ''))));
    $bp_title_raw = sanitize_text_field(wp_unslash((string) ($_POST['behpardakht_title'] ?? '')));
    $updated = array(
      'otp_enabled'               => !empty($_POST['otp_enabled']),
      'faraz_api_key'             => $new_key !== '' ? $new_key : $current['faraz_api_key'],
      'faraz_originator'          => sanitize_text_field(wp_unslash($_POST['faraz_originator'] ?? '')),
      'faraz_pattern_code'        => sanitize_text_field(wp_unslash($_POST['faraz_pattern_code'] ?? '')),
      'faraz_pattern_var'         => sanitize_text_field(wp_unslash($_POST['faraz_pattern_var'] ?? 'code')),
      'aqayepardakht_enabled'     => !empty($_POST['aqayepardakht_enabled']),
      'aqayepardakht_sandbox'     => !empty($_POST['aqayepardakht_sandbox']),
      'aqayepardakht_pin'         => $new_ap_pin !== '' ? $new_ap_pin : ($current['aqayepardakht_pin'] ?? ''),
      'aqayepardakht_title'       => $ap_title_raw !== '' ? $ap_title_raw : 'درگاه پرداخت آنلاین آقای پرداخت',
      'zarinpal_enabled'          => !empty($_POST['zarinpal_enabled']),
      'zarinpal_sandbox'          => !empty($_POST['zarinpal_sandbox']),
      'zarinpal_merchant_id'      => $new_zp_merchant !== '' ? $new_zp_merchant : ($current['zarinpal_merchant_id'] ?? ''),
      'zarinpal_title'            => $zp_title_raw !== '' ? $zp_title_raw : 'درگاه پرداخت آنلاین زرین‌پال',
      'behpardakht_enabled'       => !empty($_POST['behpardakht_enabled']),
      'behpardakht_terminal_id'   => $new_bp_terminal !== '' ? $new_bp_terminal : ($current['behpardakht_terminal_id'] ?? ''),
      'behpardakht_username'      => $new_bp_username !== '' ? $new_bp_username : ($current['behpardakht_username'] ?? ''),
      'behpardakht_password'      => $new_bp_password !== '' ? $new_bp_password : ($current['behpardakht_password'] ?? ''),
      'behpardakht_title'         => $bp_title_raw !== '' ? $bp_title_raw : 'درگاه پرداخت آنلاین به‌پرداخت ملت',
      'support_phone'             => sanitize_text_field($_POST['support_phone'] ?? ''),
      'express_banner_title'      => sanitize_text_field($_POST['express_banner_title'] ?? ''),
      'express_banner_subtitle'   => sanitize_text_field($_POST['express_banner_subtitle'] ?? ''),
      'free_shipping_threshold'   => max(0, (int) ($_POST['free_shipping_threshold'] ?? 500000)),
      'standard_delivery_fee'     => max(0, (int) ($_POST['standard_delivery_fee'] ?? 29000)),
      'express_delivery_fee'      => max(0, (int) ($_POST['express_delivery_fee'] ?? 15000)),
      'express_enabled'           => !empty($_POST['express_enabled']),
      'cold_chain_categories'     => sanitize_text_field($_POST['cold_chain_categories'] ?? ''),
      'scheduled_only_categories' => sanitize_text_field($_POST['scheduled_only_categories'] ?? ''),
      'same_day_cutoff_hour'      => min(23, max(0, (int) ($_POST['same_day_cutoff_hour'] ?? 20))),
      'pending_expire_minutes'    => min(120, max(5, (int) ($_POST['pending_expire_minutes'] ?? 15))),
      'abandoned_cart_enabled'       => !empty($_POST['zabilo_abandoned_cart_form_present'])
        ? !empty($_POST['abandoned_cart_enabled'])
        : !empty($current['abandoned_cart_enabled']),
      'abandoned_cart_delay_minutes' => !empty($_POST['zabilo_abandoned_cart_form_present'])
        ? min(720, max(30, (int) ($_POST['abandoned_cart_delay_minutes'] ?? 90)))
        : min(720, max(30, (int) ($current['abandoned_cart_delay_minutes'] ?? 90))),
      'auto_assign_single_courier'=> !empty($_POST['auto_assign_single_courier']),
      'app_latest_version'        => sanitize_text_field(wp_unslash($_POST['app_latest_version'] ?? '2.9.7')),
      'app_min_version'           => sanitize_text_field(wp_unslash($_POST['app_min_version'] ?? '1.0.0')),
      'app_force_update'          => !empty($_POST['app_force_update']),
      'app_update_title'          => sanitize_text_field(wp_unslash($_POST['app_update_title'] ?? '')),
      'app_release_notes'         => sanitize_textarea_field(wp_unslash($_POST['app_release_notes'] ?? '')),
      'app_myket_url'             => zabilo_sanitize_myket_store_url(wp_unslash((string) ($_POST['app_myket_url'] ?? ''))),
      'app_apk_url'               => '',
      'banners'                   => $clean_banners,
      'slots'                     => !empty($clean_slots) ? $clean_slots : $current['slots'],
      'bundles'                          => $clean_bundles,
      'auto_replace_bundle_items'        => !empty($_POST['zabilo_bundles_form_present'])
        ? !empty($_POST['auto_replace_bundle_items'])
        : !empty($current['auto_replace_bundle_items']),
      'personal_bundle_enabled'          => !empty($_POST['zabilo_bundles_form_present'])
        ? !empty($_POST['personal_bundle_enabled'])
        : !empty($current['personal_bundle_enabled']),
      'personal_bundle_discount_percent' => !empty($_POST['zabilo_bundles_form_present'])
        ? min(50, max(0, (int) ($_POST['personal_bundle_discount_percent'] ?? 0)))
        : min(50, max(0, (int) ($current['personal_bundle_discount_percent'] ?? 0))),
    );
    update_option(ZABILO_BRIDGE_OPTION, $updated);
    $saved_notice = 'تنظیمات اپلیکیشن زبیلو با موفقیت ذخیره شد و بلافاصله روی اپ موبایل اعمال می‌شود.';
    if (function_exists('zabilo_ota_handle_admin_post')) {
      $ota_res = zabilo_ota_handle_admin_post();
      if (is_wp_error($ota_res)) {
        $ota_error_notice = $ota_res->get_error_message();
      } elseif (is_string($ota_res) && $ota_res !== '') {
        $saved_notice = $ota_res;
      }
    }
  }

  zabilo_get_signing_secret();
  $s = zabilo_get_settings();
  $requests = get_option(ZABILO_REQUESTS_OPTION, array());
  $wc_product_list = function_exists('wc_get_products')
    ? wc_get_products(array('status' => 'publish', 'limit' => 80, 'orderby' => 'title', 'order' => 'ASC'))
    : array();
  $wc_category_options = array();
  if (taxonomy_exists('product_cat')) {
    $raw_cats = get_terms(array(
      'taxonomy'   => 'product_cat',
      'hide_empty' => true,
      'orderby'    => 'name',
      'order'      => 'ASC',
      'number'     => 0,
    ));
    if (is_array($raw_cats) && !is_wp_error($raw_cats)) {
      $cats_by_parent = array();
      $valid_term_ids = array();
      foreach ($raw_cats as $cat_term) {
        $valid_term_ids[(int) $cat_term->term_id] = true;
      }
      foreach ($raw_cats as $cat_term) {
        $parent_id = (int) $cat_term->parent;
        if ($parent_id > 0 && !isset($valid_term_ids[$parent_id])) {
          $parent_id = 0;
        }
        if (!isset($cats_by_parent[$parent_id])) {
          $cats_by_parent[$parent_id] = array();
        }
        $cats_by_parent[$parent_id][] = $cat_term;
      }
      $append_cat_tree = function ($parent_id, $depth) use (&$append_cat_tree, &$wc_category_options, $cats_by_parent) {
        if (empty($cats_by_parent[$parent_id])) {
          return;
        }
        foreach ($cats_by_parent[$parent_id] as $t) {
          $prefix = $depth > 0 ? str_repeat('— ', min($depth, 3)) : '';
          $wc_category_options[] = array(
            'id'    => (int) $t->term_id,
            'slug'  => (string) $t->slug,
            'name'  => (string) $t->name,
            'label' => $prefix . (string) $t->name . ' (' . (int) $t->count . ' کالا)',
          );
          $append_cat_tree((int) $t->term_id, $depth + 1);
        }
      };
      $append_cat_tree(0, 0);
    }
  }

  $zabilo_allowed_tabs = array('otp', 'banners', 'delivery', 'version', 'aqayepardakht', 'zarinpal', 'behpardakht', 'bundles');
  $zabilo_tabs_meta = array(
    'otp'           => '۱. سامانه پیامک',
    'banners'       => '۲. بنرها و عمومی',
    'delivery'      => '۳. ارسال و تحویل',
    'version'       => '۴. نسخه و آپدیت',
    'aqayepardakht' => '۵. آقای پرداخت',
    'zarinpal'      => '۶. زرین‌پال',
    'behpardakht'   => '۷. به‌پرداخت ملت',
    'bundles'       => '۸. پکیج‌های اقتصادی',
  );
  $zabilo_has_post_tab = isset($_POST['zabilo_active_tab']);
  $zabilo_active_tab = $zabilo_has_post_tab
    ? sanitize_key(wp_unslash((string) $_POST['zabilo_active_tab']))
    : (isset($_GET['tab']) ? sanitize_key(wp_unslash((string) $_GET['tab'])) : 'otp');
  if (!in_array($zabilo_active_tab, $zabilo_allowed_tabs, true)) {
    $zabilo_active_tab = 'otp';
  }
  ?>
  <div class="wrap" style="direction:rtl;text-align:right;font-family:tahoma,sans-serif;">
    <h1>تنظیمات اپلیکیشن موبایل زبیلو + فراز اس‌ام‌اس</h1>
    <div style="background:#eef8f0;border:1px solid #b7dfc0;border-radius:8px;padding:12px 16px;margin:12px 0;">
      <strong>اتصال خودکار و امن اپلیکیشن فعال است (نسخه ۲.۲.۹):</strong>
      کاربران موبایل به‌صورت خودکار با پیشخوان وردپرس و مشتریان ووکامرس همگام می‌شوند (تاریخ شمسی تحویل، سقف سفارش بازه‌ها، لغو خودکار سفارش‌های در انتظار، لوکیشن اجباری، کد تحویل ۴ رقمی، مدیریت پیک‌ها، درگاه آقای پرداخت و کیف پول).
      <br />
      آدرس وب‌سرویس پل ارتباطی: <code dir="ltr"><?php echo esc_html(rest_url('zabilo/v1/config')); ?></code>
    </div>

    <?php if ($saved_notice): ?>
      <div class="notice notice-success is-dismissible"><p><?php echo esc_html($saved_notice); ?></p></div>
    <?php endif; ?>
    <?php if ($ota_error_notice): ?>
      <div class="notice notice-error is-dismissible"><p><?php echo esc_html($ota_error_notice); ?></p></div>
    <?php endif; ?>

    <style>
      .zabilo-settings-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin: 16px 0 0 0;
        padding: 0;
        border-bottom: 1px solid #c3c4c7;
      }
      .zabilo-settings-tabs .nav-tab {
        float: none;
        margin: 0 0 -1px 0;
        padding: 9px 14px;
        font-size: 13px;
        font-weight: 600;
        border-radius: 6px 6px 0 0;
        border: 1px solid #c3c4c7;
        border-top: 3px solid transparent;
        background: #f0f0f1;
        color: #3c434a;
        cursor: pointer;
        line-height: 1.4;
      }
      .zabilo-settings-tabs .nav-tab:hover {
        background: #ffffff;
        color: #0F7B33;
      }
      .zabilo-settings-tabs .nav-tab.nav-tab-active,
      .zabilo-settings-tabs .nav-tab.nav-tab-active:hover {
        background: #ffffff;
        color: #0F7B33;
        border-bottom-color: #ffffff;
        border-top-color: #0F7B33;
      }
      .zabilo-tab-panel {
        background: #ffffff;
        padding: 16px 20px;
        border: 1px solid #c3c4c7;
        border-top: none;
        border-radius: 0 0 8px 8px;
        margin: 0 0 14px 0;
      }
      .zabilo-tab-panel > h2:first-child {
        margin-top: 4px;
      }
    </style>

    <form method="post" enctype="multipart/form-data">
      <?php wp_nonce_field('zabilo_save_settings'); ?>
      <input type="hidden" id="zabilo-active-tab-input" name="zabilo_active_tab" value="<?php echo esc_attr($zabilo_active_tab); ?>" />

      <nav class="nav-tab-wrapper zabilo-settings-tabs" role="tablist" aria-label="تب‌های تنظیمات زبیلو">
        <?php foreach ($zabilo_tabs_meta as $tab_key => $tab_label): ?>
          <?php $is_active = ($zabilo_active_tab === $tab_key); ?>
          <button
            type="button"
            role="tab"
            aria-selected="<?php echo $is_active ? 'true' : 'false'; ?>"
            aria-controls="zabilo-panel-<?php echo esc_attr($tab_key); ?>"
            class="nav-tab<?php echo $is_active ? ' nav-tab-active' : ''; ?>"
            data-zabilo-tab="<?php echo esc_attr($tab_key); ?>"
          ><?php echo esc_html($tab_label); ?></button>
        <?php endforeach; ?>
      </nav>

      <div id="zabilo-panel-otp" class="zabilo-tab-panel" role="tabpanel" data-zabilo-panel="otp" style="<?php echo $zabilo_active_tab === 'otp' ? '' : 'display:none;'; ?>">
        <h2>۱. سامانه پیامکی فراز اس‌ام‌اس / ایران‌پیامک (OTP ورود به اپلیکیشن)</h2>
        <table class="form-table">
          <tr>
            <th>فعال‌سازی کد تایید واقعی با فراز اس‌ام‌اس</th>
            <td><label><input type="checkbox" name="otp_enabled" value="1" <?php checked(!empty($s['otp_enabled'])); ?> /> ارسال کد تایید پیامکی واقعی هنگام ورود در اپ</label></td>
          </tr>
          <tr>
            <th>کلید دسترسی (Api-Key)</th>
            <td>
              <input type="password" dir="ltr" class="regular-text" name="faraz_api_key" value="" placeholder="<?php echo !empty($s['faraz_api_key']) ? '•••••••• (ذخیره شده - برای تغییر وارد کنید)' : 'Api-Key از بخش خدمات و وب‌سرویس پنل'; ?>" />
            </td>
          </tr>
          <tr>
            <th>شماره خط ارسال‌کننده (line_number)</th>
            <td>
              <input type="text" dir="ltr" class="regular-text" name="faraz_originator" value="<?php echo esc_attr($s['faraz_originator']); ?>" placeholder="3000505" />
              <p class="description">شماره خط خدماتی بدون فاصله (مثلاً <code>3000505</code> یا <code>90008361</code> یا خط اختصاصی شما).</p>
            </td>
          </tr>
          <tr>
            <th>کد پترن (Pattern Code)</th>
            <td><input type="text" dir="ltr" class="regular-text" name="faraz_pattern_code" value="<?php echo esc_attr($s['faraz_pattern_code']); ?>" /></td>
          </tr>
          <tr>
            <th>نام متغیر کد در پترن</th>
            <td>
              <input type="text" dir="ltr" class="regular-text" name="faraz_pattern_var" value="<?php echo esc_attr($s['faraz_pattern_var']); ?>" placeholder="code" />
              <p class="description">نکته برای خواندن خودکار پیامک در گوشی: در انتهای متن پترن خود یک خط جدید با فرمت <code dir="ltr">@zebilo.ir #%code%</code> اضافه کنید تا کروم و صفحه کلید موبایل کد را خودکار پر کنند.</p>
            </td>
          </tr>
        </table>
      </div>

      <div id="zabilo-panel-banners" class="zabilo-tab-panel" role="tabpanel" data-zabilo-panel="banners" style="<?php echo $zabilo_active_tab === 'banners' ? '' : 'display:none;'; ?>">
        <h2>۲. مدیریت بنرهای تمام‌عرض صفحه اصلی و تنظیمات عمومی اپلیکیشن</h2>
        <table class="form-table" style="margin-bottom:14px;">
          <tr>
            <th>عنوان بنر ارسال سریع (صفحه دسته‌بندی‌ها)</th>
            <td><input type="text" class="regular-text" name="express_banner_title" value="<?php echo esc_attr($s['express_banner_title']); ?>" /></td>
          </tr>
          <tr>
            <th>توضیح بنر ارسال سریع</th>
            <td><input type="text" class="large-text" name="express_banner_subtitle" value="<?php echo esc_attr($s['express_banner_subtitle']); ?>" /></td>
          </tr>
          <tr>
            <th>شماره تماس پشتیبانی</th>
            <td>
              <input type="text" dir="ltr" class="regular-text" name="support_phone" value="<?php echo esc_attr($s['support_phone']); ?>" placeholder="02188001234" />
              <p class="description">این شماره برای تماس مستقیم در بخش پشتیبانی و کارت سفارش‌های لغو شده اپلیکیشن نمایش داده می‌شود.</p>
            </td>
          </tr>
          <tr>
            <th>یادآوری خودکار سبد خرید رهاشده</th>
            <td>
              <input type="hidden" name="zabilo_abandoned_cart_form_present" value="1" />
              <label style="display:inline-flex;align-items:center;gap:6px;margin-left:14px;">
                <input type="checkbox" name="abandoned_cart_enabled" value="1" <?php checked(!empty($s['abandoned_cart_enabled'])); ?> />
                <span>فعال‌سازی یادآوری خودکار برای مشتریان واردشده</span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;margin-top:6px;">
                <span>زمان ارسال یادآوری (دقیقه پس از رها شدن سبد):</span>
                <input type="number" dir="ltr" name="abandoned_cart_delay_minutes" min="30" max="720" value="<?php echo (int) ($s['abandoned_cart_delay_minutes'] ?? 90); ?>" style="width:90px;" />
              </label>
              <p class="description">برای هر سبد رهاشده حداکثر یک یادآوری ارسال می‌شود (در صورتی که مشتری پس از آن سفارشی ثبت نکرده باشد). مقدار مجاز: ۳۰ تا ۷۲۰ دقیقه.</p>
            </td>
          </tr>
        </table>
        <input type="hidden" name="zabilo_banners_form_present" value="1" />
        <p id="zabilo-banners-empty" class="description" style="margin:8px 0 12px;padding:10px 12px;background:#f9fafb;border:1px dashed #d1d5db;border-radius:6px;<?php echo empty($s['banners']) ? '' : 'display:none;'; ?>">
          هیچ بنری ثبت نشده است. برای افزودن بنر جدید روی دکمه «افزودن بنر جدید» کلیک کرده و سپس تنظیمات را ذخیره کنید.
        </p>
        <div id="zabilo-banners-wrap">
          <?php foreach ($s['banners'] as $i => $b): ?>
            <?php
              $b_link_type = (string) ($b['linkType'] ?? 'category');
              $b_cat_slug = (string) ($b['targetCategoryId'] ?? '');
              $b_cat_found = ($b_cat_slug === '');
              $b_pid = (int) ($b['targetProductId'] ?? 0);
              $b_url = (string) ($b['targetUrl'] ?? '');
            ?>
            <div class="zabilo-banner-row" style="border:1px solid #e5e7eb;padding:12px;border-radius:6px;margin-bottom:10px;background:#f9fafb;">
              <p style="display:flex;justify-content:space-between;align-items:center;">
                <strong>بنر شماره <?php echo (int) ($i + 1); ?> (نمایش تمام‌عرض در صفحه اصلی)</strong>
                <button type="button" class="button zabilo-remove-banner">حذف بنر</button>
              </p>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                <input type="text" name="banners[<?php echo (int) $i; ?>][title]" value="<?php echo esc_attr($b['title']); ?>" placeholder="عنوان بنر" style="flex:1;min-width:150px;" />
                <input type="text" name="banners[<?php echo (int) $i; ?>][highlight]" value="<?php echo esc_attr($b['highlight']); ?>" placeholder="متن تخفیف (مثلاً ۳۰٪ تخفیف)" style="flex:1;min-width:130px;" />
                <input type="text" name="banners[<?php echo (int) $i; ?>][subtitle]" value="<?php echo esc_attr($b['subtitle']); ?>" placeholder="توضیح بنر" style="flex:2;min-width:180px;" />
                <input type="text" name="banners[<?php echo (int) $i; ?>][ctaText]" value="<?php echo esc_attr($b['ctaText'] ?? 'مشاهده'); ?>" placeholder="متن دکمه" style="width:120px;" />
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
                <label><strong>نوع لینک دکمه:</strong>
                  <select class="zabilo-banner-link-type" name="banners[<?php echo (int) $i; ?>][linkType]">
                    <option value="category" <?php selected($b_link_type, 'category'); ?>>لینک به دسته‌بندی</option>
                    <option value="product" <?php selected($b_link_type, 'product'); ?>>لینک به محصول</option>
                    <option value="url" <?php selected($b_link_type, 'url'); ?>>لینک دلخواه (URL)</option>
                  </select>
                </label>
                <select class="zabilo-banner-target-category" name="banners[<?php echo (int) $i; ?>][targetCategoryId]" style="min-width:220px;max-width:300px;<?php echo $b_link_type === 'category' ? '' : 'display:none;'; ?>">
                  <option value="">— انتخاب دسته‌بندی —</option>
                  <?php foreach ($wc_category_options as $cat_opt): ?>
                    <?php
                      $is_cat_selected = ($b_cat_slug !== '') && (
                        $b_cat_slug === $cat_opt['slug'] ||
                        rawurldecode($b_cat_slug) === rawurldecode($cat_opt['slug']) ||
                        $b_cat_slug === (string) $cat_opt['id']
                      );
                      if ($is_cat_selected) {
                        $b_cat_found = true;
                      }
                    ?>
                    <option value="<?php echo esc_attr($cat_opt['slug']); ?>" <?php echo $is_cat_selected ? 'selected="selected"' : ''; ?>>
                      <?php echo esc_html($cat_opt['label']); ?>
                    </option>
                  <?php endforeach; ?>
                  <?php if (!$b_cat_found): ?>
                    <option value="<?php echo esc_attr($b_cat_slug); ?>" selected="selected">
                      <?php echo esc_html(rawurldecode($b_cat_slug) . ' (مقدار فعلی)'); ?>
                    </option>
                  <?php endif; ?>
                </select>
                <select class="zabilo-banner-target-product" name="banners[<?php echo (int) $i; ?>][targetProductId]" style="min-width:220px;max-width:300px;<?php echo $b_link_type === 'product' ? '' : 'display:none;'; ?>">
                  <option value="0">— انتخاب محصول —</option>
                  <?php foreach ($wc_product_list as $prod_obj): ?>
                    <option value="<?php echo (int) $prod_obj->get_id(); ?>" <?php selected($b_pid, (int) $prod_obj->get_id()); ?>>
                      <?php echo esc_html($prod_obj->get_name() . ' (#' . $prod_obj->get_id() . ')'); ?>
                    </option>
                  <?php endforeach; ?>
                </select>
                <input type="url" dir="ltr" class="zabilo-banner-target-url" name="banners[<?php echo (int) $i; ?>][targetUrl]" value="<?php echo esc_attr($b_url); ?>" placeholder="لینک دلخواه https://..." style="flex:1;min-width:220px;<?php echo $b_link_type === 'url' ? '' : 'display:none;'; ?>" />
              </div>
              <div style="margin-top:8px;">
                <input type="url" dir="ltr" class="zabilo-img-input" name="banners[<?php echo (int) $i; ?>][imageUrl]" value="<?php echo esc_attr($b['imageUrl'] ?? ''); ?>" placeholder="لینک تصویر بنر تمام‌عرض (URL)" style="width:70%;" />
                <button type="button" class="button zabilo-pick-media">انتخاب از رسانه</button>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
        <select id="zabilo-banner-cat-options-tpl" style="display:none;" aria-hidden="true">
          <option value="">— انتخاب دسته‌بندی —</option>
          <?php foreach ($wc_category_options as $cat_opt): ?>
            <option value="<?php echo esc_attr($cat_opt['slug']); ?>"><?php echo esc_html($cat_opt['label']); ?></option>
          <?php endforeach; ?>
        </select>
        <select id="zabilo-banner-prod-options-tpl" style="display:none;" aria-hidden="true">
          <option value="0">— انتخاب محصول —</option>
          <?php foreach ($wc_product_list as $prod_obj): ?>
            <option value="<?php echo (int) $prod_obj->get_id(); ?>"><?php echo esc_html($prod_obj->get_name() . ' (#' . $prod_obj->get_id() . ')'); ?></option>
          <?php endforeach; ?>
        </select>
        <button type="button" id="zabilo-add-banner" class="button">+ افزودن بنر جدید</button>
        <p class="description" style="margin-top:8px;">تصویر بنر تمام فضای بنر را می‌پوشاند و دکمه آن بر اساس انتخاب شما به محصول، دسته‌بندی یا لینک دلخواه هدایت می‌شود.</p>
      </div>

      <div id="zabilo-panel-delivery" class="zabilo-tab-panel" role="tabpanel" data-zabilo-panel="delivery" style="<?php echo $zabilo_active_tab === 'delivery' ? '' : 'display:none;'; ?>">
        <h2>۳. مدیریت زمان تحویل کالا و قوانین ارسال</h2>
        <table class="form-table">
          <tr>
            <th>آستانه ارسال رایگان (تومان)</th>
            <td><input type="number" dir="ltr" name="free_shipping_threshold" value="<?php echo esc_attr($s['free_shipping_threshold']); ?>" /></td>
          </tr>
          <tr>
            <th>هزینه پایه ارسال عادی (تومان)</th>
            <td><input type="number" dir="ltr" name="standard_delivery_fee" value="<?php echo esc_attr($s['standard_delivery_fee']); ?>" /></td>
          </tr>
          <tr>
            <th>هزینه مازاد پیک سریع (تومان)</th>
            <td><input type="number" dir="ltr" name="express_delivery_fee" value="<?php echo esc_attr($s['express_delivery_fee']); ?>" /></td>
          </tr>
          <tr>
            <th>فعال بودن پیک سریع</th>
            <td><label><input type="checkbox" name="express_enabled" value="1" <?php checked(!empty($s['express_enabled'])); ?> /> امکان انتخاب پیک سریع در سبد خرید</label></td>
          </tr>
          <tr>
            <th>دسته‌بندی‌های نیازمند ارسال یخچالی (با کاما)</th>
            <td><input type="text" dir="ltr" class="regular-text" name="cold_chain_categories" value="<?php echo esc_attr($s['cold_chain_categories']); ?>" placeholder="dairy,protein" /></td>
          </tr>
          <tr>
            <th>دسته‌بندی‌های ارسال زمان‌بندی‌شده (با کاما)</th>
            <td><input type="text" dir="ltr" class="regular-text" name="scheduled_only_categories" value="<?php echo esc_attr($s['scheduled_only_categories']); ?>" placeholder="cleaning,canned" /></td>
          </tr>
          <tr>
            <th>ساعت قطع ارسال هم‌روز (۰ تا ۲۳)</th>
            <td><input type="number" dir="ltr" min="0" max="23" name="same_day_cutoff_hour" value="<?php echo esc_attr($s['same_day_cutoff_hour']); ?>" /></td>
          </tr>
          <tr>
            <th>لغو خودکار سفارش‌های در انتظار پرداخت (دقیقه)</th>
            <td>
              <input type="number" dir="ltr" min="5" max="120" name="pending_expire_minutes" value="<?php echo esc_attr($s['pending_expire_minutes'] ?? 15); ?>" />
              <p class="description">سفارش‌های آنلاین پرداخت‌نشده (<code>pending</code>) پس از این مدت به‌طور خودکار لغو می‌شوند تا ظرفیت بازه تحویل آزاد و مبلغ کسرشده از کیف پول بازگشت داده شود (پیش‌فرض ۱۵ دقیقه).</p>
            </td>
          </tr>
          <tr>
            <th>تخصیص خودکار به تنها پیک فعال</th>
            <td>
              <label><input type="checkbox" name="auto_assign_single_courier" value="1" <?php checked(!empty($s['auto_assign_single_courier'])); ?> /> هر سفارش پرداخت‌شده و در حال آماده‌سازی (<code>processing</code>) وقتی دقیقاً ۱ پیک فعال تعریف شده باشد، خودکار به او محول شود</label>
            </td>
          </tr>
        </table>

        <h3>بازه‌های زمانی تحویل، ساعت شروع/پایان (به وقت تهران) و سقف سفارش هر بازه</h3>
        <p class="description" style="margin-bottom:10px;">برای جلوگیری از انتخاب بازه‌های گذشته (مثلاً بازه ۱۸ تا ۲۰ در ساعت ۱۹:۳۰) و کنترل ظرفیت پیک، ساعت شروع و پایان عددی (۰ تا ۲۴) و سقف مجاز سفارش در هر روز (۰ = نامحدود) را تنظیم کنید.</p>
        <div id="zabilo-slots-wrap">
          <?php foreach ($s['slots'] as $i => $sl): ?>
            <div class="zabilo-slot-row" style="border:1px solid #e5e7eb;padding:10px;border-radius:6px;margin-bottom:8px;background:#f9fafb;">
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:6px;">
                <input type="hidden" name="slots[<?php echo (int) $i; ?>][id]" value="<?php echo esc_attr($sl['id']); ?>" />
                <label>عنوان روز: <input type="text" name="slots[<?php echo (int) $i; ?>][dayLabel]" value="<?php echo esc_attr($sl['dayLabel']); ?>" placeholder="امروز / فردا" style="width:110px;" /></label>
                <label>بازه نمایشی: <input type="text" name="slots[<?php echo (int) $i; ?>][timeLabel]" value="<?php echo esc_attr($sl['timeLabel']); ?>" placeholder="۱۸:۰۰ - ۲۰:۰۰" style="width:130px;" /></label>
                <label>شروع (ساعت): <input type="number" dir="ltr" min="0" max="23" name="slots[<?php echo (int) $i; ?>][startHour]" value="<?php echo esc_attr($sl['startHour'] ?? 0); ?>" style="width:65px;" /></label>
                <label>پایان (ساعت): <input type="number" dir="ltr" min="1" max="24" name="slots[<?php echo (int) $i; ?>][endHour]" value="<?php echo esc_attr($sl['endHour'] ?? 22); ?>" style="width:65px;" /></label>
                <label>سقف سفارش: <input type="number" dir="ltr" min="0" name="slots[<?php echo (int) $i; ?>][maxOrders]" value="<?php echo esc_attr($sl['maxOrders'] ?? 5); ?>" style="width:70px;" /></label>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
                <label>روش‌ها: <input type="text" dir="ltr" name="slots[<?php echo (int) $i; ?>][allowedMethods]" value="<?php echo esc_attr(implode(',', (array) ($sl['allowedShippingMethods'] ?? array('standard')))); ?>" placeholder="express,cold_chain,standard" style="width:200px;" /></label>
                <label>هزینه اضافه: <input type="number" dir="ltr" min="0" name="slots[<?php echo (int) $i; ?>][extraFee]" value="<?php echo esc_attr($sl['extraFee'] ?? 0); ?>" style="width:95px;" /></label>
                <label><input type="checkbox" name="slots[<?php echo (int) $i; ?>][isExpress]" value="1" <?php checked(!empty($sl['isExpress'])); ?> /> ارسال سریع</label>
                <label><input type="checkbox" name="slots[<?php echo (int) $i; ?>][isSameDay]" value="1" <?php checked(!empty($sl['isSameDay'])); ?> /> هم‌روز (امروز)</label>
                <button type="button" class="button zabilo-remove-slot" style="margin-right:auto;">حذف بازه</button>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
        <button type="button" id="zabilo-add-slot" class="button">+ افزودن بازه زمانی جدید</button>
      </div>

      <div id="zabilo-panel-version" class="zabilo-tab-panel" role="tabpanel" data-zabilo-panel="version" style="<?php echo $zabilo_active_tab === 'version' ? '' : 'display:none;'; ?>">
        <h2>۴. کنترل نسخه اپلیکیشن و بروزرسانی درون‌برنامه‌ای</h2>
        <table class="form-table">
          <tr>
            <th>آخرین نسخه منتشرشده اپلیکیشن</th>
            <td>
              <input type="text" dir="ltr" class="regular-text" name="app_latest_version" value="<?php echo esc_attr($s['app_latest_version'] ?? '2.9.7'); ?>" placeholder="2.9.7" />
              <p class="description">این عدد را دقیقاً برابر با آخرین نسخه منتشرشده در مایکت قرار دهید (مثلاً <code>2.9.7</code>) تا کاربران دارای نسخه جدید پیام آپدیت نبینند.</p>
            </td>
          </tr>
          <tr>
            <th>حداقل نسخه مجاز (اجبار خودکار)</th>
            <td>
              <input type="text" dir="ltr" class="regular-text" name="app_min_version" value="<?php echo esc_attr($s['app_min_version'] ?? '1.0.0'); ?>" placeholder="1.0.0" />
              <p class="description">کاربرانی که نسخه اپ آن‌ها پایین‌تر از این عدد باشد ملزم به بروزرسانی خواهند شد.</p>
            </td>
          </tr>
          <tr>
            <th>بروزرسانی اجباری</th>
            <td><label><input type="checkbox" name="app_force_update" value="1" <?php checked(!empty($s['app_force_update'])); ?> /> بستن دکمه «بعداً» و الزام کاربر به بروزرسانی از مایکت</label></td>
          </tr>
          <tr>
            <th>عنوان پنجره بروزرسانی</th>
            <td><input type="text" class="regular-text" name="app_update_title" value="<?php echo esc_attr($s['app_update_title'] ?? ''); ?>" placeholder="نسخه جدید اپلیکیشن زبیلو آماده است" /></td>
          </tr>
          <tr>
            <th>توضیحات تغییرات نسخه جدید</th>
            <td><textarea rows="3" class="large-text" name="app_release_notes" placeholder="موارد بهبودیافته و ویژگی‌های جدید این نسخه..."><?php echo esc_textarea($s['app_release_notes'] ?? ''); ?></textarea></td>
          </tr>
          <tr>
            <th>لینک صفحه اپلیکیشن در مایکت</th>
            <td>
              <input type="url" dir="ltr" class="large-text" name="app_myket_url" value="<?php echo esc_attr($s['app_myket_url'] ?? 'https://myket.ir/app/ir.zabilo.shop'); ?>" placeholder="https://myket.ir/app/ir.zabilo.shop" />
              <p class="description">مطابق قوانین مایکت، کاربران نسخه اندروید برای بروزرسانی صرفاً به صفحه برنامه در اپلیکیشن مایکت (<code dir="ltr">myket://details?id=ir.zabilo.shop</code>) ارجاع داده می‌شوند و هیچ فایل APK مستقیمی دانلود نمی‌شود.</p>
            </td>
          </tr>
        </table>
        <?php if (function_exists('zabilo_render_ota_admin_section')) { zabilo_render_ota_admin_section(); } ?>
      </div>

      <div id="zabilo-panel-aqayepardakht" class="zabilo-tab-panel" role="tabpanel" data-zabilo-panel="aqayepardakht" style="<?php echo $zabilo_active_tab === 'aqayepardakht' ? '' : 'display:none;'; ?>">
        <h2>۵. درگاه پرداخت آنلاین آقای پرداخت (درگاه اول اپلیکیشن)</h2>
        <table class="form-table">
          <tr>
            <th>فعال‌سازی پرداخت آنلاین آقای پرداخت</th>
            <td>
              <label><input type="checkbox" name="aqayepardakht_enabled" value="1" <?php checked(!empty($s['aqayepardakht_enabled'])); ?> /> فعال‌سازی درگاه آقای پرداخت در تسویه حساب اپلیکیشن</label>
            </td>
          </tr>
          <tr>
            <th>حالت آزمایشی (Sandbox)</th>
            <td>
              <label><input type="checkbox" name="aqayepardakht_sandbox" value="1" <?php checked(!empty($s['aqayepardakht_sandbox'])); ?> /> تست درگاه با پین <code dir="ltr">sandbox</code> (بدون نیاز به پین تجاری و بدون کسر واقعی وجه)</label>
            </td>
          </tr>
          <tr>
            <th>کد پین درگاه (PIN)</th>
            <td>
              <input type="password" dir="ltr" class="regular-text" name="aqayepardakht_pin" value="" placeholder="<?php echo !empty($s['aqayepardakht_pin']) ? '•••••••• (ذخیره شده - برای تغییر وارد کنید)' : 'مثلاً 1A2B3C4D5E6F یا پین پنل آقای پرداخت'; ?>" />
              <p class="description">پین درگاه صرفاً در سرور وردپرس نگهداری می‌شود و هرگز به اپلیکیشن یا مرورگر ارسال نمی‌شود.</p>
            </td>
          </tr>
          <tr>
            <th>عنوان نمایشی درگاه در اپلیکیشن</th>
            <td>
              <input type="text" class="regular-text" name="aqayepardakht_title" value="<?php echo esc_attr($s['aqayepardakht_title'] ?? 'درگاه پرداخت آنلاین آقای پرداخت'); ?>" placeholder="درگاه پرداخت آنلاین آقای پرداخت" />
            </td>
          </tr>
          <tr>
            <th>دامنه و آدرس بازگشت (Callback)</th>
            <td>
              <input type="text" dir="ltr" readonly onclick="this.select();" class="large-text" value="<?php echo esc_attr(add_query_arg('zabilo_ap_callback', '1', home_url('/'))); ?>" />
              <p class="description">این آدرس به‌صورت خودکار روی دامنه سایت شما (<code dir="ltr"><?php echo esc_html(wp_parse_url(home_url(), PHP_URL_HOST)); ?></code>) تنظیم شده است و هنگام درخواست تایید در پنل آقای پرداخت، همین دامنه باید ثبت باشد.</p>
            </td>
          </tr>
        </table>
      </div>

      <div id="zabilo-panel-zarinpal" class="zabilo-tab-panel" role="tabpanel" data-zabilo-panel="zarinpal" style="<?php echo $zabilo_active_tab === 'zarinpal' ? '' : 'display:none;'; ?>">
        <h2>۶. درگاه پرداخت آنلاین زرین‌پال (درگاه دوم اپلیکیشن)</h2>
        <table class="form-table">
          <tr>
            <th>فعال‌سازی پرداخت آنلاین زرین‌پال</th>
            <td>
              <label><input type="checkbox" name="zarinpal_enabled" value="1" <?php checked(!empty($s['zarinpal_enabled'])); ?> /> فعال‌سازی درگاه زرین‌پال در تسویه حساب اپلیکیشن</label>
            </td>
          </tr>
          <tr>
            <th>حالت آزمایشی (Sandbox)</th>
            <td>
              <label><input type="checkbox" name="zarinpal_sandbox" value="1" <?php checked(!empty($s['zarinpal_sandbox'])); ?> /> تست درگاه با محیط آزمایشی زرین‌پال (<code dir="ltr">sandbox.zarinpal.com</code> بدون کسر واقعی وجه)</label>
            </td>
          </tr>
          <tr>
            <th>کد پذیرنده (Merchant ID)</th>
            <td>
              <input type="password" dir="ltr" class="regular-text" name="zarinpal_merchant_id" value="" placeholder="<?php echo !empty($s['zarinpal_merchant_id']) ? '•••••••• (ذخیره شده - برای تغییر وارد کنید)' : 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'; ?>" />
              <p class="description">کد ۳۶ کاراکتری پذیرنده صرفاً در سرور وردپرس نگهداری می‌شود و هرگز به اپلیکیشن یا مرورگر ارسال نمی‌شود.</p>
            </td>
          </tr>
          <tr>
            <th>عنوان نمایشی درگاه در اپلیکیشن</th>
            <td>
              <input type="text" class="regular-text" name="zarinpal_title" value="<?php echo esc_attr($s['zarinpal_title'] ?? 'درگاه پرداخت آنلاین زرین‌پال'); ?>" placeholder="درگاه پرداخت آنلاین زرین‌پال" />
            </td>
          </tr>
          <tr>
            <th>آدرس بازگشت (Callback) زرین‌پال</th>
            <td>
              <input type="text" dir="ltr" readonly onclick="this.select();" class="large-text" value="<?php echo esc_attr(add_query_arg('zabilo_zp_callback', '1', home_url('/'))); ?>" />
              <p class="description">در پنل زرین‌پال دامنه سایت شما (<code dir="ltr"><?php echo esc_html(wp_parse_url(home_url(), PHP_URL_HOST)); ?></code>) باید تایید شده باشد.</p>
            </td>
          </tr>
        </table>
      </div>

      <div id="zabilo-panel-behpardakht" class="zabilo-tab-panel<?php echo $zabilo_active_tab === 'behpardakht' ? ' is-active' : ''; ?>" data-zabilo-panel="behpardakht" role="tabpanel">
        <h2>۷. درگاه پرداخت آنلاین به‌پرداخت ملت</h2>
        <p class="description">در صورت فعال‌سازی، به‌پرداخت ملت در کنار آقای پرداخت و زرین‌پال در صفحه تسویه حساب اپلیکیشن نمایش داده می‌شود. مبالغ به‌صورت خودکار از تومان به ریال تبدیل شده و تایید و تسویه (<code dir="ltr">bpVerifyRequest</code> + <code dir="ltr">bpSettleRequest</code>) روی سرور وردپرس انجام می‌شود.</p>
        <table class="form-table">
          <tr>
            <th>وضعیت درگاه به‌پرداخت ملت</th>
            <td>
              <label><input type="checkbox" name="behpardakht_enabled" value="1" <?php checked(!empty($s['behpardakht_enabled'])); ?> /> فعال‌سازی درگاه پرداخت آنلاین به‌پرداخت ملت</label>
            </td>
          </tr>
          <tr>
            <th>شماره ترمینال (Terminal ID)</th>
            <td>
              <input type="password" dir="ltr" class="regular-text" name="behpardakht_terminal_id" value="" placeholder="<?php echo !empty($s['behpardakht_terminal_id']) ? '•••••••• (ذخیره شده - برای تغییر وارد کنید)' : 'شماره ترمینال دریافتی از به‌پرداخت ملت'; ?>" />
              <p class="description">اطلاعات پذیرنده صرفاً در سرور وردپرس نگهداری می‌شود و هرگز به اپلیکیشن یا مرورگر ارسال نمی‌شود.</p>
            </td>
          </tr>
          <tr>
            <th>نام کاربری (User Name)</th>
            <td>
              <input type="password" dir="ltr" class="regular-text" name="behpardakht_username" value="" placeholder="<?php echo !empty($s['behpardakht_username']) ? '•••••••• (ذخیره شده - برای تغییر وارد کنید)' : 'نام کاربری وب‌سرویس به‌پرداخت ملت'; ?>" />
            </td>
          </tr>
          <tr>
            <th>کلمه عبور (User Password)</th>
            <td>
              <input type="password" dir="ltr" class="regular-text" name="behpardakht_password" value="" placeholder="<?php echo !empty($s['behpardakht_password']) ? '•••••••• (ذخیره شده - برای تغییر وارد کنید)' : 'کلمه عبور وب‌سرویس به‌پرداخت ملت'; ?>" />
            </td>
          </tr>
          <tr>
            <th>عنوان نمایشی درگاه در اپلیکیشن</th>
            <td>
              <input type="text" class="regular-text" name="behpardakht_title" value="<?php echo esc_attr($s['behpardakht_title'] ?? 'درگاه پرداخت آنلاین به‌پرداخت ملت'); ?>" placeholder="درگاه پرداخت آنلاین به‌پرداخت ملت" />
            </td>
          </tr>
          <tr>
            <th>آدرس بازگشت (Callback) به‌پرداخت ملت</th>
            <td>
              <input type="text" dir="ltr" readonly onclick="this.select();" class="large-text" value="<?php echo esc_attr(add_query_arg('zabilo_bp_callback', '1', home_url('/'))); ?>" />
              <p class="description">آدرس وب‌سایت (<code dir="ltr"><?php echo esc_html(wp_parse_url(home_url(), PHP_URL_HOST)); ?></code>) و آدرس IP سرور باید در پنل به‌پرداخت ملت ثبت و تایید شده باشند.</p>
            </td>
          </tr>
        </table>
      </div>

      <div id="zabilo-panel-bundles" class="zabilo-tab-panel" role="tabpanel" data-zabilo-panel="bundles" style="<?php echo $zabilo_active_tab === 'bundles' ? '' : 'display:none;'; ?>">
        <h2>۸. مدیریت پکیج‌های اقتصادی آماده</h2>
        <input type="hidden" name="zabilo_bundles_form_present" value="1" />
        <p class="description" style="margin-bottom:12px;">
          فقط پکیج‌های <strong>فعال</strong> این بخش در صفحه اصلی اپلیکیشن نمایش داده می‌شوند. اگر هیچ پکیج فعالی تعریف نکنید، بخش «پکیج‌های اقتصادی آماده» به‌صورت خودکار در اپلیکیشن مخفی می‌شود. تخفیف ترکیبی هنگام ثبت سفارش با <strong>قیمت واقعی محصولات در ووکامرس</strong> روی سرور محاسبه و اعمال می‌شود.
        </p>
        <div style="border:1px solid #dcdcde;padding:12px 14px;border-radius:8px;margin-bottom:14px;background:#f0f6fc;display:flex;flex-direction:column;gap:8px;">
          <strong>تنظیمات هوشمند پکیج‌ها</strong>
          <label><input type="checkbox" name="auto_replace_bundle_items" value="1" <?php checked(!array_key_exists('auto_replace_bundle_items', $s) || !empty($s['auto_replace_bundle_items'])); ?> /> <strong>جایگزین خودکار کالای ناموجود:</strong> اگر یکی از محصولات پکیج تمام شود، یک کالای موجود و پرفروش از همان دسته‌بندی جایگزین شود.</label>
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
            <label><input type="checkbox" name="personal_bundle_enabled" value="1" <?php checked(!array_key_exists('personal_bundle_enabled', $s) || !empty($s['personal_bundle_enabled'])); ?> /> <strong>نمایش پکیج شخصی هوشمند:</strong> برای هر مشتری ۲ تا ۳ کالای پرتکرار و موجودِ خریدهای قبلی‌اش به‌عنوان پکیج پیشنهادی نمایش داده شود.</label>
            <label style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap;">تخفیف پکیج شخصی:
              <input type="number" dir="ltr" min="0" max="50" name="personal_bundle_discount_percent" value="<?php echo esc_attr((int) ($s['personal_bundle_discount_percent'] ?? 0)); ?>" style="width:66px;" /> ٪
            </label>
          </div>
        </div>
        <div id="zabilo-bundles-wrap" data-ajax-nonce="<?php echo esc_attr(wp_create_nonce('zabilo_admin_bundle_search')); ?>">
          <?php $saved_bundles = isset($s['bundles']) && is_array($s['bundles']) ? $s['bundles'] : array(); ?>
          <?php if (empty($saved_bundles)): ?>
            <p id="zabilo-bundles-empty" style="padding:12px;border:1px dashed #c3c4c7;border-radius:6px;background:#f9fafb;color:#646970;">
              هنوز پکیج اقتصادی ثبت نشده است (بخش پکیج‌ها در اپلیکیشن مخفی است). برای ساخت اولین پکیج روی دکمه زیر کلیک کنید.
            </p>
          <?php endif; ?>
          <?php foreach ($saved_bundles as $bi => $bnd): ?>
            <?php
              $bnd_id = (string) ($bnd['id'] ?? ('bundle-' . ($bi + 1)));
              $bnd_items = isset($bnd['items']) && is_array($bnd['items']) ? $bnd['items'] : array();
            ?>
            <div class="zabilo-bundle-row" data-bundle-index="<?php echo (int) $bi; ?>" style="border:1px solid #dcdcde;padding:14px;border-radius:8px;margin-bottom:12px;background:#f9fafb;">
              <input type="hidden" name="bundles[<?php echo (int) $bi; ?>][id]" value="<?php echo esc_attr($bnd_id); ?>" />
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                  <strong>پکیج شماره <?php echo (int) ($bi + 1); ?></strong>
                  <label><input type="checkbox" name="bundles[<?php echo (int) $bi; ?>][enabled]" value="1" <?php checked(!empty($bnd['enabled'])); ?> /> فعال در اپلیکیشن</label>
                </div>
                <button type="button" class="button zabilo-remove-bundle">حذف پکیج</button>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                <input type="text" name="bundles[<?php echo (int) $bi; ?>][title]" value="<?php echo esc_attr($bnd['title'] ?? ''); ?>" placeholder="عنوان پکیج (مثلاً سبد صبحانه)" style="flex:2;min-width:180px;" />
                <input type="text" name="bundles[<?php echo (int) $bi; ?>][subtitle]" value="<?php echo esc_attr($bnd['subtitle'] ?? ''); ?>" placeholder="توضیح کوتاه پکیج" style="flex:2;min-width:200px;" />
                <label style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap;">درصد تخفیف:
                  <input type="number" dir="ltr" min="0" max="50" name="bundles[<?php echo (int) $bi; ?>][discountPercent]" value="<?php echo esc_attr((int) ($bnd['discountPercent'] ?? 0)); ?>" style="width:70px;" /> ٪
                </label>
              </div>
              <div class="zabilo-bundle-items" style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;">
                <?php foreach (array_values($bnd_items) as $ii => $b_item): ?>
                  <?php
                    $b_pid = absint($b_item['wpProductId'] ?? ($b_item['productId'] ?? 0));
                    $b_qty = min(20, max(1, (int) ($b_item['quantity'] ?? 1)));
                    $wc_prod = ($b_pid > 0 && function_exists('wc_get_product')) ? wc_get_product($b_pid) : null;
                    $b_name = $wc_prod ? $wc_prod->get_name() : ('محصول یافت نشد (#' . $b_pid . ')');
                    $b_price = $wc_prod ? (int) round((float) $wc_prod->get_price()) : 0;
                    $b_stock_ok = $wc_prod && $wc_prod->get_status() === 'publish' && $wc_prod->is_in_stock() && $b_price > 0;
                  ?>
                  <div class="zabilo-bundle-item-row" data-pid="<?php echo (int) $b_pid; ?>" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:7px 10px;background:#fff;border:1px solid <?php echo $b_stock_ok ? '#dcdcde' : '#f0b849'; ?>;border-radius:6px;">
                    <input type="hidden" name="bundles[<?php echo (int) $bi; ?>][items][<?php echo (int) $ii; ?>][productId]" value="<?php echo (int) $b_pid; ?>" />
                    <input type="hidden" name="bundles[<?php echo (int) $bi; ?>][items][<?php echo (int) $ii; ?>][wpProductId]" value="<?php echo (int) $b_pid; ?>" />
                    <span>
                      <strong><?php echo esc_html($b_name); ?></strong>
                      <code dir="ltr">#<?php echo (int) $b_pid; ?></code>
                      <?php if ($b_price > 0): ?>
                        — <?php echo esc_html(number_format($b_price)); ?> تومان
                      <?php endif; ?>
                      <?php if (!$b_stock_ok): ?>
                        <span style="color:#b32d2e;font-weight:600;">(ناموجود یا غیرفعال — پکیج تا زمان موجود شدن مخفی است)</span>
                      <?php endif; ?>
                    </span>
                    <span style="display:inline-flex;align-items:center;gap:6px;">
                      <label>تعداد: <input type="number" dir="ltr" min="1" max="20" name="bundles[<?php echo (int) $bi; ?>][items][<?php echo (int) $ii; ?>][quantity]" value="<?php echo (int) $b_qty; ?>" style="width:60px;" /></label>
                      <button type="button" class="button button-small zabilo-remove-bundle-item">حذف</button>
                    </span>
                  </div>
                <?php endforeach; ?>
              </div>
              <div class="zabilo-bundle-search-box" style="position:relative;max-width:460px;">
                <input type="text" class="regular-text zabilo-bundle-product-search" placeholder="جستجو و افزودن محصول (نام یا شناسه ووکامرس)..." style="width:100%;" autocomplete="off" />
                <div class="zabilo-bundle-search-results" style="display:none;position:relative;margin-top:4px;background:#fff;border:1px solid #c3c4c7;border-radius:6px;max-height:220px;overflow-y:auto;z-index:10;"></div>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
        <button type="button" id="zabilo-add-bundle" class="button">+ افزودن پکیج اقتصادی جدید</button>
        <p class="description" style="margin-top:8px;">توجه: حداکثر تخفیف قابل ثبت برای هر پکیج ۵۰٪ است. اگر حتی یکی از محصولات داخل یک پکیج ناموجود یا حذف شود، آن پکیج به‌طور خودکار در اپ نمایش داده نمی‌شود تا سفارش ناقص ثبت نشود.</p>
      </div>

      <p style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:14px 0 0 0;">
        <button type="submit" name="zabilo_save_btn" class="button button-primary button-large">ذخیره تنظیمات اپلیکیشن زبیلو</button>
        <span class="description">تغییرات همه تب‌ها به‌صورت یکجا ذخیره می‌شود.</span>
      </p>
    </form>

    <div style="background:#fff;padding:16px;border:1px solid #dcdcde;border-radius:8px;margin-top:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;flex-wrap:wrap;">
        <h2 style="margin:0;">درخواست‌های محصول مشتریان</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <a class="button button-secondary" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-product-requests')); ?>">
            درخواست‌های محصول (<?php echo is_array($requests) ? (int) count($requests) : 0; ?>)
          </a>
          <a class="button button-secondary" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-faqs')); ?>">سوالات متداول</a>
          <a class="button button-secondary" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-support-tickets')); ?>">تیکت‌های پشتیبانی</a>
          <a class="button button-secondary" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-wallet-referrals')); ?>">کیف پول و دعوت دوستان</a>
          <a class="button button-primary" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-couriers')); ?>">مدیریت پیک‌ها و مأموریت‌ها</a>
        </div>
      </div>
      <?php if (!empty($requests) && is_array($requests)): ?>
        <ul style="margin:8px 0 0 0;">
          <?php foreach (array_slice($requests, 0, 5) as $req): ?>
            <li>
              <strong><?php echo esc_html($req['query'] ?? ''); ?></strong>
              <?php if (!empty($req['phone'])): ?>
                — <code dir="ltr"><?php echo esc_html($req['phone']); ?></code>
              <?php endif; ?>
              — <?php echo esc_html(zabilo_request_status_label($req['status'] ?? 'new')); ?>
            </li>
          <?php endforeach; ?>
        </ul>
      <?php else: ?>
        <p style="margin:0;color:#646970;">هنوز درخواست محصولی ثبت نشده است. درخواست‌های ثبت‌شده از بخش جستجوی اپلیکیشن در این بخش و منوی «درخواست‌های محصول» نمایش داده می‌شوند.</p>
      <?php endif; ?>
    </div>

    <?php
      $restock_stats = get_option(ZABILO_RESTOCK_DEMAND_OPTION, array());
      if (!is_array($restock_stats)) {
        $restock_stats = array();
      }
      $abandoned_carts_list = get_option(ZABILO_ABANDONED_CARTS_OPTION, array());
      $active_abandoned_count = is_array($abandoned_carts_list) ? count($abandoned_carts_list) : 0;
    ?>
    <div style="background:#fff;padding:16px;border:1px solid #dcdcde;border-radius:8px;margin-top:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;flex-wrap:wrap;">
        <div>
          <h2 style="margin:0;">گزارش کالاهای ناموجودِ پرتقاضا</h2>
          <p class="description" style="margin:4px 0 0 0;">
            کالاهایی که کاربران با وجود ناموجودی روی «موجود شد خبرم کن» زده‌اند یا صفحه آن‌ها را بازدید کرده‌اند (سبدهای رهاشده فعال در صف یادآوری: <?php echo (int) $active_abandoned_count; ?>).
          </p>
        </div>
        <?php if (!empty($restock_stats)): ?>
          <form method="post" style="margin:0;">
            <?php wp_nonce_field('zabilo_clear_restock_demand'); ?>
            <button type="submit" name="zabilo_clear_restock_demand" value="1" class="button button-secondary" onclick="return confirm('آیا از پاک کردن گزارش کالاهای ناموجودِ پرتقاضا مطمئن هستید؟');">
              پاک کردن گزارش
            </button>
          </form>
        <?php endif; ?>
      </div>
      <?php if (!empty($restock_stats)): ?>
        <table class="widefat fixed striped" style="margin-top:8px;">
          <thead>
            <tr>
              <th>نام کالا</th>
              <th style="width:170px;">تعداد «موجود شد خبرم کن»</th>
              <th style="width:150px;">تعداد بازدید ناموجود</th>
              <th style="width:170px;">آخرین درخواست</th>
              <th style="width:130px;">اقدام</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach (array_slice($restock_stats, 0, 30, true) as $rst_item): ?>
              <?php
                $wp_pid = (int) ($rst_item['wpProductId'] ?? 0);
                $edit_link = $wp_pid > 0 ? admin_url('post.php?post=' . $wp_pid . '&action=edit') : '';
                $last_raw = (string) ($rst_item['lastAt'] ?? '');
                $last_ts = $last_raw !== '' ? strtotime($last_raw) : false;
                $last_display = $last_ts ? date_i18n('Y/m/d H:i', $last_ts) : '—';
              ?>
              <tr>
                <td><strong><?php echo esc_html((string) ($rst_item['productName'] ?? '—')); ?></strong></td>
                <td><strong><?php echo (int) ($rst_item['watchCount'] ?? 0); ?></strong></td>
                <td><?php echo (int) ($rst_item['viewCount'] ?? 0); ?></td>
                <td><span dir="ltr"><?php echo esc_html($last_display); ?></span></td>
                <td>
                  <?php if ($edit_link !== ''): ?>
                    <a class="button button-small" href="<?php echo esc_url($edit_link); ?>">ویرایش کالا</a>
                  <?php else: ?>
                    <span style="color:#646970;">—</span>
                  <?php endif; ?>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      <?php else: ?>
        <p style="margin:0;color:#646970;">هنوز تقاضایی برای کالاهای ناموجود ثبت نشده است.</p>
      <?php endif; ?>
    </div>
  </div>
  <script>
    jQuery(function($){
      var allowedTabs = <?php echo wp_json_encode($zabilo_allowed_tabs); ?>;
      var hasPostTab = <?php echo $zabilo_has_post_tab ? 'true' : 'false'; ?>;

      function activateZabiloTab(tab, updateHash) {
        if ($.inArray(tab, allowedTabs) === -1) {
          tab = 'otp';
        }
        $('.zabilo-settings-tabs [data-zabilo-tab]').each(function(){
          var isMatch = $(this).data('zabilo-tab') === tab;
          $(this).toggleClass('nav-tab-active', isMatch).attr('aria-selected', isMatch ? 'true' : 'false');
        });
        $('.zabilo-tab-panel').each(function(){
          if ($(this).data('zabilo-panel') === tab) {
            $(this).show();
          } else {
            $(this).hide();
          }
        });
        $('#zabilo-active-tab-input').val(tab);
        if (updateHash && window.history && window.history.replaceState) {
          window.history.replaceState(null, '', '#tab-' + tab);
        }
      }

      $(document).on('click', '.zabilo-settings-tabs [data-zabilo-tab]', function(){
        activateZabiloTab(String($(this).data('zabilo-tab')), true);
      });

      var hashMatch = (window.location.hash || '').match(/^#tab-([a-z0-9_-]+)$/);
      if (hasPostTab) {
        activateZabiloTab($('#zabilo-active-tab-input').val(), true);
      } else if (hashMatch && $.inArray(hashMatch[1], allowedTabs) !== -1) {
        activateZabiloTab(hashMatch[1], false);
      }

      $(document).on('click', '.zabilo-pick-media', function(e){
        e.preventDefault();
        var input = $(this).siblings('.zabilo-img-input');
        var frame = wp.media({ title: 'انتخاب تصویر بنر زبیلو', multiple: false });
        frame.on('select', function(){
          var att = frame.state().get('selection').first().toJSON();
          input.val(att.url);
        });
        frame.open();
      });

      function zabiloSyncBannersEmptyState(){
        var count = $('#zabilo-banners-wrap .zabilo-banner-row').length;
        if (count === 0) {
          $('#zabilo-banners-empty').show();
        } else {
          $('#zabilo-banners-empty').hide();
        }
      }

      function zabiloSyncBannerLinkTargets($row){
        var type = $row.find('.zabilo-banner-link-type').val() || 'category';
        $row.find('.zabilo-banner-target-category').toggle(type === 'category');
        $row.find('.zabilo-banner-target-product').toggle(type === 'product');
        $row.find('.zabilo-banner-target-url').toggle(type === 'url');
      }

      $(document).on('change', '.zabilo-banner-link-type', function(){
        zabiloSyncBannerLinkTargets($(this).closest('.zabilo-banner-row'));
      });

      $('#zabilo-banners-wrap .zabilo-banner-row').each(function(){
        zabiloSyncBannerLinkTargets($(this));
      });

      $('#zabilo-add-banner').on('click', function(){
        var maxIdx = -1;
        $('#zabilo-banners-wrap .zabilo-banner-row').each(function(){
          $(this).find('[name^="banners["]').each(function(){
            var m = /^banners\[(\d+)\]/.exec($(this).attr('name') || '');
            if (m) {
              var n = parseInt(m[1], 10);
              if (n > maxIdx) maxIdx = n;
            }
          });
        });
        var idx = maxIdx + 1;
        var displayNum = $('#zabilo-banners-wrap .zabilo-banner-row').length + 1;
        var catOpts = $('#zabilo-banner-cat-options-tpl').html() || '<option value="">— انتخاب دسته‌بندی —</option>';
        var prodOpts = $('#zabilo-banner-prod-options-tpl').html() || '<option value="0">— انتخاب محصول —</option>';
        var html = '<div class="zabilo-banner-row" style="border:1px solid #e5e7eb;padding:12px;border-radius:6px;margin-bottom:10px;background:#f9fafb;">' +
          '<p style="display:flex;justify-content:space-between;align-items:center;"><strong>بنر جدید ' + displayNum + '</strong>' +
          '<button type="button" class="button zabilo-remove-banner">حذف بنر</button></p>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">' +
          '<input type="text" name="banners[' + idx + '][title]" value="" placeholder="عنوان بنر" style="flex:1;min-width:150px;" />' +
          '<input type="text" name="banners[' + idx + '][highlight]" value="" placeholder="متن تخفیف" style="flex:1;min-width:130px;" />' +
          '<input type="text" name="banners[' + idx + '][subtitle]" value="" placeholder="توضیح بنر" style="flex:2;min-width:180px;" />' +
          '<input type="text" name="banners[' + idx + '][ctaText]" value="مشاهده" placeholder="متن دکمه" style="width:120px;" /></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">' +
          '<label><strong>نوع لینک دکمه:</strong> <select class="zabilo-banner-link-type" name="banners[' + idx + '][linkType]"><option value="category">لینک به دسته‌بندی</option><option value="product">لینک به محصول</option><option value="url">لینک دلخواه (URL)</option></select></label>' +
          '<select class="zabilo-banner-target-category" name="banners[' + idx + '][targetCategoryId]" style="min-width:220px;max-width:300px;">' + catOpts + '</select>' +
          '<select class="zabilo-banner-target-product" name="banners[' + idx + '][targetProductId]" style="min-width:220px;max-width:300px;display:none;">' + prodOpts + '</select>' +
          '<input type="url" dir="ltr" class="zabilo-banner-target-url" name="banners[' + idx + '][targetUrl]" value="" placeholder="لینک دلخواه https://..." style="flex:1;min-width:220px;display:none;" /></div>' +
          '<div style="margin-top:8px;">' +
          '<input type="url" dir="ltr" class="zabilo-img-input" name="banners[' + idx + '][imageUrl]" value="" placeholder="لینک تصویر بنر تمام‌عرض (URL)" style="width:70%;" /> ' +
          '<button type="button" class="button zabilo-pick-media">انتخاب از رسانه</button></div></div>';
        var $row = $(html);
        $('#zabilo-banners-wrap').append($row);
        zabiloSyncBannerLinkTargets($row);
        zabiloSyncBannersEmptyState();
      });

      $(document).on('click', '.zabilo-remove-banner', function(){
        $(this).closest('.zabilo-banner-row').remove();
        zabiloSyncBannersEmptyState();
      });

      $('#zabilo-add-slot').on('click', function(){
        var idx = $('#zabilo-slots-wrap .zabilo-slot-row').length;
        var slotId = 'slot-' + Date.now();
        var html = '<div class="zabilo-slot-row" style="border:1px solid #e5e7eb;padding:10px;border-radius:6px;margin-bottom:8px;background:#f9fafb;">' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:6px;">' +
          '<input type="hidden" name="slots[' + idx + '][id]" value="' + slotId + '" />' +
          '<label>عنوان روز: <input type="text" name="slots[' + idx + '][dayLabel]" value="امروز" style="width:110px;" /></label>' +
          '<label>بازه نمایشی: <input type="text" name="slots[' + idx + '][timeLabel]" value="۱۶:۰۰ - ۱۸:۰۰" style="width:130px;" /></label>' +
          '<label>شروع (ساعت): <input type="number" dir="ltr" min="0" max="23" name="slots[' + idx + '][startHour]" value="16" style="width:65px;" /></label>' +
          '<label>پایان (ساعت): <input type="number" dir="ltr" min="1" max="24" name="slots[' + idx + '][endHour]" value="18" style="width:65px;" /></label>' +
          '<label>سقف سفارش: <input type="number" dir="ltr" min="0" name="slots[' + idx + '][maxOrders]" value="5" style="width:70px;" /></label>' +
          '</div><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">' +
          '<label>روش‌ها: <input type="text" dir="ltr" name="slots[' + idx + '][allowedMethods]" value="standard,cold_chain" style="width:200px;" /></label>' +
          '<label>هزینه اضافه: <input type="number" dir="ltr" min="0" name="slots[' + idx + '][extraFee]" value="0" style="width:95px;" /></label>' +
          '<label><input type="checkbox" name="slots[' + idx + '][isExpress]" value="1" /> ارسال سریع</label>' +
          '<label><input type="checkbox" name="slots[' + idx + '][isSameDay]" value="1" checked /> هم‌روز (امروز)</label>' +
          '<button type="button" class="button zabilo-remove-slot" style="margin-right:auto;">حذف بازه</button>' +
          '</div></div>';
        $('#zabilo-slots-wrap').append(html);
      });

      $(document).on('click', '.zabilo-remove-slot', function(){
        $(this).closest('.zabilo-slot-row').remove();
      });

      function zabiloEscHtml(str) {
        return String(str == null ? '' : str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      var zabiloNextBundleIdx = (function(){
        var maxIdx = -1;
        $('#zabilo-bundles-wrap .zabilo-bundle-row').each(function(){
          var n = parseInt($(this).attr('data-bundle-index'), 10);
          if (!isNaN(n) && n > maxIdx) maxIdx = n;
        });
        return maxIdx + 1;
      })();

      $('#zabilo-add-bundle').on('click', function(){
        $('#zabilo-bundles-empty').hide();
        var idx = zabiloNextBundleIdx++;
        var bundleId = 'bundle-' + Date.now();
        var html = '<div class="zabilo-bundle-row" data-bundle-index="' + idx + '" style="border:1px solid #dcdcde;padding:14px;border-radius:8px;margin-bottom:12px;background:#f9fafb;">' +
          '<input type="hidden" name="bundles[' + idx + '][id]" value="' + zabiloEscHtml(bundleId) + '" />' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">' +
            '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
              '<strong>پکیج جدید ' + (idx + 1) + '</strong>' +
              '<label><input type="checkbox" name="bundles[' + idx + '][enabled]" value="1" checked /> فعال در اپلیکیشن</label>' +
            '</div>' +
            '<button type="button" class="button zabilo-remove-bundle">حذف پکیج</button>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
            '<input type="text" name="bundles[' + idx + '][title]" value="" placeholder="عنوان پکیج (مثلاً سبد صبحانه)" style="flex:2;min-width:180px;" />' +
            '<input type="text" name="bundles[' + idx + '][subtitle]" value="" placeholder="توضیح کوتاه پکیج" style="flex:2;min-width:200px;" />' +
            '<label style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap;">درصد تخفیف: ' +
              '<input type="number" dir="ltr" min="0" max="50" name="bundles[' + idx + '][discountPercent]" value="5" style="width:70px;" /> ٪' +
            '</label>' +
          '</div>' +
          '<div class="zabilo-bundle-items" style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;"></div>' +
          '<div class="zabilo-bundle-search-box" style="position:relative;max-width:460px;">' +
            '<input type="text" class="regular-text zabilo-bundle-product-search" placeholder="جستجو و افزودن محصول (نام یا شناسه ووکامرس)..." style="width:100%;" autocomplete="off" />' +
            '<div class="zabilo-bundle-search-results" style="display:none;position:relative;margin-top:4px;background:#fff;border:1px solid #c3c4c7;border-radius:6px;max-height:220px;overflow-y:auto;z-index:10;"></div>' +
          '</div>' +
        '</div>';
        $('#zabilo-bundles-wrap').append(html);
      });

      $(document).on('click', '.zabilo-remove-bundle', function(){
        $(this).closest('.zabilo-bundle-row').remove();
        if ($('#zabilo-bundles-wrap .zabilo-bundle-row').length === 0) {
          $('#zabilo-bundles-empty').show();
        }
      });

      $(document).on('click', '.zabilo-remove-bundle-item', function(){
        $(this).closest('.zabilo-bundle-item-row').remove();
      });

      var zabiloSearchTimers = {};
      $(document).on('input focus', '.zabilo-bundle-product-search', function(){
        var $input = $(this);
        var $row = $input.closest('.zabilo-bundle-row');
        var bIdx = String($row.attr('data-bundle-index') || '0');
        var $results = $input.siblings('.zabilo-bundle-search-results');
        var q = String($input.val() || '').trim();
        var nonce = String($('#zabilo-bundles-wrap').attr('data-ajax-nonce') || '');

        if (zabiloSearchTimers[bIdx]) {
          clearTimeout(zabiloSearchTimers[bIdx]);
        }
        zabiloSearchTimers[bIdx] = setTimeout(function(){
          $results.show().html('<div style="padding:8px 10px;color:#646970;">در حال جستجو...</div>');
          $.get(ajaxurl, {
            action: 'zabilo_search_wc_products',
            nonce: nonce,
            q: q
          }).done(function(resp){
            var list = (resp && resp.success && resp.data && Array.isArray(resp.data.products)) ? resp.data.products : [];
            if (list.length === 0) {
              $results.html('<div style="padding:8px 10px;color:#646970;">محصولی پیدا نشد.</div>');
              return;
            }
            var out = '';
            for (var i = 0; i < list.length; i++) {
              var p = list[i];
              out += '<button type="button" class="zabilo-pick-bundle-product" ' +
                'data-pid="' + parseInt(p.id, 10) + '" ' +
                'data-pname="' + zabiloEscHtml(p.name) + '" ' +
                'data-pprice="' + zabiloEscHtml(p.priceFormatted) + '" ' +
                'data-pstock="' + (p.inStock ? '1' : '0') + '" ' +
                'style="display:flex;justify-content:space-between;align-items:center;width:100%;text-align:right;padding:8px 10px;border:0;border-bottom:1px solid #f0f0f1;background:#fff;cursor:pointer;">' +
                '<span><strong>' + zabiloEscHtml(p.name) + '</strong> <code dir="ltr">#' + parseInt(p.id, 10) + '</code>' +
                (p.inStock ? '' : ' <span style="color:#b32d2e;">(ناموجود)</span>') +
                '</span>' +
                '<span style="color:#0F7B33;white-space:nowrap;margin-right:8px;">' + zabiloEscHtml(p.priceFormatted) + '</span>' +
              '</button>';
            }
            $results.html(out);
          }).fail(function(){
            $results.html('<div style="padding:8px 10px;color:#b32d2e;">خطا در دریافت لیست محصولات.</div>');
          });
        }, 250);
      });

      $(document).on('click', '.zabilo-pick-bundle-product', function(){
        var $btn = $(this);
        var $row = $btn.closest('.zabilo-bundle-row');
        var bIdx = String($row.attr('data-bundle-index') || '0');
        var pid = parseInt($btn.attr('data-pid'), 10);
        var pname = String($btn.attr('data-pname') || '');
        var pprice = String($btn.attr('data-pprice') || '');
        var inStock = $btn.attr('data-pstock') === '1';
        var $itemsWrap = $row.find('.zabilo-bundle-items');
        var $existing = $itemsWrap.find('.zabilo-bundle-item-row[data-pid="' + pid + '"]');
        if ($existing.length > 0) {
          var $qtyInput = $existing.find('input[type="number"]');
          var cur = parseInt($qtyInput.val(), 10) || 1;
          $qtyInput.val(Math.min(20, cur + 1));
        } else {
          var itemIdx = Date.now() + Math.floor(Math.random() * 100);
          var itemHtml = '<div class="zabilo-bundle-item-row" data-pid="' + pid + '" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:7px 10px;background:#fff;border:1px solid ' + (inStock ? '#dcdcde' : '#f0b849') + ';border-radius:6px;">' +
            '<input type="hidden" name="bundles[' + bIdx + '][items][' + itemIdx + '][productId]" value="' + pid + '" />' +
            '<input type="hidden" name="bundles[' + bIdx + '][items][' + itemIdx + '][wpProductId]" value="' + pid + '" />' +
            '<span><strong>' + zabiloEscHtml(pname) + '</strong> <code dir="ltr">#' + pid + '</code> — ' + zabiloEscHtml(pprice) +
            (inStock ? '' : ' <span style="color:#b32d2e;font-weight:600;">(ناموجود)</span>') + '</span>' +
            '<span style="display:inline-flex;align-items:center;gap:6px;">' +
              '<label>تعداد: <input type="number" dir="ltr" min="1" max="20" name="bundles[' + bIdx + '][items][' + itemIdx + '][quantity]" value="1" style="width:60px;" /></label>' +
              '<button type="button" class="button button-small zabilo-remove-bundle-item">حذف</button>' +
            '</span>' +
          '</div>';
          $itemsWrap.append(itemHtml);
        }
        $btn.closest('.zabilo-bundle-search-results').hide().empty();
        $row.find('.zabilo-bundle-product-search').val('');
      });

      $(document).on('click', function(e){
        if (!$(e.target).closest('.zabilo-bundle-search-box').length) {
          $('.zabilo-bundle-search-results').hide();
        }
      });
    });
  </script>
  <?php
}

function zabilo_render_ai_assistant_page() {
  if (!current_user_can('manage_options')) {
    return;
  }

  $notice = '';
  $err = '';
  $test_result = null;

  if (isset($_POST['zabilo_save_ai_settings']) && check_admin_referer('zabilo_manage_ai_settings')) {
    $current = zabilo_get_ai_settings();
    $enabled = !empty($_POST['ai_enabled']);
    $base_url = zabilo_normalize_ai_base_url(wp_unslash((string) ($_POST['ai_base_url'] ?? 'https://api.gapgpt.app/v1')));
    $new_key = trim((string) wp_unslash($_POST['ai_api_key'] ?? ''));
    $clear_key = !empty($_POST['ai_clear_api_key']);
    $api_key = $clear_key ? '' : ($new_key !== '' ? $new_key : (string) $current['api_key']);
    $model = sanitize_text_field(wp_unslash((string) ($_POST['ai_model'] ?? 'gpt-4o-mini'))) ?: 'gpt-4o-mini';
    $daily_limit = max(1, min(200, (int) ($_POST['ai_daily_limit'] ?? 15)));
    $max_catalog = max(40, min(120, (int) ($_POST['ai_max_catalog_items'] ?? 70)));

    update_option(ZABILO_AI_SETTINGS_OPTION, array(
      'enabled'           => $enabled,
      'base_url'          => $base_url,
      'api_key'           => $api_key,
      'model'             => $model,
      'daily_limit'       => $daily_limit,
      'max_catalog_items' => $max_catalog,
    ));
    $notice = 'تنظیمات دستیار خرید هوشمند با موفقیت ذخیره شد.';
  }

  if (isset($_POST['zabilo_test_ai_btn']) && check_admin_referer('zabilo_test_ai_connection')) {
    if (function_exists('zabilo_test_ai_connection')) {
      $test_result = zabilo_test_ai_connection(zabilo_get_ai_settings());
      if (!empty($test_result['ok'])) {
        $notice = (string) $test_result['message'];
      } else {
        $err = (string) ($test_result['message'] ?? 'تست اتصال ناموفق بود.');
      }
    }
  }

  $cfg = zabilo_get_ai_settings();
  $has_key = !empty($cfg['api_key']);
  $masked_key = $has_key ? (str_repeat('•', 12) . substr((string) $cfg['api_key'], -4)) : 'تنظیم نشده';
  ?>
  <div class="wrap" style="direction:rtl;text-align:right;font-family:tahoma,sans-serif;">
    <h1 style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <span>دستیار خرید هوشمند زبیلو (Zebilo AI / GapGPT)</span>
      <a class="button" href="<?php echo esc_url(admin_url('admin.php?page=zabilo-app-bridge')); ?>">بازگشت به تنظیمات زبیلو</a>
    </h1>

    <?php if ($notice): ?>
      <div class="notice notice-success is-dismissible"><p><?php echo esc_html($notice); ?></p></div>
    <?php endif; ?>
    <?php if ($err): ?>
      <div class="notice notice-error is-dismissible"><p><?php echo esc_html($err); ?></p></div>
    <?php endif; ?>

    <div style="background:#fff;border:1px solid #dcdcde;border-radius:8px;padding:18px;max-width:780px;margin-top:14px;">
      <p style="margin-top:0;color:#475569;line-height:1.8;">
        این ماژول کلید API گپ‌جی‌پی‌تی (یا هر سرویس سازگار با OpenAI) را <strong>فقط روی سرور وردپرس</strong> نگه می‌دارد.
        وقتی مشتری درخواست خریدش را می‌نویسد، سرور فقط کالاهای <strong>موجود</strong> فروشگاه را ارسال می‌کند و پس از دریافت پیشنهاد مدل، قیمت واقعی، موجودی و جایگزین ارزان‌تر را دوباره از ووکامرس راستی‌آزمایی می‌کند.
      </p>

      <form method="post">
        <?php wp_nonce_field('zabilo_manage_ai_settings'); ?>
        <table class="form-table">
          <tr>
            <th>وضعیت دستیار هوشمند</th>
            <td>
              <label>
                <input type="checkbox" name="ai_enabled" value="1" <?php checked(!empty($cfg['enabled'])); ?> />
                <strong>فعال‌سازی دستیار خرید هوشمند در اپلیکیشن</strong>
              </label>
            </td>
          </tr>
          <tr>
            <th>آدرس Base URL سرویس</th>
            <td>
              <input type="url" dir="ltr" class="regular-text" style="width:100%;max-width:420px;" name="ai_base_url" value="<?php echo esc_attr($cfg['base_url']); ?>" placeholder="https://api.gapgpt.app/v1" />
              <p class="description">مثلاً <code>https://api.gapgpt.app/v1</code> یا آدرس سازگار با OpenAI گوگل استودیو (<code>https://generativelanguage.googleapis.com/v1beta/openai</code>).</p>
            </td>
          </tr>
          <tr>
            <th>کلید API (محرمانه)</th>
            <td>
              <input type="password" dir="ltr" class="regular-text" style="width:100%;max-width:420px;" name="ai_api_key" value="" placeholder="<?php echo esc_attr($has_key ? 'برای حفظ کلید فعلی خالی بگذارید' : 'کلید API گپ‌جی‌پی‌تی را وارد کنید'); ?>" autocomplete="new-password" />
              <p class="description">وضعیت فعلی: <code><?php echo esc_html($masked_key); ?></code></p>
              <?php if ($has_key): ?>
                <label style="display:inline-block;margin-top:4px;color:#b32d2e;">
                  <input type="checkbox" name="ai_clear_api_key" value="1" /> حذف کلید ذخیره‌شده
                </label>
              <?php endif; ?>
            </td>
          </tr>
          <tr>
            <th>نام مدل (Model ID)</th>
            <td>
              <input type="text" dir="ltr" class="regular-text" name="ai_model" value="<?php echo esc_attr($cfg['model']); ?>" placeholder="gpt-4o-mini" />
              <p class="description">پیشنهاد اقتصادی و سریع: <code>gpt-4o-mini</code> (یا نام دقیق یکی از مدل‌های فعال در پنل گپ‌جی‌پی‌تی شما).</p>
            </td>
          </tr>
          <tr>
            <th>سقف پیام روزانه هر کاربر</th>
            <td>
              <input type="number" dir="ltr" min="1" max="200" name="ai_daily_limit" value="<?php echo esc_attr($cfg['daily_limit']); ?>" style="width:100px;" />
              <p class="description">برای کنترل هزینه توکن در روز (مثلاً ۱۵ پیام در روز برای هر کاربر).</p>
            </td>
          </tr>
          <tr>
            <th>حداکثر کالای ارسالی به مدل</th>
            <td>
              <input type="number" dir="ltr" min="40" max="120" name="ai_max_catalog_items" value="<?php echo esc_attr($cfg['max_catalog_items']); ?>" style="width:100px;" />
              <p class="description">تعداد کالاهای موجود که در هر درخواست برای هوش مصنوعی ارسال می‌شوند (پیشنهاد اقتصادی: ۷۰).</p>
            </td>
          </tr>
        </table>
        <p style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <button type="submit" name="zabilo_save_ai_settings" class="button button-primary">ذخیره تنظیمات دستیار هوشمند</button>
        </p>
      </form>

      <hr style="margin:20px 0;" />
      <form method="post" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <?php wp_nonce_field('zabilo_test_ai_connection'); ?>
        <button type="submit" name="zabilo_test_ai_btn" class="button" <?php echo $has_key ? '' : 'disabled="disabled"'; ?>>تست اتصال به API هوش مصنوعی</button>
        <span style="color:#646970;font-size:12px;">یک درخواست تست کوچک از همین هاست به آدرس Base URL ارسال می‌کند و زمان پاسخ را نشان می‌دهد.</span>
      </form>
    </div>
  </div>
  <?php
}
