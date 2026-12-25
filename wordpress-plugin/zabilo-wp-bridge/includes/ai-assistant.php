<?php
/**
 * Zabilo AI Shopping Assistant Module (OpenAI-compatible / GapGPT API)
 * Keeps API keys strictly server-side, verifies every suggested item against
 * real in-stock WooCommerce products and prices, attaches real cheaper same-category
 * alternatives, and enforces per-user/IP daily rate limits.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_get_ai_settings() {
  $defaults = array(
    'enabled'           => false,
    'base_url'          => 'https://api.gapgpt.app/v1',
    'api_key'           => '',
    'model'             => 'gpt-4o-mini',
    'daily_limit'       => 15,
    'max_catalog_items' => 260,
  );
  $saved = get_option(ZABILO_AI_SETTINGS_OPTION, array());
  if (!is_array($saved)) {
    $saved = array();
  }
  $merged = wp_parse_args($saved, $defaults);
  $merged['enabled'] = !empty($merged['enabled']);
  $merged['base_url'] = zabilo_normalize_ai_base_url((string) ($merged['base_url'] ?? 'https://api.gapgpt.app/v1'));
  $merged['api_key'] = trim((string) ($merged['api_key'] ?? ''));
  $model = sanitize_text_field((string) ($merged['model'] ?? 'gpt-4o-mini'));
  $merged['model'] = $model !== '' ? $model : 'gpt-4o-mini';
  $merged['daily_limit'] = max(1, min(200, (int) ($merged['daily_limit'] ?? 15)));
  $merged['max_catalog_items'] = max(30, min(400, (int) ($merged['max_catalog_items'] ?? 260)));
  return $merged;
}

function zabilo_normalize_ai_base_url($raw_url) {
  $clean = trim((string) $raw_url);
  $clean = rtrim($clean, '/');
  if ($clean === '') {
    return 'https://api.gapgpt.app/v1';
  }
  $parsed = wp_parse_url($clean);
  if (!is_array($parsed) || empty($parsed['scheme']) || strtolower((string) $parsed['scheme']) !== 'https' || empty($parsed['host'])) {
    return 'https://api.gapgpt.app/v1';
  }
  // Remove trailing /chat/completions if pasted accidentally
  $clean = preg_replace('#/chat/completions$#i', '', $clean);
  $clean = rtrim((string) $clean, '/');
  if (!preg_match('#/v\d+$#i', $clean)) {
    $clean .= '/v1';
  }
  return $clean;
}

function zabilo_is_ai_assistant_ready($cfg = null) {
  $s = is_array($cfg) ? $cfg : zabilo_get_ai_settings();
  return !empty($s['enabled']) && !empty($s['api_key']) && !empty($s['base_url']);
}

function zabilo_extract_budget_toman_from_text($text) {
  $str = (string) $text;
  $fa = array('۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩');
  $en = array('0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9');
  $str = str_replace($fa, $en, $str);
  $word_nums = array(
    'نیم' => '0.5',
    'یک'  => '1',
    'یه'  => '1',
    'دو'  => '2',
    'سه'  => '3',
    'چهار'=> '4',
    'پنج' => '5',
    'شش'  => '6',
    'هفت' => '7',
    'هشت' => '8',
    'نه'  => '9',
    'ده'  => '10',
  );
  foreach ($word_nums as $w => $d) {
    $str = preg_replace('/(?<![a-zآ-ی])' . preg_quote($w, '/') . '\s+(میلیون|ملیون|هزار)/u', $d . ' $1', $str);
  }
  if (preg_match('/(\d+(?:[.,]\d+)?)\s*(میلیون|ملیون)/u', $str, $m)) {
    $num = (float) str_replace(',', '.', $m[1]);
    if ($num > 0 && $num <= 500) {
      return (int) round($num * 1000000);
    }
  }
  if (preg_match('/(\d+(?:[.,]\d+)?)\s*هزار/u', $str, $m)) {
    $num = (float) str_replace(',', '.', $m[1]);
    if ($num > 0 && $num <= 500000) {
      return (int) round($num * 1000);
    }
  }
  if (preg_match('/(\d{1,3}(?:,\d{3})+|\d{5,9})\s*(تومان|تومن)/u', $str, $m)) {
    $num = (int) str_replace(',', '', $m[1]);
    if ($num >= 10000) {
      return $num;
    }
  }
  return 0;
}

function zabilo_extract_json_object_from_text($text) {
  $raw = trim((string) $text);
  if ($raw === '') {
    return null;
  }
  $raw = preg_replace('/^```(?:json)?\s*/i', '', $raw);
  $raw = preg_replace('/\s*```$/', '', $raw);
  $decoded = json_decode(trim((string) $raw), true);
  if (is_array($decoded)) {
    return $decoded;
  }
  $start = strpos($raw, '{');
  $end = strrpos($raw, '}');
  if ($start !== false && $end !== false && $end > $start) {
    $slice = substr($raw, $start, $end - $start + 1);
    $decoded = json_decode($slice, true);
    if (is_array($decoded)) {
      return $decoded;
    }
  }
  return null;
}

function zabilo_call_openai_compatible_chat(array $messages, $cfg = null, $use_json_mode = true) {
  $s = is_array($cfg) ? $cfg : zabilo_get_ai_settings();
  $api_key = trim((string) ($s['api_key'] ?? ''));
  $base_url = zabilo_normalize_ai_base_url((string) ($s['base_url'] ?? ''));
  $model = trim((string) ($s['model'] ?? 'gpt-4o-mini')) ?: 'gpt-4o-mini';

  if ($api_key === '') {
    return new WP_Error('ai_not_configured', 'کلید API دستیار هوشمند تنظیم نشده است.', array('status' => 503));
  }

  $endpoint = $base_url . '/chat/completions';
  $body = array(
    'model'       => $model,
    'messages'    => array_values($messages),
    'temperature' => 0.35,
    'max_tokens'  => 1400,
  );
  if ($use_json_mode) {
    $body['response_format'] = array('type' => 'json_object');
  }

  $response = wp_remote_post($endpoint, array(
    'timeout' => 45,
    'headers' => array(
      'Authorization' => 'Bearer ' . $api_key,
      'Content-Type'  => 'application/json',
      'Accept'        => 'application/json',
    ),
    'body'    => wp_json_encode($body),
  ));

  if (is_wp_error($response)) {
    return new WP_Error('ai_network_error', 'ارتباط با سرویس هوش مصنوعی برقرار نشد. لطفاً دوباره تلاش کنید.', array('status' => 502));
  }

  $status_code = (int) wp_remote_retrieve_response_code($response);
  $raw_body = (string) wp_remote_retrieve_body($response);

  // Some gateway models reject response_format=json_object — retry once without it
  if ($use_json_mode && ($status_code === 400 || $status_code === 422) && stripos($raw_body, 'response_format') !== false) {
    return zabilo_call_openai_compatible_chat($messages, $s, false);
  }

  if ($status_code < 200 || $status_code >= 300) {
    if ($status_code === 401 || $status_code === 403) {
      return new WP_Error('ai_auth_error', 'کلید API یا دسترسی مدل در سرویس هوش مصنوعی نامعتبر است.', array('status' => 502));
    }
    if ($status_code === 429) {
      return new WP_Error('ai_rate_limited', 'سرویس هوش مصنوعی موقتاً شلوغ است. لطفاً چند لحظه بعد تلاش کنید.', array('status' => 429));
    }
    return new WP_Error('ai_upstream_error', 'پاسخ معتبری از سرویس هوش مصنوعی دریافت نشد (کد ' . $status_code . ').', array('status' => 502));
  }

  $data = json_decode($raw_body, true);
  $content = '';
  if (is_array($data) && isset($data['choices'][0]['message']['content'])) {
    $content = is_string($data['choices'][0]['message']['content'])
      ? $data['choices'][0]['message']['content']
      : '';
  }
  if (trim($content) === '') {
    return new WP_Error('ai_empty_reply', 'پاسخ هوش مصنوعی خالی بود.', array('status' => 502));
  }

  return array(
    'content' => $content,
    'model'   => is_array($data) && !empty($data['model']) ? (string) $data['model'] : $model,
  );
}

function zabilo_is_ai_cooking_intent($query) {
  return (bool) preg_match('/بپزم|پختن|پخت|درست کنم|مواد اولیه|مواد لازم|طرز تهیه|رسپی|دستور پخت|میخوام درست|می‌خوام درست/u', (string) $query);
}

function zabilo_build_compact_catalog_for_ai($query_hint = '', $max_items = 260) {
  if (!function_exists('wc_get_products')) {
    return array('compact' => array(), 'by_id' => array(), 'all' => array());
  }

  $wc_products = wc_get_products(array(
    'status'       => 'publish',
    'stock_status' => 'instock',
    'limit'        => 500,
    'orderby'      => 'popularity',
    'order'        => 'DESC',
  ));

  $weight_unit = get_option('woocommerce_weight_unit', 'kg');
  $all = array();
  $by_id = array();
  $norm_hint = mb_strtolower((string) $query_hint);
  $query_tokens = array_filter(preg_split('/[\s،,.\-!?؟]+/u', $norm_hint), function ($t) {
    return mb_strlen($t) >= 2;
  });

  $cooking_intent = zabilo_is_ai_cooking_intent($norm_hint);
  $recipe_rules = array(
    array(
      'triggers'    => array('کیک', 'کاپ کیک', 'پنکیک', 'شیرینی', 'مافین', 'دسر', 'بیسکویت'),
      'ingredients' => array('آرد', 'ارد', 'شکر', 'تخم مرغ', 'روغن', 'کره', 'شیر', 'وانیل', 'بکینگ پودر', 'بیکینگ پودر', 'کاکائو', 'خامه', 'نشاسته', 'ماست'),
    ),
    array(
      'triggers'    => array('پیتزا', 'لازانیا'),
      'ingredients' => array('آرد', 'خمیر', 'پنیر', 'پیتزا', 'سس', 'گوجه', 'قارچ', 'سوسیس', 'کالباس', 'ذرت', 'روغن', 'مخمر'),
    ),
    array(
      'triggers'    => array('ماکارونی', 'پاستا', 'اسپاگتی', 'رشته'),
      'ingredients' => array('ماکارونی', 'پاستا', 'اسپاگتی', 'رب', 'گوجه', 'پنیر', 'خامه', 'روغن', 'قارچ', 'گوشت', 'مرغ', 'سیر'),
    ),
    array(
      'triggers'    => array('آش', 'سوپ', 'حلیم', 'عدسی'),
      'ingredients' => array('عدس', 'نخود', 'لوبیا', 'رشته', 'جو', 'کشک', 'پیاز', 'رب', 'ادویه', 'مرغ', 'روغن'),
    ),
    array(
      'triggers'    => array('پلو', 'چلو', 'برنج', 'خورشت', 'خورش', 'قورمه', 'قیمه', 'فسنجان', 'کباب', 'جوجه'),
      'ingredients' => array('برنج', 'روغن', 'لپه', 'لوبیا', 'رب', 'زعفران', 'آبلیمو', 'ادویه', 'سماق', 'ماست', 'گوشت', 'مرغ'),
    ),
    array(
      'triggers'    => array('کوکو', 'کتلت', 'املت', 'صبحانه', 'نیمرو'),
      'ingredients' => array('تخم مرغ', 'روغن', 'نان', 'پنیر', 'کره', 'مربا', 'عسل', 'شیر', 'چای', 'ارده', 'شیره'),
    ),
    array(
      'triggers'    => array('سالاد', 'ساندویچ'),
      'ingredients' => array('سس', 'مایونز', 'روغن زیتون', 'سرکه', 'آبلیمو', 'خیارشور', 'ذرت', 'نخودفرنگی', 'تن', 'ماست', 'گردو', 'نان'),
    ),
  );

  $ingredient_boosts = array();
  foreach ($recipe_rules as $rule) {
    foreach ($rule['triggers'] as $trig) {
      if (mb_strpos($norm_hint, mb_strtolower($trig)) !== false) {
        foreach ($rule['ingredients'] as $ing) {
          $ingredient_boosts[mb_strtolower($ing)] = true;
        }
        break;
      }
    }
  }
  $ingredient_boosts = array_keys($ingredient_boosts);
  $ready_made = array('کیک آماده', 'کیک صبحانه', 'تی تاب', 'کلوچه', 'ویفر', 'بیسکویت', 'اسنک', 'چیپس', 'پفک', 'پیتزا آماده', 'لازانیا آماده', 'بستنی');

  foreach ((array) $wc_products as $p) {
    if (!$p || !is_object($p) || !$p->is_in_stock()) {
      continue;
    }
    $price = (int) round((float) $p->get_price());
    if ($price <= 0) {
      continue;
    }
    $serialized = zabilo_serialize_wc_product($p, true, $weight_unit);
    if (!is_array($serialized) || empty($serialized['id'])) {
      continue;
    }
    $pid = (int) $serialized['id'];
    $score = 0;
    $name_norm = mb_strtolower((string) ($serialized['name'] ?? ''));
    $cat_norm = mb_strtolower((string) ($serialized['categoryName'] ?? ''));
    $haystack = $name_norm . ' ' . $cat_norm;

    $is_ready_made = false;
    if ($cooking_intent && !empty($ingredient_boosts)) {
      $is_mix_or_tool = (bool) preg_match('/پودر کیک|مخلوط کیک|قالب|اسانس|بکینگ|بیکینگ|خمیر/u', $name_norm);
      if (!$is_mix_or_tool) {
        foreach ($ready_made as $rm) {
          if (mb_strpos($name_norm, $rm) !== false) {
            $is_ready_made = true;
            break;
          }
        }
        if (!$is_ready_made && preg_match('/(?:^|\s)(کیک|کاپ کیک|مافین|پنکیک)(?:\s|$)/u', $name_norm) && mb_strpos($name_norm, 'پودر') === false && mb_strpos($name_norm, 'پنیر') === false) {
          $is_ready_made = true;
        }
      }
    }

    if ($is_ready_made) {
      $score -= 15;
    } else {
      foreach ($ingredient_boosts as $ing) {
        $name_hit = mb_strpos($name_norm, $ing) !== false;
        if ($name_hit && $ing === 'شیر' && preg_match('/(?:^|\s)شیرین/u', $name_norm) && !preg_match('/(?:^|\s)شیر(?:\s|$)/u', $name_norm)) {
          $name_hit = false;
        }
        $cat_hit = !$name_hit && mb_strpos($cat_norm, $ing) !== false;
        if ($cat_hit && $ing === 'شیر' && preg_match('/(?:^|\s)شیرین/u', $cat_norm) && !preg_match('/(?:^|\s)شیر(?:\s|$)/u', $cat_norm)) {
          $cat_hit = false;
        }
        if ($name_hit) {
          $score += 10;
        } elseif ($cat_hit) {
          $score += 4;
        }
      }
    }

    foreach ($query_tokens as $tk) {
      if (mb_strpos($haystack, $tk) !== false) {
        $score += $cooking_intent ? ($is_ready_made ? 0 : 1) : 3;
      }
    }

    $entry = array(
      'product' => $serialized,
      'score'   => $score,
    );
    $all[] = $entry;
    $by_id[$pid] = $serialized;
  }

  usort($all, function ($a, $b) {
    if ($a['score'] !== $b['score']) {
      return $b['score'] - $a['score'];
    }
    return 0;
  });

  $limit = max(30, min(400, (int) $max_items));
  $selected = array_slice($all, 0, $limit);
  $compact = array();
  foreach ($selected as $row) {
    $prod = $row['product'];
    $compact[] = array(
      'id'    => (int) $prod['id'],
      'name'  => mb_substr((string) ($prod['name'] ?? ''), 0, 70),
      'cat'   => (string) ($prod['categoryName'] ?? ''),
      'price' => (int) round((float) ($prod['price'] ?? 0)),
    );
  }

  $all_products = array_map(function ($row) {
    return $row['product'];
  }, $all);

  return array(
    'compact' => $compact,
    'by_id'   => $by_id,
    'all'     => $all_products,
  );
}

function zabilo_find_cheaper_in_stock_alternative($product, array $all_products, array $excluded_ids = array()) {
  $current_price = (int) round((float) ($product['price'] ?? 0));
  $current_id = (int) ($product['id'] ?? 0);
  $cat_id = (string) ($product['categoryId'] ?? '');
  if ($current_price <= 0 || $cat_id === '') {
    return null;
  }
  $best = null;
  foreach ($all_products as $candidate) {
    $cid = (int) ($candidate['id'] ?? 0);
    if ($cid <= 0 || $cid === $current_id || isset($excluded_ids[$cid])) {
      continue;
    }
    if (empty($candidate['inStock'])) {
      continue;
    }
    if ((string) ($candidate['categoryId'] ?? '') !== $cat_id) {
      continue;
    }
    $cprice = (int) round((float) ($candidate['price'] ?? 0));
    if ($cprice <= 0 || $cprice >= $current_price) {
      continue;
    }
    if ($best === null || $cprice < (int) $best['price']) {
      $best = $candidate;
    }
  }
  return $best;
}

function zabilo_verify_and_enrich_ai_cart($ai_plan, array $by_id, array $all_products, $budget_toman = 0) {
  $raw_items = (is_array($ai_plan) && isset($ai_plan['items']) && is_array($ai_plan['items'])) ? $ai_plan['items'] : array();
  $reply = is_array($ai_plan) ? sanitize_textarea_field((string) ($ai_plan['reply'] ?? '')) : '';
  $budget = max(0, (int) $budget_toman);
  if ($budget <= 0 && is_array($ai_plan) && !empty($ai_plan['budgetToman'])) {
    $budget = max(0, (int) round((float) $ai_plan['budgetToman']));
  }

  $verified = array();
  $seen_ids = array();
  $total_price = 0;

  foreach ($raw_items as $row) {
    if (!is_array($row)) {
      continue;
    }
    $pid = (int) ($row['productId'] ?? $row['id'] ?? 0);
    if ($pid <= 0 || isset($seen_ids[$pid]) || !isset($by_id[$pid])) {
      continue;
    }
    $product = $by_id[$pid];
    if (empty($product['inStock'])) {
      continue;
    }
    $unit_price = (int) round((float) ($product['price'] ?? 0));
    if ($unit_price <= 0) {
      continue;
    }
    $qty = max(1, min(20, (int) round((float) ($row['quantity'] ?? $row['qty'] ?? 1))));
    if (isset($product['stockQuantity']) && is_numeric($product['stockQuantity']) && (int) $product['stockQuantity'] > 0) {
      $qty = min($qty, (int) $product['stockQuantity']);
    }

    $seen_ids[$pid] = true;
    $line_total = $unit_price * $qty;
    $total_price += $line_total;

    $cheaper = null;
    $suggested_alt_id = (int) ($row['cheaperAlternativeId'] ?? 0);
    if ($suggested_alt_id > 0 && $suggested_alt_id !== $pid && isset($by_id[$suggested_alt_id])) {
      $cand = $by_id[$suggested_alt_id];
      if (!empty($cand['inStock']) && (int) round((float) $cand['price']) > 0 && (int) round((float) $cand['price']) < $unit_price) {
        $cheaper = $cand;
      }
    }
    if ($cheaper === null) {
      $cheaper = zabilo_find_cheaper_in_stock_alternative($product, $all_products, $seen_ids);
    }

    $verified[] = array(
      'product'            => $product,
      'quantity'           => $qty,
      'unitPrice'          => $unit_price,
      'lineTotal'          => $line_total,
      'reason'             => sanitize_text_field(mb_substr((string) ($row['reason'] ?? ''), 0, 120)),
      'cheaperAlternative' => $cheaper,
    );

    if (count($verified) >= 24) {
      break;
    }
  }

  $over_budget = ($budget > 0 && $total_price > $budget);
  if ($reply === '') {
    $reply = count($verified) > 0
      ? 'سبد پیشنهادی شما بر اساس کالاهای موجود فروشگاه آماده شد.'
      : 'پیشنهاد مرتبطی از کالاهای موجود فروشگاه پیدا نشد. لطفاً جزئیات بیشتری بنویسید.';
  }

  return array(
    'reply'       => $reply,
    'budgetToman' => $budget,
    'totalPrice'  => $total_price,
    'overBudget'  => $over_budget,
    'items'       => $verified,
  );
}

function zabilo_check_ai_daily_rate_limit($identifier, $limit) {
  $day = gmdate('Y-m-d');
  $key = 'zabilo_ai_rl_' . md5($identifier . '|' . $day);
  $used = (int) get_transient($key);
  if ($used >= $limit) {
    return array('allowed' => false, 'remaining' => 0, 'key' => $key, 'used' => $used);
  }
  set_transient($key, $used + 1, DAY_IN_SECONDS);
  return array('allowed' => true, 'remaining' => max(0, $limit - ($used + 1)), 'key' => $key, 'used' => $used + 1);
}

function zabilo_handle_ai_assistant_request(WP_REST_Request $req) {
  $cfg = zabilo_get_ai_settings();
  if (!zabilo_is_ai_assistant_ready($cfg)) {
    return new WP_REST_Response(array(
      'ok'      => false,
      'code'    => 'not_configured',
      'message' => 'دستیار هوشمند در حال حاضر فعال نیست. لطفاً از پنل وردپرس فعالش کنید.',
    ), 503);
  }

  $message = trim(sanitize_textarea_field((string) $req->get_param('message')));
  if (mb_strlen($message) < 2) {
    return new WP_REST_Response(array(
      'ok'      => false,
      'message' => 'لطفاً درخواست خرید خود را بنویسید (مثلاً: سبد یک هفته برای ۴ نفر با بودجه ۲ میلیون).',
    ), 400);
  }
  if (mb_strlen($message) > 600) {
    $message = mb_substr($message, 0, 600);
  }

  $verified_phone = zabilo_verify_customer_token_from_request($req);
  $ip = isset($_SERVER['REMOTE_ADDR']) ? (string) wp_unslash($_SERVER['REMOTE_ADDR']) : 'unknown';
  $rl_id = $verified_phone ? ('u:' . $verified_phone) : ('ip:' . $ip);
  $rl = zabilo_check_ai_daily_rate_limit($rl_id, (int) $cfg['daily_limit']);
  if (!$rl['allowed']) {
    return new WP_REST_Response(array(
      'ok'      => false,
      'code'    => 'rate_limited',
      'message' => 'سقف استفاده روزانه شما از دستیار هوشمند به پایان رسیده است. فردا دوباره امتحان کنید.',
    ), 429);
  }

  $explicit_budget = max(0, (int) round((float) ($req->get_param('budgetToman') ?? 0)));
  $budget_toman = $explicit_budget > 0 ? $explicit_budget : zabilo_extract_budget_toman_from_text($message);

  $raw_history = $req->get_param('history');
  $history = array();
  if (is_array($raw_history)) {
    foreach (array_slice($raw_history, -6) as $h) {
      if (!is_array($h)) continue;
      $role = (($h['role'] ?? '') === 'assistant') ? 'assistant' : 'user';
      $content = trim(sanitize_textarea_field((string) ($h['content'] ?? '')));
      if ($content !== '') {
        $history[] = array('role' => $role, 'content' => mb_substr($content, 0, 400));
      }
    }
  }

  $catalog_bundle = zabilo_build_compact_catalog_for_ai($message, (int) $cfg['max_catalog_items']);
  if (empty($catalog_bundle['compact'])) {
    return new WP_REST_Response(array(
      'ok'      => false,
      'message' => 'در حال حاضر کالای موجودی برای پیشنهاد یافت نشد.',
    ), 422);
  }

  $cooking_intent = zabilo_is_ai_cooking_intent($message);
  $system_prompt = "تو دستیار خرید هوشمند فروشگاه زبیلو هستی و فقط به زبان فارسی پاسخ می‌دهی.\n"
    . "قوانین بسیار مهم:\n"
    . "1. فقط و فقط از شناسه‌های موجود (id) در لیست کاتالوگ زیر انتخاب کن. هرگز کالا یا قیمت جدید اختراع نکن.\n"
    . "2. اگر مشتری بودجه مشخص کرده، تلاش کن جمع کل قیمت اقلام از بودجه بیشتر نشود.\n"
    . "3. بسیار مهم برای آشپزی و شیرینی‌پزی: اگر مشتری می‌خواهد غذا، دسر یا کیکی را «بپزد»، «درست کند» یا «مواد اولیه / مواد لازم» آن را می‌خواهد، هرگز محصول آماده آن غذا (مثل کیک آماده، پیتزای آماده یا غذای آماده) را انتخاب نکن! به جایش فقط مواد اولیه خام مورد نیاز (مثل آرد، شکر، تخم‌مرغ، روغن، کره، شیر، وانیل، بکینگ‌پودر و ...) را از کاتالوگ اضافه کن. اگر بعضی مواد اولیه مهم در کاتالوگ نبودند، آن‌ها را حدس نزن و در متن reply صریح بگو کدام مواد اولیه فعلاً در فروشگاه موجود نیست.\n"
    . "4. پاسخ را فقط به‌صورت یک JSON معتبر با ساختار زیر برگردان:\n"
    . '{"reply":"توضیح کوتاه، دوستانه و کاربردی به فارسی","budgetToman":0,"items":[{"productId":123,"quantity":1,"reason":"دلیل کوتاه فارسی","cheaperAlternativeId":0}]}' . "\n"
    . "5. فقط اگر سوال مشتری اصلاً نیاز به سبد ندارد (مثل سلام یا راهنمایی)، items را آرایه خالی بگذار.\n"
    . ($cooking_intent ? "توجه ویژه: درخواست فعلی مشتری درباره پخت/تهیه مواد اولیه است؛ حتماً فقط مواد اولیه را انتخاب کن و محصول آماده نهایی اضافه نکن!\n" : '')
    . "کاتالوگ کالاهای موجود (id, name, cat, price به تومان):\n"
    . wp_json_encode($catalog_bundle['compact'], JSON_UNESCAPED_UNICODE);

  $messages = array(
    array('role' => 'system', 'content' => $system_prompt),
  );
  foreach ($history as $h) {
    $messages[] = $h;
  }
  $user_payload = $budget_toman > 0
    ? ($message . "\n(بودجه تشخیص داده‌شده: " . number_format($budget_toman) . " تومان)")
    : $message;
  $messages[] = array('role' => 'user', 'content' => $user_payload);

  $chat_res = zabilo_call_openai_compatible_chat($messages, $cfg, true);
  if (is_wp_error($chat_res)) {
    // Refund quota on upstream failure
    set_transient($rl['key'], max(0, (int) $rl['used'] - 1), DAY_IN_SECONDS);
    $err_data = $chat_res->get_error_data();
    $status = (is_array($err_data) && !empty($err_data['status'])) ? (int) $err_data['status'] : 502;
    return new WP_REST_Response(array(
      'ok'      => false,
      'message' => $chat_res->get_error_message(),
    ), $status);
  }

  $parsed = zabilo_extract_json_object_from_text($chat_res['content']);
  if (!is_array($parsed)) {
    $parsed = array(
      'reply' => mb_substr(trim(strip_tags((string) $chat_res['content'])), 0, 500),
      'items' => array(),
    );
  }

  $verified = zabilo_verify_and_enrich_ai_cart($parsed, $catalog_bundle['by_id'], $catalog_bundle['all'], $budget_toman);

  return new WP_REST_Response(array(
    'ok'                  => true,
    'reply'               => $verified['reply'],
    'budgetToman'         => $verified['budgetToman'],
    'totalPrice'          => $verified['totalPrice'],
    'overBudget'          => $verified['overBudget'],
    'items'               => $verified['items'],
    'remainingDailyQuota' => $rl['remaining'],
    'model'               => $chat_res['model'],
  ), 200);
}

function zabilo_test_ai_connection($cfg = null) {
  $s = is_array($cfg) ? $cfg : zabilo_get_ai_settings();
  $started = microtime(true);
  $res = zabilo_call_openai_compatible_chat(array(
    array('role' => 'system', 'content' => 'فقط یک JSON ساده برگردان: {"ok":true,"msg":"سلام"}'),
    array('role' => 'user', 'content' => 'تست اتصال'),
  ), $s, true);
  $elapsed_ms = (int) round((microtime(true) - $started) * 1000);
  if (is_wp_error($res)) {
    return array(
      'ok'        => false,
      'message'   => $res->get_error_message(),
      'latencyMs' => $elapsed_ms,
    );
  }
  return array(
    'ok'        => true,
    'message'   => 'اتصال موفق بود! مدل «' . $res['model'] . '» در ' . $elapsed_ms . ' میلی‌ثانیه پاسخ داد.',
    'latencyMs' => $elapsed_ms,
  );
}
