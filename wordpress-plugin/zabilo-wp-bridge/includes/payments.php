<?php
/**
 * Zabilo Payment Gateways (Aqayepardakht, ZarinPal v4, Behpardakht Mellat) & Callback Handler
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_aqayepardakht_effective_pin($s = null) {
  $cfg = is_array($s) ? $s : zabilo_get_settings();
  if (!empty($cfg['aqayepardakht_sandbox'])) {
    return 'sandbox';
  }
  return trim((string) ($cfg['aqayepardakht_pin'] ?? ''));
}

function zabilo_aqayepardakht_is_ready($s = null) {
  $cfg = is_array($s) ? $s : zabilo_get_settings();
  if (empty($cfg['aqayepardakht_enabled'])) {
    return false;
  }
  return zabilo_aqayepardakht_effective_pin($cfg) !== '';
}

function zabilo_aqayepardakht_error_message($code) {
  $c = trim((string) $code);
  $map = array(
    '0'   => 'پرداخت انجام نشد و مبلغی از حساب شما کسر نگردید.',
    '2'   => 'این تراکنش قبلاً تایید و تسویه شده است.',
    '-1'  => 'مبلغ سفارش برای پرداخت بانکی معتبر نیست.',
    '-2'  => 'کد پین (PIN) درگاه آقای پرداخت در تنظیمات فروشگاه ثبت نشده است.',
    '-3'  => 'کد پین درگاه با این دامنه هم‌خوانی ندارد.',
    '-4'  => 'مبلغ تاییدشده با مبلغ اولیه تراکنش مطابقت ندارد.',
    '-5'  => 'مبلغ تراکنش خارج از محدوده مجاز (حداقل ۱,۰۰۰ تومان) است.',
    '-6'  => 'شماره کارت پرداخت‌کننده با کارت مجاز مطابقت ندارد.',
    '-7'  => 'اطلاعات تراکنش در درگاه یافت نشد.',
    '-8'  => 'مهلت ۱۵ دقیقه‌ای انجام پرداخت به پایان رسیده است.',
    '-9'  => 'شناسه تراکنش (transid) نامعتبر است.',
    '-10' => 'پین درگاه آقای پرداخت در حال حاضر غیرفعال است.',
    '-11' => 'پذیرنده در سامانه آقای پرداخت هنوز تایید نشده است.',
    '-12' => 'آدرس بازگشت (Callback) درگاه نامعتبر است.',
    '-13' => 'درگاه بانکی شاپرک موقتاً پاسخگو نیست. لطفاً کمی بعد دوباره تلاش کنید.',
    '-14' => 'خطا در ارتباط یا ثبت وضعیت تراکنش در آقای پرداخت.',
    '-15' => 'دامنه آدرس بازگشت (Callback) با دامنه تاییدشده در پنل آقای پرداخت مطابقت ندارد.',
    '-16' => 'دامنه ارجاع‌دهنده (Referer) با دامنه تاییدشده در پنل آقای پرداخت مطابقت ندارد.',
    '-17' => 'آی‌پی سرور سایت با آی‌پی مجاز ثبت‌شده در پنل آقای پرداخت هم‌خوانی ندارد.',
  );
  if (isset($map[$c])) {
    return $map[$c];
  }
  return $c !== '' ? ('خطا در ارتباط با درگاه آقای پرداخت (کد ' . $c . ').') : 'خطا در ارتباط با درگاه پرداخت آنلاین.';
}

function zabilo_aqayepardakht_sign($order_id, $nonce, $purpose) {
  return hash_hmac('sha256', $purpose . '|' . absint($order_id) . '|' . (string) $nonce, zabilo_get_signing_secret());
}

function zabilo_aqayepardakht_sanitize_return_url($raw_url) {
  $trimmed = preg_replace('/[\r\n\t\x00-\x1F\x7F]/', '', trim((string) $raw_url));
  if ($trimmed === '') {
    return '';
  }
  if (stripos($trimmed, 'zebilo://payment-result') === 0) {
    return 'zebilo://payment-result';
  }
  $parsed = wp_parse_url($trimmed);
  if (!is_array($parsed) || empty($parsed['scheme']) || empty($parsed['host'])) {
    return '';
  }
  $scheme = strtolower((string) $parsed['scheme']);
  if (!in_array($scheme, array('http', 'https'), true)) {
    return '';
  }
  $origin = $scheme . '://' . $parsed['host'] . (isset($parsed['port']) ? (':' . (int) $parsed['port']) : '');
  if (!zabilo_is_allowed_origin($origin)) {
    return '';
  }
  $clean = esc_url_raw($trimmed, array('http', 'https'));
  return is_string($clean) ? $clean : '';
}

function zabilo_aqayepardakht_start_url($order_id, $nonce) {
  return add_query_arg(array(
    'zabilo_ap_start' => '1',
    'oid'             => absint($order_id),
    'sig'             => zabilo_aqayepardakht_sign($order_id, $nonce, 'start'),
  ), home_url('/'));
}

function zabilo_aqayepardakht_callback_url($order_id, $nonce) {
  return add_query_arg(array(
    'zabilo_ap_callback' => '1',
    'oid'                => absint($order_id),
    'sig'                => zabilo_aqayepardakht_sign($order_id, $nonce, 'callback'),
  ), home_url('/'));
}

function zabilo_aqayepardakht_create_transaction(WC_Order $order, $amount_toman, $raw_return_url = '') {
  $s = zabilo_get_settings();
  if (!zabilo_aqayepardakht_is_ready($s)) {
    return new WP_Error('ap_not_ready', 'درگاه پرداخت آنلاین آقای پرداخت فعال نیست.', array('status' => 422));
  }

  $amount = (int) round((float) $amount_toman);
  if ($amount < 1000 || $amount > 400000000) {
    return new WP_Error('ap_amount_range', 'مبلغ پرداخت آنلاین باید بین ۱,۰۰۰ تا ۴۰۰,۰۰۰,۰۰۰ تومان باشد.', array('status' => 422));
  }

  $nonce = (string) $order->get_meta('_zabilo_ap_nonce');
  if (strlen($nonce) < 16) {
    $nonce = wp_generate_password(24, false, false);
    $order->update_meta_data('_zabilo_ap_nonce', $nonce);
  }

  $clean_return = zabilo_aqayepardakht_sanitize_return_url($raw_return_url);
  if ($clean_return !== '') {
    $order->update_meta_data('_zabilo_ap_return_url', $clean_return);
  }

  $callback_url = zabilo_aqayepardakht_callback_url($order->get_id(), $nonce);
  $body = array(
    'pin'             => zabilo_aqayepardakht_effective_pin($s),
    'amount'          => $amount,
    'callback'        => $callback_url,
    'callback_method' => 'GET',
    'invoice_id'      => (string) $order->get_order_number(),
    'description'     => 'پرداخت سفارش #' . $order->get_order_number() . ' در فروشگاه زبیلو',
  );
  $phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
  if (preg_match('/^09\d{9}$/', $phone)) {
    $body['mobile'] = $phone;
  }
  $email = (string) $order->get_billing_email();
  if ($email !== '' && is_email($email) && strpos($email, '@customer.') === false) {
    $body['email'] = $email;
  }

  $resp = wp_remote_post('https://panel.aqayepardakht.ir/api/v2/create', array(
    'timeout'     => 15,
    'headers'     => array(
      'Content-Type' => 'application/json; charset=utf-8',
      'Accept'       => 'application/json',
    ),
    'body'        => wp_json_encode($body),
    'data_format' => 'body',
  ));

  if (is_wp_error($resp)) {
    return new WP_Error('ap_network_error', 'عدم دسترسی به سرور درگاه آقای پرداخت. لطفاً دقایقی دیگر تلاش کنید.', array('status' => 502));
  }

  $raw_body = (string) wp_remote_retrieve_body($resp);
  $decoded = json_decode($raw_body, true);
  if (!is_array($decoded) || ($decoded['status'] ?? '') !== 'success' || empty($decoded['transid'])) {
    $err_code = is_array($decoded) ? (string) ($decoded['code'] ?? '') : '';
    return new WP_Error('ap_create_failed', zabilo_aqayepardakht_error_message($err_code), array('status' => 422));
  }

  $transid = sanitize_text_field((string) $decoded['transid']);
  $sandbox = !empty($s['aqayepardakht_sandbox']);
  $start_url = zabilo_aqayepardakht_start_url($order->get_id(), $nonce);

  $order->update_meta_data('_zabilo_gateway_provider', 'aqayepardakht');
  $order->update_meta_data('_zabilo_ap_transid', $transid);
  $order->update_meta_data('_zabilo_ap_amount_toman', (string) $amount);
  $order->update_meta_data('_zabilo_ap_sandbox', $sandbox ? '1' : '0');
  $order->update_meta_data('_zabilo_payment_url', $start_url);
  $order->update_meta_data('_zabilo_ap_last_attempt_ts', (string) time());
  $order->set_transaction_id($transid);
  $order->save();

  return array(
    'required'   => true,
    'provider'   => 'aqayepardakht',
    'transid'    => $transid,
    'amount'     => $amount,
    'sandbox'    => $sandbox,
    'paymentUrl' => $start_url,
  );
}

function zabilo_aqayepardakht_verify_order(WC_Order $order, $incoming_transid = '', $incoming_status = null, $extras = array()) {
  global $wpdb;
  $oid = (int) $order->get_id();
  $lock_name = 'zabilo_ap_verify_' . $oid;
  $got_lock = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 5)', $lock_name));
  if ((string) $got_lock !== '1') {
    return new WP_Error('ap_verify_busy', 'تراکنش این سفارش در حال بررسی است. لطفاً چند ثانیه صبر کنید.', array('status' => 409));
  }

  try {
    $fresh = wc_get_order($oid);
    if (!($fresh instanceof WC_Order)) {
      return new WP_Error('ap_order_missing', 'سفارش مورد نظر یافت نشد.', array('status' => 404));
    }

    if ($fresh->is_paid() || in_array($fresh->get_status(), array('processing', 'completed'), true)) {
      return array(
        'ok'          => true,
        'alreadyPaid' => true,
        'code'        => '1',
        'message'     => 'پرداخت این سفارش قبلاً با موفقیت تایید شده است.',
        'order'       => $fresh,
      );
    }

    if (in_array($fresh->get_status(), array('cancelled', 'refunded', 'failed', 'trash'), true)) {
      return new WP_Error('ap_order_closed', 'این سفارش قبلاً لغو شده است.', array('status' => 409));
    }

    $stored_transid = (string) $fresh->get_meta('_zabilo_ap_transid');
    $stored_amount = (int) $fresh->get_meta('_zabilo_ap_amount_toman');
    if ($stored_amount <= 0) {
      $stored_amount = max(0, (int) round((float) $fresh->get_total()));
    }

    if ($stored_transid === '' || $stored_amount < 1000) {
      return new WP_Error('ap_missing_tx', 'اطلاعات تراکنش آقای پرداخت برای این سفارش ثبت نشده است.', array('status' => 400));
    }

    $clean_incoming = sanitize_text_field((string) $incoming_transid);
    if ($clean_incoming !== '' && !hash_equals($stored_transid, $clean_incoming)) {
      return new WP_Error('ap_transid_mismatch', 'شناسه تراکنش بازگشتی با سفارش مطابقت ندارد.', array('status' => 400));
    }

    $tracking_number = isset($extras['tracking_number']) ? sanitize_text_field((string) $extras['tracking_number']) : '';
    $cardnumber = isset($extras['cardnumber']) ? sanitize_text_field((string) $extras['cardnumber']) : '';
    $bank = isset($extras['bank']) ? sanitize_text_field((string) $extras['bank']) : '';

    if ($tracking_number !== '') {
      $fresh->update_meta_data('_zabilo_ap_tracking_number', $tracking_number);
    }
    if ($cardnumber !== '') {
      $fresh->update_meta_data('_zabilo_ap_cardnumber', $cardnumber);
    }
    if ($bank !== '') {
      $fresh->update_meta_data('_zabilo_ap_bank', $bank);
    }

    if ($incoming_status !== null && (string) $incoming_status !== '1') {
      $fresh->add_order_note('تلاش پرداخت آنلاین آقای پرداخت ناموفق بود یا توسط کاربر لغو شد (transid: ' . $stored_transid . ').');
      $fresh->save();
      return array(
        'ok'      => false,
        'code'    => '0',
        'message' => zabilo_aqayepardakht_error_message('0'),
        'order'   => $fresh,
      );
    }

    $s = zabilo_get_settings();
    $pin = zabilo_aqayepardakht_effective_pin($s);
    if ($pin === '') {
      return new WP_Error('ap_pin_missing', 'پین درگاه آقای پرداخت در تنظیمات افزونه یافت نشد.', array('status' => 500));
    }

    $verify_resp = wp_remote_post('https://panel.aqayepardakht.ir/api/v2/verify', array(
      'timeout'     => 15,
      'headers'     => array(
        'Content-Type' => 'application/json; charset=utf-8',
        'Accept'       => 'application/json',
      ),
      'body'        => wp_json_encode(array(
        'pin'     => $pin,
        'amount'  => $stored_amount,
        'transid' => $stored_transid,
      )),
      'data_format' => 'body',
    ));

    if (is_wp_error($verify_resp)) {
      return new WP_Error('ap_verify_network', 'خطا در برقراری ارتباط با سرور تایید درگاه آقای پرداخت.', array('status' => 502));
    }

    $verify_http_code = (int) wp_remote_retrieve_response_code($verify_resp);
    $verify_decoded = json_decode((string) wp_remote_retrieve_body($verify_resp), true);
    if ($verify_http_code < 200 || $verify_http_code >= 500 || !is_array($verify_decoded)) {
      return new WP_Error('ap_verify_network', 'پاسخ نامعتبر یا خطای ارتباطی از سرور تایید درگاه آقای پرداخت.', array('status' => 502));
    }
    $v_status = (string) ($verify_decoded['status'] ?? '');
    $v_code = (string) ($verify_decoded['code'] ?? '');
    if (in_array($v_code, array('-10', '-13', '-14', '-17'), true)) {
      return new WP_Error('ap_verify_gateway_error', zabilo_aqayepardakht_error_message($v_code), array('status' => 502));
    }

    if ($v_status === 'success' && $v_code === '1') {
      $ref_id = $tracking_number !== '' ? $tracking_number : $stored_transid;
      $fresh->payment_complete($ref_id);
      if ($fresh->get_status() === 'pending') {
        $fresh->update_status('processing', 'پرداخت آنلاین آقای پرداخت تایید شد.');
      }
      $note_parts = array('پرداخت آنلاین آقای پرداخت با موفقیت تایید شد.');
      $note_parts[] = 'کد تراکنش: ' . $stored_transid;
      if ($tracking_number !== '') $note_parts[] = 'کد رهگیری شاپرک: ' . $tracking_number;
      if ($bank !== '') $note_parts[] = 'بانک: ' . $bank;
      if ($cardnumber !== '') $note_parts[] = 'کارت: ' . $cardnumber;
      $fresh->add_order_note(implode(' | ', $note_parts));
      $fresh->save();

      zabilo_maybe_reward_referral_on_first_order($fresh);

      return array(
        'ok'          => true,
        'alreadyPaid' => false,
        'code'        => '1',
        'message'     => 'پرداخت شما با موفقیت تایید و سفارش در حال آماده‌سازی است.',
        'order'       => $fresh,
      );
    }

    $err_msg = zabilo_aqayepardakht_error_message($v_code !== '' ? $v_code : '0');
    $fresh->add_order_note('نتیجه استعلام/تایید آقای پرداخت: ' . $err_msg . ' (کد ' . $v_code . ')');
    $fresh->save();

    return array(
      'ok'      => false,
      'code'    => $v_code,
      'message' => $err_msg,
      'order'   => $fresh,
    );
  } finally {
    $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
  }
}

function zabilo_render_aqayepardakht_result_html($ok, $title, $message, $order = null, $return_url = '') {
  $order_num = ($order instanceof WC_Order) ? $order->get_order_number() : '';
  $tracking = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_ap_tracking_number') : '';
  $transid = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_ap_transid') : '';
  $status_slug = $ok ? 'success' : 'failed';
  $redirect_url = '';
  if ($return_url !== '') {
    $args = array(
      'zabilo_payment' => 'result',
      'status'         => $status_slug,
      'oid'            => ($order instanceof WC_Order) ? (int) $order->get_id() : 0,
    );
    if ($tracking !== '') {
      $args['tracking'] = $tracking;
    }
    $redirect_url = add_query_arg($args, $return_url);
  } else {
    $redirect_url = home_url('/');
  }

  $accent = $ok ? '#0F7B33' : '#D9382E';
  $bg_soft = $ok ? '#EBF7EE' : '#FFF1F2';
  $btn_label = stripos($redirect_url, 'zebilo://') === 0 ? 'بازگشت به اپلیکیشن زبیلو' : 'بازگشت به فروشگاه زبیلو';
  status_header($ok ? 200 : 200);
  nocache_headers();
  header('Content-Type: text/html; charset=utf-8');
  ?><!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title><?php echo esc_html($title); ?> | زبیلو</title>
  <style>
    body{margin:0;background:#F6FAF7;color:#1A241E;font-family:tahoma,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:16px;}
    .card{background:#fff;border:1px solid #DCE7DF;border-radius:24px;max-width:420px;width:100%;padding:28px 22px;text-align:center;box-shadow:0 12px 30px rgba(15,123,51,.08);}
    .badge{width:64px;height:64px;border-radius:999px;background:<?php echo esc_attr($bg_soft); ?>;color:<?php echo esc_attr($accent); ?>;display:flex;align-items:center;justify-content:center;margin:0 auto 14px;font-size:30px;font-weight:900;}
    h1{margin:0 0 10px;font-size:19px;color:#0F172A;}
    p{margin:0 0 14px;font-size:13px;line-height:1.8;color:#475569;}
    .meta{background:#F7FAF8;border:1px solid #E2EFE6;border-radius:14px;padding:12px 14px;text-align:right;font-size:12px;margin:14px 0 18px;}
    .row{display:flex;justify-content:space-between;gap:12px;margin:4px 0;}
    .btn{display:block;width:100%;box-sizing:border-box;background:#0F7B33;color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:13px 16px;border-radius:14px;}
  </style>
</head>
<body>
  <div class="card">
    <div class="badge"><?php echo $ok ? '✓' : '✕'; ?></div>
    <h1><?php echo esc_html($title); ?></h1>
    <p><?php echo esc_html($message); ?></p>
    <?php if ($order_num !== '' || $tracking !== '' || $transid !== ''): ?>
      <div class="meta">
        <?php if ($order_num !== ''): ?>
          <div class="row"><span>شماره سفارش</span><strong>#<?php echo esc_html($order_num); ?></strong></div>
        <?php endif; ?>
        <?php if ($tracking !== ''): ?>
          <div class="row"><span>کد رهگیری شاپرک</span><strong dir="ltr"><?php echo esc_html($tracking); ?></strong></div>
        <?php endif; ?>
        <?php if ($transid !== ''): ?>
          <div class="row"><span>شناسه تراکنش</span><strong dir="ltr"><?php echo esc_html($transid); ?></strong></div>
        <?php endif; ?>
      </div>
    <?php endif; ?>
    <a class="btn" id="zabilo-ret-btn" href="<?php echo esc_attr($redirect_url); ?>"><?php echo esc_html($btn_label); ?></a>
    <p style="margin-top:10px;font-size:11px;color:#64748B;">در صورت عدم بازگشت خودکار، روی دکمه بالا بزنید.</p>
  </div>
  <script>
    (function(){
      var target = <?php echo wp_json_encode($redirect_url); ?>;
      if (target) {
        setTimeout(function(){ window.location.href = target; }, 900);
      }
    })();
  </script>
</body>
</html><?php
  exit;
}

add_action('template_redirect', function () {
  if (!empty($_GET['zabilo_ap_start'])) {
    if (!function_exists('wc_get_order')) {
      wp_die('ووکامرس فعال نیست.');
    }
    $oid = absint($_GET['oid'] ?? 0);
    $sig = sanitize_text_field(wp_unslash((string) ($_GET['sig'] ?? '')));
    $order = $oid > 0 ? wc_get_order($oid) : null;
    $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_ap_nonce') : '';
    $expected = $nonce !== '' ? zabilo_aqayepardakht_sign($oid, $nonce, 'start') : '';
    if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
      zabilo_render_aqayepardakht_result_html(false, 'لینک پرداخت نامعتبر است', 'اطلاعات امنیتی لینک پرداخت تایید نشد.');
    }
    if ($order->is_paid() || in_array($order->get_status(), array('processing', 'completed'), true)) {
      $ret = (string) $order->get_meta('_zabilo_ap_return_url');
      zabilo_render_aqayepardakht_result_html(true, 'این سفارش قبلاً پرداخت شده است', 'سفارش شما با موفقیت ثبت و پرداخت شده است.', $order, $ret);
    }
    $transid = (string) $order->get_meta('_zabilo_ap_transid');
    if ($transid === '') {
      zabilo_render_aqayepardakht_result_html(false, 'تراکنش یافت نشد', 'شناسه تراکنش بانکی برای این سفارش موجود نیست.', $order, (string) $order->get_meta('_zabilo_ap_return_url'));
    }
    $is_sandbox = $order->get_meta('_zabilo_ap_sandbox') === '1';
    $gateway_url = ($is_sandbox ? 'https://panel.aqayepardakht.ir/startpay/sandbox/' : 'https://panel.aqayepardakht.ir/startpay/') . rawurlencode($transid);
    status_header(200);
    nocache_headers();
    header('Content-Type: text/html; charset=utf-8');
    ?><!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="referrer" content="origin" />
  <title>انتقال به درگاه پرداخت آقای پرداخت | زبیلو</title>
  <style>
    body{margin:0;background:#F6FAF7;color:#1A241E;font-family:tahoma,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:16px;}
    .box{background:#fff;border:1px solid #DCE7DF;border-radius:24px;max-width:400px;width:100%;padding:28px 22px;text-align:center;}
    .spin{width:40px;height:40px;border:3px solid #D8E9DD;border-top-color:#0F7B33;border-radius:50%;margin:0 auto 14px;animation:s .9s linear infinite;}
    @keyframes s{to{transform:rotate(360deg)}}
    .btn{display:none;margin-top:14px;background:#0F7B33;color:#fff;text-decoration:none;font-weight:700;font-size:13px;padding:11px 20px;border-radius:12px;}
  </style>
</head>
<body>
  <div class="box">
    <div class="spin"></div>
    <h1 style="font-size:17px;margin:0 0 8px;">در حال انتقال ایمن به درگاه پرداخت...</h1>
    <p style="font-size:12px;color:#475569;margin:0;">سفارش #<?php echo esc_html($order->get_order_number()); ?> — لطفاً چند لحظه صبر کنید.</p>
    <a class="btn" id="zabilo-ap-fallback-btn" href="<?php echo esc_url($gateway_url); ?>">ورود به صفحه پرداخت بانک</a>
    <noscript><a class="btn" style="display:inline-block" href="<?php echo esc_url($gateway_url); ?>">ورود به صفحه پرداخت بانک</a></noscript>
  </div>
  <script>
    window.location.replace(<?php echo wp_json_encode($gateway_url); ?>);
    setTimeout(function () {
      var btn = document.getElementById('zabilo-ap-fallback-btn');
      if (btn) btn.style.display = 'inline-block';
    }, 4500);
  </script>
</body>
</html><?php
    exit;
  }

  if (!empty($_GET['zabilo_ap_callback'])) {
    if (!function_exists('wc_get_order')) {
      wp_die('ووکامرس فعال نیست.');
    }
    $oid = absint($_GET['oid'] ?? 0);
    $sig = sanitize_text_field(wp_unslash((string) ($_GET['sig'] ?? '')));
    $order = $oid > 0 ? wc_get_order($oid) : null;
    $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_ap_nonce') : '';
    $expected = $nonce !== '' ? zabilo_aqayepardakht_sign($oid, $nonce, 'callback') : '';
    if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
      zabilo_render_aqayepardakht_result_html(false, 'تراکنش نامعتبر است', 'امضای امنیتی بازگشت از درگاه پرداخت معتبر نیست.');
    }

    $return_url = (string) $order->get_meta('_zabilo_ap_return_url');
    $transid = isset($_REQUEST['transid']) ? sanitize_text_field(wp_unslash((string) $_REQUEST['transid'])) : '';
    $status = isset($_REQUEST['status']) ? sanitize_text_field(wp_unslash((string) $_REQUEST['status'])) : null;
    $extras = array(
      'tracking_number' => isset($_REQUEST['tracking_number']) ? wp_unslash((string) $_REQUEST['tracking_number']) : '',
      'cardnumber'      => isset($_REQUEST['cardnumber']) ? wp_unslash((string) $_REQUEST['cardnumber']) : '',
      'bank'            => isset($_REQUEST['bank']) ? wp_unslash((string) $_REQUEST['bank']) : '',
    );

    $res = zabilo_aqayepardakht_verify_order($order, $transid, $status, $extras);
    if (is_wp_error($res)) {
      zabilo_render_aqayepardakht_result_html(false, 'خطا در تایید پرداخت', $res->get_error_message(), $order, $return_url);
    }

    $verified_order = $res['order'] instanceof WC_Order ? $res['order'] : $order;
    if (!empty($res['ok'])) {
      zabilo_render_aqayepardakht_result_html(
        true,
        'پرداخت با موفقیت انجام شد',
        (string) ($res['message'] ?? 'سفارش شما با موفقیت تایید و وارد مرحله آماده‌سازی شد.'),
        $verified_order,
        $return_url
      );
    }

    zabilo_render_aqayepardakht_result_html(
      false,
      'پرداخت ناموفق بود',
      (string) ($res['message'] ?? 'پرداخت انجام نشد. می‌توانید مجدداً از بخش سفارش‌ها اقدام کنید.'),
      $verified_order,
      $return_url
    );
  }

  if (!empty($_GET['zabilo_zp_start'])) {
    if (!function_exists('wc_get_order')) {
      wp_die('ووکامرس فعال نیست.');
    }
    $oid = absint($_GET['oid'] ?? 0);
    $sig = sanitize_text_field(wp_unslash((string) ($_GET['sig'] ?? '')));
    $order = $oid > 0 ? wc_get_order($oid) : null;
    $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_zp_nonce') : '';
    $expected = $nonce !== '' ? zabilo_zarinpal_sign($oid, $nonce, 'start') : '';
    if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
      zabilo_render_aqayepardakht_result_html(false, 'لینک پرداخت نامعتبر است', 'اطلاعات امنیتی لینک پرداخت زرین‌پال تایید نشد.');
    }
    if ($order->is_paid() || in_array($order->get_status(), array('processing', 'completed'), true)) {
      $ret = (string) $order->get_meta('_zabilo_ap_return_url');
      zabilo_render_aqayepardakht_result_html(true, 'این سفارش قبلاً پرداخت شده است', 'سفارش شما با موفقیت ثبت و پرداخت شده است.', $order, $ret);
    }
    $authority = (string) $order->get_meta('_zabilo_zp_authority');
    if ($authority === '') {
      zabilo_render_aqayepardakht_result_html(false, 'تراکنش یافت نشد', 'شناسه پرداخت زرین‌پال برای این سفارش موجود نیست.', $order, (string) $order->get_meta('_zabilo_ap_return_url'));
    }
    $is_sandbox = $order->get_meta('_zabilo_zp_sandbox') === '1';
    $gateway_url = ($is_sandbox ? 'https://sandbox.zarinpal.com/pg/StartPay/' : 'https://payment.zarinpal.com/pg/StartPay/') . rawurlencode($authority);
    status_header(200);
    nocache_headers();
    header('Content-Type: text/html; charset=utf-8');
    ?><!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="referrer" content="origin" />
  <title>انتقال به درگاه پرداخت زرین‌پال | زبیلو</title>
  <style>
    body{margin:0;background:#F6FAF7;color:#1A241E;font-family:tahoma,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:16px;}
    .box{background:#fff;border:1px solid #DCE7DF;border-radius:24px;max-width:400px;width:100%;padding:28px 22px;text-align:center;}
    .spin{width:40px;height:40px;border:3px solid #D8E9DD;border-top-color:#0F7B33;border-radius:50%;margin:0 auto 14px;animation:s .9s linear infinite;}
    @keyframes s{to{transform:rotate(360deg)}}
    .btn{display:none;margin-top:14px;background:#0F7B33;color:#fff;text-decoration:none;font-weight:700;font-size:13px;padding:11px 20px;border-radius:12px;}
  </style>
</head>
<body>
  <div class="box">
    <div class="spin"></div>
    <h1 style="font-size:17px;margin:0 0 8px;">در حال انتقال ایمن به درگاه زرین‌پال...</h1>
    <p style="font-size:12px;color:#475569;margin:0;">سفارش #<?php echo esc_html($order->get_order_number()); ?> — لطفاً چند لحظه صبر کنید.</p>
    <a class="btn" id="zabilo-zp-fallback-btn" href="<?php echo esc_url($gateway_url); ?>">ورود به صفحه پرداخت زرین‌پال</a>
    <noscript><a class="btn" style="display:inline-block" href="<?php echo esc_url($gateway_url); ?>">ورود به صفحه پرداخت زرین‌پال</a></noscript>
  </div>
  <script>
    window.location.replace(<?php echo wp_json_encode($gateway_url); ?>);
    setTimeout(function () {
      var btn = document.getElementById('zabilo-zp-fallback-btn');
      if (btn) btn.style.display = 'inline-block';
    }, 4500);
  </script>
</body>
</html><?php
    exit;
  }

  if (!empty($_GET['zabilo_zp_callback'])) {
    if (!function_exists('wc_get_order')) {
      wp_die('ووکامرس فعال نیست.');
    }
    $oid = absint($_GET['oid'] ?? 0);
    $sig = sanitize_text_field(wp_unslash((string) ($_GET['sig'] ?? '')));
    $order = $oid > 0 ? wc_get_order($oid) : null;
    $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_zp_nonce') : '';
    $expected = $nonce !== '' ? zabilo_zarinpal_sign($oid, $nonce, 'callback') : '';
    if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
      zabilo_render_aqayepardakht_result_html(false, 'تراکنش نامعتبر است', 'امضای امنیتی بازگشت از درگاه زرین‌پال معتبر نیست.');
    }

    $return_url = (string) $order->get_meta('_zabilo_ap_return_url');
    $authority = isset($_GET['Authority']) ? sanitize_text_field(wp_unslash((string) $_GET['Authority'])) : '';
    $status = isset($_GET['Status']) ? sanitize_text_field(wp_unslash((string) $_GET['Status'])) : '';

    $res = zabilo_zarinpal_verify_order($order, $authority, $status);
    if (is_wp_error($res)) {
      zabilo_render_aqayepardakht_result_html(false, 'خطا در تایید پرداخت', $res->get_error_message(), $order, $return_url);
    }

    $verified_order = $res['order'] instanceof WC_Order ? $res['order'] : $order;
    if (!empty($res['ok'])) {
      zabilo_render_aqayepardakht_result_html(
        true,
        'پرداخت با موفقیت انجام شد',
        (string) ($res['message'] ?? 'سفارش شما با موفقیت از طریق زرین‌پال تایید شد.'),
        $verified_order,
        $return_url
      );
    }

    zabilo_render_aqayepardakht_result_html(
      false,
      'پرداخت ناموفق بود',
      (string) ($res['message'] ?? 'پرداخت در زرین‌پال انجام نشد. می‌توانید مجدداً از بخش سفارش‌ها اقدام کنید.'),
      $verified_order,
      $return_url
    );
  }

  if (!empty($_GET['zabilo_bp_start'])) {
    if (!function_exists('wc_get_order')) {
      wp_die('ووکامرس فعال نیست.');
    }
    $oid = absint($_GET['oid'] ?? 0);
    $sig = sanitize_text_field(wp_unslash((string) ($_GET['sig'] ?? '')));
    $order = $oid > 0 ? wc_get_order($oid) : null;
    $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_bp_nonce') : '';
    $expected = $nonce !== '' ? zabilo_behpardakht_sign($oid, $nonce, 'start') : '';
    if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
      zabilo_render_aqayepardakht_result_html(false, 'لینک پرداخت نامعتبر است', 'امضای امنیتی انتقال به درگاه به‌پرداخت ملت معتبر نیست.');
    }
    if ($order->is_paid() || in_array($order->get_status(), array('processing', 'completed'), true)) {
      zabilo_render_aqayepardakht_result_html(true, 'این سفارش قبلاً پرداخت شده است', 'سفارش شما با موفقیت ثبت و تایید شده است.', $order, (string) $order->get_meta('_zabilo_ap_return_url'));
    }
    if ($order->get_status() !== 'pending') {
      zabilo_render_aqayepardakht_result_html(false, 'امکان پرداخت وجود ندارد', 'وضعیت فعلی این سفارش اجازه انتقال به درگاه را نمی‌دهد.', $order, (string) $order->get_meta('_zabilo_ap_return_url'));
    }
    $ref_id = trim((string) $order->get_meta('_zabilo_bp_ref_id'));
    if ($ref_id === '' || !preg_match('/^[A-Za-z0-9_-]{6,80}$/', $ref_id)) {
      zabilo_render_aqayepardakht_result_html(false, 'شناسه پرداخت یافت نشد', 'لطفاً از بخش سفارش‌ها مجدداً تلاش کنید.', $order, (string) $order->get_meta('_zabilo_ap_return_url'));
    }
    $startpay_url = 'https://bpm.shaparak.ir/pgwchannel/startpay.mellat';
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Referrer-Policy: no-referrer');
    ?><!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>انتقال به درگاه به‌پرداخت ملت - زبیلو</title>
  <style>
    body{font-family:tahoma,system-ui,sans-serif;background:#F5F7F6;color:#0F172A;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;}
    .box{background:#fff;border:1px solid #E2E8F0;border-radius:20px;padding:28px 22px;max-width:360px;width:100%;text-align:center;box-shadow:0 12px 32px rgba(15,23,42,.06);}
    .spin{width:38px;height:38px;border:3px solid #E2E8F0;border-top-color:#0F7B33;border-radius:50%;animation:sp .8s linear infinite;margin:0 auto 14px;}
    @keyframes sp{to{transform:rotate(360deg)}}
    .btn{display:none;margin-top:14px;background:#0F7B33;color:#fff;border:0;cursor:pointer;padding:12px 18px;border-radius:12px;font-weight:700;font-size:13px;font-family:inherit;}
  </style>
</head>
<body>
  <div class="box">
    <div class="spin"></div>
    <h1 style="font-size:17px;margin:0 0 8px;">در حال انتقال ایمن به درگاه به‌پرداخت ملت...</h1>
    <p style="font-size:12px;color:#475569;margin:0;">سفارش #<?php echo esc_html($order->get_order_number()); ?> — لطفاً چند لحظه صبر کنید.</p>
    <form id="zabilo-bp-form" method="POST" action="<?php echo esc_url($startpay_url); ?>">
      <input type="hidden" name="RefId" value="<?php echo esc_attr($ref_id); ?>" />
      <button type="submit" class="btn" id="zabilo-bp-fallback-btn">ورود به صفحه پرداخت به‌پرداخت ملت</button>
      <noscript><button type="submit" class="btn" style="display:inline-block">ورود به صفحه پرداخت به‌پرداخت ملت</button></noscript>
    </form>
  </div>
  <script>
    (function () {
      var submitted = false;
      function showBtn() {
        var btn = document.getElementById('zabilo-bp-fallback-btn');
        if (btn) btn.style.display = 'inline-block';
      }
      function submitNow() {
        if (submitted) return;
        submitted = true;
        var form = document.getElementById('zabilo-bp-form');
        if (form) form.submit();
      }
      setTimeout(showBtn, 2500);
      if (document.readyState === 'complete') {
        setTimeout(submitNow, 120);
      } else {
        window.addEventListener('load', function () {
          setTimeout(submitNow, 120);
        });
      }
    })();
  </script>
</body>
</html><?php
    exit;
  }

  if (!empty($_GET['zabilo_bp_callback'])) {
    if (!function_exists('wc_get_order')) {
      wp_die('ووکامرس فعال نیست.');
    }
    $oid = absint($_GET['oid'] ?? 0);
    $sig = sanitize_text_field(wp_unslash((string) ($_GET['sig'] ?? '')));
    $order = $oid > 0 ? wc_get_order($oid) : null;
    $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_bp_nonce') : '';
    $expected = $nonce !== '' ? zabilo_behpardakht_sign($oid, $nonce, 'callback') : '';
    if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
      zabilo_render_aqayepardakht_result_html(false, 'تراکنش نامعتبر است', 'امضای امنیتی بازگشت از درگاه به‌پرداخت ملت معتبر نیست.');
    }

    $return_url = (string) $order->get_meta('_zabilo_ap_return_url');
    $res_code = isset($_POST['ResCode']) ? sanitize_text_field(wp_unslash((string) $_POST['ResCode'])) : '';
    $ref_id = isset($_POST['RefId']) ? sanitize_text_field(wp_unslash((string) $_POST['RefId'])) : '';
    $sale_order_id = isset($_POST['SaleOrderId']) ? sanitize_text_field(wp_unslash((string) $_POST['SaleOrderId'])) : '';
    $sale_ref_id = isset($_POST['SaleReferenceId']) ? sanitize_text_field(wp_unslash((string) $_POST['SaleReferenceId'])) : '';
    $card_pan = isset($_POST['CardHolderPan']) ? sanitize_text_field(wp_unslash((string) $_POST['CardHolderPan'])) : '';

    $res = zabilo_behpardakht_verify_order($order, $res_code, $ref_id, $sale_order_id, $sale_ref_id, $card_pan);
    if (is_wp_error($res)) {
      zabilo_render_aqayepardakht_result_html(false, 'خطا در تایید پرداخت', $res->get_error_message(), $order, $return_url);
    }

    $verified_order = $res['order'] instanceof WC_Order ? $res['order'] : $order;
    if (!empty($res['ok'])) {
      zabilo_render_aqayepardakht_result_html(
        true,
        'پرداخت با موفقیت انجام شد',
        (string) ($res['message'] ?? 'سفارش شما با موفقیت از طریق به‌پرداخت ملت تایید شد.'),
        $verified_order,
        $return_url
      );
    }

    zabilo_render_aqayepardakht_result_html(
      false,
      'پرداخت ناموفق بود',
      (string) ($res['message'] ?? 'پرداخت در به‌پرداخت ملت انجام نشد. می‌توانید مجدداً از بخش سفارش‌ها اقدام کنید.'),
      $verified_order,
      $return_url
    );
  }
}, 1);

// ---------------------------------------------------------------------------
// ZarinPal REST API v4 Integration (server-side merchant_id, HMAC URLs, GET_LOCK)
// ---------------------------------------------------------------------------
function zabilo_zarinpal_effective_merchant_id($s = null) {
  $cfg = is_array($s) ? $s : zabilo_get_settings();
  if (!empty($cfg['zarinpal_sandbox'])) {
    $custom = trim((string) ($cfg['zarinpal_merchant_id'] ?? ''));
    return $custom !== '' ? $custom : '00000000-0000-0000-0000-000000000000';
  }
  return trim((string) ($cfg['zarinpal_merchant_id'] ?? ''));
}

function zabilo_zarinpal_is_ready($s = null) {
  $cfg = is_array($s) ? $s : zabilo_get_settings();
  if (empty($cfg['zarinpal_enabled'])) {
    return false;
  }
  $merchant = zabilo_zarinpal_effective_merchant_id($cfg);
  return strlen($merchant) >= 32;
}

function zabilo_zarinpal_error_message($code) {
  $c = (string) $code;
  $map = array(
    '-9'  => 'اطلاعات ارسالی به زرین‌پال نامعتبر است.',
    '-10' => 'کد پذیرنده (Merchant ID) یا آدرس IP سرور معتبر نیست.',
    '-11' => 'کد پذیرنده زرین‌پال در حال حاضر فعال نیست.',
    '-12' => 'تعداد تلاش‌های پرداخت بیش از حد مجاز است. لطفاً دقایقی دیگر تلاش کنید.',
    '-15' => 'درگاه زرین‌پال فروشگاه تعلیق شده است.',
    '-30' => 'اجازه دسترسی به سرویس تسویه برای این پذیرنده وجود ندارد.',
    '-50' => 'مبلغ پرداخت‌شده با مبلغ سفارش مطابقت ندارد.',
    '-51' => 'پرداخت ناموفق بوده یا توسط کاربر لغو شده است.',
    '-52' => 'خطای غیرمنتظره در درگاه زرین‌پال رخ داده است.',
    '-53' => 'کد پذیرنده برای این تراکنش نامعتبر است.',
    '-54' => 'کد پیگیری (Authority) زرین‌پال نامعتبر است.',
  );
  if (isset($map[$c])) {
    return $map[$c];
  }
  return $c !== '' ? ('خطا در ارتباط با درگاه زرین‌پال (کد ' . $c . ').') : 'خطا در ارتباط با درگاه پرداخت زرین‌پال.';
}

function zabilo_zarinpal_sign($order_id, $nonce, $purpose) {
  return hash_hmac('sha256', 'zp|' . $purpose . '|' . absint($order_id) . '|' . (string) $nonce, zabilo_get_signing_secret());
}

function zabilo_zarinpal_start_url($order_id, $nonce) {
  return add_query_arg(array(
    'zabilo_zp_start' => '1',
    'oid'             => absint($order_id),
    'sig'             => zabilo_zarinpal_sign($order_id, $nonce, 'start'),
  ), home_url('/'));
}

function zabilo_zarinpal_callback_url($order_id, $nonce) {
  return add_query_arg(array(
    'zabilo_zp_callback' => '1',
    'oid'                => absint($order_id),
    'sig'                => zabilo_zarinpal_sign($order_id, $nonce, 'callback'),
  ), home_url('/'));
}

function zabilo_zarinpal_create_transaction(WC_Order $order, $amount_toman, $raw_return_url = '') {
  $s = zabilo_get_settings();
  if (!zabilo_zarinpal_is_ready($s)) {
    return new WP_Error('zp_not_ready', 'درگاه پرداخت آنلاین زرین‌پال فعال نیست.', array('status' => 422));
  }

  $amount = (int) round((float) $amount_toman);
  if ($amount < 1000 || $amount > 400000000) {
    return new WP_Error('zp_amount_range', 'مبلغ پرداخت آنلاین باید بین ۱,۰۰۰ تا ۴۰۰,۰۰۰,۰۰۰ تومان باشد.', array('status' => 422));
  }

  $nonce = (string) $order->get_meta('_zabilo_zp_nonce');
  if (strlen($nonce) < 16) {
    $nonce = wp_generate_password(24, false, false);
    $order->update_meta_data('_zabilo_zp_nonce', $nonce);
  }

  $clean_return = zabilo_aqayepardakht_sanitize_return_url($raw_return_url);
  if ($clean_return !== '') {
    $order->update_meta_data('_zabilo_ap_return_url', $clean_return);
  }

  $sandbox = !empty($s['zarinpal_sandbox']);
  $api_base = $sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
  $callback_url = zabilo_zarinpal_callback_url($order->get_id(), $nonce);

  $metadata = array(
    'order_id' => (string) $order->get_order_number(),
  );
  $phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
  if (preg_match('/^09\d{9}$/', $phone)) {
    $metadata['mobile'] = $phone;
  }
  $email = (string) $order->get_billing_email();
  if ($email !== '' && is_email($email) && strpos($email, '@customer.') === false) {
    $metadata['email'] = $email;
  }

  $body = array(
    'merchant_id'  => zabilo_zarinpal_effective_merchant_id($s),
    'amount'       => $amount,
    'currency'     => 'IRT',
    'callback_url' => $callback_url,
    'description'  => 'پرداخت سفارش #' . $order->get_order_number() . ' در فروشگاه زبیلو',
    'metadata'     => $metadata,
  );

  $resp = wp_remote_post($api_base . '/pg/v4/payment/request.json', array(
    'timeout'     => 15,
    'headers'     => array(
      'Content-Type' => 'application/json; charset=utf-8',
      'Accept'       => 'application/json',
    ),
    'body'        => wp_json_encode($body),
    'data_format' => 'body',
  ));

  if (is_wp_error($resp)) {
    return new WP_Error('zp_network_error', 'عدم دسترسی به سرور درگاه زرین‌پال. لطفاً دقایقی دیگر تلاش کنید.', array('status' => 502));
  }

  $raw_body = (string) wp_remote_retrieve_body($resp);
  $decoded = json_decode($raw_body, true);
  $data = (is_array($decoded) && isset($decoded['data']) && is_array($decoded['data'])) ? $decoded['data'] : array();
  $errors = (is_array($decoded) && isset($decoded['errors']) && is_array($decoded['errors'])) ? $decoded['errors'] : array();
  $resp_code = isset($data['code']) ? (int) $data['code'] : (isset($errors['code']) ? (int) $errors['code'] : 0);
  $authority = isset($data['authority']) ? sanitize_text_field((string) $data['authority']) : '';

  if ($resp_code !== 100 || $authority === '') {
    return new WP_Error('zp_create_failed', zabilo_zarinpal_error_message($resp_code), array('status' => 422));
  }

  $start_url = zabilo_zarinpal_start_url($order->get_id(), $nonce);

  $order->update_meta_data('_zabilo_gateway_provider', 'zarinpal');
  $order->update_meta_data('_zabilo_zp_authority', $authority);
  $order->update_meta_data('_zabilo_zp_amount_toman', (string) $amount);
  $order->update_meta_data('_zabilo_zp_sandbox', $sandbox ? '1' : '0');
  $order->update_meta_data('_zabilo_payment_url', $start_url);
  $order->update_meta_data('_zabilo_ap_last_attempt_ts', (string) time());
  $order->set_transaction_id($authority);
  $order->save();

  return array(
    'required'   => true,
    'provider'   => 'zarinpal',
    'transid'    => $authority,
    'amount'     => $amount,
    'sandbox'    => $sandbox,
    'paymentUrl' => $start_url,
  );
}

function zabilo_zarinpal_verify_order(WC_Order $order, $incoming_authority = '', $incoming_status = '') {
  global $wpdb;
  $oid = (int) $order->get_id();
  $lock_name = 'zabilo_zp_verify_' . $oid;
  $got_lock = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 5)', $lock_name));
  if ((string) $got_lock !== '1') {
    return new WP_Error('zp_verify_busy', 'تراکنش این سفارش در حال بررسی است. لطفاً چند ثانیه صبر کنید.', array('status' => 409));
  }

  try {
    $fresh = wc_get_order($oid);
    if (!($fresh instanceof WC_Order)) {
      return new WP_Error('zp_order_missing', 'سفارش مورد نظر یافت نشد.', array('status' => 404));
    }

    if ($fresh->is_paid() || in_array($fresh->get_status(), array('processing', 'completed'), true)) {
      return array(
        'ok'      => true,
        'paid'    => true,
        'message' => 'این سفارش قبلاً با موفقیت پرداخت و تایید شده است.',
        'order'   => $fresh,
      );
    }

    $stored_authority = trim((string) $fresh->get_meta('_zabilo_zp_authority'));
    if ($stored_authority === '') {
      return new WP_Error('zp_missing_authority', 'شناسه پرداخت زرین‌پال برای این سفارش ثبت نشده است.', array('status' => 404));
    }

    $clean_incoming = trim((string) $incoming_authority);
    if ($clean_incoming !== '' && !hash_equals($stored_authority, $clean_incoming)) {
      return new WP_Error('zp_authority_mismatch', 'کد Authority بازگشتی با تراکنش ثبت‌شده سفارش مطابقت ندارد.', array('status' => 400));
    }

    $status_norm = strtoupper(trim((string) $incoming_status));
    if ($status_norm !== '' && $status_norm !== 'OK') {
      return array(
        'ok'      => false,
        'paid'    => false,
        'message' => 'پرداخت توسط کاربر لغو شد یا ناموفق بود.',
        'order'   => $fresh,
      );
    }

    $amount = (int) round((float) $fresh->get_meta('_zabilo_zp_amount_toman'));
    if ($amount < 1000) {
      $amount = (int) round((float) $fresh->get_total());
    }

    $s = zabilo_get_settings();
    $is_sandbox = $fresh->get_meta('_zabilo_zp_sandbox') === '1';
    $api_base = $is_sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';

    $verify_resp = wp_remote_post($api_base . '/pg/v4/payment/verify.json', array(
      'timeout'     => 15,
      'headers'     => array(
        'Content-Type' => 'application/json; charset=utf-8',
        'Accept'       => 'application/json',
      ),
      'body'        => wp_json_encode(array(
        'merchant_id' => zabilo_zarinpal_effective_merchant_id($s),
        'amount'      => $amount,
        'authority'   => $stored_authority,
      )),
      'data_format' => 'body',
    ));

    if (is_wp_error($verify_resp)) {
      return new WP_Error('zp_verify_gateway_error', 'عدم دسترسی موقت به زرین‌پال برای تایید پرداخت.', array('status' => 502));
    }

    $raw_body = (string) wp_remote_retrieve_body($verify_resp);
    $decoded = json_decode($raw_body, true);
    $data = (is_array($decoded) && isset($decoded['data']) && is_array($decoded['data'])) ? $decoded['data'] : array();
    $errors = (is_array($decoded) && isset($decoded['errors']) && is_array($decoded['errors'])) ? $decoded['errors'] : array();
    $v_code = isset($data['code']) ? (int) $data['code'] : (isset($errors['code']) ? (int) $errors['code'] : 0);

    if ($v_code === 100 || $v_code === 101) {
      $ref_id = isset($data['ref_id']) ? sanitize_text_field((string) $data['ref_id']) : '';
      $card_pan = isset($data['card_pan']) ? sanitize_text_field((string) $data['card_pan']) : '';
      if ($ref_id !== '') {
        $fresh->update_meta_data('_zabilo_zp_ref_id', $ref_id);
        $fresh->update_meta_data('_zabilo_ap_tracking_number', $ref_id);
      }
      if ($card_pan !== '') {
        $fresh->update_meta_data('_zabilo_zp_card_pan', $card_pan);
        $fresh->update_meta_data('_zabilo_ap_cardnumber', $card_pan);
      }
      $fresh->update_meta_data('_zabilo_gateway_verified_at', gmdate('c'));
      $fresh->payment_complete($ref_id !== '' ? $ref_id : $stored_authority);
      $fresh->update_status('processing', 'پرداخت آنلاین با موفقیت از طریق زرین‌پال تایید شد.' . ($ref_id !== '' ? (' کد پیگیری: ' . $ref_id) : ''));
      $fresh->save();

      zabilo_maybe_reward_referral_on_first_order($fresh);

      return array(
        'ok'      => true,
        'paid'    => true,
        'message' => 'پرداخت شما با موفقیت تایید شد و سفارش وارد مرحله آماده‌سازی گردید.',
        'order'   => $fresh,
      );
    }

    if ($v_code === -52 || $v_code === -12) {
      return new WP_Error('zp_verify_gateway_error', zabilo_zarinpal_error_message($v_code), array('status' => 502));
    }

    return array(
      'ok'      => false,
      'paid'    => false,
      'message' => zabilo_zarinpal_error_message($v_code),
      'order'   => $fresh,
    );
  } finally {
    $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
  }
}

// ---------------------------------------------------------------------------
// Behpardakht Mellat (Bank Mellat) SOAP 1.1 Integration
// Uses wp_remote_post over HTTPS (no ext-soap dependency), Toman -> Rial (* 10),
// HMAC-signed start/callback URLs, and atomic bpVerifyRequest + bpSettleRequest
// ---------------------------------------------------------------------------
function zabilo_behpardakht_is_ready($s = null) {
  $cfg = is_array($s) ? $s : zabilo_get_settings();
  if (empty($cfg['behpardakht_enabled'])) {
    return false;
  }
  $terminal_id = trim((string) ($cfg['behpardakht_terminal_id'] ?? ''));
  $username = trim((string) ($cfg['behpardakht_username'] ?? ''));
  $password = (string) ($cfg['behpardakht_password'] ?? '');
  return $terminal_id !== '' && $username !== '' && $password !== '';
}

function zabilo_behpardakht_error_message($code) {
  $c = trim((string) $code);
  $map = array(
    '11'  => 'شماره کارت نامعتبر است.',
    '12'  => 'موجودی حساب کافی نیست.',
    '13'  => 'رمز دوم کارت اشتباه است.',
    '14'  => 'تعداد دفعات وارد کردن رمز بیش از حد مجاز است.',
    '15'  => 'کارت نامعتبر است.',
    '16'  => 'دفعات برداشت وجه بیش از حد مجاز است.',
    '17'  => 'کاربر از انجام تراکنش منصرف شده است.',
    '18'  => 'تاریخ انقضای کارت گذشته است.',
    '19'  => 'مبلغ برداشت وجه بیش از حد مجاز است.',
    '21'  => 'پذیرنده به‌پرداخت ملت نامعتبر است.',
    '23'  => 'خطای امنیتی در درگاه رخ داده است.',
    '24'  => 'اطلاعات کاربری پذیرنده به‌پرداخت ملت نامعتبر است.',
    '25'  => 'مبلغ تراکنش نامعتبر است.',
    '31'  => 'پاسخ بانک نامعتبر است.',
    '32'  => 'فرمت اطلاعات وارد شده صحیح نمی‌باشد.',
    '33'  => 'حساب بانکی نامعتبر است.',
    '34'  => 'خطای سیستمی در درگاه بانکی رخ داده است.',
    '35'  => 'تاریخ نامعتبر است.',
    '41'  => 'شماره درخواست تکراری است. لطفاً مجدداً تلاش کنید.',
    '42'  => 'تراکنش فروش یافت نشد.',
    '43'  => 'قبلاً درخواست تایید این تراکنش ثبت شده است.',
    '44'  => 'درخواست تایید تراکنش یافت نشد.',
    '45'  => 'تراکنش قبلاً تسویه شده است.',
    '46'  => 'تراکنش تسویه نشده است.',
    '47'  => 'تراکنش تسویه یافت نشد.',
    '48'  => 'تراکنش برگشت داده شده است.',
    '49'  => 'تراکنش بازپرداخت یافت نشد.',
    '51'  => 'تراکنش تکراری است.',
    '54'  => 'تراکنش مرجع موجود نیست.',
    '55'  => 'تراکنش نامعتبر است.',
    '61'  => 'خطا در واریز وجه رخ داده است.',
    '111' => 'صادرکننده کارت نامعتبر است.',
    '112' => 'خطای سوئیچ صادرکننده کارت.',
    '113' => 'پاسخی از صادرکننده کارت دریافت نشد.',
    '114' => 'دارنده کارت مجاز به انجام این تراکنش نیست.',
    '412' => 'شناسه قبض نادرست است.',
    '413' => 'شناسه پرداخت نادرست است.',
    '414' => 'سازمان صادرکننده قبض نامعتبر است.',
    '415' => 'زمان جلسه کاری درگاه به پایان رسیده است.',
    '416' => 'خطا در ثبت اطلاعات.',
    '417' => 'شناسه پرداخت‌کننده نامعتبر است.',
    '418' => 'اشکال در تعریف اطلاعات مشتری.',
    '419' => 'تعداد دفعات ورود اطلاعات از حد مجاز گذشته است.',
    '421' => 'آدرس IP سرور فروشگاه در پنل به‌پرداخت ملت مجاز نیست.',
  );
  if (isset($map[$c])) {
    return $map[$c];
  }
  return $c !== '' ? ('خطا در ارتباط با درگاه به‌پرداخت ملت (کد ' . $c . ').') : 'خطا در ارتباط با درگاه پرداخت به‌پرداخت ملت.';
}

function zabilo_behpardakht_sign($order_id, $nonce, $purpose) {
  return hash_hmac('sha256', 'bp|' . $purpose . '|' . absint($order_id) . '|' . (string) $nonce, zabilo_get_signing_secret());
}

function zabilo_behpardakht_start_url($order_id, $nonce) {
  return add_query_arg(array(
    'zabilo_bp_start' => '1',
    'oid'             => absint($order_id),
    'sig'             => zabilo_behpardakht_sign($order_id, $nonce, 'start'),
  ), home_url('/'));
}

function zabilo_behpardakht_callback_url($order_id, $nonce) {
  return add_query_arg(array(
    'zabilo_bp_callback' => '1',
    'oid'                => absint($order_id),
    'sig'                => zabilo_behpardakht_sign($order_id, $nonce, 'callback'),
  ), home_url('/'));
}

function zabilo_behpardakht_xml_escape($value) {
  return htmlspecialchars((string) $value, ENT_XML1 | ENT_QUOTES, 'UTF-8');
}

function zabilo_behpardakht_soap_call($method, array $params) {
  $allowed_methods = array('bpPayRequest', 'bpVerifyRequest', 'bpSettleRequest', 'bpReversalRequest');
  if (!in_array($method, $allowed_methods, true)) {
    return new WP_Error('bp_invalid_method', 'متد درخواستی به‌پرداخت ملت نامعتبر است.', array('status' => 500));
  }

  $clean_params = array();
  foreach ($params as $key => $val) {
    $safe_key = preg_replace('/[^A-Za-z0-9_]/', '', (string) $key);
    if ($safe_key === '') {
      continue;
    }
    $clean_params[$safe_key] = $val;
  }

  // Prefer native PHP SoapClient when ext-soap is available for exact WSDL type & namespace compliance
  if (class_exists('SoapClient')) {
    try {
      $old_socket_timeout = @ini_get('default_socket_timeout');
      @ini_set('default_socket_timeout', '18');
      $client = new \SoapClient('https://bpm.shaparak.ir/pgwchannel/services/pgw?wsdl', array(
        'connection_timeout' => 15,
        'exceptions'         => true,
        'cache_wsdl'         => defined('WSDL_CACHE_BOTH') ? WSDL_CACHE_BOTH : 0,
        'trace'              => false,
      ));
      $result = $client->__soapCall($method, array($clean_params), array(
        'namespace' => 'http://interfaces.core.sw.bps.com/',
      ));
      if ($old_socket_timeout !== false) {
        @ini_set('default_socket_timeout', (string) $old_socket_timeout);
      }
      if (is_object($result) && isset($result->return)) {
        return trim((string) $result->return);
      }
      if (is_string($result) || is_numeric($result)) {
        return trim((string) $result);
      }
      return new WP_Error('bp_parse_error', 'پاسخ دریافتی از درگاه به‌پرداخت ملت قابل خواندن نبود.', array('status' => 502));
    } catch (\Throwable $e) {
      if (isset($old_socket_timeout) && $old_socket_timeout !== false) {
        @ini_set('default_socket_timeout', (string) $old_socket_timeout);
      }
      $err_msg = sanitize_text_field((string) $e->getMessage());
      if (defined('WP_DEBUG') && WP_DEBUG) {
        error_log('[Zabilo Behpardakht] SoapClient ' . $method . ' error: ' . $err_msg);
      }
      return new WP_Error(
        'bp_network_error',
        'خطا در ارتباط با درگاه به‌پرداخت ملت' . ($err_msg !== '' ? (' (' . mb_substr($err_msg, 0, 120) . ')') : '. لطفاً دقایقی دیگر تلاش کنید.'),
        array('status' => 502)
      );
    }
  }

  // Fallback: raw SOAP 1.1 envelope over wp_remote_post when ext-soap is unavailable
  $param_xml = '';
  foreach ($clean_params as $safe_key => $val) {
    $param_xml .= '<' . $safe_key . '>' . zabilo_behpardakht_xml_escape($val) . '</' . $safe_key . '>';
  }

  $envelope = '<?xml version="1.0" encoding="utf-8"?>'
    . '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:int="http://interfaces.core.sw.bps.com/">'
    . '<soapenv:Header/>'
    . '<soapenv:Body>'
    . '<int:' . $method . '>' . $param_xml . '</int:' . $method . '>'
    . '</soapenv:Body>'
    . '</soapenv:Envelope>';

  $resp = wp_remote_post('https://bpm.shaparak.ir/pgwchannel/services/pgw', array(
    'timeout'     => 20,
    'sslverify'   => true,
    'headers'     => array(
      'Content-Type'  => 'text/xml; charset=utf-8',
      'Accept'        => 'text/xml',
      'Cache-Control' => 'no-cache',
      'SOAPAction'    => '""',
    ),
    'body'        => $envelope,
    'data_format' => 'body',
  ));

  if (is_wp_error($resp)) {
    $wp_err_msg = sanitize_text_field((string) $resp->get_error_message());
    if (defined('WP_DEBUG') && WP_DEBUG) {
      error_log('[Zabilo Behpardakht] HTTP ' . $method . ' error: ' . $wp_err_msg);
    }
    return new WP_Error(
      'bp_network_error',
      'عدم دسترسی به سرور درگاه به‌پرداخت ملت' . ($wp_err_msg !== '' ? (' (' . mb_substr($wp_err_msg, 0, 120) . ')') : '. لطفاً دقایقی دیگر تلاش کنید.'),
      array('status' => 502)
    );
  }

  $status_code = (int) wp_remote_retrieve_response_code($resp);
  $raw_body = (string) wp_remote_retrieve_body($resp);
  if (preg_match('/<(?:[A-Za-z0-9_]+:)?return[^>]*>(.*?)<\/(?:[A-Za-z0-9_]+:)?return>/si', $raw_body, $matches)) {
    return trim(html_entity_decode($matches[1], ENT_XML1 | ENT_QUOTES, 'UTF-8'));
  }

  if (preg_match('/<(?:[A-Za-z0-9_]+:)?faultstring[^>]*>(.*?)<\/(?:[A-Za-z0-9_]+:)?faultstring>/si', $raw_body, $fault_matches)) {
    $fault = sanitize_text_field(html_entity_decode($fault_matches[1], ENT_XML1 | ENT_QUOTES, 'UTF-8'));
    if (defined('WP_DEBUG') && WP_DEBUG) {
      error_log('[Zabilo Behpardakht] SOAP fault ' . $method . ': ' . $fault);
    }
    return new WP_Error(
      'bp_soap_fault',
      'خطای درگاه به‌پرداخت ملت: ' . mb_substr($fault, 0, 140),
      array('status' => 502)
    );
  }

  if (defined('WP_DEBUG') && WP_DEBUG) {
    error_log('[Zabilo Behpardakht] Unexpected HTTP ' . $status_code . ' for ' . $method);
  }
  return new WP_Error(
    'bp_parse_error',
    'پاسخ دریافتی از درگاه به‌پرداخت ملت نامعتبر بود' . ($status_code > 0 ? (' (کد HTTP ' . $status_code . ')') : '') . '.',
    array('status' => 502)
  );
}

function zabilo_behpardakht_create_transaction(WC_Order $order, $amount_toman, $raw_return_url = '') {
  $s = zabilo_get_settings();
  if (!zabilo_behpardakht_is_ready($s)) {
    return new WP_Error('bp_not_ready', 'درگاه پرداخت آنلاین به‌پرداخت ملت فعال نیست.', array('status' => 422));
  }

  $amount = (int) round((float) $amount_toman);
  if ($amount < 1000 || $amount > 400000000) {
    return new WP_Error('bp_amount_range', 'مبلغ پرداخت آنلاین باید بین ۱,۰۰۰ تا ۴۰۰,۰۰۰,۰۰۰ تومان باشد.', array('status' => 422));
  }
  $amount_rial = $amount * 10;

  $nonce = (string) $order->get_meta('_zabilo_bp_nonce');
  if (strlen($nonce) < 16) {
    $nonce = wp_generate_password(24, false, false);
    $order->update_meta_data('_zabilo_bp_nonce', $nonce);
  }

  $clean_return = zabilo_aqayepardakht_sanitize_return_url($raw_return_url);
  if ($clean_return !== '') {
    $order->update_meta_data('_zabilo_ap_return_url', $clean_return);
  }

  $prev_sale_oid = (int) $order->get_meta('_zabilo_bp_sale_order_id');
  $sale_order_id = (absint($order->get_id()) * 100000) + (time() % 100000);
  if ($prev_sale_oid > 0 && $sale_order_id <= $prev_sale_oid) {
    $sale_order_id = $prev_sale_oid + 1;
  }

  try {
    $tehran_dt = new \DateTime('now', new \DateTimeZone('Asia/Tehran'));
    $local_date = $tehran_dt->format('Ymd');
    $local_time = $tehran_dt->format('His');
  } catch (\Throwable $e) {
    $local_date = gmdate('Ymd');
    $local_time = gmdate('His');
  }

  $callback_url = zabilo_behpardakht_callback_url($order->get_id(), $nonce);
  $terminal_digits = preg_replace('/\D+/', '', trim((string) ($s['behpardakht_terminal_id'] ?? '')));
  if ($terminal_digits === '') {
    return new WP_Error('bp_terminal_invalid', 'شماره ترمینال به‌پرداخت ملت معتبر نیست. لطفاً در تنظیمات افزونه فقط عدد وارد کنید.', array('status' => 422));
  }
  $pay_res = zabilo_behpardakht_soap_call('bpPayRequest', array(
    'terminalId'     => $terminal_digits,
    'userName'       => trim((string) ($s['behpardakht_username'] ?? '')),
    'userPassword'   => trim((string) ($s['behpardakht_password'] ?? '')),
    'orderId'        => (string) $sale_order_id,
    'amount'         => (string) $amount_rial,
    'localDate'      => $local_date,
    'localTime'      => $local_time,
    'additionalData' => 'Zabilo #' . $order->get_order_number(),
    'callBackUrl'    => $callback_url,
    'payerId'        => '0',
  ));

  if (is_wp_error($pay_res)) {
    return $pay_res;
  }

  $parts = explode(',', $pay_res, 2);
  $res_code = trim((string) ($parts[0] ?? ''));
  $ref_id = isset($parts[1]) ? sanitize_text_field(trim((string) $parts[1])) : '';

  if ($res_code !== '0' || $ref_id === '') {
    return new WP_Error('bp_create_failed', zabilo_behpardakht_error_message($res_code), array('status' => 422));
  }

  $start_url = zabilo_behpardakht_start_url($order->get_id(), $nonce);

  $order->update_meta_data('_zabilo_gateway_provider', 'behpardakht');
  $order->update_meta_data('_zabilo_bp_ref_id', $ref_id);
  $order->update_meta_data('_zabilo_bp_sale_order_id', (string) $sale_order_id);
  $order->update_meta_data('_zabilo_bp_amount_toman', (string) $amount);
  $order->update_meta_data('_zabilo_bp_amount_rial', (string) $amount_rial);
  $order->update_meta_data('_zabilo_payment_url', $start_url);
  $order->update_meta_data('_zabilo_ap_last_attempt_ts', (string) time());
  $order->set_transaction_id($ref_id);
  $order->save();

  return array(
    'required'   => true,
    'provider'   => 'behpardakht',
    'transid'    => $ref_id,
    'amount'     => $amount,
    'sandbox'    => false,
    'paymentUrl' => $start_url,
  );
}

function zabilo_behpardakht_verify_order(
  WC_Order $order,
  $incoming_res_code = '',
  $incoming_ref_id = '',
  $incoming_sale_order_id = '',
  $incoming_sale_ref_id = '',
  $incoming_card_pan = ''
) {
  global $wpdb;
  $oid = (int) $order->get_id();
  $lock_name = 'zabilo_bp_verify_' . $oid;
  $got_lock = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 5)', $lock_name));
  if ((string) $got_lock !== '1') {
    return new WP_Error('bp_verify_busy', 'تراکنش این سفارش در حال بررسی است. لطفاً چند ثانیه صبر کنید.', array('status' => 409));
  }

  try {
    $fresh = wc_get_order($oid);
    if (!($fresh instanceof WC_Order)) {
      return new WP_Error('bp_order_missing', 'سفارش مورد نظر یافت نشد.', array('status' => 404));
    }

    if ($fresh->is_paid() || in_array($fresh->get_status(), array('processing', 'completed'), true)) {
      return array(
        'ok'      => true,
        'paid'    => true,
        'message' => 'این سفارش قبلاً با موفقیت پرداخت و تایید شده است.',
        'order'   => $fresh,
      );
    }

    $stored_ref_id = trim((string) $fresh->get_meta('_zabilo_bp_ref_id'));
    $stored_sale_oid = trim((string) $fresh->get_meta('_zabilo_bp_sale_order_id'));
    if ($stored_ref_id === '' || $stored_sale_oid === '') {
      return new WP_Error('bp_missing_ref', 'شناسه پرداخت به‌پرداخت ملت برای این سفارش ثبت نشده است.', array('status' => 404));
    }

    $clean_in_ref = trim((string) $incoming_ref_id);
    if ($clean_in_ref !== '' && !hash_equals($stored_ref_id, $clean_in_ref)) {
      return new WP_Error('bp_ref_mismatch', 'شناسه RefId بازگشتی با تراکنش ثبت‌شده سفارش مطابقت ندارد.', array('status' => 400));
    }

    $clean_in_soid = trim((string) $incoming_sale_order_id);
    if ($clean_in_soid !== '' && !hash_equals($stored_sale_oid, $clean_in_soid)) {
      return new WP_Error('bp_order_mismatch', 'شماره سفارش بازگشتی با تراکنش ثبت‌شده مطابقت ندارد.', array('status' => 400));
    }

    $clean_sale_ref = preg_replace('/\D+/', '', trim((string) $incoming_sale_ref_id));
    if ($clean_sale_ref === '') {
      $clean_sale_ref = preg_replace('/\D+/', '', trim((string) $fresh->get_meta('_zabilo_bp_sale_reference_id')));
    }
    $clean_card_pan = sanitize_text_field(trim((string) $incoming_card_pan));
    if ($clean_card_pan !== '') {
      $fresh->update_meta_data('_zabilo_bp_card_pan', $clean_card_pan);
      $fresh->update_meta_data('_zabilo_ap_cardnumber', $clean_card_pan);
    }
    if ($clean_sale_ref !== '') {
      $fresh->update_meta_data('_zabilo_bp_sale_reference_id', $clean_sale_ref);
      $fresh->save();
    }

    $res_code = trim((string) $incoming_res_code);
    if ($res_code !== '' && $res_code !== '0') {
      return array(
        'ok'      => false,
        'paid'    => false,
        'message' => zabilo_behpardakht_error_message($res_code),
        'order'   => $fresh,
      );
    }

    if ($clean_sale_ref === '') {
      return array(
        'ok'      => false,
        'paid'    => false,
        'message' => 'شماره مرجع بانکی (SaleReferenceId) از درگاه به‌پرداخت ملت دریافت نشد.',
        'order'   => $fresh,
      );
    }

    $s = zabilo_get_settings();
    if (!zabilo_behpardakht_is_ready($s)) {
      return new WP_Error('bp_verify_gateway_error', 'تنظیمات درگاه به‌پرداخت ملت در سرور کامل نیست.', array('status' => 502));
    }

    $common_params = array(
      'terminalId'      => preg_replace('/\D+/', '', trim((string) ($s['behpardakht_terminal_id'] ?? ''))),
      'userName'        => trim((string) ($s['behpardakht_username'] ?? '')),
      'userPassword'    => trim((string) ($s['behpardakht_password'] ?? '')),
      'orderId'         => $stored_sale_oid,
      'saleOrderId'     => $stored_sale_oid,
      'saleReferenceId' => $clean_sale_ref,
    );

    $verify_res = zabilo_behpardakht_soap_call('bpVerifyRequest', $common_params);
    if (is_wp_error($verify_res)) {
      return new WP_Error('bp_verify_gateway_error', 'عدم دسترسی موقت به به‌پرداخت ملت برای تایید پرداخت.', array('status' => 502));
    }

    $v_code = trim((string) $verify_res);
    if ($v_code !== '0' && $v_code !== '43') {
      return array(
        'ok'      => false,
        'paid'    => false,
        'message' => zabilo_behpardakht_error_message($v_code),
        'order'   => $fresh,
      );
    }

    $settle_res = zabilo_behpardakht_soap_call('bpSettleRequest', $common_params);
    if (is_wp_error($settle_res)) {
      return new WP_Error('bp_verify_gateway_error', 'تراکنش تایید شد اما ارتباط برای تسویه نهایی موقتاً برقرار نشد. لطفاً چند لحظه دیگر وضعیت پرداخت را بررسی کنید.', array('status' => 502));
    }

    $s_code = trim((string) $settle_res);
    if ($s_code !== '0' && $s_code !== '45') {
      zabilo_behpardakht_soap_call('bpReversalRequest', $common_params);
      return new WP_Error('bp_verify_gateway_error', zabilo_behpardakht_error_message($s_code), array('status' => 502));
    }

    $fresh->update_meta_data('_zabilo_bp_sale_reference_id', $clean_sale_ref);
    $fresh->update_meta_data('_zabilo_ap_tracking_number', $clean_sale_ref);
    $fresh->update_meta_data('_zabilo_gateway_verified_at', gmdate('c'));
    $fresh->payment_complete($clean_sale_ref);
    $fresh->update_status('processing', 'پرداخت آنلاین با موفقیت از طریق به‌پرداخت ملت تایید و تسویه شد. کد مرجع: ' . $clean_sale_ref);
    $fresh->save();

    zabilo_maybe_reward_referral_on_first_order($fresh);

    return array(
      'ok'      => true,
      'paid'    => true,
      'message' => 'پرداخت شما با موفقیت تایید شد و سفارش وارد مرحله آماده‌سازی گردید.',
      'order'   => $fresh,
    );
  } finally {
    $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
  }
}
