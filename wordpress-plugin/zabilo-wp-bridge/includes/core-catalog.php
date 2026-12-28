<?php
/**
 * Zabilo Core Settings, Catalog Serializer, Static Snapshot & Jalali Helpers
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_default_settings() {
  return array(
    'otp_enabled'              => false,
    'faraz_api_key'            => '',
    'faraz_originator'         => '3000505',
    'faraz_pattern_code'       => '',
    'faraz_pattern_var'        => 'code',
    'aqayepardakht_enabled'    => false,
    'aqayepardakht_sandbox'    => false,
    'aqayepardakht_pin'        => '',
    'aqayepardakht_title'      => 'درگاه پرداخت آنلاین آقای پرداخت',
    'zarinpal_enabled'         => false,
    'zarinpal_sandbox'         => false,
    'zarinpal_merchant_id'     => '',
    'zarinpal_title'           => 'درگاه پرداخت آنلاین زرین‌پال',
    'behpardakht_enabled'      => false,
    'behpardakht_terminal_id'  => '',
    'behpardakht_username'     => '',
    'behpardakht_password'     => '',
    'behpardakht_title'        => 'درگاه پرداخت آنلاین به‌پرداخت ملت',
    'support_phone'            => '02100000000',
    'express_banner_title'     => 'ارسال سریع و مطمئن',
    'express_banner_subtitle'  => 'سفارش خود را در سریع‌ترین زمان و با بسته‌بندی مطمئن درب منزل دریافت کنید.',
    'free_shipping_threshold'  => 500000,
    'standard_delivery_fee'    => 29000,
    'express_delivery_fee'     => 15000,
    'express_enabled'          => true,
    'cold_chain_categories'    => '',
    'scheduled_only_categories'=> '',
    'same_day_cutoff_hour'     => 20,
    'pending_expire_minutes'   => 15,
    'abandoned_cart_enabled'       => true,
    'abandoned_cart_delay_minutes' => 90,
    'auto_assign_single_courier' => false,
    'app_latest_version'       => '2.9.7',
    'app_min_version'          => '1.0.0',
    'app_force_update'         => false,
    'app_update_title'         => 'نسخه جدید اپلیکیشن زبیلو آماده است',
    'app_release_notes'        => 'بروزرسانی امن از طریق مایکت، حذف دسترسی‌های اضافی، پشتیبانی از درگاه زرین‌پال و بهبود سرعت صفحه اصلی و تسویه حساب',
    'app_myket_url'            => 'https://myket.ir/app/ir.zabilo.shop',
    'app_apk_url'              => '',
    'banners' => array(
      array(
        'id'               => 'b1',
        'title'            => 'پیشنهاد ویژه فروشگاه زبیلو',
        'highlight'        => 'خرید آنلاین سریع',
        'subtitle'         => 'جدیدترین محصولات فروشگاه با ارسال مطمئن',
        'ctaText'          => 'مشاهده محصولات',
        'imageUrl'         => '',
        'linkType'         => 'category',
        'targetCategoryId' => '',
        'targetProductId'  => 0,
        'targetUrl'        => '',
      ),
    ),
    'slots' => array(
      array(
        'id'                     => 'express-2h',
        'dayLabel'               => 'ارسال سریع',
        'timeLabel'              => 'تا ۲ ساعت',
        'startHour'              => 0,
        'endHour'                => 21,
        'maxOrders'              => 8,
        'isExpress'              => true,
        'isSameDay'              => true,
        'allowedShippingMethods' => array('express', 'cold_chain'),
        'extraFee'               => 0,
      ),
      array(
        'id'                     => 'today-eve',
        'dayLabel'               => 'امروز',
        'timeLabel'              => '۱۸:۰۰ - ۲۰:۰۰',
        'startHour'              => 18,
        'endHour'                => 20,
        'maxOrders'              => 5,
        'isExpress'              => false,
        'isSameDay'              => true,
        'allowedShippingMethods' => array('standard', 'cold_chain'),
        'extraFee'               => 0,
      ),
      array(
        'id'                     => 'today-late',
        'dayLabel'               => 'امروز',
        'timeLabel'              => '۲۰:۰۰ - ۲۲:۰۰',
        'startHour'              => 20,
        'endHour'                => 22,
        'maxOrders'              => 5,
        'isExpress'              => false,
        'isSameDay'              => true,
        'allowedShippingMethods' => array('standard', 'cold_chain'),
        'extraFee'               => 0,
      ),
      array(
        'id'                     => 'tomorrow-am',
        'dayLabel'               => 'فردا',
        'timeLabel'              => '۱۰:۰۰ - ۱۲:۰۰',
        'startHour'              => 10,
        'endHour'                => 12,
        'maxOrders'              => 5,
        'isExpress'              => false,
        'isSameDay'              => false,
        'allowedShippingMethods' => array('standard', 'cold_chain'),
        'extraFee'               => 0,
      ),
    ),
    'bundles'                          => array(),
    'auto_replace_bundle_items'        => true,
    'personal_bundle_enabled'          => true,
    'personal_bundle_discount_percent' => 0,
  );
}

function zabilo_normalize_slot_config($slot, $idx = 0) {
  $defaults_by_id = array(
    'express-2h'  => array('startHour' => 0, 'endHour' => 21, 'maxOrders' => 8),
    'today-eve'   => array('startHour' => 18, 'endHour' => 20, 'maxOrders' => 5),
    'today-late'  => array('startHour' => 20, 'endHour' => 22, 'maxOrders' => 5),
    'tomorrow-am' => array('startHour' => 10, 'endHour' => 12, 'maxOrders' => 5),
  );
  $id = sanitize_key((string) ($slot['id'] ?? ('slot-' . ($idx + 1))));
  $fallback = $defaults_by_id[$id] ?? array('startHour' => 0, 'endHour' => 23, 'maxOrders' => 5);
  $start_hour = isset($slot['startHour']) ? min(23, max(0, (int) $slot['startHour'])) : $fallback['startHour'];
  $end_hour = isset($slot['endHour']) ? min(24, max(1, (int) $slot['endHour'])) : $fallback['endHour'];
  if ($end_hour <= $start_hour) {
    $end_hour = min(24, $start_hour + 2);
  }
  $max_orders = isset($slot['maxOrders']) ? max(0, (int) $slot['maxOrders']) : $fallback['maxOrders'];

  return array(
    'id'                     => $id !== '' ? $id : ('slot-' . ($idx + 1)),
    'dayLabel'               => sanitize_text_field((string) ($slot['dayLabel'] ?? '')),
    'timeLabel'              => sanitize_text_field((string) ($slot['timeLabel'] ?? '')),
    'startHour'              => $start_hour,
    'endHour'                => $end_hour,
    'maxOrders'              => $max_orders,
    'isExpress'              => !empty($slot['isExpress']),
    'isSameDay'              => !empty($slot['isSameDay']),
    'allowedShippingMethods' => !empty($slot['allowedShippingMethods']) && is_array($slot['allowedShippingMethods'])
      ? array_values($slot['allowedShippingMethods'])
      : array('standard'),
    'extraFee'               => max(0, (int) ($slot['extraFee'] ?? 0)),
  );
}

function zabilo_normalize_bundle_config($bundle, $idx = 0) {
  if (!is_array($bundle)) {
    return null;
  }
  $title = sanitize_text_field((string) ($bundle['title'] ?? ''));
  if ($title === '') {
    return null;
  }
  $raw_id = sanitize_key((string) ($bundle['id'] ?? ('bundle-' . ($idx + 1))));
  $id = $raw_id !== '' ? $raw_id : ('bundle-' . ($idx + 1));
  $subtitle = sanitize_text_field((string) ($bundle['subtitle'] ?? ''));
  $discount_pct = min(50, max(0, (int) round((float) ($bundle['discountPercent'] ?? 0))));
  $enabled = !empty($bundle['enabled']);

  $items_raw = isset($bundle['items']) && is_array($bundle['items']) ? $bundle['items'] : array();
  $items = array();
  $seen_pids = array();
  foreach ($items_raw as $item) {
    if (!is_array($item)) {
      continue;
    }
    $pid = absint($item['wpProductId'] ?? ($item['productId'] ?? 0));
    if ($pid <= 0) {
      continue;
    }
    $qty = min(20, max(1, (int) ($item['quantity'] ?? 1)));
    if (isset($seen_pids[$pid])) {
      $existing_idx = $seen_pids[$pid];
      $items[$existing_idx]['quantity'] = min(20, $items[$existing_idx]['quantity'] + $qty);
    } else {
      $seen_pids[$pid] = count($items);
      $items[] = array(
        'productId'   => $pid,
        'wpProductId' => $pid,
        'quantity'    => $qty,
      );
    }
  }

  if (empty($items)) {
    return null;
  }

  $persian_pct = strtr((string) $discount_pct, array(
    '0' => '۰', '1' => '۱', '2' => '۲', '3' => '۳', '4' => '۴',
    '5' => '۵', '6' => '۶', '7' => '۷', '8' => '۸', '9' => '۹',
  ));

  return array(
    'id'              => $id,
    'title'           => $title,
    'subtitle'        => $subtitle,
    'badge'           => $discount_pct > 0 ? ($persian_pct . '٪ تخفیف ترکیبی') : '',
    'discountPercent' => $discount_pct,
    'enabled'         => $enabled,
    'items'           => $items,
  );
}

function zabilo_get_active_bundles_for_app($settings) {
  $raw = isset($settings['bundles']) && is_array($settings['bundles']) ? $settings['bundles'] : array();
  $global_auto_replace = array_key_exists('auto_replace_bundle_items', $settings)
    ? !empty($settings['auto_replace_bundle_items'])
    : true;
  $active = array();
  foreach (array_values($raw) as $idx => $b) {
    $norm = zabilo_normalize_bundle_config($b, $idx);
    if (!$norm || empty($norm['enabled'])) {
      continue;
    }
    $norm['autoReplace'] = $global_auto_replace;
    if (!empty($norm['items']) && is_array($norm['items'])) {
      foreach ($norm['items'] as $ii => $it) {
        $pid = (int) ($it['wpProductId'] ?? ($it['productId'] ?? 0));
        if ($pid > 0 && function_exists('get_the_terms')) {
          $terms = get_the_terms($pid, 'product_cat');
          if (is_array($terms)) {
            foreach ($terms as $t) {
              $slug = strtolower((string) $t->slug);
              if ($slug === 'uncategorized' || $slug === 'all-products') {
                continue;
              }
              $norm['items'][$ii]['categoryId'] = (string) $t->term_id;
              break;
            }
          }
        }
      }
    }
    $active[] = $norm;
  }
  return $active;
}

function zabilo_serialize_wc_product($p, $compact_mode = false, $weight_unit = '') {
  if (!$p || !is_object($p) || !method_exists($p, 'get_id')) {
    return null;
  }
  if ($weight_unit === '') {
    $weight_unit = (string) get_option('woocommerce_weight_unit', 'kg');
  }
  $image_ids = array();
  $main_img_id = $p->get_image_id();
  if ($main_img_id) {
    $image_ids[] = $main_img_id;
  }
  $gallery_ids = $p->get_gallery_image_ids();
  if (is_array($gallery_ids)) {
    $image_ids = array_values(array_unique(array_merge($image_ids, $gallery_ids)));
  }
  $thumb_url = '';
  if ($main_img_id) {
    $thumb_url = wp_get_attachment_image_url($main_img_id, 'woocommerce_thumbnail')
      ?: wp_get_attachment_image_url($main_img_id, 'medium')
      ?: '';
  }
  $images = array();
  if ($compact_mode) {
    if ($thumb_url !== '') {
      $images[] = array('src' => $thumb_url, 'thumbnail' => $thumb_url);
    } elseif (!empty($image_ids[0])) {
      $src = wp_get_attachment_image_url($image_ids[0], 'full');
      if ($src) {
        $images[] = array('src' => $src, 'thumbnail' => $src);
      }
    }
  } else {
    foreach ($image_ids as $img_id) {
      $src = wp_get_attachment_image_url($img_id, 'full');
      if ($src) {
        $item_thumb = wp_get_attachment_image_url($img_id, 'woocommerce_thumbnail')
          ?: wp_get_attachment_image_url($img_id, 'medium')
          ?: $src;
        $images[] = array('src' => $src, 'thumbnail' => $item_thumb);
      }
    }
  }
  $cats = array();
  $terms = get_the_terms($p->get_id(), 'product_cat');
  if (is_array($terms)) {
    foreach ($terms as $term) {
      if ($compact_mode) {
        $cats[] = array(
          'id'   => (int) $term->term_id,
          'name' => $term->name,
        );
      } else {
        $cats[] = array(
          'id'   => (int) $term->term_id,
          'name' => $term->name,
          'slug' => $term->slug,
        );
      }
    }
  }
  $attrs = array();
  if (!$compact_mode) {
    $raw_attrs = $p->get_attributes();
    if (is_array($raw_attrs)) {
      foreach ($raw_attrs as $attr) {
        if (!is_a($attr, 'WC_Product_Attribute') || !$attr->get_visible()) {
          continue;
        }
        $attr_name = $attr->is_taxonomy()
          ? wc_attribute_label($attr->get_name(), $p)
          : $attr->get_name();
        $attr_name = trim(wp_strip_all_tags((string) $attr_name));
        if ($attr_name === '') {
          continue;
        }
        $options = array();
        if ($attr->is_taxonomy()) {
          $term_names = wc_get_product_terms($p->get_id(), $attr->get_name(), array('fields' => 'names'));
          if (is_array($term_names)) {
            foreach ($term_names as $tn) {
              $clean_opt = trim(wp_strip_all_tags((string) $tn));
              if ($clean_opt !== '') {
                $options[] = $clean_opt;
              }
            }
          }
        } else {
          $raw_opts = $attr->get_options();
          if (is_array($raw_opts)) {
            foreach ($raw_opts as $opt) {
              $clean_opt = trim(wp_strip_all_tags((string) $opt));
              if ($clean_opt !== '') {
                $options[] = $clean_opt;
              }
            }
          }
        }
        if (!empty($options)) {
          $attrs[] = array(
            'name'    => $attr_name,
            'options' => array_values(array_unique($options)),
          );
        }
      }
    }
  }

  $item = array(
    'id'                => (int) $p->get_id(),
    'name'              => $p->get_name(),
    'slug'              => $p->get_slug(),
    'sku'               => (string) $p->get_sku(),
    'price'             => $p->get_price(),
    'regular_price'     => $p->get_regular_price(),
    'sale_price'        => $p->get_sale_price(),
    'short_description' => $p->get_short_description(),
    'description'       => $p->get_description(),
    'stock_status'      => $p->get_stock_status(),
    'stock_quantity'    => $p->get_stock_quantity(),
    'average_rating'    => (string) $p->get_average_rating(),
    'rating_count'      => (int) $p->get_rating_count(),
    'review_count'      => (int) $p->get_review_count(),
    'total_sales'       => (int) $p->get_total_sales(),
    'weight'            => (string) $p->get_weight(),
    'weight_unit'       => $weight_unit,
    'attributes'        => $compact_mode ? array() : $attrs,
    'thumbnail'         => $thumb_url,
    'images'            => $images,
    'categories'        => $cats,
  );
  if ($compact_mode) {
    unset($item['slug'], $item['description'], $item['short_description']);
  }
  return $item;
}

function zabilo_get_bundle_products_for_app($bundles) {
  if (!is_array($bundles) || empty($bundles) || !function_exists('wc_get_product')) {
    return array();
  }
  $pids = array();
  foreach ($bundles as $bundle) {
    if (!is_array($bundle) || empty($bundle['items']) || !is_array($bundle['items'])) {
      continue;
    }
    foreach ($bundle['items'] as $spec) {
      if (!is_array($spec)) {
        continue;
      }
      $pid = (int) ($spec['wpProductId'] ?? ($spec['productId'] ?? 0));
      if ($pid > 0) {
        $pids[$pid] = $pid;
      }
    }
  }
  if (empty($pids)) {
    return array();
  }
  $weight_unit = (string) get_option('woocommerce_weight_unit', 'kg');
  $result = array();
  foreach (array_slice(array_values($pids), 0, 50) as $pid) {
    $prod = wc_get_product($pid);
    if (!$prod || $prod->get_status() !== 'publish') {
      continue;
    }
    $serialized = zabilo_serialize_wc_product($prod, false, $weight_unit);
    if (is_array($serialized)) {
      $result[] = $serialized;
    }
  }
  return $result;
}

function zabilo_get_static_catalog_paths() {
  if (!function_exists('wp_upload_dir')) {
    return null;
  }
  $uploads = wp_upload_dir();
  if (!is_array($uploads) || !empty($uploads['error']) || empty($uploads['basedir']) || empty($uploads['baseurl'])) {
    return null;
  }
  $dir = trailingslashit($uploads['basedir']) . 'zabilo-cache';
  $base_url = trailingslashit($uploads['baseurl']) . 'zabilo-cache';
  return array(
    'dir'  => $dir,
    'file' => $dir . '/catalog-compact.json',
    'url'  => $base_url . '/catalog-compact.json',
  );
}

function zabilo_write_static_catalog_snapshot($payload, $cache_ver) {
  $paths = zabilo_get_static_catalog_paths();
  if (!$paths || !is_array($payload) || empty($payload['ok'])) {
    return false;
  }
  if (!file_exists($paths['dir'])) {
    wp_mkdir_p($paths['dir']);
  }
  $htaccess_path = $paths['dir'] . '/.htaccess';
  if (!file_exists($htaccess_path)) {
    $htaccess = "Options -Indexes\n"
      . "<IfModule mod_deflate.c>\n"
      . "  AddOutputFilterByType DEFLATE application/json\n"
      . "</IfModule>\n"
      . "<IfModule mod_headers.c>\n"
      . "  Header set Access-Control-Allow-Origin \"*\"\n"
      . "  Header set Cache-Control \"public, max-age=300\"\n"
      . "</IfModule>\n"
      . "<FilesMatch \"\\.php$\">\n"
      . "  <IfModule mod_authz_core.c>\n"
      . "    Require all denied\n"
      . "  </IfModule>\n"
      . "  <IfModule !mod_authz_core.c>\n"
      . "    Deny from all\n"
      . "  </IfModule>\n"
      . "</FilesMatch>\n";
    @file_put_contents($htaccess_path, $htaccess);
  }
  $json = wp_json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  if (!is_string($json) || strlen($json) < 32) {
    return false;
  }
  $tmp_path = $paths['file'] . '.tmp.' . wp_rand(1000, 9999);
  $written = @file_put_contents($tmp_path, $json, LOCK_EX);
  if ($written === false) {
    @unlink($tmp_path);
    return false;
  }
  if (!@rename($tmp_path, $paths['file'])) {
    @unlink($tmp_path);
    return false;
  }
  update_option('zabilo_static_catalog_ver', (int) $cache_ver, false);
  return true;
}

function zabilo_get_static_catalog_url() {
  $paths = zabilo_get_static_catalog_paths();
  if (!$paths || !file_exists($paths['file'])) {
    return '';
  }
  $cache_ver = (int) get_option('zabilo_catalog_cache_ver', 1);
  $static_ver = (int) get_option('zabilo_static_catalog_ver', 0);
  if ($static_ver !== $cache_ver) {
    return '';
  }
  return add_query_arg('v', $cache_ver, set_url_scheme($paths['url'], 'https'));
}

function zabilo_evaluate_order_bundle_discount($resolved_items, $settings) {
  $bundles = zabilo_get_active_bundles_for_app($settings);
  if (empty($bundles) || empty($resolved_items)) {
    return array('discount' => 0, 'title' => '', 'id' => '');
  }

  $allow_auto_replace = array_key_exists('auto_replace_bundle_items', $settings)
    ? !empty($settings['auto_replace_bundle_items'])
    : true;
  $qty_by_pid = array();
  $price_by_pid = array();
  $cats_by_pid = array();
  foreach ($resolved_items as $entry) {
    if (!isset($entry['product']) || !is_object($entry['product'])) {
      continue;
    }
    $prod = $entry['product'];
    $pid = (int) $prod->get_id();
    $qty = max(0, (int) ($entry['qty'] ?? 0));
    $price = max(0, (float) $prod->get_price());
    if ($pid <= 0 || $qty <= 0 || $price <= 0 || !$prod->is_in_stock()) {
      continue;
    }
    $qty_by_pid[$pid] = ($qty_by_pid[$pid] ?? 0) + $qty;
    $price_by_pid[$pid] = $price;
    if (!isset($cats_by_pid[$pid]) && function_exists('get_the_terms')) {
      $cats_by_pid[$pid] = array();
      $terms = get_the_terms($pid, 'product_cat');
      if (is_array($terms)) {
        foreach ($terms as $t) {
          $slug = strtolower((string) $t->slug);
          if ($slug === 'uncategorized' || $slug === 'all-products') {
            continue;
          }
          $cats_by_pid[$pid][] = (int) $t->term_id;
        }
      }
    }
  }

  $best_discount = 0;
  $best_title = '';
  $best_id = '';

  foreach ($bundles as $bundle) {
    $pct = min(50, max(0, (int) ($bundle['discountPercent'] ?? 0)));
    if ($pct <= 0 || empty($bundle['items'])) {
      continue;
    }
    $eligible = true;
    $bundle_original_total = 0.0;
    $available_qty = $qty_by_pid;
    foreach ($bundle['items'] as $req) {
      $req_pid = (int) ($req['wpProductId'] ?? ($req['productId'] ?? 0));
      $req_qty = max(1, (int) ($req['quantity'] ?? 1));
      if ($req_pid > 0 && isset($available_qty[$req_pid]) && $available_qty[$req_pid] >= $req_qty && !empty($price_by_pid[$req_pid])) {
        $available_qty[$req_pid] -= $req_qty;
        $bundle_original_total += $price_by_pid[$req_pid] * $req_qty;
        continue;
      }
      $replaced = false;
      if ($allow_auto_replace && !empty($req['categoryId'])) {
        $req_cat_id = (int) $req['categoryId'];
        if ($req_cat_id > 0) {
          foreach ($available_qty as $cand_pid => $cand_qty) {
            if ($cand_qty < $req_qty || empty($price_by_pid[$cand_pid])) {
              continue;
            }
            if (!empty($cats_by_pid[$cand_pid]) && in_array($req_cat_id, $cats_by_pid[$cand_pid], true)) {
              $available_qty[$cand_pid] -= $req_qty;
              $bundle_original_total += $price_by_pid[$cand_pid] * $req_qty;
              $replaced = true;
              break;
            }
          }
        }
      }
      if (!$replaced) {
        $eligible = false;
        break;
      }
    }
    if (!$eligible || $bundle_original_total <= 0) {
      continue;
    }
    $discount = (int) round(($bundle_original_total * $pct) / 100);
    if ($discount > $best_discount) {
      $best_discount = $discount;
      $best_title = (string) ($bundle['title'] ?? '');
      $best_id = (string) ($bundle['id'] ?? '');
    }
  }

  return array(
    'discount' => $best_discount,
    'title'    => $best_title,
    'id'       => $best_id,
  );
}

function zabilo_get_settings() {
  $saved = get_option(ZABILO_BRIDGE_OPTION, array());
  if (!is_array($saved)) {
    $saved = array();
  }
  $merged = wp_parse_args($saved, zabilo_default_settings());
  $raw_slots = isset($merged['slots']) && is_array($merged['slots']) ? $merged['slots'] : zabilo_default_settings()['slots'];
  $normalized_slots = array();
  foreach (array_values($raw_slots) as $idx => $sl) {
    if (!is_array($sl)) {
      continue;
    }
    $normalized_slots[] = zabilo_normalize_slot_config($sl, $idx);
  }
  $merged['slots'] = $normalized_slots;

  $raw_bundles = isset($merged['bundles']) && is_array($merged['bundles']) ? $merged['bundles'] : array();
  $normalized_bundles = array();
  foreach (array_values($raw_bundles) as $idx => $bnd) {
    $norm_bnd = zabilo_normalize_bundle_config($bnd, $idx);
    if ($norm_bnd) {
      $normalized_bundles[] = $norm_bnd;
    }
  }
  $merged['bundles'] = $normalized_bundles;
  $merged['banners'] = isset($merged['banners']) && is_array($merged['banners'])
    ? array_values($merged['banners'])
    : array();
  return $merged;
}

function zabilo_get_signing_secret() {
  $secret = get_option(ZABILO_SECRET_OPTION, '');
  if (!is_string($secret) || strlen($secret) < 32) {
    $secret = wp_generate_password(64, true, true);
    update_option(ZABILO_SECRET_OPTION, $secret, false);
  }
  return $secret;
}

function zabilo_base64url_encode($data) {
  return rtrim(strtr(base64_encode((string) $data), '+/', '-_'), '=');
}

function zabilo_base64url_decode($data) {
  $padded = strtr((string) $data, '-_', '+/');
  $pad_len = strlen($padded) % 4;
  if ($pad_len > 0) {
    $padded .= str_repeat('=', 4 - $pad_len);
  }
  return base64_decode($padded, true);
}

function zabilo_to_persian_digits($raw) {
  $en = array('0', '1', '2', '3', '4', '5', '6', '7', '8', '9');
  $fa = array('۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹');
  return str_replace($en, $fa, (string) $raw);
}

function zabilo_gregorian_to_jalali($gy, $gm, $gd) {
  $gy = (int) $gy;
  $gm = (int) $gm;
  $gd = (int) $gd;
  $g_d_m = array(0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334);
  $gy2 = ($gm > 2) ? ($gy + 1) : $gy;
  $days = 355666 + (365 * $gy) + (int) (($gy2 + 3) / 4) - (int) (($gy2 + 99) / 100) + (int) (($gy2 + 399) / 400) + $gd + $g_d_m[$gm - 1];
  $jy = -1595 + (33 * (int) ($days / 12053));
  $days %= 12053;
  $jy += 4 * (int) ($days / 1461);
  $days %= 1461;
  if ($days > 365) {
    $jy += (int) (($days - 1) / 365);
    $days = ($days - 1) % 365;
  }
  if ($days < 186) {
    $jm = 1 + (int) ($days / 31);
    $jd = 1 + ($days % 31);
  } else {
    $jm = 7 + (int) (($days - 186) / 30);
    $jd = 1 + (($days - 186) % 30);
  }
  return array('year' => $jy, 'month' => $jm, 'day' => $jd);
}

function zabilo_tehran_today_info($day_offset = 0) {
  $tz = new \DateTimeZone('Asia/Tehran');
  $now = new \DateTimeImmutable('now', $tz);
  $offset = (int) $day_offset;
  $target = $offset !== 0 ? $now->modify(($offset > 0 ? '+' : '') . $offset . ' days') : $now;

  $j = zabilo_gregorian_to_jalali((int) $target->format('Y'), (int) $target->format('n'), (int) $target->format('j'));
  $months = array(
    1  => 'فروردین',
    2  => 'اردیبهشت',
    3  => 'خرداد',
    4  => 'تیر',
    5  => 'مرداد',
    6  => 'شهریور',
    7  => 'مهر',
    8  => 'آبان',
    9  => 'آذر',
    10 => 'دی',
    11 => 'بهمن',
    12 => 'اسفند',
  );
  $jalali_ascii = sprintf('%04d/%02d/%02d', $j['year'], $j['month'], $j['day']);
  $month_name = $months[$j['month']] ?? '';
  $jalali_label = zabilo_to_persian_digits($j['day']) . ' ' . $month_name . ' ' . zabilo_to_persian_digits($j['year']);

  return array(
    'ymd'          => $target->format('Y-m-d'),
    'jalali'       => $jalali_ascii,
    'jalali_label' => trim($jalali_label),
    'hour'         => (int) $now->format('G'),
    'minute'       => (int) $now->format('i'),
  );
}

function zabilo_is_allowed_origin($origin) {
  if (!is_string($origin) || $origin === '') {
    return false;
  }
  $site_host = wp_parse_url(home_url(), PHP_URL_HOST);
  $origin_host = wp_parse_url($origin, PHP_URL_HOST);
  if ($site_host && $origin_host && strcasecmp($site_host, $origin_host) === 0) {
    return true;
  }
  if (preg_match('#^https?://(localhost|127\.0\.0\.1)(:\d+)?$#i', $origin)) {
    return true;
  }
  if (strcasecmp($origin, 'capacitor://localhost') === 0 || strcasecmp($origin, 'ionic://localhost') === 0) {
    return true;
  }
  if (preg_match('#^https://[a-z0-9-]+\.[a-z0-9-]+\.run\.app$#i', $origin)) {
    return true;
  }
  return false;
}

function zabilo_format_wc_order_for_app(WC_Order $order) {
  $items = array();
  foreach ($order->get_items() as $item) {
    $product = is_callable(array($item, 'get_product')) ? $item->get_product() : null;
    $img_url = '';
    if ($product && $product->get_image_id()) {
      $src = wp_get_attachment_image_url($product->get_image_id(), 'medium');
      if ($src) {
        $img_url = $src;
      }
    }
    $qty = max(1, (int) $item->get_quantity());
    $total = (float) $item->get_total();
    $items[] = array(
      'product_id' => (int) $item->get_product_id(),
      'name'       => $item->get_name(),
      'quantity'   => $qty,
      'price'      => $qty > 0 ? round($total / $qty) : 0,
      'image'      => $img_url ? array('src' => $img_url) : null,
    );
  }

  $meta_data = array();
  $window = $order->get_meta('_zabilo_delivery_window');
  $slot_id = (string) $order->get_meta('_zabilo_slot_id');
  $delivery_date = (string) $order->get_meta('_zabilo_delivery_date');
  $delivery_jalali = (string) $order->get_meta('_zabilo_delivery_date_jalali');
  $delivery_jalali_label = (string) $order->get_meta('_zabilo_delivery_date_jalali_label');
  $delivery_code = zabilo_ensure_order_delivery_code($order);
  $assigned_courier_id = (string) $order->get_meta('_zabilo_assigned_courier_id');
  $assigned_courier_name = (string) $order->get_meta('_zabilo_assigned_courier_name');
  $assigned_courier_phone = (string) $order->get_meta('_zabilo_assigned_courier_phone');
  $substitution_policy = (string) $order->get_meta('_zabilo_substitution_policy');
  $is_other_recipient = (string) $order->get_meta('_zabilo_is_other_recipient');
  $recipient_name = (string) $order->get_meta('_zabilo_recipient_name');
  $recipient_phone = (string) $order->get_meta('_zabilo_recipient_phone');
  $bundle_discount = (int) $order->get_meta('_zabilo_bundle_discount');
  $cashback_amount = (int) $order->get_meta('_zabilo_cashback_amount');
  $loyalty_earned_points = (int) $order->get_meta('_zabilo_loyalty_earned_points');
  $loyalty_redeemed_points = (int) $order->get_meta('_zabilo_loyalty_redeemed_points');
  $loyalty_redeemed_discount = (int) $order->get_meta('_zabilo_loyalty_redeemed_discount');
  $ship_method = $order->get_meta('_zabilo_shipping_method');
  $pay_channel = $order->get_meta('_zabilo_payment_channel');
  $wallet_used = (int) $order->get_meta('_zabilo_wallet_used');
  $lat = $order->get_meta('_zabilo_delivery_lat');
  $lng = $order->get_meta('_zabilo_delivery_lng');
  $map_url = $order->get_meta('_zabilo_map_url');
  $gw_provider = (string) $order->get_meta('_zabilo_gateway_provider');
  $ap_transid = (string) $order->get_meta('_zabilo_ap_transid');
  $ap_tracking = (string) $order->get_meta('_zabilo_ap_tracking_number');
  $ap_card = (string) $order->get_meta('_zabilo_ap_cardnumber');
  $ap_bank = (string) $order->get_meta('_zabilo_ap_bank');
  $ap_pay_url = (string) $order->get_meta('_zabilo_payment_url');
  if ($window) {
    $meta_data[] = array('key' => '_zabilo_delivery_window', 'value' => (string) $window);
  }
  if ($slot_id !== '') {
    $meta_data[] = array('key' => '_zabilo_slot_id', 'value' => $slot_id);
  }
  if ($delivery_date !== '') {
    $meta_data[] = array('key' => '_zabilo_delivery_date', 'value' => $delivery_date);
  }
  if ($delivery_jalali !== '') {
    $meta_data[] = array('key' => '_zabilo_delivery_date_jalali', 'value' => $delivery_jalali);
  }
  if ($delivery_jalali_label !== '') {
    $meta_data[] = array('key' => '_zabilo_delivery_date_jalali_label', 'value' => $delivery_jalali_label);
  }
  if ($delivery_code !== '') {
    $meta_data[] = array('key' => '_zabilo_delivery_code', 'value' => $delivery_code);
  }
  if ($assigned_courier_id !== '') {
    $meta_data[] = array('key' => '_zabilo_assigned_courier_id', 'value' => $assigned_courier_id);
  }
  if ($assigned_courier_name !== '') {
    $meta_data[] = array('key' => '_zabilo_assigned_courier_name', 'value' => $assigned_courier_name);
  }
  if ($assigned_courier_phone !== '') {
    $meta_data[] = array('key' => '_zabilo_assigned_courier_phone', 'value' => $assigned_courier_phone);
  }
  if ($substitution_policy !== '') {
    $meta_data[] = array('key' => '_zabilo_substitution_policy', 'value' => $substitution_policy);
  }
  if ($is_other_recipient === '1' && ($recipient_name !== '' || $recipient_phone !== '')) {
    $meta_data[] = array('key' => '_zabilo_is_other_recipient', 'value' => '1');
    if ($recipient_name !== '') {
      $meta_data[] = array('key' => '_zabilo_recipient_name', 'value' => $recipient_name);
    }
    if ($recipient_phone !== '') {
      $meta_data[] = array('key' => '_zabilo_recipient_phone', 'value' => $recipient_phone);
    }
  }
  if ($bundle_discount > 0) {
    $meta_data[] = array('key' => '_zabilo_bundle_discount', 'value' => (string) $bundle_discount);
  }
  if ($cashback_amount > 0) {
    $meta_data[] = array('key' => '_zabilo_cashback_amount', 'value' => (string) $cashback_amount);
  }
  if ($loyalty_earned_points > 0) {
    $meta_data[] = array('key' => '_zabilo_loyalty_earned_points', 'value' => (string) $loyalty_earned_points);
  }
  if ($loyalty_redeemed_points > 0) {
    $meta_data[] = array('key' => '_zabilo_loyalty_redeemed_points', 'value' => (string) $loyalty_redeemed_points);
  }
  if ($loyalty_redeemed_discount > 0) {
    $meta_data[] = array('key' => '_zabilo_loyalty_redeemed_discount', 'value' => (string) $loyalty_redeemed_discount);
  }
  if ($ship_method) {
    $meta_data[] = array('key' => '_zabilo_shipping_method', 'value' => (string) $ship_method);
  }
  if ($pay_channel) {
    $meta_data[] = array('key' => '_zabilo_payment_channel', 'value' => (string) $pay_channel);
  }
  if ($wallet_used > 0) {
    $meta_data[] = array('key' => '_zabilo_wallet_used', 'value' => (string) $wallet_used);
  }
  if ($lat !== '' && $lng !== '') {
    $meta_data[] = array('key' => '_zabilo_delivery_lat', 'value' => (string) $lat);
    $meta_data[] = array('key' => '_zabilo_delivery_lng', 'value' => (string) $lng);
    $meta_data[] = array(
      'key'   => '_zabilo_map_url',
      'value' => $map_url ? (string) $map_url : ('https://maps.google.com/?q=' . $lat . ',' . $lng),
    );
  }
  if ($gw_provider !== '') {
    $meta_data[] = array('key' => '_zabilo_gateway_provider', 'value' => $gw_provider);
  }
  if ($ap_transid !== '') {
    $meta_data[] = array('key' => '_zabilo_ap_transid', 'value' => $ap_transid);
  }
  if ($ap_tracking !== '') {
    $meta_data[] = array('key' => '_zabilo_ap_tracking_number', 'value' => $ap_tracking);
  }
  if ($ap_card !== '') {
    $meta_data[] = array('key' => '_zabilo_ap_cardnumber', 'value' => $ap_card);
  }
  if ($ap_bank !== '') {
    $meta_data[] = array('key' => '_zabilo_ap_bank', 'value' => $ap_bank);
  }
  if ($ap_pay_url !== '' && $order->get_status() === 'pending' && !$order->is_paid()) {
    $meta_data[] = array('key' => '_zabilo_payment_url', 'value' => $ap_pay_url);
  }

  $created = $order->get_date_created();
  return array(
    'id'                   => (int) $order->get_id(),
    'number'               => (string) $order->get_order_number(),
    'status'               => (string) $order->get_status(),
    'date_created'         => $created ? $created->date('c') : gmdate('c'),
    'total'                => (string) $order->get_total(),
    'shipping_total'       => (string) $order->get_shipping_total(),
    'discount_total'       => (string) $order->get_discount_total(),
    'payment_method'       => (string) $order->get_payment_method(),
    'payment_method_title' => (string) $order->get_payment_method_title(),
    'customer_note'        => (string) $order->get_customer_note(),
    'billing'              => array(
      'first_name' => (string) $order->get_billing_first_name(),
      'last_name'  => (string) $order->get_billing_last_name(),
      'phone'      => (string) $order->get_billing_phone(),
      'address_1'  => (string) $order->get_billing_address_1(),
      'city'       => (string) $order->get_billing_city(),
    ),
    'line_items'           => $items,
    'meta_data'            => $meta_data,
  );
}

function zabilo_format_jalali_datetime_label($gmt_datetime) {
  try {
    $tz_utc = new \DateTimeZone('UTC');
    $tz_tehran = new \DateTimeZone('Asia/Tehran');
    $dt = new \DateTimeImmutable((string) $gmt_datetime, $tz_utc);
    $tehran = $dt->setTimezone($tz_tehran);
    $j = zabilo_gregorian_to_jalali((int) $tehran->format('Y'), (int) $tehran->format('n'), (int) $tehran->format('j'));
    $months = array(
      1  => 'فروردین',
      2  => 'اردیبهشت',
      3  => 'خرداد',
      4  => 'تیر',
      5  => 'مرداد',
      6  => 'شهریور',
      7  => 'مهر',
      8  => 'آبان',
      9  => 'آذر',
      10 => 'دی',
      11 => 'بهمن',
      12 => 'اسفند',
    );
    $month_name = $months[$j['month']] ?? '';
    return trim(zabilo_to_persian_digits($j['day']) . ' ' . $month_name . ' ' . zabilo_to_persian_digits($j['year']));
  } catch (\Exception $e) {
    return 'امروز';
  }
}

function zabilo_format_product_review_for_app(WP_Comment $comment) {
  $rating_raw = (int) get_comment_meta($comment->comment_ID, 'rating', true);
  $rating = min(5, max(1, $rating_raw > 0 ? $rating_raw : 5));
  $verified = (bool) get_comment_meta($comment->comment_ID, 'verified', true);
  $gmt_str = $comment->comment_date_gmt ?: gmdate('Y-m-d H:i:s');
  $iso = str_replace(' ', 'T', $gmt_str) . 'Z';
  $author = trim(wp_strip_all_tags((string) $comment->comment_author));
  $content = trim(wp_strip_all_tags((string) $comment->comment_content));

  return array(
    'id'             => (int) $comment->comment_ID,
    'productId'      => (int) $comment->comment_post_ID,
    'reviewerName'   => $author !== '' ? $author : 'کاربر زبیلو',
    'rating'         => $rating,
    'comment'        => $content,
    'verified'       => $verified,
    'createdAtIso'   => $iso,
    'createdAtLabel' => zabilo_format_jalali_datetime_label($gmt_str),
  );
}

function zabilo_build_product_review_summary(array $reviews, $product = null) {
  $breakdown = array('5' => 0, '4' => 0, '3' => 0, '2' => 0, '1' => 0);
  $total_score = 0;
  $count = 0;
  foreach ($reviews as $rev) {
    if (!is_array($rev)) continue;
    $star = min(5, max(1, (int) ($rev['rating'] ?? 5)));
    $breakdown[(string) $star] = (int) ($breakdown[(string) $star] ?? 0) + 1;
    $total_score += $star;
    $count++;
  }
  if ($count === 0 && $product && is_object($product) && method_exists($product, 'get_average_rating')) {
    return array(
      'averageRating' => round((float) $product->get_average_rating(), 1),
      'reviewCount'   => (int) $product->get_review_count(),
      'breakdown'     => $breakdown,
    );
  }
  return array(
    'averageRating' => $count > 0 ? round($total_score / $count, 1) : 0,
    'reviewCount'   => $count,
    'breakdown'     => $breakdown,
  );
}

function zabilo_sanitize_myket_store_url($raw_url) {
  $default = 'https://myket.ir/app/ir.zabilo.shop';
  $trimmed = trim((string) $raw_url);
  if ($trimmed === '') {
    return $default;
  }
  $lower = strtolower($trimmed);
  if (strpos($lower, 'myket://details?id=') === 0) {
    $parts = wp_parse_url($trimmed);
    $query = array();
    if (!empty($parts['query'])) {
      parse_str($parts['query'], $query);
    }
    $pkg = isset($query['id']) ? trim((string) $query['id']) : '';
    if ($pkg !== '' && preg_match('/^[a-zA-Z0-9._-]+$/', $pkg) && strpos($pkg, '.') !== false) {
      return 'https://myket.ir/app/' . $pkg;
    }
    return $default;
  }
  $clean = esc_url_raw($trimmed, array('https'));
  if (!is_string($clean) || $clean === '') {
    return $default;
  }
  $host = strtolower((string) wp_parse_url($clean, PHP_URL_HOST));
  if ($host !== 'myket.ir' && $host !== 'www.myket.ir') {
    return $default;
  }
  return $clean;
}

function zabilo_build_app_update_payload($s) {
  $store_url = zabilo_sanitize_myket_store_url($s['app_myket_url'] ?? '');
  return array(
    'latestVersion'       => sanitize_text_field((string) ($s['app_latest_version'] ?? '2.9.7')),
    'minSupportedVersion' => sanitize_text_field((string) ($s['app_min_version'] ?? '1.0.0')),
    'forceUpdate'         => !empty($s['app_force_update']),
    'title'               => sanitize_text_field((string) ($s['app_update_title'] ?? '')),
    'releaseNotes'        => sanitize_textarea_field((string) ($s['app_release_notes'] ?? '')),
    'storeUrl'            => $store_url,
    'apkUrl'              => '',
    'updatedAt'           => gmdate('c'),
  );
}
