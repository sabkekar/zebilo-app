<?php
/**
 * Plugin Name: Zabilo App & FarazSMS Bridge
 * Plugin URI: https://zabilo.ir
 * Description: مدیریت بنرها، زمان تحویل هوشمند، اتصال ووکامرس و ارسال پیامک تایید (فراز اس‌ام‌اس) برای اپلیکیشن موبایل زبیلو.
 * Version: 1.0.0
 * Author: Zabilo
 * Text Domain: zabilo-wp-bridge
 */

if (!defined('ABSPATH')) {
  exit;
}

define('ZABILO_BRIDGE_OPTION', 'zabilo_bridge_settings_v1');
define('ZABILO_REQUESTS_OPTION', 'zabilo_product_requests_v1');

function zabilo_default_settings() {
  return array(
    'otp_enabled'              => false,
    'faraz_api_key'            => '',
    'faraz_originator'         => '+983000505',
    'faraz_pattern_code'       => '',
    'faraz_pattern_var'        => 'code',
    'support_phone'            => '02100000000',
    'express_banner_title'     => 'ارسال سریع و مطمئن',
    'express_banner_subtitle'  => 'سفارش خود را در سریع‌ترین زمان و با بسته‌بندی بهداشتی درب منزل دریافت کنید.',
    'free_shipping_threshold'  => 500000,
    'standard_delivery_fee'    => 29000,
    'express_delivery_fee'     => 15000,
    'express_enabled'          => true,
    'cold_chain_categories'    => 'dairy,protein',
    'scheduled_only_categories'=> 'cleaning',
    'same_day_cutoff_hour'     => 20,
    'banners' => array(
      array(
        'id'               => 'b1',
        'title'            => 'تخفیف ویژه امروز',
        'highlight'        => 'تا ۳۰٪ تخفیف',
        'subtitle'         => 'میوه و صیفی‌جات تازه مزرعه با ارسال فوری',
        'ctaText'          => 'مشاهده',
        'imageUrl'         => '',
        'targetCategoryId' => 'fruits',
      ),
    ),
    'slots' => array(
      array(
        'id'                     => 'express-2h',
        'dayLabel'               => 'ارسال سریع',
        'timeLabel'              => 'تا ۲ ساعت',
        'isExpress'              => true,
        'isSameDay'              => true,
        'allowedShippingMethods' => array('express', 'cold_chain'),
        'extraFee'               => 0,
      ),
      array(
        'id'                     => 'today-eve',
        'dayLabel'               => 'امروز',
        'timeLabel'              => '۱۸:۰۰ - ۲۰:۰۰',
        'isExpress'              => false,
        'isSameDay'              => true,
        'allowedShippingMethods' => array('standard', 'cold_chain'),
        'extraFee'               => 0,
      ),
      array(
        'id'                     => 'today-late',
        'dayLabel'               => 'امروز',
        'timeLabel'              => '۲۰:۰۰ - ۲۲:۰۰',
        'isExpress'              => false,
        'isSameDay'              => true,
        'allowedShippingMethods' => array('standard', 'cold_chain'),
        'extraFee'               => 0,
      ),
      array(
        'id'                     => 'tomorrow-am',
        'dayLabel'               => 'فردا',
        'timeLabel'              => '۱۰:۰۰ - ۱۲:۰۰',
        'isExpress'              => false,
        'isSameDay'              => false,
        'allowedShippingMethods' => array('standard', 'cold_chain'),
        'extraFee'               => 0,
      ),
    ),
  );
}

function zabilo_get_settings() {
  $saved = get_option(ZABILO_BRIDGE_OPTION, array());
  if (!is_array($saved)) {
    $saved = array();
  }
  return wp_parse_args($saved, zabilo_default_settings());
}

function zabilo_normalize_iran_phone($raw) {
  $persian = array('۰','۱','۲','۳','۴','۵','۶','۷','۸','۹','٠','١','٢','٣','٤','٥','٦','٧','٨','٩');
  $english = array('0','1','2','3','4','5','6','7','8','9','0','1','2','3','4','5','6','7','8','9');
  $digits = preg_replace('/\D+/', '', str_replace($persian, $english, (string) $raw));
  if (strpos($digits, '98') === 0 && strlen($digits) === 12) {
    return '0' . substr($digits, 2);
  }
  if (strpos($digits, '9') === 0 && strlen($digits) === 10) {
    return '0' . $digits;
  }
  return $digits;
}

// 1. CORS headers for mobile app & Capacitor WebView
add_action('rest_api_init', function () {
  remove_filter('rest_pre_serve_request', 'rest_send_cors_headers');
  add_filter('rest_pre_serve_request', function ($value) {
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Authorization, Content-Type, X-WP-Nonce');
    header('Access-Control-Allow-Credentials: true');
    return $value;
  });
}, 15);

// 2. Register Custom REST API Endpoints for Zabilo Mobile App
add_action('rest_api_init', function () {
  // Public app configuration (Banners, Delivery Rules, OTP Enabled Flag - NO secrets!)
  register_rest_route('zabilo/v1', '/config', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function () {
      $s = zabilo_get_settings();
      $cold = array_values(array_filter(array_map('trim', explode(',', (string) $s['cold_chain_categories']))));
      $sched = array_values(array_filter(array_map('trim', explode(',', (string) $s['scheduled_only_categories']))));

      return rest_ensure_response(array(
        'pluginDetected'        => true,
        'otpEnabled'            => !empty($s['otp_enabled']) && !empty($s['faraz_api_key']) && !empty($s['faraz_pattern_code']),
        'supportPhone'          => (string) $s['support_phone'],
        'expressBannerTitle'    => (string) $s['express_banner_title'],
        'expressBannerSubtitle' => (string) $s['express_banner_subtitle'],
        'banners'               => is_array($s['banners']) ? array_values($s['banners']) : array(),
        'delivery'              => array(
          'freeShippingThreshold'   => (int) $s['free_shipping_threshold'],
          'standardDeliveryFee'     => (int) $s['standard_delivery_fee'],
          'expressDeliveryFee'      => (int) $s['express_delivery_fee'],
          'expressEnabled'          => !empty($s['express_enabled']),
          'coldChainCategories'     => $cold,
          'scheduledOnlyCategories' => $sched,
          'sameDayCutoffHour'       => (int) $s['same_day_cutoff_hour'],
          'slots'                   => is_array($s['slots']) ? array_values($s['slots']) : array(),
        ),
        'updatedAt'             => gmdate('c'),
      ));
    },
  ));

  // Send OTP via FarazSMS (IPPanel Pattern API)
  register_rest_route('zabilo/v1', '/otp/send', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $s = zabilo_get_settings();
      $phone = zabilo_normalize_iran_phone($req->get_param('phone'));
      if (!preg_match('/^09\d{9}$/', $phone)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'شماره موبایل معتبر نیست.'), 400);
      }

      if (empty($s['otp_enabled']) || empty($s['faraz_api_key']) || empty($s['faraz_pattern_code'])) {
        return new WP_REST_Response(array(
          'ok'      => false,
          'demo'    => true,
          'message' => 'ارسال پیامک فراز اس‌ام‌اس در افزونه وردپرس فعال نشده است.',
        ), 400);
      }

      $rate_key = 'zabilo_otp_rl_' . md5($phone);
      if (get_transient($rate_key)) {
        return new WP_REST_Response(array(
          'ok'      => false,
          'message' => 'لطفاً یک دقیقه تا ارسال مجدد کد صبر کنید.',
        ), 429);
      }

      $otp = (string) wp_rand(100000, 999999);
      $var_name = !empty($s['faraz_pattern_var']) ? sanitize_text_field($s['faraz_pattern_var']) : 'code';
      $recipient = '+98' . substr($phone, 1);

      $response = wp_remote_post('https://api2.ippanel.com/api/v1/sms/pattern/normal/send', array(
        'timeout' => 15,
        'headers' => array(
          'Content-Type' => 'application/json',
          'apikey'       => trim((string) $s['faraz_api_key']),
        ),
        'body' => wp_json_encode(array(
          'code'      => trim((string) $s['faraz_pattern_code']),
          'sender'    => trim((string) $s['faraz_originator']),
          'recipient' => $recipient,
          'variable'  => array(
            $var_name => $otp,
          ),
        )),
      ));

      if (is_wp_error($response)) {
        return new WP_REST_Response(array(
          'ok'      => false,
          'message' => 'خطا در اتصال به فراز اس‌ام‌اس: ' . $response->get_error_message(),
        ), 502);
      }

      $code = wp_remote_retrieve_response_code($response);
      if ($code < 200 || $code >= 300) {
        return new WP_REST_Response(array(
          'ok'      => false,
          'message' => 'پاسخ نامعتبر از فراز اس‌ام‌اس (کد ' . $code . '). تنظیمات پترن و خط را بررسی کنید.',
        ), 502);
      }

      set_transient('zabilo_otp_' . md5($phone), wp_hash($otp), 180);
      set_transient($rate_key, 1, 60);

      return rest_ensure_response(array(
        'ok'      => true,
        'message' => 'کد تایید ۶ رقمی از طریق سامانه پیامکی ارسال شد.',
      ));
    },
  ));

  // Verify OTP code
  register_rest_route('zabilo/v1', '/otp/verify', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $phone = zabilo_normalize_iran_phone($req->get_param('phone'));
      $otp = preg_replace('/\D+/', '', (string) $req->get_param('code'));
      if (!preg_match('/^09\d{9}$/', $phone) || strlen($otp) !== 6) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'شماره یا کد تایید معتبر نیست.'), 400);
      }

      $stored_hash = get_transient('zabilo_otp_' . md5($phone));
      if (!$stored_hash || !hash_equals((string) $stored_hash, wp_hash($otp))) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'کد تایید اشتباه یا منقضی شده است.'), 401);
      }

      delete_transient('zabilo_otp_' . md5($phone));

      $customer_name = '';
      $users = get_users(array(
        'meta_key'   => 'billing_phone',
        'meta_value' => $phone,
        'number'     => 1,
      ));
      if (!empty($users[0])) {
        $u = $users[0];
        $customer_name = trim($u->first_name . ' ' . $u->last_name);
        if (!$customer_name) {
          $customer_name = $u->display_name;
        }
      }

      return rest_ensure_response(array(
        'ok'       => true,
        'customer' => array(
          'name'  => $customer_name,
          'phone' => $phone,
        ),
      ));
    },
  ));

  // Save Product Request from mobile app
  register_rest_route('zabilo/v1', '/product-request', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $query = sanitize_text_field((string) $req->get_param('query'));
      $phone = zabilo_normalize_iran_phone($req->get_param('phone'));
      if (!$query) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'نام محصول الزامی است.'), 400);
      }
      $list = get_option(ZABILO_REQUESTS_OPTION, array());
      if (!is_array($list)) {
        $list = array();
      }
      array_unshift($list, array(
        'query'     => $query,
        'phone'     => $phone,
        'createdAt' => gmdate('c'),
      ));
      update_option(ZABILO_REQUESTS_OPTION, array_slice($list, 0, 50));
      return rest_ensure_response(array(
        'ok'      => true,
        'message' => 'درخواست «' . $query . '» در پیشخوان وردپرس ثبت شد.',
      ));
    },
  ));
});

// 3. Show Zabilo Delivery Slot & Shipping Method inside WooCommerce Admin Orders
add_action('woocommerce_admin_order_data_after_shipping_address', function ($order) {
  $window = $order->get_meta('_zabilo_delivery_window');
  $method = $order->get_meta('_zabilo_shipping_method');
  if ($window || $method) {
    echo '<div style="margin-top:10px;padding:8px 10px;background:#eef8f0;border:1px solid #cce7d2;border-radius:6px;">';
    if ($method) {
      echo '<p style="margin:0 0 4px;"><strong>روش ارسال زبیلو:</strong> ' . esc_html($method) . '</p>';
    }
    if ($window) {
      echo '<p style="margin:0;"><strong>بازه زمانی تحویل:</strong> ' . esc_html($window) . '</p>';
    }
    echo '</div>';
  }
});

// 4. WordPress Admin Menu Page for Zabilo App Management
add_action('admin_menu', function () {
  add_menu_page(
    'تنظیمات اپلیکیشن زبیلو',
    'اپلیکیشن زبیلو',
    'manage_options',
    'zabilo-app-bridge',
    'zabilo_render_admin_page',
    'dashicons-smartphone',
    56
  );
});

add_action('admin_enqueue_scripts', function ($hook) {
  if ($hook === 'toplevel_page_zabilo-app-bridge') {
    wp_enqueue_media();
  }
});

function zabilo_render_admin_page() {
  if (!current_user_can('manage_options')) {
    return;
  }

  $saved_notice = '';
  if (isset($_POST['zabilo_save_btn']) && check_admin_referer('zabilo_save_settings')) {
    $current = zabilo_get_settings();

    $banners_raw = isset($_POST['banners']) && is_array($_POST['banners']) ? $_POST['banners'] : array();
    $clean_banners = array();
    foreach ($banners_raw as $idx => $b) {
      $title = sanitize_text_field($b['title'] ?? '');
      if (!$title) continue;
      $clean_banners[] = array(
        'id'               => 'b' . ($idx + 1),
        'title'            => $title,
        'highlight'        => sanitize_text_field($b['highlight'] ?? ''),
        'subtitle'         => sanitize_text_field($b['subtitle'] ?? ''),
        'ctaText'          => sanitize_text_field($b['ctaText'] ?? 'مشاهده'),
        'imageUrl'         => esc_url_raw($b['imageUrl'] ?? ''),
        'targetCategoryId' => sanitize_text_field($b['targetCategoryId'] ?? ''),
      );
    }

    $slots_raw = isset($_POST['slots']) && is_array($_POST['slots']) ? $_POST['slots'] : array();
    $clean_slots = array();
    foreach ($slots_raw as $idx => $sl) {
      $day = sanitize_text_field($sl['dayLabel'] ?? '');
      $time = sanitize_text_field($sl['timeLabel'] ?? '');
      if (!$day || !$time) continue;
      $methods_str = sanitize_text_field($sl['allowedMethods'] ?? 'standard,cold_chain');
      $methods = array_values(array_filter(array_map('trim', explode(',', $methods_str))));
      $clean_slots[] = array(
        'id'                     => sanitize_key($sl['id'] ?? ('slot-' . ($idx + 1))),
        'dayLabel'               => $day,
        'timeLabel'              => $time,
        'isExpress'              => !empty($sl['isExpress']),
        'isSameDay'              => !empty($sl['isSameDay']),
        'allowedShippingMethods' => !empty($methods) ? $methods : array('standard'),
        'extraFee'               => max(0, (int) ($sl['extraFee'] ?? 0)),
      );
    }

    $new_key = trim((string) ($_POST['faraz_api_key'] ?? ''));
    $updated = array(
      'otp_enabled'               => !empty($_POST['otp_enabled']),
      'faraz_api_key'             => $new_key !== '' ? sanitize_text_field($new_key) : $current['faraz_api_key'],
      'faraz_originator'          => sanitize_text_field($_POST['faraz_originator'] ?? ''),
      'faraz_pattern_code'        => sanitize_text_field($_POST['faraz_pattern_code'] ?? ''),
      'faraz_pattern_var'         => sanitize_text_field($_POST['faraz_pattern_var'] ?? 'code'),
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
      'banners'                   => !empty($clean_banners) ? $clean_banners : $current['banners'],
      'slots'                     => !empty($clean_slots) ? $clean_slots : $current['slots'],
    );
    update_option(ZABILO_BRIDGE_OPTION, $updated);
    $saved_notice = 'تنظیمات اپلیکیشن زبیلو با موفقیت ذخیره شد و بلافاصله روی اپ موبایل اعمال می‌شود.';
  }

  $s = zabilo_get_settings();
  $requests = get_option(ZABILO_REQUESTS_OPTION, array());
  ?>
  <div class="wrap" style="direction:rtl;text-align:right;font-family:tahoma,sans-serif;">
    <h1>تنظیمات اپلیکیشن موبایل زبیلو + فراز اس‌ام‌اس</h1>
    <p>آدرس وب‌سرویس تنظیمات اپ: <code dir="ltr"><?php echo esc_html(rest_url('zabilo/v1/config')); ?></code></p>

    <?php if ($saved_notice): ?>
      <div class="notice notice-success is-dismissible"><p><?php echo esc_html($saved_notice); ?></p></div>
    <?php endif; ?>

    <form method="post">
      <?php wp_nonce_field('zabilo_save_settings'); ?>

      <div style="background:#fff;padding:16px;border:1px solid #dcdcde;border-radius:8px;margin:16px 0;">
        <h2>۱. سامانه پیامکی فراز اس‌ام‌اس (OTP ورود به اپلیکیشن)</h2>
        <table class="form-table">
          <tr>
            <th>فعال‌سازی کد تایید واقعی با فراز اس‌ام‌اس</th>
            <td><label><input type="checkbox" name="otp_enabled" value="1" <?php checked(!empty($s['otp_enabled'])); ?> /> ارسال کد تایید پیامکی واقعی هنگام ورود در اپ</label></td>
          </tr>
          <tr>
            <th>کلید دسترسی (API Key)</th>
            <td>
              <input type="password" dir="ltr" class="regular-text" name="faraz_api_key" value="" placeholder="<?php echo !empty($s['faraz_api_key']) ? '•••••••• (ذخیره شده - برای تغییر وارد کنید)' : 'API Key فراز اس‌ام‌اس'; ?>" />
            </td>
          </tr>
          <tr>
            <th>شماره خط ارسال‌کننده (Originator)</th>
            <td><input type="text" dir="ltr" class="regular-text" name="faraz_originator" value="<?php echo esc_attr($s['faraz_originator']); ?>" placeholder="+983000505" /></td>
          </tr>
          <tr>
            <th>کد پترن (Pattern Code)</th>
            <td><input type="text" dir="ltr" class="regular-text" name="faraz_pattern_code" value="<?php echo esc_attr($s['faraz_pattern_code']); ?>" /></td>
          </tr>
          <tr>
            <th>نام متغیر کد در پترن</th>
            <td><input type="text" dir="ltr" class="regular-text" name="faraz_pattern_var" value="<?php echo esc_attr($s['faraz_pattern_var']); ?>" placeholder="code" /></td>
          </tr>
        </table>
      </div>

      <div style="background:#fff;padding:16px;border:1px solid #dcdcde;border-radius:8px;margin:16px 0;">
        <h2>۲. مدیریت بنرهای صفحه اصلی و تنظیمات عمومی اپلیکیشن</h2>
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
            <td><input type="text" dir="ltr" class="regular-text" name="support_phone" value="<?php echo esc_attr($s['support_phone']); ?>" /></td>
          </tr>
        </table>
        <div id="zabilo-banners-wrap">
          <?php foreach ($s['banners'] as $i => $b): ?>
            <div class="zabilo-banner-row" style="border:1px solid #e5e7eb;padding:12px;border-radius:6px;margin-bottom:10px;background:#f9fafb;">
              <p style="display:flex;justify-content:space-between;align-items:center;">
                <strong>بنر شماره <?php echo (int) ($i + 1); ?> (نمایش زیر دسته‌بندی‌های خانه)</strong>
                <button type="button" class="button zabilo-remove-banner">حذف بنر</button>
              </p>
              <input type="text" name="banners[<?php echo (int) $i; ?>][title]" value="<?php echo esc_attr($b['title']); ?>" placeholder="عنوان بنر" style="width:22%;" />
              <input type="text" name="banners[<?php echo (int) $i; ?>][highlight]" value="<?php echo esc_attr($b['highlight']); ?>" placeholder="متن تخفیف (مثلاً ۳۰٪ تخفیف)" style="width:20%;" />
              <input type="text" name="banners[<?php echo (int) $i; ?>][subtitle]" value="<?php echo esc_attr($b['subtitle']); ?>" placeholder="توضیح بنر" style="width:28%;" />
              <input type="text" name="banners[<?php echo (int) $i; ?>][ctaText]" value="<?php echo esc_attr($b['ctaText'] ?? 'مشاهده'); ?>" placeholder="متن دکمه" style="width:12%;" />
              <input type="text" dir="ltr" name="banners[<?php echo (int) $i; ?>][targetCategoryId]" value="<?php echo esc_attr($b['targetCategoryId'] ?? ''); ?>" placeholder="اسلاگ دسته مقصد" style="width:15%;" />
              <div style="margin-top:8px;">
                <input type="url" dir="ltr" class="zabilo-img-input" name="banners[<?php echo (int) $i; ?>][imageUrl]" value="<?php echo esc_attr($b['imageUrl'] ?? ''); ?>" placeholder="لینک تصویر بنر (URL)" style="width:70%;" />
                <button type="button" class="button zabilo-pick-media">انتخاب از رسانه</button>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
        <button type="button" id="zabilo-add-banner" class="button">+ افزودن بنر جدید</button>
        <p class="description" style="margin-top:8px;">بنرها بلافاصله پس از ذخیره زیر بخش دسته‌بندی‌های صفحه اصلی اپلیکیشن نمایش داده می‌شوند.</p>
      </div>

      <div style="background:#fff;padding:16px;border:1px solid #dcdcde;border-radius:8px;margin:16px 0;">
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
        </table>

        <h3>بازه‌های زمانی تحویل</h3>
        <?php foreach ($s['slots'] as $i => $sl): ?>
          <div style="border:1px solid #e5e7eb;padding:10px;border-radius:6px;margin-bottom:8px;">
            <input type="hidden" name="slots[<?php echo (int) $i; ?>][id]" value="<?php echo esc_attr($sl['id']); ?>" />
            <input type="text" name="slots[<?php echo (int) $i; ?>][dayLabel]" value="<?php echo esc_attr($sl['dayLabel']); ?>" placeholder="روز (مثلاً امروز)" style="width:18%;" />
            <input type="text" name="slots[<?php echo (int) $i; ?>][timeLabel]" value="<?php echo esc_attr($sl['timeLabel']); ?>" placeholder="بازه ساعت" style="width:20%;" />
            <input type="text" dir="ltr" name="slots[<?php echo (int) $i; ?>][allowedMethods]" value="<?php echo esc_attr(implode(',', (array) ($sl['allowedShippingMethods'] ?? array('standard')))); ?>" placeholder="express,cold_chain,standard" style="width:28%;" />
            <input type="number" dir="ltr" name="slots[<?php echo (int) $i; ?>][extraFee]" value="<?php echo esc_attr($sl['extraFee'] ?? 0); ?>" placeholder="هزینه اضافه" style="width:12%;" />
            <label style="margin:0 6px;"><input type="checkbox" name="slots[<?php echo (int) $i; ?>][isExpress]" value="1" <?php checked(!empty($sl['isExpress'])); ?> /> سریع</label>
            <label><input type="checkbox" name="slots[<?php echo (int) $i; ?>][isSameDay]" value="1" <?php checked(!empty($sl['isSameDay'])); ?> /> هم‌روز</label>
          </div>
        <?php endforeach; ?>
      </div>

      <p><button type="submit" name="zabilo_save_btn" class="button button-primary button-large">ذخیره تنظیمات اپلیکیشن زبیلو</button></p>
    </form>

    <?php if (!empty($requests) && is_array($requests)): ?>
      <div style="background:#fff;padding:16px;border:1px solid #dcdcde;border-radius:8px;margin-top:20px;">
        <h2>درخواست‌های محصول ارسال‌شده از اپلیکیشن</h2>
        <ul>
          <?php foreach ($requests as $req): ?>
            <li><strong><?php echo esc_html($req['query'] ?? ''); ?></strong> — <?php echo esc_html($req['createdAt'] ?? ''); ?></li>
          <?php endforeach; ?>
        </ul>
      </div>
    <?php endif; ?>
  </div>
  <script>
    jQuery(function($){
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

      $('#zabilo-add-banner').on('click', function(){
        var idx = $('#zabilo-banners-wrap .zabilo-banner-row').length;
        var html = '<div class="zabilo-banner-row" style="border:1px solid #e5e7eb;padding:12px;border-radius:6px;margin-bottom:10px;background:#f9fafb;">' +
          '<p style="display:flex;justify-content:space-between;align-items:center;"><strong>بنر جدید ' + (idx + 1) + '</strong>' +
          '<button type="button" class="button zabilo-remove-banner">حذف بنر</button></p>' +
          '<input type="text" name="banners[' + idx + '][title]" value="" placeholder="عنوان بنر" style="width:22%;" /> ' +
          '<input type="text" name="banners[' + idx + '][highlight]" value="" placeholder="متن تخفیف" style="width:20%;" /> ' +
          '<input type="text" name="banners[' + idx + '][subtitle]" value="" placeholder="توضیح بنر" style="width:28%;" /> ' +
          '<input type="text" name="banners[' + idx + '][ctaText]" value="مشاهده" placeholder="متن دکمه" style="width:12%;" /> ' +
          '<input type="text" dir="ltr" name="banners[' + idx + '][targetCategoryId]" value="" placeholder="اسلاگ دسته مقصد" style="width:15%;" />' +
          '<div style="margin-top:8px;">' +
          '<input type="url" dir="ltr" class="zabilo-img-input" name="banners[' + idx + '][imageUrl]" value="" placeholder="لینک تصویر بنر (URL)" style="width:70%;" /> ' +
          '<button type="button" class="button zabilo-pick-media">انتخاب از رسانه</button></div></div>';
        $('#zabilo-banners-wrap').append(html);
      });

      $(document).on('click', '.zabilo-remove-banner', function(){
        $(this).closest('.zabilo-banner-row').remove();
      });
    });
  </script>
  <?php
}
