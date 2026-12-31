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
    'max_catalog_items' => 70,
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
  $merged['max_catalog_items'] = max(40, min(120, (int) ($merged['max_catalog_items'] ?? 70)));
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
  if (!preg_match('#/v\d+[a-z]*(?:/openai)?$#i', $clean)) {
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

function zabilo_call_openai_compatible_chat(array $messages, $cfg = null, $use_json_mode = true, array $opts = array()) {
  $s = is_array($cfg) ? $cfg : zabilo_get_ai_settings();
  $api_key = trim((string) ($s['api_key'] ?? ''));
  $base_url = zabilo_normalize_ai_base_url((string) ($s['base_url'] ?? ''));
  $model = trim((string) ($s['model'] ?? 'gpt-4o-mini')) ?: 'gpt-4o-mini';

  if ($api_key === '') {
    return new WP_Error('ai_not_configured', 'کلید API دستیار هوشمند تنظیم نشده است.', array('status' => 503));
  }

  $temperature = isset($opts['temperature']) ? (float) $opts['temperature'] : 0.35;
  $max_tokens = isset($opts['max_tokens']) ? max(100, (int) $opts['max_tokens']) : 1400;
  $timeout = isset($opts['timeout']) ? max(5, (int) $opts['timeout']) : 45;

  $is_gemini_reasoning = (bool) preg_match('/gemini-(?:helium|2\.5|3|4)/i', $model);
  $supports_minimal_effort = (bool) preg_match('/gemini-helium|flash-lite/i', $model);
  $allow_reasoning_effort = !isset($opts['skip_reasoning_effort']) && $supports_minimal_effort;
  if ($is_gemini_reasoning && $max_tokens < 2048) {
    $max_tokens = 2048;
  }

  $endpoint = $base_url . '/chat/completions';
  $body = array(
    'model'       => $model,
    'messages'    => array_values($messages),
    'temperature' => $temperature,
    'max_tokens'  => $max_tokens,
  );
  if ($allow_reasoning_effort) {
    $body['reasoning_effort'] = 'minimal';
  }
  if ($use_json_mode) {
    $body['response_format'] = array('type' => 'json_object');
  }

  $response = wp_remote_post($endpoint, array(
    'timeout' => $timeout,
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

  // Some gateway models reject reasoning_effort — retry once without it
  if ($allow_reasoning_effort && ($status_code === 400 || $status_code === 422) && stripos($raw_body, 'reasoning_effort') !== false) {
    $retry_opts = $opts;
    $retry_opts['skip_reasoning_effort'] = true;
    return zabilo_call_openai_compatible_chat($messages, $s, $use_json_mode, $retry_opts);
  }

  // Some gateway models reject response_format=json_object — retry once without it
  if ($use_json_mode && ($status_code === 400 || $status_code === 422) && stripos($raw_body, 'response_format') !== false) {
    return zabilo_call_openai_compatible_chat($messages, $s, false, $opts);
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
  $finish_reason = '';
  if (is_array($data) && isset($data['choices'][0])) {
    $choice = $data['choices'][0];
    $finish_reason = isset($choice['finish_reason']) ? (string) $choice['finish_reason'] : '';
    if (isset($choice['message']['content'])) {
      $raw_content = $choice['message']['content'];
      if (is_string($raw_content)) {
        $content = $raw_content;
      } elseif (is_array($raw_content)) {
        $parts = array();
        foreach ($raw_content as $blk) {
          if (is_array($blk) && isset($blk['text']) && is_string($blk['text'])) {
            $parts[] = $blk['text'];
          }
        }
        $content = implode('', $parts);
      }
    }
  }
  if (trim($content) === '') {
    $msg = $finish_reason === 'length'
      ? 'پاسخ هوش مصنوعی به‌دلیل سقف توکن قطع شد. مدل را روی gemini-3.5-flash-lite بگذارید.'
      : 'پاسخ هوش مصنوعی خالی بود.';
    return new WP_Error('ai_empty_reply', $msg, array('status' => 502));
  }

  return array(
    'content' => $content,
    'model'   => is_array($data) && !empty($data['model']) ? (string) $data['model'] : $model,
  );
}

function zabilo_ai_normalize_text($raw) {
  $s = (string) $raw;
  $s = str_replace(
    array('ي', 'ك', 'ة', 'أ', 'إ', 'آ', 'ؤ', 'ئ', '‌', 'ـ'),
    array('ی', 'ک', 'ه', 'ا', 'ا', 'ا', 'و', 'ی', ' ', ''),
    $s
  );
  $s = preg_replace('/[\x{064B}-\x{065F}\x{0670}]/u', '', $s);
  $s = str_replace(
    array('۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'),
    array('0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'),
    $s
  );
  $s = mb_strtolower($s);
  $s = preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', $s);
  $s = preg_replace('/\s+/u', ' ', trim($s));
  return $s;
}

function zabilo_ai_generic_category_set() {
  return array(
    'همه محصولات'   => true,
    'همه کالاها'    => true,
    'all products'  => true,
    'all-products'  => true,
    'uncategorized' => true,
    'دسته بندی نشده' => true,
  );
}

function zabilo_is_ai_cooking_intent($query) {
  return (bool) preg_match('/بپزم|پختن|پخت|درست کنم|مواد اولیه|مواد لازم|طرز تهیه|رسپی|دستور پخت|میخوام درست|بدرستم/u', zabilo_ai_normalize_text($query));
}

function zabilo_ai_is_ready_made_for_cooking($name_norm) {
  $ready_made = array('کیک اماده', 'کیک صبحانه', 'تی تاب', 'کلوچه', 'ویفر', 'بیسکویت', 'اسنک', 'چیپس', 'پفک', 'پیتزا اماده', 'لازانیا اماده', 'بستنی');
  if (preg_match('/پودر کیک|مخلوط کیک|قالب|اسانس|بکینگ|بیکینگ|خمیر/u', $name_norm)) {
    return false;
  }
  foreach ($ready_made as $rm) {
    if (mb_strpos($name_norm, $rm) !== false) {
      return true;
    }
  }
  if (preg_match('/(?:^|\s)(کیک|کاپ کیک|مافین|پنکیک)(?:\s|$)/u', $name_norm) && mb_strpos($name_norm, 'پودر') === false && mb_strpos($name_norm, 'پنیر') === false) {
    return true;
  }
  return false;
}

function zabilo_ai_text_matches_term($text, $term) {
  if ($text === '' || $term === '' || mb_strpos($text, $term) === false) {
    return false;
  }
  if ($term === 'شیر' && preg_match('/(?:^|\s)شیرین/u', $text) && !preg_match('/(?:^|\s)شیر(?:\s|$)/u', $text)) {
    return false;
  }
  if ($term === 'ارد' && !preg_match('/(?:^|\s)ارد(?:\s|$)/u', $text)) {
    return false;
  }
  return true;
}

function zabilo_ai_extract_product_cat_labels(array $prod) {
  $labels = array();
  if (!empty($prod['categoryName'])) {
    $labels[] = (string) $prod['categoryName'];
  }
  if (!empty($prod['categories']) && is_array($prod['categories'])) {
    foreach ($prod['categories'] as $c) {
      if (is_array($c) && !empty($c['name'])) {
        $labels[] = (string) $c['name'];
      }
    }
  }
  if (!empty($prod['categoryNames']) && is_array($prod['categoryNames'])) {
    foreach ($prod['categoryNames'] as $cn) {
      $labels[] = (string) $cn;
    }
  }
  return $labels;
}

function zabilo_ai_load_full_instock_catalog() {
  $all = array();
  $by_id = array();
  $weight_unit = get_option('woocommerce_weight_unit', 'kg');

  // 1. Fast path: reuse NVMe static catalog snapshot if fresh (<= 30 min) — ~5ms instead of 2000 SQL queries
  if (function_exists('zabilo_get_static_catalog_paths')) {
    $paths = zabilo_get_static_catalog_paths();
    if (is_array($paths) && !empty($paths['file']) && is_readable($paths['file'])) {
      $mtime = @filemtime($paths['file']);
      if ($mtime && (time() - $mtime) <= 1800) {
        $raw_json = @file_get_contents($paths['file']);
        if (is_string($raw_json) && strlen($raw_json) > 64) {
          $snap = json_decode($raw_json, true);
          if (is_array($snap) && !empty($snap['products']) && is_array($snap['products'])) {
            $generic = zabilo_ai_generic_category_set();
            foreach ($snap['products'] as $sp) {
              if (!is_array($sp) || empty($sp['id'])) continue;
              $in_stock = !isset($sp['inStock']) || !empty($sp['inStock']);
              if (isset($sp['stock_status']) && $sp['stock_status'] !== 'instock') {
                $in_stock = false;
              }
              $price = (int) round((float) ($sp['price'] ?? 0));
              if (!$in_stock || $price <= 0) continue;
              $pid = (int) $sp['id'];
              $sp['inStock'] = true;
              // Raw catalog-compact.json contains categories:[{id,name}] + thumbnail/images (no categoryName/image keys)
              if (empty($sp['categoryName']) && !empty($sp['categories']) && is_array($sp['categories'])) {
                $cat_names = array();
                $primary_name = '';
                $primary_id = '';
                foreach ($sp['categories'] as $c) {
                  if (!is_array($c) || empty($c['name'])) continue;
                  $cn = trim((string) $c['name']);
                  $cnn = zabilo_ai_normalize_text($cn);
                  if ($cn === '' || isset($generic[$cnn])) continue;
                  $cat_names[] = $cn;
                  if ($primary_name === '') {
                    $primary_name = $cn;
                    $primary_id = isset($c['id']) ? (string) $c['id'] : $cn;
                  }
                }
                if ($primary_name !== '') {
                  $sp['categoryName'] = $primary_name;
                  if (empty($sp['categoryId'])) {
                    $sp['categoryId'] = $primary_id;
                  }
                }
                if (!empty($cat_names)) {
                  $sp['categoryNames'] = $cat_names;
                }
              }
              if (empty($sp['image'])) {
                if (!empty($sp['thumbnail'])) {
                  $sp['image'] = (string) $sp['thumbnail'];
                } elseif (!empty($sp['images'][0]['src'])) {
                  $sp['image'] = (string) $sp['images'][0]['src'];
                }
              }
              if (!isset($sp['salesCount']) && isset($sp['total_sales'])) {
                $sp['salesCount'] = (int) $sp['total_sales'];
              }
              $all[] = $sp;
              $by_id[$pid] = $sp;
            }
          }
        }
      }
    }
  }

  // 2. Fallback: load directly from WooCommerce (limit 4000 so full 3000+ store catalog is covered!)
  if (empty($all) && function_exists('wc_get_products')) {
    $wc_products = wc_get_products(array(
      'status'       => 'publish',
      'stock_status' => 'instock',
      'limit'        => 4000,
      'orderby'      => 'popularity',
      'order'        => 'DESC',
    ));
    foreach ((array) $wc_products as $p) {
      if (!$p || !is_object($p) || !$p->is_in_stock()) continue;
      $price = (int) round((float) $p->get_price());
      if ($price <= 0) continue;
      $serialized = zabilo_serialize_wc_product($p, true, $weight_unit);
      if (!is_array($serialized) || empty($serialized['id'])) continue;
      $pid = (int) $serialized['id'];
      $all[] = $serialized;
      $by_id[$pid] = $serialized;
    }
  }

  return array('all' => $all, 'by_id' => $by_id);
}

function zabilo_ai_summarize_categories(array $all_products, $max_categories = 90) {
  $generic = zabilo_ai_generic_category_set();
  $counts = array();
  foreach ($all_products as $prod) {
    $seen_for_prod = array();
    foreach (zabilo_ai_extract_product_cat_labels($prod) as $label) {
      $label = trim($label);
      $norm = zabilo_ai_normalize_text($label);
      if ($label === '' || $norm === '' || isset($generic[$norm]) || isset($seen_for_prod[$norm])) {
        continue;
      }
      $seen_for_prod[$norm] = true;
      if (!isset($counts[$norm])) {
        $counts[$norm] = array('label' => $label, 'count' => 1);
      } else {
        $counts[$norm]['count'] += 1;
      }
    }
  }
  usort($counts, function ($a, $b) {
    return $b['count'] - $a['count'];
  });
  $out = array();
  foreach (array_slice($counts, 0, max(10, (int) $max_categories)) as $row) {
    $out[] = $row['label'] . ' (' . $row['count'] . ')';
  }
  return $out;
}

function zabilo_ai_fallback_search_plan($query, array $all_products = array()) {
  $norm_query = zabilo_ai_normalize_text($query);
  $cooking_intent = zabilo_is_ai_cooking_intent($norm_query);
  $intent = $cooking_intent ? 'cooking_recipe' : 'direct_items';
  $terms_map = array();
  $add_term = function ($t) use (&$terms_map) {
    $n = zabilo_ai_normalize_text($t);
    if ($n !== '' && mb_strlen($n) >= 2) {
      $terms_map[$n] = true;
    }
  };

  $recipe_rules = array(
    array('triggers' => array('کیک', 'کاپ کیک', 'پنکیک', 'شیرینی', 'مافین', 'دسر', 'بیسکویت'), 'ingredients' => array('ارد', 'شکر', 'تخم مرغ', 'روغن', 'کره', 'شیر', 'وانیل', 'بکینگ پودر', 'بیکینگ پودر', 'کاکائو', 'خامه', 'نشاسته', 'ماست')),
    array('triggers' => array('پیتزا', 'لازانیا'), 'ingredients' => array('ارد', 'خمیر', 'پنیر', 'پیتزا', 'سس', 'گوجه', 'قارچ', 'سوسیس', 'کالباس', 'ذرت', 'روغن', 'مخمر')),
    array('triggers' => array('ماکارونی', 'پاستا', 'اسپاگتی', 'رشته'), 'ingredients' => array('ماکارونی', 'پاستا', 'اسپاگتی', 'رب', 'گوجه', 'پنیر', 'خامه', 'روغن', 'قارچ', 'گوشت', 'مرغ', 'سیر')),
    array('triggers' => array('اش', 'سوپ', 'حلیم', 'عدسی'), 'ingredients' => array('عدس', 'نخود', 'لوبیا', 'رشته', 'جو', 'کشک', 'پیاز', 'رب', 'ادویه', 'مرغ', 'روغن')),
    array('triggers' => array('پلو', 'چلو', 'برنج', 'خورشت', 'خورش', 'قورمه', 'قیمه', 'فسنجان', 'کباب', 'جوجه'), 'ingredients' => array('برنج', 'روغن', 'لپه', 'لوبیا', 'رب', 'زعفران', 'ابلیمو', 'ادویه', 'سماق', 'ماست', 'گوشت', 'مرغ')),
    array('triggers' => array('کوکو', 'کتلت', 'املت', 'صبحانه', 'نیمرو'), 'ingredients' => array('تخم مرغ', 'روغن', 'نان', 'پنیر', 'کره', 'مربا', 'عسل', 'شیر', 'چای', 'ارده', 'شیره')),
    array('triggers' => array('سالاد', 'ساندویچ'), 'ingredients' => array('سس', 'مایونز', 'روغن زیتون', 'سرکه', 'ابلیمو', 'خیارشور', 'ذرت', 'نخودفرنگی', 'تن', 'ماست', 'گردو', 'نان')),
  );

  $broad_groups = array(
    array('intent' => 'guest_hosting', 'triggers' => array('مهمان', 'مهمون', 'مهمانی', 'مهمونی', 'دورهمی', 'تولد', 'پذیرایی', 'پیک نیک'), 'terms' => array('نوشابه', 'کوکاکولا', 'پپسی', 'دلستر', 'ابمیوه', 'نکتار', 'لیموناد', 'دوغ', 'ماءالشعیر', 'شربت', 'موهیتو', 'ایس تی', 'چیپس', 'پفک', 'پاپ کورن', 'پفیلا', 'تخمه', 'اجیل', 'پسته', 'بادام', 'شکلات', 'بیسکویت', 'ویفر', 'کلوچه', 'کیک', 'اسنک', 'پاستیل')),
    array('intent' => 'category_bundle', 'triggers' => array('نوشیدنی', 'نوشیدنیا', 'نوشابه', 'ابمیوه', 'دلستر', 'ماءالشعیر', 'دوغ', 'شربت', 'انرژی زا'), 'terms' => array('نوشیدنی', 'نوشابه', 'کوکاکولا', 'پپسی', 'فانتا', 'اسپرایت', 'دلستر', 'ماءالشعیر', 'ابمیوه', 'نکتار', 'لیموناد', 'موهیتو', 'سن ایچ', 'سان استار', 'باربیکن', 'دوغ', 'اب معدنی', 'اب اشامیدنی', 'ایس تی', 'شربت', 'انرژی زا', 'هایپ', 'ردبول', 'شیر کاکائو')),
    array('intent' => 'category_bundle', 'triggers' => array('تنقلات', 'خوراکی', 'میان وعده', 'هله هوله', 'چیپس', 'پفک', 'اجیل', 'تخمه'), 'terms' => array('تنقلات', 'چیپس', 'پفک', 'اسنک', 'پاپ کورن', 'پفیلا', 'تخمه', 'اجیل', 'پسته', 'بادام', 'فندق', 'گردو', 'مغز', 'خشکبار', 'بیسکویت', 'ویفر', 'کلوچه', 'کیک', 'شکلات', 'پاستیل', 'ابنبات', 'ادامس', 'لواشک', 'الوچه', 'چوب شور')),
    array('intent' => 'category_bundle', 'triggers' => array('شوینده', 'بهداشتی', 'تمیز', 'نظافت', 'صابون', 'شامپو'), 'terms' => array('شوینده', 'مایع ظرفشویی', 'مایع لباسشویی', 'پودر لباسشویی', 'جرم گیر', 'سفید کننده', 'وایتکس', 'شیشه پاک کن', 'اسکاچ', 'دستمال کاغذی', 'دستمال توالت', 'شامپو', 'صابون', 'مایع دستشویی', 'خمیر دندان', 'مسواک', 'نرم کننده')),
    array('intent' => 'category_bundle', 'triggers' => array('لبنیات', 'شیر', 'ماست', 'پنیر', 'دوغ', 'کره', 'خامه'), 'terms' => array('شیر', 'ماست', 'پنیر', 'دوغ', 'کره', 'خامه', 'کشک', 'لبنیات')),
    array('intent' => 'category_bundle', 'triggers' => array('پروتئین', 'گوشت', 'مرغ', 'ماهی', 'سوسیس', 'کالباس', 'تن ماهی'), 'terms' => array('گوشت', 'مرغ', 'ماهی', 'میگو', 'تخم مرغ', 'سوسیس', 'کالباس', 'همبرگر', 'ناگت', 'تن ماهی', 'پروتئین')),
    array('intent' => 'weekly_grocery', 'triggers' => array('یک هفته', 'هفتگی', 'خانواده', 'خرید خونه', 'خرید منزل', 'اساسی', 'خواربار', 'مایحتاج'), 'terms' => array('برنج', 'روغن', 'ماکارونی', 'رب', 'نان', 'تخم مرغ', 'شیر', 'ماست', 'پنیر', 'کره', 'چای', 'قند', 'شکر', 'مرغ', 'گوشت', 'تن ماهی', 'عدس', 'لوبیا', 'نخود', 'لپه', 'ادویه', 'نمک', 'دستمال', 'مایع ظرفشویی')),
    array('intent' => 'category_bundle', 'triggers' => array('میوه', 'سبزی', 'تره بار', 'صیفی'), 'terms' => array('میوه', 'سیب', 'موز', 'پرتقال', 'خیار', 'گوجه', 'پیاز', 'سیب زمینی', 'سبزی', 'لیمو', 'هویج')),
  );

  if ($cooking_intent) {
    foreach ($recipe_rules as $rule) {
      foreach ($rule['triggers'] as $trig) {
        if (mb_strpos($norm_query, zabilo_ai_normalize_text($trig)) !== false) {
          foreach ($rule['ingredients'] as $ing) $add_term($ing);
          break;
        }
      }
    }
  }

  foreach ($broad_groups as $group) {
    foreach ($group['triggers'] as $trig) {
      if (mb_strpos($norm_query, zabilo_ai_normalize_text($trig)) !== false) {
        if (!$cooking_intent && $intent === 'direct_items') {
          $intent = $group['intent'];
        }
        foreach ($group['terms'] as $term) $add_term($term);
        break;
      }
    }
  }

  if (!$cooking_intent) {
    foreach ($recipe_rules as $rule) {
      foreach ($rule['triggers'] as $trig) {
        if (mb_strpos($norm_query, zabilo_ai_normalize_text($trig)) !== false) {
          foreach ($rule['ingredients'] as $ing) $add_term($ing);
          break;
        }
      }
    }
  }

  $stop_tokens = array('من' => 1, 'تو' => 1, 'ما' => 1, 'شما' => 1, 'او' => 1, 'هم' => 1, 'که' => 1, 'بی' => 1, 'باشه' => 1, 'بشه' => 1, 'چند' => 1, 'نوع' => 1, 'خوب' => 1, 'کامل' => 1, 'لطفا' => 1, 'میخوام' => 1, 'میخواهم' => 1, 'برام' => 1, 'بچین' => 1, 'اضافه' => 1, 'کن' => 1, 'کنید' => 1, 'پیشنهاد' => 1, 'بده' => 1, 'بدید' => 1, 'سبد' => 1, 'خرید' => 1, 'دارم' => 1, 'هست' => 1, 'یه' => 1, 'یک' => 1, 'تا' => 1, 'برای' => 1, 'با' => 1, 'بودجه' => 1, 'تومان' => 1, 'تومن' => 1, 'هزار' => 1, 'میلیون' => 1, 'زیر' => 1, 'حداکثر' => 1, 'نفر' => 1, 'نفره' => 1, 'خانواده' => 1, 'مواد' => 1, 'اولیه' => 1, 'لازم' => 1, 'رو' => 1, 'را' => 1, 'از' => 1, 'در' => 1, 'به' => 1, 'این' => 1, 'ان' => 1);
  foreach (explode(' ', $norm_query) as $tk) {
    if (mb_strlen($tk) >= 2 && !isset($stop_tokens[$tk]) && !ctype_digit($tk)) {
      $add_term($tk);
    }
  }

  $terms = array_slice(array_keys($terms_map), 0, 36);
  $generic = zabilo_ai_generic_category_set();
  $selected_cats = array();
  $seen_cats = array();
  if (!empty($all_products) && !empty($terms)) {
    foreach ($all_products as $prod) {
      foreach (zabilo_ai_extract_product_cat_labels($prod) as $label) {
        $label = trim($label);
        $cat_norm = zabilo_ai_normalize_text($label);
        if ($label === '' || $cat_norm === '' || isset($generic[$cat_norm]) || isset($seen_cats[$cat_norm])) continue;
        foreach ($terms as $t) {
          if (zabilo_ai_text_matches_term($cat_norm, $t)) {
            $seen_cats[$cat_norm] = true;
            $selected_cats[] = $label;
            break;
          }
        }
      }
      if (count($selected_cats) >= 20) break;
    }
  }

  return array(
    'needsProducts'      => true,
    'intent'             => $intent,
    'excludeReadyMade'   => $cooking_intent,
    'selectedCategories' => $selected_cats,
    'searchTerms'        => $terms,
    'directReply'        => '',
  );
}

function zabilo_ai_plan_catalog_search($message, array $history, array $categories_summary, array $all_products, $cfg) {
  $fallback = zabilo_ai_fallback_search_plan($message, $all_products);
  $planner_prompt = "تو برنامه‌ریز جستجوی فروشگاه زبیلو هستی. وظیفه تو این است که بر اساس درخواست مشتری و فهرست دسته‌بندی‌های واقعی فروشگاه، بهترین دسته‌ها و کلمات جستجو را برگردانی تا کل کاتالوگ فروشگاه جستجو شود.\n"
    . "فقط یک JSON معتبر برگردان:\n"
    . '{"needsProducts":true,"intent":"direct_items|cooking_recipe|guest_hosting|weekly_grocery|category_bundle|chat","excludeReadyMade":false,"selectedCategories":["نام دقیق دسته از فهرست"],"searchTerms":["نام کالاها و برندهای رایج فارسی"],"directReply":""}' . "\n"
    . "قوانین:\n"
    . "1. اگر مشتری سلام/احوالپرسی یا سوال عمومی کرد که نیاز به سبد ندارد: needsProducts را false بگذار و پاسخ کوتاه فارسی را در directReply بنویس.\n"
    . "2. در selectedCategories فقط از نام دسته‌های واقعی فهرست زیر انتخاب کن (بدون عدد داخل پرانتز).\n"
    . "3. در searchTerms ۱۵ تا ۲۵ کلمه یا عبارت دقیق فارسی مربوط به محصولات واقعی داخل فروشگاه بنویس (مثلاً برای نوشیدنی: نوشابه، کوکاکولا، پپسی، دلستر، آبمیوه، دوغ، آب معدنی، شربت، چای، قهوه؛ برای تنقلات: چیپس، پفک، تخمه، آجیل، پفیلا، ویفر، بیسکویت، شکلات؛ برای کیک/غذا: فقط مواد اولیه خام!).\n"
    . "4. اگر مشتری می‌خواهد چیزی را «بپزد»، «درست کند» یا «مواد اولیه» آن را می‌خواهد، intent را cooking_recipe و excludeReadyMade را true بگذار.\n"
    . "فهرست دسته‌بندی‌های واقعی فروشگاه (نام و تعداد کالای موجود):\n"
    . (!empty($categories_summary) ? implode('، ', $categories_summary) : 'بدون دسته‌بندی');

  $msgs = array(array('role' => 'system', 'content' => $planner_prompt));
  foreach (array_slice($history, -4) as $h) {
    $msgs[] = $h;
  }
  $msgs[] = array('role' => 'user', 'content' => $message);

  $res = zabilo_call_openai_compatible_chat($msgs, $cfg, true, array(
    'temperature' => 0.1,
    'max_tokens'  => 450,
    'timeout'     => 18,
  ));
  if (is_wp_error($res)) {
    return $fallback;
  }
  $parsed = zabilo_extract_json_object_from_text($res['content']);
  if (!is_array($parsed)) {
    return $fallback;
  }

  $generic = zabilo_ai_generic_category_set();
  $clean_list = function ($arr, $limit) use ($generic) {
    if (!is_array($arr)) return array();
    $out = array();
    $seen = array();
    foreach ($arr as $v) {
      $s = trim(preg_replace('/\s*\(\d+\)\s*$/u', '', (string) $v));
      $s = mb_substr($s, 0, 40);
      $n = zabilo_ai_normalize_text($s);
      if ($s === '' || $n === '' || mb_strlen($n) < 2 || isset($generic[$n]) || isset($seen[$n])) continue;
      $seen[$n] = true;
      $out[] = $s;
      if (count($out) >= $limit) break;
    }
    return $out;
  };

  $merged_cats = array();
  $seen_cats = array();
  foreach (array_merge($clean_list($parsed['selectedCategories'] ?? array(), 18), $fallback['selectedCategories']) as $c) {
    $n = zabilo_ai_normalize_text($c);
    if ($n === '' || isset($seen_cats[$n])) continue;
    $seen_cats[$n] = true;
    $merged_cats[] = $c;
    if (count($merged_cats) >= 22) break;
  }

  $merged_terms = array();
  $seen_terms = array();
  foreach (array_merge($clean_list($parsed['searchTerms'] ?? array(), 28), $fallback['searchTerms']) as $t) {
    $n = zabilo_ai_normalize_text($t);
    if ($n === '' || isset($seen_terms[$n])) continue;
    $seen_terms[$n] = true;
    $merged_terms[] = $n;
    if (count($merged_terms) >= 40) break;
  }

  $cooking_intent = zabilo_is_ai_cooking_intent($message);
  $intent = isset($parsed['intent']) ? (string) $parsed['intent'] : $fallback['intent'];
  return array(
    'needsProducts'      => array_key_exists('needsProducts', $parsed) ? (bool) $parsed['needsProducts'] : true,
    'intent'             => $intent,
    'excludeReadyMade'   => $cooking_intent || !empty($parsed['excludeReadyMade']) || $intent === 'cooking_recipe',
    'selectedCategories' => $merged_cats,
    'searchTerms'        => $merged_terms,
    'directReply'        => trim(sanitize_textarea_field((string) ($parsed['directReply'] ?? ''))),
  );
}

function zabilo_ai_select_catalog_by_plan(array $all_products, array $plan, $query_hint = '', $max_items = 220) {
  $limit = max(30, min(350, (int) $max_items));
  if (empty($all_products)) {
    return array('compact' => array(), 'matchedGroups' => array());
  }

  $generic = zabilo_ai_generic_category_set();
  $exclude_ready = !empty($plan['excludeReadyMade']);
  $indexed = array();
  foreach ($all_products as $prod) {
    $name_norm = zabilo_ai_normalize_text($prod['name'] ?? '');
    $sub_norm = zabilo_ai_normalize_text($prod['subtitle'] ?? '');
    $cat_norms = array();
    $seen_c = array();
    foreach (zabilo_ai_extract_product_cat_labels($prod) as $label) {
      $cn = zabilo_ai_normalize_text($label);
      if ($cn === '' || isset($generic[$cn]) || isset($seen_c[$cn])) continue;
      $seen_c[$cn] = true;
      $cat_norms[] = $cn;
    }
    $indexed[] = array(
      'product'    => $prod,
      'name_norm'  => $name_norm,
      'sub_norm'   => $sub_norm,
      'cat_norms'  => $cat_norms,
      'cat_joined' => implode(' ', $cat_norms),
      'ready_made' => $exclude_ready && zabilo_ai_is_ready_made_for_cooking($name_norm),
      'sales'      => (int) ($prod['salesCount'] ?? 0),
    );
  }

  $buckets = array();
  $matched_groups = array();

  foreach ((array) ($plan['selectedCategories'] ?? array()) as $raw_cat) {
    $target_norm = zabilo_ai_normalize_text($raw_cat);
    if ($target_norm === '' || isset($generic[$target_norm])) continue;
    $matches = array();
    foreach ($indexed as $row) {
      if ($row['ready_made']) continue;
      foreach ($row['cat_norms'] as $cn) {
        if ($cn === $target_norm || zabilo_ai_text_matches_term($cn, $target_norm)) {
          $matches[] = array('product' => $row['product'], 'score' => ($cn === $target_norm ? 12 : 8), 'sales' => $row['sales']);
          break;
        }
      }
    }
    if (!empty($matches)) {
      usort($matches, function ($a, $b) {
        return ($b['score'] - $a['score']) ?: ($b['sales'] - $a['sales']);
      });
      $buckets[] = $matches;
      $matched_groups[] = $raw_cat . ' (' . count($matches) . ')';
    }
  }

  foreach ((array) ($plan['searchTerms'] ?? array()) as $raw_term) {
    $term_norm = zabilo_ai_normalize_text($raw_term);
    if ($term_norm === '' || mb_strlen($term_norm) < 2) continue;
    $matches = array();
    foreach ($indexed as $row) {
      if ($row['ready_made']) continue;
      if (zabilo_ai_text_matches_term($row['name_norm'], $term_norm)) {
        $exact_word = preg_match('/(?:^|\s)' . preg_quote($term_norm, '/') . '(?:\s|$)/u', $row['name_norm']);
        $matches[] = array('product' => $row['product'], 'score' => ($exact_word ? 14 : 10), 'sales' => $row['sales']);
      } elseif (zabilo_ai_text_matches_term($row['cat_joined'], $term_norm)) {
        $matches[] = array('product' => $row['product'], 'score' => 6, 'sales' => $row['sales']);
      } elseif ($row['sub_norm'] !== '' && zabilo_ai_text_matches_term($row['sub_norm'], $term_norm)) {
        $matches[] = array('product' => $row['product'], 'score' => 4, 'sales' => $row['sales']);
      }
    }
    if (!empty($matches)) {
      usort($matches, function ($a, $b) {
        return ($b['score'] - $a['score']) ?: ($b['sales'] - $a['sales']);
      });
      $buckets[] = $matches;
    }
  }

  $selected = array();
  $seen_ids = array();
  $round = 0;
  $added = true;
  while (count($selected) < $limit && $added && $round < 40) {
    $added = false;
    foreach ($buckets as $bucket) {
      if (count($selected) >= $limit) break;
      if (!isset($bucket[$round])) continue;
      $added = true;
      $prod = $bucket[$round]['product'];
      $pid = (int) ($prod['id'] ?? 0);
      if ($pid <= 0 || isset($seen_ids[$pid])) continue;
      $seen_ids[$pid] = true;
      $selected[] = $prod;
    }
    $round += 1;
  }

  // Fill remaining slots with category-diverse bestsellers
  if (count($selected) < $limit) {
    $fill = array();
    foreach ($indexed as $row) {
      $pid = (int) ($row['product']['id'] ?? 0);
      if ($pid <= 0 || isset($seen_ids[$pid]) || $row['ready_made']) continue;
      $fill[] = $row;
    }
    usort($fill, function ($a, $b) {
      return $b['sales'] - $a['sales'];
    });
    $used_cats = array();
    foreach ($fill as $row) {
      if (count($selected) >= $limit) break;
      $primary = $row['cat_norms'][0] ?? '';
      if ($primary !== '' && !isset($used_cats[$primary])) {
        $used_cats[$primary] = true;
        $pid = (int) $row['product']['id'];
        $seen_ids[$pid] = true;
        $selected[] = $row['product'];
      }
    }
    foreach ($fill as $row) {
      if (count($selected) >= $limit) break;
      $pid = (int) $row['product']['id'];
      if (!isset($seen_ids[$pid])) {
        $seen_ids[$pid] = true;
        $selected[] = $row['product'];
      }
    }
  }

  $compact = array();
  foreach ($selected as $prod) {
    $compact[] = array(
      'id'    => (int) $prod['id'],
      'name'  => mb_substr((string) ($prod['name'] ?? ''), 0, 75),
      'cat'   => (string) ($prod['categoryName'] ?? ''),
      'price' => (int) round((float) ($prod['price'] ?? 0)),
    );
  }

  return array(
    'compact'       => $compact,
    'matchedGroups' => array_slice($matched_groups, 0, 20),
  );
}

function zabilo_build_compact_catalog_for_ai($query_hint = '', $max_items = 220, $plan = null) {
  $loaded = zabilo_ai_load_full_instock_catalog();
  $resolved_plan = is_array($plan) ? $plan : zabilo_ai_fallback_search_plan($query_hint, $loaded['all']);
  $retrieval = zabilo_ai_select_catalog_by_plan($loaded['all'], $resolved_plan, $query_hint, $max_items);
  return array(
    'compact'       => $retrieval['compact'],
    'matchedGroups' => $retrieval['matchedGroups'],
    'by_id'         => $loaded['by_id'],
    'all'           => $loaded['all'],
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
    // Live WooCommerce re-verification so snapshot hits never quote stale price/stock
    if (function_exists('wc_get_product')) {
      $wc_live = wc_get_product($pid);
      if (!$wc_live || !$wc_live->is_in_stock()) {
        continue;
      }
      $live_price = (int) round((float) $wc_live->get_price());
      if ($live_price <= 0) {
        continue;
      }
      $product['inStock'] = true;
      $product['price'] = $live_price;
      $live_qty = $wc_live->get_stock_quantity();
      if ($live_qty !== null) {
        $product['stockQuantity'] = max(0, (int) $live_qty);
      }
    }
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

function zabilo_ai_local_day() {
  return function_exists('wp_date') ? (string) wp_date('Y-m-d') : gmdate('Y-m-d');
}

function zabilo_get_ai_daily_rate_limit_status($identifier, $limit) {
  $safe_limit = max(1, (int) $limit);
  $day = zabilo_ai_local_day();
  $key = 'zabilo_ai_rl_' . md5($identifier . '|' . $day);
  $used = max(0, (int) get_transient($key));
  return array(
    'day'       => $day,
    'key'       => $key,
    'limit'     => $safe_limit,
    'used'      => $used,
    'remaining' => max(0, $safe_limit - $used),
  );
}

function zabilo_check_ai_daily_rate_limit($identifier, $limit) {
  $status = zabilo_get_ai_daily_rate_limit_status($identifier, $limit);
  if ($status['used'] >= $status['limit']) {
    return array(
      'allowed'   => false,
      'remaining' => 0,
      'key'       => $status['key'],
      'used'      => $status['used'],
      'limit'     => $status['limit'],
    );
  }
  $next_used = $status['used'] + 1;
  set_transient($status['key'], $next_used, DAY_IN_SECONDS);
  return array(
    'allowed'   => true,
    'remaining' => max(0, $status['limit'] - $next_used),
    'key'       => $status['key'],
    'used'      => $next_used,
    'limit'     => $status['limit'],
  );
}

function zabilo_handle_ai_quota_request(WP_REST_Request $req) {
  $cfg = zabilo_get_ai_settings();
  $ready = zabilo_is_ai_assistant_ready($cfg);
  $verified_phone = zabilo_verify_customer_token_from_request($req);
  $ip = isset($_SERVER['REMOTE_ADDR']) ? (string) wp_unslash($_SERVER['REMOTE_ADDR']) : 'unknown';
  $rl_id = $verified_phone ? ('u:' . $verified_phone) : ('ip:' . $ip);
  $status = zabilo_get_ai_daily_rate_limit_status($rl_id, (int) $cfg['daily_limit']);
  return new WP_REST_Response(array(
    'ok'                  => true,
    'enabled'             => $ready,
    'dailyLimit'          => $status['limit'],
    'usedToday'           => $status['used'],
    'remainingDailyQuota' => $status['remaining'],
    'date'                => $status['day'],
  ), 200);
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
      'ok'                  => false,
      'code'                => 'rate_limited',
      'dailyLimit'          => $rl['limit'],
      'usedToday'           => $rl['used'],
      'remainingDailyQuota' => 0,
      'message'             => sprintf('سقف استفاده روزانه شما (%d پیام) به پایان رسیده است. فردا دوباره امتحان کنید.', $rl['limit']),
    ), 429);
  }

  $explicit_budget = max(0, (int) round((float) ($req->get_param('budgetToman') ?? 0)));
  $budget_toman = $explicit_budget > 0 ? $explicit_budget : zabilo_extract_budget_toman_from_text($message);

  $raw_history = $req->get_param('history');
  $history = array();
  if (is_array($raw_history)) {
    foreach (array_slice($raw_history, -3) as $h) {
      if (!is_array($h)) continue;
      $role = (($h['role'] ?? '') === 'assistant') ? 'assistant' : 'user';
      $content = trim(sanitize_textarea_field((string) ($h['content'] ?? '')));
      if ($content !== '') {
        $history[] = array('role' => $role, 'content' => mb_substr($content, 0, 180));
      }
    }
  }

  // Load full in-stock catalog (snapshot-first ~5ms, WC fallback up to 4000 items)
  $loaded_catalog = zabilo_ai_load_full_instock_catalog();
  if (empty($loaded_catalog['all'])) {
    set_transient($rl['key'], max(0, (int) $rl['used'] - 1), DAY_IN_SECONDS);
    return new WP_REST_Response(array(
      'ok'                  => false,
      'dailyLimit'          => $rl['limit'],
      'usedToday'           => max(0, (int) $rl['used'] - 1),
      'remainingDailyQuota' => min($rl['limit'], $rl['remaining'] + 1),
      'message'             => 'در حال حاضر کالای موجودی برای پیشنهاد یافت نشد.',
    ), 422);
  }

  // 30-minute transient cache for fresh single-turn requests (starter chips & repeat prompts = 0 token cost!)
  $is_fresh_turn = count($history) <= 1;
  $cache_key = $is_fresh_turn
    ? 'zabilo_ai_ans_' . md5(zabilo_ai_normalize_text($message) . '|' . $budget_toman . '|' . (int) floor(count($loaded_catalog['all']) / 50))
    : '';
  if ($cache_key !== '') {
    $cached_plan = get_transient($cache_key);
    if (is_array($cached_plan) && isset($cached_plan['items'])) {
      $verified_cached = zabilo_verify_and_enrich_ai_cart($cached_plan, $loaded_catalog['by_id'], $loaded_catalog['all'], $budget_toman);
      if (!empty($verified_cached['items'])) {
        $refunded_used = max(0, (int) $rl['used'] - 1);
        set_transient($rl['key'], $refunded_used, DAY_IN_SECONDS);
        return new WP_REST_Response(array(
          'ok'                  => true,
          'reply'               => $verified_cached['reply'],
          'budgetToman'         => $verified_cached['budgetToman'],
          'totalPrice'          => $verified_cached['totalPrice'],
          'overBudget'          => $verified_cached['overBudget'],
          'items'               => $verified_cached['items'],
          'dailyLimit'          => $rl['limit'],
          'usedToday'           => $refunded_used,
          'remainingDailyQuota' => max(0, $rl['limit'] - $refunded_used),
          'model'               => (string) ($cfg['model'] ?? 'gpt-4o-mini'),
          'cached'              => true,
        ), 200);
      }
    }
  }

  // Step 1: Fast local plan first; ONLY invoke LLM planner when intent is ambiguous/novel
  $max_items = min(120, max(40, (int) ($cfg['max_catalog_items'] ?? 70)));
  $fallback_plan = zabilo_ai_fallback_search_plan($message, $loaded_catalog['all']);
  $search_plan = $fallback_plan;
  $pre_retrieval = zabilo_ai_select_catalog_by_plan($loaded_catalog['all'], $fallback_plan, $message, $max_items);

  $norm_msg = zabilo_ai_normalize_text($message);
  $skip_planner = (mb_strlen($norm_msg) < 3)
    || ($fallback_plan['intent'] !== 'direct_items' && count($pre_retrieval['matchedGroups']) >= 1 && count($pre_retrieval['compact']) >= 12)
    || (count(explode(' ', $norm_msg)) <= 5 && count($pre_retrieval['matchedGroups']) >= 1 && count($pre_retrieval['compact']) >= 10);

  if (!$skip_planner) {
    $categories_summary = array_map(function ($label) {
      return trim((string) preg_replace('/\s*\(\d+\)\s*$/u', '', $label));
    }, zabilo_ai_summarize_categories($loaded_catalog['all'], 50));
    $search_plan = zabilo_ai_plan_catalog_search($message, $history, $categories_summary, $loaded_catalog['all'], $cfg);
  }

  if (empty($search_plan['needsProducts']) && !empty($search_plan['directReply'])) {
    return new WP_REST_Response(array(
      'ok'                  => true,
      'reply'               => $search_plan['directReply'],
      'budgetToman'         => $budget_toman,
      'totalPrice'          => 0,
      'overBudget'          => false,
      'items'               => array(),
      'dailyLimit'          => $rl['limit'],
      'usedToday'           => $rl['used'],
      'remainingDailyQuota' => $rl['remaining'],
      'model'               => (string) ($cfg['model'] ?? 'gpt-4o-mini'),
    ), 200);
  }

  // Step 2: Re-run retrieval only if LLM planner changed the plan
  $retrieval = $skip_planner
    ? $pre_retrieval
    : zabilo_ai_select_catalog_by_plan($loaded_catalog['all'], $search_plan, $message, $max_items);
  if (empty($retrieval['compact'])) {
    $refunded_used = max(0, (int) $rl['used'] - 1);
    set_transient($rl['key'], $refunded_used, DAY_IN_SECONDS);
    return new WP_REST_Response(array(
      'ok'                  => false,
      'dailyLimit'          => $rl['limit'],
      'usedToday'           => $refunded_used,
      'remainingDailyQuota' => max(0, $rl['limit'] - $refunded_used),
      'message'             => 'در حال حاضر کالای مرتبط موجودی برای پیشنهاد یافت نشد.',
    ), 422);
  }

  // Step 3: Compact pipe-delimited catalog (id|name|price) cuts prompt tokens by ~84% vs verbose JSON
  $lines = array();
  foreach ($retrieval['compact'] as $item) {
    $clean_name = mb_substr(trim((string) preg_replace('/[|\r\n]+/u', ' ', (string) ($item['name'] ?? ''))), 0, 48);
    $lines[] = ((int) $item['id']) . '|' . $clean_name . '|' . ((int) $item['price']);
  }
  $system_prompt = "دستیار خرید هوشمند زبیلو (فقط فارسی). فقط از ID لیست زیر انتخاب کن و کالا/قیمت نساز.\n"
    . "قوانین: 1) بودجه رعایت شود. 2) برای درخواست چندگروهی (مثل نوشیدنی و تنقلات/مهمانی) از همه گروه‌ها متعادل بچین؛ برای نوشیدنی فقط نوشابه/آبمیوه/دلستر/دوغ/شربت انتخاب کن نه چای/قهوه خشک مگر خواسته شود. 3) برای پختن/مواد اولیه هرگز محصول آماده (کیک/پیتزا/غذای آماده) انتخاب نکن؛ فقط مواد خام موجود را بگذار و موارد ناموجود را در reply بگو. 4) فقط JSON برگردان:\n"
    . '{"reply":"پاسخ کوتاه فارسی","budgetToman":0,"items":[{"productId":1,"quantity":1,"reason":"دلیل کوتاه"}]}' . "\n"
    . (!empty($search_plan['excludeReadyMade']) ? "هشدار: درخواست پخت‌وپز است؛ فقط مواد اولیه خام.\n" : '')
    . "کالاها (id|نام|تومان):\n"
    . implode("\n", $lines);

  $messages = array(
    array('role' => 'system', 'content' => $system_prompt),
  );
  foreach ($history as $h) {
    $messages[] = $h;
  }
  $user_payload = $budget_toman > 0
    ? ($message . ' (بودجه: ' . number_format($budget_toman) . ' تومان)')
    : $message;
  $messages[] = array('role' => 'user', 'content' => $user_payload);

  $chat_res = zabilo_call_openai_compatible_chat($messages, $cfg, true, array(
    'temperature' => 0.3,
    'max_tokens'  => 700,
    'timeout'     => 40,
  ));
  if (is_wp_error($chat_res)) {
    // Refund quota on upstream failure
    $refunded_used = max(0, (int) $rl['used'] - 1);
    set_transient($rl['key'], $refunded_used, DAY_IN_SECONDS);
    $err_data = $chat_res->get_error_data();
    $status = (is_array($err_data) && !empty($err_data['status'])) ? (int) $err_data['status'] : 502;
    return new WP_REST_Response(array(
      'ok'                  => false,
      'dailyLimit'          => $rl['limit'],
      'usedToday'           => $refunded_used,
      'remainingDailyQuota' => max(0, $rl['limit'] - $refunded_used),
      'message'             => $chat_res->get_error_message(),
    ), $status);
  }

  $parsed = zabilo_extract_json_object_from_text($chat_res['content']);
  if (!is_array($parsed)) {
    $parsed = array(
      'reply' => mb_substr(trim(strip_tags((string) $chat_res['content'])), 0, 400),
      'items' => array(),
    );
  }
  if ($cache_key !== '' && !empty($parsed['items']) && is_array($parsed['items'])) {
    set_transient($cache_key, $parsed, 30 * MINUTE_IN_SECONDS);
  }

  $verified = zabilo_verify_and_enrich_ai_cart($parsed, $loaded_catalog['by_id'], $loaded_catalog['all'], $budget_toman);

  return new WP_REST_Response(array(
    'ok'                  => true,
    'reply'               => $verified['reply'],
    'budgetToman'         => $verified['budgetToman'],
    'totalPrice'          => $verified['totalPrice'],
    'overBudget'          => $verified['overBudget'],
    'items'               => $verified['items'],
    'dailyLimit'          => $rl['limit'],
    'usedToday'           => $rl['used'],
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
