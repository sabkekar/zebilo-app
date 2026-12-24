<?php
/**
 * Plugin Name: Zabilo App & FarazSMS Bridge
 * Plugin URI: https://zebilo.ir
 * Description: مدیریت بنرها، زمان تحویل هوشمند، کنترل نسخه و آپدیت درون‌برنامه‌ای، کیف پول و دعوت از دوستان، تیکت پشتیبانی، سوالات متداول و ارسال پیامک تایید برای اپلیکیشن موبایل زبیلو.
 * Version: 2.2.9
 * Author: Zabilo
 * Text Domain: zabilo-wp-bridge
 */

if (!defined('ABSPATH')) {
  exit;
}

define('ZABILO_BRIDGE_OPTION', 'zabilo_bridge_settings_v1');
define('ZABILO_REQUESTS_OPTION', 'zabilo_product_requests_v1');
define('ZABILO_SECRET_OPTION', 'zabilo_bridge_secret_v1');
define('ZABILO_FAQS_OPTION', 'zabilo_faqs_v1');
define('ZABILO_TICKETS_OPTION', 'zabilo_support_tickets_v1');
define('ZABILO_REFERRALS_OPTION', 'zabilo_referrals_v1');
define('ZABILO_WALLET_SETTINGS_OPTION', 'zabilo_wallet_referral_settings_v1');
define('ZABILO_WALLET_DB_VERSION', '1');
define('ZABILO_WALLET_DB_VERSION_OPTION', 'zabilo_wallet_db_version');
define('ZABILO_RESTOCK_DEMAND_OPTION', 'zabilo_restock_demand_stats');
define('ZABILO_ABANDONED_CARTS_OPTION', 'zabilo_abandoned_carts');
define('ZABILO_ABANDONED_CART_NOTICES_OPTION', 'zabilo_abandoned_cart_notices');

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

function zabilo_issue_customer_token($phone) {
  $payload = wp_json_encode(array(
    'phone' => zabilo_normalize_iran_phone($phone),
    'exp'   => time() + (30 * DAY_IN_SECONDS),
  ));
  $encoded = zabilo_base64url_encode($payload);
  $sig = hash_hmac('sha256', $encoded, zabilo_get_signing_secret());
  return 'zbl1.' . $encoded . '.' . $sig;
}

function zabilo_extract_token_from_request(WP_REST_Request $req) {
  $custom = $req->get_header('x_zabilo_token');
  if (!$custom && isset($_SERVER['HTTP_X_ZABILO_TOKEN'])) {
    $custom = sanitize_text_field(wp_unslash($_SERVER['HTTP_X_ZABILO_TOKEN']));
  }
  if (is_string($custom) && trim($custom) !== '') {
    return trim($custom);
  }

  $auth = $req->get_header('authorization');
  if (!$auth && isset($_SERVER['HTTP_AUTHORIZATION'])) {
    $auth = sanitize_text_field(wp_unslash($_SERVER['HTTP_AUTHORIZATION']));
  }
  if (!$auth && isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
    $auth = sanitize_text_field(wp_unslash($_SERVER['REDIRECT_HTTP_AUTHORIZATION']));
  }
  if (is_string($auth) && stripos($auth, 'Bearer ') === 0) {
    return trim(substr($auth, 7));
  }

  return '';
}

function zabilo_verify_customer_token_from_request(WP_REST_Request $req) {
  $token = zabilo_extract_token_from_request($req);
  if ($token === '') {
    return null;
  }

  $parts = explode('.', $token);
  if (count($parts) !== 3 || $parts[0] !== 'zbl1') {
    return null;
  }

  $encoded = $parts[1];
  $sig = $parts[2];
  $expected_sig = hash_hmac('sha256', $encoded, zabilo_get_signing_secret());
  if (!hash_equals($expected_sig, $sig)) {
    return null;
  }

  $json = zabilo_base64url_decode($encoded);
  if ($json === false) {
    return null;
  }
  $data = json_decode($json, true);
  if (!is_array($data) || empty($data['phone']) || empty($data['exp'])) {
    return null;
  }
  if ((int) $data['exp'] < time()) {
    return null;
  }

  $phone = zabilo_normalize_iran_phone($data['phone']);
  if (!preg_match('/^09\d{9}$/', $phone)) {
    return null;
  }
  return $phone;
}

function zabilo_rest_require_customer_token(WP_REST_Request $req) {
  $token = zabilo_extract_token_from_request($req);
  if ($token === '') {
    return new WP_Error(
      'zabilo_missing_token',
      'توکن احراز هویت ارسال نشده است.',
      array('status' => 401)
    );
  }
  $phone = zabilo_verify_customer_token_from_request($req);
  if ($phone === null) {
    return new WP_Error(
      'zabilo_invalid_token',
      'نشست کاربری نامعتبر یا منقضی شده است.',
      array('status' => 401)
    );
  }
  return true;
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

function zabilo_split_full_name($full_name) {
  $clean = trim(preg_replace('/\s+/', ' ', sanitize_text_field((string) $full_name)));
  if ($clean === '') {
    return array('کاربر', 'زبیلو');
  }
  $parts = explode(' ', $clean);
  $first = $parts[0];
  $last = count($parts) > 1 ? implode(' ', array_slice($parts, 1)) : '';
  return array($first, $last);
}

function zabilo_sanitize_avatar_value($raw) {
  $val = trim((string) $raw);
  if ($val === '') {
    return '';
  }
  $allowed_presets = array(
    'preset:emerald',
    'preset:basket',
    'preset:farmer',
    'preset:chef',
    'preset:olive',
    'preset:leaf',
  );
  if (in_array($val, $allowed_presets, true)) {
    return $val;
  }
  if (strlen($val) <= 180000 && preg_match('#^data:image/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$#i', $val)) {
    return $val;
  }
  if (preg_match('#^https?://#i', $val)) {
    return esc_url_raw($val, array('http', 'https'));
  }
  return '';
}

function zabilo_find_user_by_phone($phone) {
  $normalized = zabilo_normalize_iran_phone($phone);
  if (!preg_match('/^09\d{9}$/', $normalized)) {
    return null;
  }
  $alt_plus98 = '+98' . substr($normalized, 1);
  $no_zero = substr($normalized, 1);
  $candidates = array($normalized, $alt_plus98, $no_zero);

  $users = get_users(array(
    'number'     => 1,
    'meta_query' => array(
      'relation' => 'OR',
      array(
        'key'     => 'billing_phone',
        'value'   => $candidates,
        'compare' => 'IN',
      ),
      array(
        'key'     => 'digits_phone',
        'value'   => $candidates,
        'compare' => 'IN',
      ),
    ),
  ));
  if (!empty($users[0]) && $users[0] instanceof WP_User) {
    return $users[0];
  }

  foreach (array($normalized, 'zabilo_' . $normalized) as $login) {
    $by_login = get_user_by('login', $login);
    if ($by_login instanceof WP_User) {
      return $by_login;
    }
  }
  return null;
}

function zabilo_find_or_create_customer_by_phone($phone, $requested_name = '', $grant_signup_gift = false) {
  $normalized = zabilo_normalize_iran_phone($phone);
  if (!preg_match('/^09\d{9}$/', $normalized)) {
    return null;
  }

  $clean_requested_name = trim(sanitize_text_field((string) $requested_name));
  $existing = zabilo_find_user_by_phone($normalized);
  if ($existing instanceof WP_User) {
    if ($clean_requested_name !== '') {
      $current_name = trim($existing->first_name . ' ' . $existing->last_name);
      if ($current_name === '' || $current_name === 'کاربر زبیلو' || $existing->display_name === $normalized) {
        list($first_name, $last_name) = zabilo_split_full_name($clean_requested_name);
        wp_update_user(array(
          'ID'           => $existing->ID,
          'first_name'   => $first_name,
          'last_name'    => $last_name,
          'display_name' => $clean_requested_name,
        ));
        update_user_meta($existing->ID, 'billing_first_name', $first_name);
        update_user_meta($existing->ID, 'billing_last_name', $last_name);
        $existing = get_userdata($existing->ID);
      }
    }
    if (!get_user_meta($existing->ID, 'billing_phone', true)) {
      update_user_meta($existing->ID, 'billing_phone', $normalized);
    }
    return $existing;
  }

  $username = $normalized;
  if (username_exists($username)) {
    $username = 'zabilo_' . $normalized;
  }
  if (username_exists($username)) {
    $username = 'zabilo_' . $normalized . '_' . wp_rand(10, 99);
  }

  $site_host = wp_parse_url(home_url(), PHP_URL_HOST);
  $email_domain = $site_host ? preg_replace('/^www\./i', '', $site_host) : 'zebilo.ir';
  $placeholder_email = $normalized . '@customer.' . $email_domain;
  if (email_exists($placeholder_email)) {
    $placeholder_email = $normalized . '.' . wp_rand(100, 999) . '@customer.' . $email_domain;
  }

  list($first_name, $last_name) = zabilo_split_full_name($clean_requested_name !== '' ? $clean_requested_name : 'کاربر زبیلو');
  $display_name = $clean_requested_name !== '' ? $clean_requested_name : 'کاربر زبیلو';
  $role = get_role('customer') ? 'customer' : get_option('default_role', 'subscriber');

  $user_id = wp_insert_user(array(
    'user_login'   => $username,
    'user_pass'    => wp_generate_password(24, true, true),
    'user_email'   => $placeholder_email,
    'display_name' => $display_name,
    'first_name'   => $first_name,
    'last_name'    => $last_name,
    'role'         => $role,
  ));

  if (is_wp_error($user_id)) {
    return null;
  }

  update_user_meta($user_id, 'billing_phone', $normalized);
  update_user_meta($user_id, 'billing_first_name', $first_name);
  update_user_meta($user_id, 'billing_last_name', $last_name);
  update_user_meta($user_id, 'show_admin_bar_front', 'false');
  update_user_meta($user_id, '_zabilo_placeholder_email', '1');
  update_user_meta($user_id, '_zabilo_source', 'mobile_app');

  if ($grant_signup_gift && !get_user_meta($user_id, '_zabilo_signup_gift_granted', true)) {
    update_user_meta($user_id, '_zabilo_signup_gift_granted', '1');
    $wallet_cfg = zabilo_get_wallet_referral_settings();
    $signup_gift = max(0, (int) ($wallet_cfg['signup_gift_amount'] ?? 0));
    if ($signup_gift > 0) {
      zabilo_credit_user_wallet(
        $user_id,
        $signup_gift,
        'هدیه خوش‌آمدگویی ثبت‌نام در زبیلو',
        'signup',
        0,
        'signup_gift_' . $user_id
      );
    }
  }

  return get_userdata($user_id);
}

function zabilo_extract_valid_coords($lat_raw, $lng_raw) {
  if ($lat_raw === null || $lng_raw === null || $lat_raw === '' || $lng_raw === '') {
    return null;
  }
  if (!is_numeric($lat_raw) || !is_numeric($lng_raw)) {
    return null;
  }
  $lat = (float) $lat_raw;
  $lng = (float) $lng_raw;
  if (!is_finite($lat) || !is_finite($lng)) {
    return null;
  }
  if ($lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
    return null;
  }
  if ($lat == 0.0 && $lng == 0.0) {
    return null;
  }
  return array(
    'lat' => round($lat, 6),
    'lng' => round($lng, 6),
  );
}

function zabilo_validate_addresses_have_coords(array $raw_list, array $existing_addresses = array()) {
  $existing_by_id = array();
  foreach ($existing_addresses as $idx => $prev) {
    if (!is_array($prev)) {
      continue;
    }
    $prev_id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($prev['id'] ?? ('addr-' . ($idx + 1))));
    if ($prev_id !== '') {
      $existing_by_id[$prev_id] = $prev;
    }
  }

  foreach ($raw_list as $idx => $item) {
    if (!is_array($item)) {
      continue;
    }
    $line = trim(sanitize_text_field((string) ($item['addressLine'] ?? $item['address_1'] ?? '')));
    if ($line === '') {
      continue;
    }
    $coords = zabilo_extract_valid_coords($item['lat'] ?? null, $item['lng'] ?? null);
    if (is_array($coords)) {
      continue;
    }

    // Legacy untouched addresses that were already saved without coordinates should not block saving other addresses
    $item_id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($item['id'] ?? ''));
    if ($item_id !== '' && isset($existing_by_id[$item_id])) {
      $prev = $existing_by_id[$item_id];
      $prev_coords = zabilo_extract_valid_coords($prev['lat'] ?? null, $prev['lng'] ?? null);
      $prev_line = trim(sanitize_text_field((string) ($prev['addressLine'] ?? $prev['address_1'] ?? '')));
      $prev_city = trim(sanitize_text_field((string) ($prev['city'] ?? '')));
      $prev_postal = trim(sanitize_text_field((string) ($prev['postalCode'] ?? '')));
      $prev_label = trim(sanitize_text_field((string) ($prev['label'] ?? 'آدرس من'))) ?: 'آدرس من';

      $cur_city = trim(sanitize_text_field((string) ($item['city'] ?? '')));
      $cur_postal = trim(sanitize_text_field((string) ($item['postalCode'] ?? '')));
      $cur_label = trim(sanitize_text_field((string) ($item['label'] ?? 'آدرس من'))) ?: 'آدرس من';

      if (
        !is_array($prev_coords)
        && $prev_line === $line
        && $prev_city === $cur_city
        && $prev_postal === $cur_postal
        && $prev_label === $cur_label
      ) {
        continue;
      }
    }

    return false;
  }
  return true;
}

function zabilo_sanitize_addresses_list($raw) {
  if (!is_array($raw)) {
    return array();
  }
  $clean = array();
  foreach ($raw as $idx => $item) {
    if (!is_array($item)) {
      continue;
    }
    $line = sanitize_text_field((string) ($item['addressLine'] ?? $item['address_1'] ?? ''));
    if ($line === '') {
      continue;
    }
    $id_raw = (string) ($item['id'] ?? ('addr-' . ($idx + 1)));
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', $id_raw);
    if ($id === '') {
      $id = 'addr-' . ($idx + 1);
    }
    $entry = array(
      'id'          => $id,
      'label'       => sanitize_text_field((string) ($item['label'] ?? 'آدرس من')) ?: 'آدرس من',
      'addressLine' => $line,
      'city'        => sanitize_text_field((string) ($item['city'] ?? '')),
      'postalCode'  => sanitize_text_field((string) ($item['postalCode'] ?? '')),
      'isDefault'   => !empty($item['isDefault']),
    );
    $coords = zabilo_extract_valid_coords($item['lat'] ?? null, $item['lng'] ?? null);
    if (is_array($coords)) {
      $entry['lat'] = $coords['lat'];
      $entry['lng'] = $coords['lng'];
    }
    $clean[] = $entry;
    if (count($clean) >= 20) {
      break;
    }
  }
  if (!empty($clean)) {
    $has_default = false;
    foreach ($clean as $c) {
      if (!empty($c['isDefault'])) {
        $has_default = true;
        break;
      }
    }
    if (!$has_default) {
      $clean[0]['isDefault'] = true;
    }
  }
  return $clean;
}

function zabilo_get_customer_addresses(WP_User $user) {
  $stored = get_user_meta($user->ID, '_zabilo_saved_addresses', true);
  if (is_array($stored) && !empty($stored)) {
    return zabilo_sanitize_addresses_list($stored);
  }
  $wc_line = trim((string) get_user_meta($user->ID, 'billing_address_1', true));
  if ($wc_line !== '') {
    $wc_city = trim((string) get_user_meta($user->ID, 'billing_city', true));
    $wc_post = trim((string) get_user_meta($user->ID, 'billing_postcode', true));
    $initial = array(
      array(
        'id'          => 'wc-billing',
        'label'       => 'آدرس ثبت‌شده',
        'addressLine' => sanitize_text_field($wc_line),
        'city'        => sanitize_text_field($wc_city ?: 'ایران'),
        'postalCode'  => sanitize_text_field($wc_post),
        'isDefault'   => true,
      ),
    );
    update_user_meta($user->ID, '_zabilo_saved_addresses', $initial);
    return $initial;
  }
  return array();
}

function zabilo_sync_default_address_to_wc_user(WP_User $user, array $addresses) {
  if (empty($addresses)) {
    return;
  }
  $def = $addresses[0];
  foreach ($addresses as $addr) {
    if (!empty($addr['isDefault'])) {
      $def = $addr;
      break;
    }
  }
  update_user_meta($user->ID, 'billing_address_1', $def['addressLine']);
  update_user_meta($user->ID, 'billing_city', $def['city']);
  update_user_meta($user->ID, 'billing_postcode', $def['postalCode'] ?? '');
  update_user_meta($user->ID, 'shipping_address_1', $def['addressLine']);
  update_user_meta($user->ID, 'shipping_city', $def['city']);
  update_user_meta($user->ID, 'shipping_postcode', $def['postalCode'] ?? '');
}

function zabilo_save_customer_addresses(WP_User $user, $raw_addresses) {
  $clean = zabilo_sanitize_addresses_list($raw_addresses);
  update_user_meta($user->ID, '_zabilo_saved_addresses', $clean);
  zabilo_sync_default_address_to_wc_user($user, $clean);
  return $clean;
}

function zabilo_upsert_order_address_for_user(WP_User $user, array $address_input) {
  $sanitized_list = zabilo_sanitize_addresses_list(array($address_input));
  if (empty($sanitized_list)) {
    return;
  }
  $new_addr = $sanitized_list[0];
  $existing = zabilo_get_customer_addresses($user);
  $updated = array();
  $found = false;
  foreach ($existing as $item) {
    if ($item['id'] === $new_addr['id'] || $item['addressLine'] === $new_addr['addressLine']) {
      $updated[] = array_merge($item, $new_addr, array('isDefault' => !empty($item['isDefault']) || empty($existing)));
      $found = true;
    } else {
      $updated[] = $item;
    }
  }
  if (!$found) {
    $new_addr['isDefault'] = empty($existing);
    $updated[] = $new_addr;
  }
  zabilo_save_customer_addresses($user, $updated);
}

function zabilo_format_customer_profile(WP_User $user, $fallback_phone = '') {
  $full_name = trim($user->first_name . ' ' . $user->last_name);
  if ($full_name === '') {
    $full_name = trim((string) $user->display_name);
  }
  if ($full_name === '' || preg_match('/^09\d{9}$/', $full_name)) {
    $full_name = 'کاربر زبیلو';
  }
  $phone = zabilo_normalize_iran_phone(get_user_meta($user->ID, 'billing_phone', true) ?: $fallback_phone);
  $is_placeholder_email = get_user_meta($user->ID, '_zabilo_placeholder_email', true) === '1';
  $raw_email = (string) $user->user_email;
  if ($is_placeholder_email || strpos($raw_email, '@customer.') !== false) {
    $raw_email = '';
  }
  $avatar = zabilo_sanitize_avatar_value(get_user_meta($user->ID, '_zabilo_avatar', true));
  $addresses = zabilo_get_customer_addresses($user);
  $wallet_balance = zabilo_get_user_wallet_balance($user->ID);

  return array(
    'id'            => (int) $user->ID,
    'name'          => $full_name,
    'phone'         => $phone,
    'email'         => $raw_email,
    'avatar'        => $avatar,
    'addresses'     => $addresses,
    'walletBalance' => $wallet_balance,
  );
}

function zabilo_default_faqs_seed() {
  return array(
    array(
      'id'        => 'faq-1',
      'question'  => 'سفارش‌ها در چه بازه زمانی ارسال می‌شوند؟',
      'answer'    => 'سفارش‌های فوری تا ۲ ساعت و سفارش‌های زمان‌بندی‌شده در بازه انتخابی شما تحویل داده می‌شوند.',
      'sortOrder' => 1,
    ),
    array(
      'id'        => 'faq-2',
      'question'  => 'چگونه می‌توانم از موجودی کیف پول زبیلو استفاده کنم؟',
      'answer'    => 'در مرحله تسویه حساب می‌توانید استفاده از موجودی کیف پول زبیلو را فعال کنید؛ کل موجودی شما از مبلغ سفارش کسر شده و در صورت باقی ماندن مبلغ، مابقی به‌صورت آنلاین قابل پرداخت است.',
      'sortOrder' => 2,
    ),
    array(
      'id'        => 'faq-3',
      'question'  => 'پاداش دعوت از دوستان چه زمانی واریز می‌شود؟',
      'answer'    => 'به محض اینکه دوست شما با شماره دعوت‌شده ثبت‌نام کرده و اولین خرید خود را نهایی کند، مبلغ پاداش به‌طور خودکار به کیف پول شما اضافه می‌شود.',
      'sortOrder' => 3,
    ),
  );
}

function zabilo_get_faqs() {
  $stored = get_option(ZABILO_FAQS_OPTION, null);
  if ($stored === null) {
    $seed = zabilo_default_faqs_seed();
    update_option(ZABILO_FAQS_OPTION, $seed);
    return $seed;
  }
  if (!is_array($stored)) {
    return array();
  }
  $clean = array();
  foreach ($stored as $item) {
    if (!is_array($item) || empty($item['question']) || empty($item['answer'])) {
      continue;
    }
    $clean[] = array(
      'id'        => sanitize_text_field((string) ($item['id'] ?? ('faq-' . wp_generate_password(6, false, false)))),
      'question'  => sanitize_text_field((string) $item['question']),
      'answer'    => sanitize_textarea_field((string) $item['answer']),
      'sortOrder' => (int) ($item['sortOrder'] ?? 0),
    );
  }
  usort($clean, function ($a, $b) {
    return ((int) ($a['sortOrder'] ?? 0)) - ((int) ($b['sortOrder'] ?? 0));
  });
  return $clean;
}

function zabilo_get_tickets() {
  $raw = get_option(ZABILO_TICKETS_OPTION, array());
  return is_array($raw) ? array_values($raw) : array();
}

function zabilo_get_wallet_referral_settings() {
  $defaults = array(
    'reward_amount'      => 50000,
    'signup_gift_amount' => 25000,
    'download_url'       => home_url('/'),
    'invite_template'    => "سلام! من از اپلیکیشن زبیلو خرید می‌کنم و پیشنهاد می‌کنم تو هم نصبش کنی:\n{link}",
  );
  $saved = get_option(ZABILO_WALLET_SETTINGS_OPTION, array());
  if (!is_array($saved)) {
    $saved = array();
  }
  $merged = wp_parse_args($saved, $defaults);
  $merged['reward_amount'] = max(0, (int) $merged['reward_amount']);
  $merged['signup_gift_amount'] = max(0, (int) ($merged['signup_gift_amount'] ?? 25000));
  $merged['download_url'] = esc_url_raw((string) $merged['download_url'], array('http', 'https')) ?: home_url('/');
  return $merged;
}

function zabilo_wallet_tables() {
  global $wpdb;
  return array(
    'wallets' => $wpdb->prefix . 'zabilo_wallets',
    'txs'     => $wpdb->prefix . 'zabilo_wallet_transactions',
  );
}

function zabilo_ensure_wallet_tables($force = false) {
  static $verified = false;
  if ($verified && !$force) {
    return;
  }
  $installed = (string) get_option(ZABILO_WALLET_DB_VERSION_OPTION, '');
  if (!$force && $installed === ZABILO_WALLET_DB_VERSION) {
    $verified = true;
    return;
  }

  global $wpdb;
  $tables = zabilo_wallet_tables();
  $charset_collate = $wpdb->get_charset_collate();

  if (!function_exists('dbDelta')) {
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
  }

  $sql_wallets = "CREATE TABLE {$tables['wallets']} (
    user_id BIGINT(20) UNSIGNED NOT NULL,
    balance BIGINT(20) NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY  (user_id)
  ) {$charset_collate};";

  $sql_txs = "CREATE TABLE {$tables['txs']} (
    id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    tx_uid VARCHAR(64) NOT NULL,
    user_id BIGINT(20) UNSIGNED NOT NULL,
    type VARCHAR(16) NOT NULL,
    amount BIGINT(20) UNSIGNED NOT NULL,
    balance_after BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
    reason VARCHAR(255) NOT NULL,
    source VARCHAR(32) NOT NULL DEFAULT 'admin',
    order_id BIGINT(20) UNSIGNED NULL,
    idempotency_key VARCHAR(96) NULL,
    created_at DATETIME NOT NULL,
    PRIMARY KEY  (id),
    UNIQUE KEY idx_tx_uid (tx_uid),
    UNIQUE KEY idx_idempotency (user_id, idempotency_key),
    KEY idx_user_created (user_id, id)
  ) {$charset_collate};";

  dbDelta($sql_wallets);
  dbDelta($sql_txs);
  update_option(ZABILO_WALLET_DB_VERSION_OPTION, ZABILO_WALLET_DB_VERSION, true);
  $verified = true;
}

if (file_exists(__DIR__ . '/includes/courier.php')) {
  require_once __DIR__ . '/includes/courier.php';
}

add_filter('cron_schedules', function ($schedules) {
  if (!is_array($schedules)) {
    $schedules = array();
  }
  if (!isset($schedules['zabilo_five_minutes'])) {
    $schedules['zabilo_five_minutes'] = array(
      'interval' => 300,
      'display'  => 'هر ۵ دقیقه (زبیلو)',
    );
  }
  return $schedules;
});

function zabilo_schedule_pending_cleanup_cron() {
  if (function_exists('wp_next_scheduled') && function_exists('wp_schedule_event') && !wp_next_scheduled('zabilo_cron_expire_pending_orders')) {
    wp_schedule_event(time() + 60, 'zabilo_five_minutes', 'zabilo_cron_expire_pending_orders');
  }
  if (function_exists('wp_next_scheduled') && function_exists('wp_schedule_event') && !wp_next_scheduled('zabilo_cron_abandoned_carts')) {
    wp_schedule_event(time() + 180, 'zabilo_five_minutes', 'zabilo_cron_abandoned_carts');
  }
}

function zabilo_activate_bridge_plugin() {
  zabilo_ensure_wallet_tables(true);
  if (function_exists('zabilo_register_courier_role')) {
    zabilo_register_courier_role();
  }
  if (function_exists('zabilo_ensure_courier_table')) {
    zabilo_ensure_courier_table(true);
  }
  zabilo_schedule_pending_cleanup_cron();
}

function zabilo_deactivate_bridge_plugin() {
  if (function_exists('wp_clear_scheduled_hook')) {
    wp_clear_scheduled_hook('zabilo_cron_expire_pending_orders');
    wp_clear_scheduled_hook('zabilo_cron_abandoned_carts');
  }
}

register_activation_hook(__FILE__, 'zabilo_activate_bridge_plugin');
register_deactivation_hook(__FILE__, 'zabilo_deactivate_bridge_plugin');
add_action('init', 'zabilo_schedule_pending_cleanup_cron', 20);
add_action('plugins_loaded', 'zabilo_ensure_wallet_tables', 5);
if (function_exists('zabilo_ensure_courier_table')) {
  add_action('plugins_loaded', 'zabilo_ensure_courier_table', 6);
}

function zabilo_register_out_for_delivery_status() {
  register_post_status('wc-out-for-delivery', array(
    'label'                     => 'در حال ارسال',
    'public'                    => true,
    'exclude_from_search'       => false,
    'show_in_admin_all_list'    => true,
    'show_in_admin_status_list' => true,
    'label_count'               => _n_noop('در حال ارسال <span class="count">(%s)</span>', 'در حال ارسال <span class="count">(%s)</span>'),
  ));
}
add_action('init', 'zabilo_register_out_for_delivery_status', 9);

function zabilo_add_out_for_delivery_to_wc_statuses($order_statuses) {
  $updated = array();
  foreach ((array) $order_statuses as $key => $label) {
    $updated[$key] = $label;
    if ($key === 'wc-processing') {
      $updated['wc-out-for-delivery'] = 'در حال ارسال';
    }
  }
  if (!isset($updated['wc-out-for-delivery'])) {
    $updated['wc-out-for-delivery'] = 'در حال ارسال';
  }
  return $updated;
}
add_filter('wc_order_statuses', 'zabilo_add_out_for_delivery_to_wc_statuses');

add_filter('woocommerce_reports_order_statuses', function ($statuses) {
  if (is_array($statuses) && !in_array('out-for-delivery', $statuses, true)) {
    $statuses[] = 'out-for-delivery';
  }
  return $statuses;
});

add_filter('woocommerce_order_is_paid_statuses', function ($statuses) {
  if (is_array($statuses) && !in_array('out-for-delivery', $statuses, true)) {
    $statuses[] = 'out-for-delivery';
  }
  return $statuses;
});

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

function zabilo_generate_delivery_code() {
  return str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT);
}

function zabilo_ensure_order_delivery_code(WC_Order $order) {
  $existing = trim((string) $order->get_meta('_zabilo_delivery_code'));
  if (preg_match('/^\d{4}$/', $existing)) {
    return $existing;
  }
  $code = zabilo_generate_delivery_code();
  $order->update_meta_data('_zabilo_delivery_code', $code);
  if ($order->get_id() > 0) {
    $order->save_meta_data();
  }
  return $code;
}

function zabilo_cancel_unpaid_order_and_refund_wallet(WC_Order $order, $reason, $idem_prefix = 'refund_cancel_') {
  $oid = (int) $order->get_id();
  $wallet_used = (int) $order->get_meta('_zabilo_wallet_used');
  $already_refunded = $order->get_meta('_zabilo_wallet_refunded') === '1';
  $uid = (int) $order->get_customer_id();
  if ($uid <= 0) {
    $ord_phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
    if ($ord_phone !== '') {
      $u = zabilo_find_user_by_phone($ord_phone);
      if ($u instanceof WP_User) {
        $uid = (int) $u->ID;
      }
    }
  }

  if ($wallet_used > 0 && !$already_refunded && $uid > 0) {
    $credit_res = zabilo_credit_user_wallet(
      $uid,
      $wallet_used,
      'بازگشت وجه کیف پول بابت لغو سفارش پرداخت‌نشده #' . $order->get_order_number(),
      'refund',
      $oid,
      $idem_prefix . $oid
    );
    if (is_wp_error($credit_res)) {
      return $credit_res;
    }
    $order->update_meta_data('_zabilo_wallet_refunded', '1');
  }

  $order->update_status('cancelled', $reason);
  $order->save();
  return true;
}

function zabilo_expire_abandoned_pending_orders($force = false) {
  if (!function_exists('wc_get_orders') || !function_exists('wc_get_order')) {
    return 0;
  }
  if (!$force && get_transient('zabilo_expire_pending_ran')) {
    return 0;
  }
  set_transient('zabilo_expire_pending_ran', 1, 60);

  global $wpdb;
  $s = zabilo_get_settings();
  $expire_minutes = max(5, min(120, (int) ($s['pending_expire_minutes'] ?? 15)));
  $cutoff_ts = time() - ($expire_minutes * 60);

  $pending_orders = wc_get_orders(array(
    'status'  => array('wc-pending'),
    'limit'   => 40,
    'orderby' => 'date',
    'order'   => 'ASC',
    'return'  => 'objects',
  ));

  $cancelled_count = 0;
  foreach ((array) $pending_orders as $ord) {
    if (!($ord instanceof WC_Order)) {
      continue;
    }
    $is_zabilo = ($ord->get_meta('_zabilo_source') === 'mobile_app') || ($ord->get_meta('_zabilo_slot_id') !== '');
    if (!$is_zabilo) {
      continue;
    }
    if ($ord->is_paid() || (string) $ord->get_status() !== 'pending') {
      continue;
    }
    $last_attempt_ts = (int) $ord->get_meta('_zabilo_ap_last_attempt_ts');
    $created = $ord->get_date_created();
    $ref_ts = $last_attempt_ts > 0 ? $last_attempt_ts : ($created ? (int) $created->getTimestamp() : 0);
    if ($ref_ts <= 0 || $ref_ts > $cutoff_ts) {
      continue;
    }

    $oid = (int) $ord->get_id();
    $lock_name = 'zabilo_ord_cancel_' . $oid;
    $got_lock = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 1)', $lock_name));
    if ((string) $got_lock !== '1') {
      continue;
    }
    try {
      $fresh = wc_get_order($oid);
      if (!($fresh instanceof WC_Order) || $fresh->is_paid() || (string) $fresh->get_status() !== 'pending') {
        continue;
      }
      $fresh_last_ts = (int) $fresh->get_meta('_zabilo_ap_last_attempt_ts');
      $fresh_created = $fresh->get_date_created();
      $fresh_ref_ts = $fresh_last_ts > 0 ? $fresh_last_ts : ($fresh_created ? (int) $fresh_created->getTimestamp() : 0);
      if ($fresh_ref_ts <= 0 || $fresh_ref_ts > $cutoff_ts) {
        continue;
      }

      $fresh_provider = (string) $fresh->get_meta('_zabilo_gateway_provider');
      if ($fresh_provider === 'zarinpal' && (string) $fresh->get_meta('_zabilo_zp_authority') !== '') {
        $verify_res = zabilo_zarinpal_verify_order($fresh, '', 'OK');
        if (is_wp_error($verify_res) || !empty($verify_res['ok'])) {
          continue;
        }
        $fresh = wc_get_order($oid);
        if (!($fresh instanceof WC_Order) || $fresh->is_paid() || (string) $fresh->get_status() !== 'pending') {
          continue;
        }
      } elseif ($fresh_provider === 'behpardakht' && (string) $fresh->get_meta('_zabilo_bp_sale_reference_id') !== '') {
        $verify_res = zabilo_behpardakht_verify_order(
          $fresh,
          '0',
          (string) $fresh->get_meta('_zabilo_bp_ref_id'),
          (string) $fresh->get_meta('_zabilo_bp_sale_order_id'),
          (string) $fresh->get_meta('_zabilo_bp_sale_reference_id'),
          ''
        );
        if (is_wp_error($verify_res) || !empty($verify_res['ok'])) {
          continue;
        }
        $fresh = wc_get_order($oid);
        if (!($fresh instanceof WC_Order) || $fresh->is_paid() || (string) $fresh->get_status() !== 'pending') {
          continue;
        }
      } elseif ((string) $fresh->get_meta('_zabilo_ap_transid') !== '') {
        $verify_res = zabilo_aqayepardakht_verify_order($fresh, '', '1', array());
        if (is_wp_error($verify_res) || !empty($verify_res['ok'])) {
          continue;
        }
        $fresh = wc_get_order($oid);
        if (!($fresh instanceof WC_Order) || $fresh->is_paid() || (string) $fresh->get_status() !== 'pending') {
          continue;
        }
      }

      $res = zabilo_cancel_unpaid_order_and_refund_wallet(
        $fresh,
        'لغو خودکار سفارش پرداخت‌نشده پس از ' . $expire_minutes . ' دقیقه برای آزادسازی ظرفیت بازه تحویل',
        'refund_cancel_'
      );
      if (!is_wp_error($res)) {
        $cancelled_count++;
      }
    } finally {
      $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
    }
  }

  return $cancelled_count;
}
add_action('zabilo_cron_expire_pending_orders', function () {
  zabilo_expire_abandoned_pending_orders(true);
});

function zabilo_clear_abandoned_cart_for_phone($phone) {
  $clean_phone = zabilo_normalize_iran_phone($phone);
  if ($clean_phone === '') {
    return;
  }
  $carts = get_option(ZABILO_ABANDONED_CARTS_OPTION, array());
  if (!is_array($carts) || !isset($carts[$clean_phone])) {
    return;
  }
  unset($carts[$clean_phone]);
  update_option(ZABILO_ABANDONED_CARTS_OPTION, $carts, false);
}

function zabilo_customer_placed_order_since($phone, $since_ts) {
  if (!function_exists('wc_get_orders') || $phone === '') {
    return false;
  }
  $args = array(
    'limit'        => 1,
    'return'       => 'ids',
    'status'       => array('wc-pending', 'wc-processing', 'wc-on-hold', 'wc-out-for-delivery', 'wc-completed'),
    'date_created' => '>=' . (int) max(0, $since_ts),
    'meta_key'     => '_billing_phone',
    'meta_value'   => $phone,
  );
  $ids = wc_get_orders($args);
  if (!empty($ids)) {
    return true;
  }
  $wp_user = zabilo_find_user_by_phone($phone);
  if ($wp_user instanceof WP_User) {
    $user_ids = wc_get_orders(array(
      'limit'        => 1,
      'return'       => 'ids',
      'status'       => array('wc-pending', 'wc-processing', 'wc-on-hold', 'wc-out-for-delivery', 'wc-completed'),
      'date_created' => '>=' . (int) max(0, $since_ts),
      'customer_id'  => (int) $wp_user->ID,
    ));
    if (!empty($user_ids)) {
      return true;
    }
  }
  return false;
}

function zabilo_process_abandoned_carts_cron() {
  $s = zabilo_get_settings();
  if (empty($s['abandoned_cart_enabled'])) {
    return 0;
  }
  $delay_minutes = min(720, max(30, (int) ($s['abandoned_cart_delay_minutes'] ?? 90)));
  $delay_seconds = $delay_minutes * 60;
  $now = time();
  $prune_after = 48 * 3600;

  $carts = get_option(ZABILO_ABANDONED_CARTS_OPTION, array());
  if (!is_array($carts) || empty($carts)) {
    return 0;
  }

  $dirty = false;
  $sent_count = 0;
  $notices = get_option(ZABILO_ABANDONED_CART_NOTICES_OPTION, array());
  if (!is_array($notices)) {
    $notices = array();
  }

  foreach ($carts as $phone => $entry) {
    if (!is_array($entry)) {
      unset($carts[$phone]);
      $dirty = true;
      continue;
    }
    $updated_at = (int) ($entry['updatedAt'] ?? 0);
    $items_count = (int) ($entry['itemsCount'] ?? 0);
    if ($items_count <= 0 || $updated_at <= 0 || ($now - $updated_at) > $prune_after) {
      unset($carts[$phone]);
      $dirty = true;
      continue;
    }
    if (!empty($entry['reminded'])) {
      continue;
    }
    if (($now - $updated_at) < $delay_seconds) {
      continue;
    }

    if (zabilo_customer_placed_order_since((string) $phone, $updated_at)) {
      unset($carts[$phone]);
      $dirty = true;
      continue;
    }

    $user_id = (int) ($entry['userId'] ?? 0);
    $carts[$phone]['reminded'] = true;
    $carts[$phone]['remindedAt'] = $now;
    $dirty = true;
    $sent_count++;

    $sample_name = sanitize_text_field((string) ($entry['sampleItemName'] ?? ''));
    $total_price = (int) ($entry['totalPrice'] ?? 0);
    $title = 'سبد خرید شما هنوز منتظر است';
    $message = $sample_name !== ''
      ? '«' . $sample_name . '» و اقلام سبد خرید شما آماده ثبت سفارش هستند.'
      : 'اقلام انتخاب‌شده در سبد خرید شما هنوز ثبت نهایی نشده‌اند.';

    $notice_item = array(
      'phone'       => (string) $phone,
      'userId'      => $user_id,
      'title'       => $title,
      'message'     => $message,
      'itemsCount'  => $items_count,
      'totalPrice'  => $total_price,
      'createdAt'   => gmdate('c'),
    );
    array_unshift($notices, $notice_item);

    /**
     * Extension hook for companion push/SMS plugins to deliver abandoned cart reminders.
     */
    do_action('zabilo_abandoned_cart_reminder', $user_id, (string) $phone, $notice_item);
  }

  if ($dirty) {
    update_option(ZABILO_ABANDONED_CARTS_OPTION, $carts, false);
  }
  if ($sent_count > 0) {
    update_option(ZABILO_ABANDONED_CART_NOTICES_OPTION, array_slice($notices, 0, 100), false);
  }
  return $sent_count;
}
add_action('zabilo_cron_abandoned_carts', 'zabilo_process_abandoned_carts_cron');

function zabilo_on_order_clear_abandoned_cart($order_id) {
  if (!function_exists('wc_get_order')) {
    return;
  }
  $order = wc_get_order($order_id);
  if (!$order) {
    return;
  }
  $phone = (string) $order->get_billing_phone();
  if ($phone !== '') {
    zabilo_clear_abandoned_cart_for_phone($phone);
  }
}
add_action('woocommerce_new_order', 'zabilo_on_order_clear_abandoned_cart', 20);
add_action('woocommerce_checkout_order_processed', 'zabilo_on_order_clear_abandoned_cart', 20);

function zabilo_count_slot_orders($slot_id, $delivery_date_ymd) {
  $clean_slot = sanitize_key((string) $slot_id);
  $clean_date = sanitize_text_field((string) $delivery_date_ymd);
  if ($clean_slot === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $clean_date) || !function_exists('wc_get_orders')) {
    return 0;
  }

  zabilo_expire_abandoned_pending_orders(false);

  $order_ids = wc_get_orders(array(
    'status'     => array('wc-pending', 'wc-processing', 'wc-on-hold', 'wc-out-for-delivery', 'wc-completed'),
    'limit'      => -1,
    'return'     => 'ids',
    'meta_query' => array(
      'relation' => 'AND',
      array(
        'key'     => '_zabilo_slot_id',
        'value'   => $clean_slot,
        'compare' => '=',
      ),
      array(
        'key'     => '_zabilo_delivery_date',
        'value'   => $clean_date,
        'compare' => '=',
      ),
    ),
  ));

  return is_array($order_ids) ? count($order_ids) : 0;
}

function zabilo_acquire_wallet_lock($user_id, $timeout_sec = 5) {
  global $wpdb;
  $uid = absint($user_id);
  $lock_name = 'zabilo_wallet_' . $uid;
  $acquired = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, %d)', $lock_name, max(1, (int) $timeout_sec)));
  return (string) $acquired === '1' ? $lock_name : false;
}

function zabilo_release_wallet_lock($lock_name) {
  if (!$lock_name) {
    return;
  }
  global $wpdb;
  $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
}

function zabilo_maybe_migrate_user_wallet($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) {
    return;
  }
  zabilo_ensure_wallet_tables();
  $tables = zabilo_wallet_tables();

  $exists = $wpdb->get_var($wpdb->prepare("SELECT user_id FROM {$tables['wallets']} WHERE user_id = %d LIMIT 1", $uid));
  if ($exists) {
    return;
  }

  $lock_name = zabilo_acquire_wallet_lock($uid, 5);
  try {
    $exists_locked = $wpdb->get_var($wpdb->prepare("SELECT user_id FROM {$tables['wallets']} WHERE user_id = %d LIMIT 1", $uid));
    if ($exists_locked) {
      return;
    }

    $legacy_balance = max(0, (int) get_user_meta($uid, '_zabilo_wallet_balance', true));
    $legacy_txs = get_user_meta($uid, '_zabilo_wallet_transactions', true);
    $now_mysql = current_time('mysql', true);

    $wpdb->query($wpdb->prepare(
      "INSERT IGNORE INTO {$tables['wallets']} (user_id, balance, updated_at) VALUES (%d, %d, %s)",
      $uid,
      $legacy_balance,
      $now_mysql
    ));

    if (is_array($legacy_txs) && !empty($legacy_txs)) {
      $ordered = array_reverse($legacy_txs);
      foreach ($ordered as $entry) {
        if (!is_array($entry)) continue;
        $amt = max(0, (int) ($entry['amount'] ?? 0));
        if ($amt <= 0) continue;
        $tx_uid = preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($entry['id'] ?? ''));
        if ($tx_uid === '') {
          $tx_uid = 'tx_mig_' . wp_generate_password(12, false, false);
        }
        $type = ($entry['type'] ?? '') === 'debit' ? 'debit' : 'credit';
        $source = sanitize_key((string) ($entry['source'] ?? 'admin')) ?: 'admin';
        $reason = mb_substr(sanitize_text_field((string) ($entry['reason'] ?? 'تراکنش کیف پول')), 0, 250);
        $order_id = !empty($entry['orderId']) ? absint($entry['orderId']) : null;
        $ts = !empty($entry['createdAt']) ? strtotime((string) $entry['createdAt']) : false;
        $created_mysql = $ts ? gmdate('Y-m-d H:i:s', $ts) : $now_mysql;

        $wpdb->query($wpdb->prepare(
          "INSERT IGNORE INTO {$tables['txs']} (tx_uid, user_id, type, amount, balance_after, reason, source, order_id, idempotency_key, created_at) VALUES (%s, %d, %s, %d, %d, %s, %s, %s, NULL, %s)",
          $tx_uid,
          $uid,
          $type,
          $amt,
          $legacy_balance,
          $reason,
          $source,
          $order_id ? (string) $order_id : null,
          $created_mysql
        ));
      }
    }

    update_user_meta($uid, '_zabilo_wallet_migrated', '1');
  } finally {
    zabilo_release_wallet_lock($lock_name);
  }
}

function zabilo_get_user_wallet_balance($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) return 0;
  zabilo_maybe_migrate_user_wallet($uid);
  $tables = zabilo_wallet_tables();
  $bal = $wpdb->get_var($wpdb->prepare("SELECT balance FROM {$tables['wallets']} WHERE user_id = %d LIMIT 1", $uid));
  return $bal !== null ? max(0, (int) $bal) : 0;
}

function zabilo_get_user_wallet_transactions($user_id, $limit = 500, $offset = 0) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) return array();
  zabilo_maybe_migrate_user_wallet($uid);
  $tables = zabilo_wallet_tables();
  $safe_limit = max(1, min(2000, (int) $limit));
  $safe_offset = max(0, (int) $offset);

  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT tx_uid, type, amount, balance_after, reason, source, order_id, created_at FROM {$tables['txs']} WHERE user_id = %d ORDER BY id DESC LIMIT %d OFFSET %d",
    $uid,
    $safe_limit,
    $safe_offset
  ), ARRAY_A);

  if (!is_array($rows)) {
    return array();
  }

  $out = array();
  foreach ($rows as $row) {
    $ts = !empty($row['created_at']) ? strtotime((string) $row['created_at'] . ' UTC') : false;
    $out[] = array(
      'id'           => (string) $row['tx_uid'],
      'type'         => ($row['type'] ?? '') === 'debit' ? 'debit' : 'credit',
      'amount'       => max(0, (int) ($row['amount'] ?? 0)),
      'balanceAfter' => max(0, (int) ($row['balance_after'] ?? 0)),
      'reason'       => (string) ($row['reason'] ?? ''),
      'source'       => (string) ($row['source'] ?? 'admin'),
      'orderId'      => !empty($row['order_id']) ? (int) $row['order_id'] : null,
      'createdAt'    => $ts ? gmdate('c', $ts) : gmdate('c'),
    );
  }
  return $out;
}

function zabilo_credit_user_wallet($user_id, $amount, $reason, $source = 'admin', $order_id = 0, $idempotency_key = '') {
  global $wpdb;
  $uid = absint($user_id);
  $amt = max(0, (int) round($amount));
  if ($uid <= 0 || $amt <= 0) {
    return zabilo_get_user_wallet_balance($uid);
  }

  zabilo_maybe_migrate_user_wallet($uid);
  $tables = zabilo_wallet_tables();
  $lock_name = zabilo_acquire_wallet_lock($uid, 5);
  if ($lock_name === false) {
    return new WP_Error('wallet_busy', 'سیستم کیف پول موقتاً مشغول است. لطفاً دوباره تلاش کنید.', array('status' => 429));
  }

  try {
    $wpdb->query('START TRANSACTION');

    $clean_idem = trim(sanitize_text_field((string) $idempotency_key));
    $clean_idem = $clean_idem !== '' ? mb_substr($clean_idem, 0, 96) : '';
    if ($clean_idem !== '') {
      $dup_id = $wpdb->get_var($wpdb->prepare(
        "SELECT id FROM {$tables['txs']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid,
        $clean_idem
      ));
      if ($dup_id) {
        $existing_bal = max(0, (int) $wpdb->get_var($wpdb->prepare(
          "SELECT balance FROM {$tables['wallets']} WHERE user_id = %d FOR UPDATE",
          $uid
        )));
        $wpdb->query('COMMIT');
        return $existing_bal;
      }
    }

    $now_mysql = current_time('mysql', true);
    $updated = $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['wallets']} SET balance = balance + %d, updated_at = %s WHERE user_id = %d",
      $amt,
      $now_mysql,
      $uid
    ));
    if ($updated === false || (int) $wpdb->rows_affected !== 1) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('wallet_credit_failed', 'خطا در به‌روزرسانی موجودی کیف پول.', array('status' => 500));
    }

    $next = max(0, (int) $wpdb->get_var($wpdb->prepare(
      "SELECT balance FROM {$tables['wallets']} WHERE user_id = %d LIMIT 1",
      $uid
    )));

    $tx_uid = 'tx_' . wp_generate_password(12, false, false);
    $clean_reason = mb_substr(sanitize_text_field((string) $reason) ?: 'افزایش موجودی کیف پول', 0, 250);
    $clean_source = sanitize_key((string) $source) ?: 'admin';
    $clean_order_id = $order_id > 0 ? absint($order_id) : null;

    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$tables['txs']} (tx_uid, user_id, type, amount, balance_after, reason, source, order_id, idempotency_key, created_at) VALUES (%s, %d, 'credit', %d, %d, %s, %s, %s, %s, %s)",
      $tx_uid,
      $uid,
      $amt,
      $next,
      $clean_reason,
      $clean_source,
      $clean_order_id ? (string) $clean_order_id : null,
      $clean_idem !== '' ? $clean_idem : null,
      $now_mysql
    ));

    if ($inserted === false) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('wallet_tx_failed', 'خطا در ثبت سند تراکنش کیف پول.', array('status' => 500));
    }

    $wpdb->query('COMMIT');
    update_user_meta($uid, '_zabilo_wallet_balance', $next);
    return $next;
  } finally {
    zabilo_release_wallet_lock($lock_name);
  }
}

function zabilo_debit_user_wallet($user_id, $amount, $reason, $order_id = 0, $idempotency_key = '') {
  global $wpdb;
  $uid = absint($user_id);
  $amt = max(0, (int) round($amount));
  if ($uid <= 0 || $amt <= 0) {
    return new WP_Error('invalid_wallet_debit', 'مبلغ کسر از کیف پول نامعتبر است.');
  }

  zabilo_maybe_migrate_user_wallet($uid);
  $tables = zabilo_wallet_tables();
  $lock_name = zabilo_acquire_wallet_lock($uid, 5);
  if ($lock_name === false) {
    return new WP_Error('wallet_busy', 'تراکنش دیگری روی کیف پول شما در حال انجام است. لطفاً چند لحظه صبر کنید.', array('status' => 429));
  }

  try {
    $wpdb->query('START TRANSACTION');

    $clean_idem = trim(sanitize_text_field((string) $idempotency_key));
    $clean_idem = $clean_idem !== '' ? mb_substr($clean_idem, 0, 96) : '';
    if ($clean_idem !== '') {
      $dup_id = $wpdb->get_var($wpdb->prepare(
        "SELECT id FROM {$tables['txs']} WHERE user_id = %d AND idempotency_key = %s LIMIT 1",
        $uid,
        $clean_idem
      ));
      if ($dup_id) {
        $wpdb->query('ROLLBACK');
        return new WP_Error('duplicate_wallet_debit', 'این تراکنش کسر کیف پول قبلاً ثبت شده است.', array('status' => 409));
      }
    }

    $now_mysql = current_time('mysql', true);
    $updated = $wpdb->query($wpdb->prepare(
      "UPDATE {$tables['wallets']} SET balance = balance - %d, updated_at = %s WHERE user_id = %d AND balance >= %d",
      $amt,
      $now_mysql,
      $uid,
      $amt
    ));

    if ($updated === false || (int) $wpdb->rows_affected !== 1) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('insufficient_wallet', 'موجودی کیف پول شما برای پرداخت این مبلغ کافی نیست.', array('status' => 409));
    }

    $next = max(0, (int) $wpdb->get_var($wpdb->prepare(
      "SELECT balance FROM {$tables['wallets']} WHERE user_id = %d LIMIT 1",
      $uid
    )));

    $tx_uid = 'tx_' . wp_generate_password(12, false, false);
    $clean_reason = mb_substr(sanitize_text_field((string) $reason) ?: 'خرید از فروشگاه با کیف پول', 0, 250);
    $clean_order_id = $order_id > 0 ? absint($order_id) : null;

    $inserted = $wpdb->query($wpdb->prepare(
      "INSERT INTO {$tables['txs']} (tx_uid, user_id, type, amount, balance_after, reason, source, order_id, idempotency_key, created_at) VALUES (%s, %d, 'debit', %d, %d, %s, 'order', %s, %s, %s)",
      $tx_uid,
      $uid,
      $amt,
      $next,
      $clean_reason,
      $clean_order_id ? (string) $clean_order_id : null,
      $clean_idem !== '' ? $clean_idem : null,
      $now_mysql
    ));

    if ($inserted === false) {
      $wpdb->query('ROLLBACK');
      return new WP_Error('wallet_tx_failed', 'خطا در ثبت سند کسر کیف پول.', array('status' => 500));
    }

    $wpdb->query('COMMIT');
    update_user_meta($uid, '_zabilo_wallet_balance', $next);
    return $next;
  } finally {
    zabilo_release_wallet_lock($lock_name);
  }
}

function zabilo_get_referrals() {
  $raw = get_option(ZABILO_REFERRALS_OPTION, array());
  return is_array($raw) ? array_values($raw) : array();
}

function zabilo_count_customer_qualifying_orders($phone, $user_id = 0) {
  if (!function_exists('wc_get_orders')) {
    return 0;
  }
  $normalized = zabilo_normalize_iran_phone($phone);
  $ids = array();
  $bad_statuses = array('wc-pending', 'pending', 'wc-cancelled', 'cancelled', 'wc-refunded', 'refunded', 'wc-failed', 'failed', 'trash', 'auto-draft');

  if ($user_id > 0) {
    $by_cust = wc_get_orders(array(
      'limit'       => 10,
      'customer_id' => (int) $user_id,
      'return'      => 'objects',
    ));
    foreach ((array) $by_cust as $o) {
      if ($o instanceof WC_Order && !in_array($o->get_status(), $bad_statuses, true)) {
        $ids[(int) $o->get_id()] = true;
      }
    }
  }

  if (preg_match('/^09\d{9}$/', $normalized)) {
    $variants = array($normalized, '+98' . substr($normalized, 1), substr($normalized, 1));
    foreach ($variants as $v) {
      $by_phone = wc_get_orders(array(
        'limit'         => 10,
        'billing_phone' => $v,
        'return'        => 'objects',
      ));
      foreach ((array) $by_phone as $o) {
        if ($o instanceof WC_Order && !in_array($o->get_status(), $bad_statuses, true)) {
          $ids[(int) $o->get_id()] = true;
        }
      }
    }
  }
  return count($ids);
}

function zabilo_mark_referral_registered($phone) {
  $normalized = zabilo_normalize_iran_phone($phone);
  if (!preg_match('/^09\d{9}$/', $normalized)) {
    return;
  }
  $list = zabilo_get_referrals();
  $changed = false;
  foreach ($list as $idx => $entry) {
    if (!is_array($entry)) continue;
    $fp = zabilo_normalize_iran_phone((string) ($entry['friendPhone'] ?? ''));
    if ($fp === $normalized && ($entry['status'] ?? '') === 'invited') {
      $list[$idx]['status'] = 'registered';
      $list[$idx]['updatedAt'] = gmdate('c');
      $changed = true;
    }
  }
  if ($changed) {
    update_option(ZABILO_REFERRALS_OPTION, $list);
  }
}

function zabilo_maybe_reward_referral_on_first_order($order_or_id) {
  $order = $order_or_id instanceof WC_Order ? $order_or_id : (function_exists('wc_get_order') ? wc_get_order($order_or_id) : null);
  if (!($order instanceof WC_Order)) {
    return;
  }
  if ($order->get_meta('_zabilo_referral_processed') === '1') {
    return;
  }
  $status = (string) $order->get_status();
  if (in_array($status, array('cancelled', 'refunded', 'failed', 'trash', 'pending'), true)) {
    return;
  }

  $customer_id = (int) $order->get_customer_id();
  $phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
  if ($phone === '' && $customer_id > 0) {
    $phone = zabilo_normalize_iran_phone((string) get_user_meta($customer_id, 'billing_phone', true));
  }
  if (!preg_match('/^09\d{9}$/', $phone)) {
    return;
  }

  $list = zabilo_get_referrals();
  $match_idx = -1;
  foreach ($list as $idx => $entry) {
    if (!is_array($entry)) continue;
    $fp = zabilo_normalize_iran_phone((string) ($entry['friendPhone'] ?? ''));
    if ($fp === $phone && ($entry['status'] ?? '') !== 'rewarded') {
      $match_idx = $idx;
      break;
    }
  }
  if ($match_idx === -1) {
    return;
  }

  $qualifying_count = zabilo_count_customer_qualifying_orders($phone, $customer_id);
  if ($qualifying_count > 1) {
    // Customer already had earlier orders before this one; mark processed without rewarding
    $order->update_meta_data('_zabilo_referral_processed', '1');
    $order->save();
    return;
  }

  $ref = $list[$match_idx];
  $referrer_uid = absint($ref['referrerUserId'] ?? 0);
  if ($referrer_uid <= 0 && !empty($ref['referrerPhone'])) {
    $u = zabilo_find_user_by_phone((string) $ref['referrerPhone']);
    if ($u instanceof WP_User) {
      $referrer_uid = (int) $u->ID;
    }
  }
  if ($referrer_uid <= 0 || $referrer_uid === $customer_id) {
    return;
  }

  $wallet_cfg = zabilo_get_wallet_referral_settings();
  $reward = max(0, (int) $wallet_cfg['reward_amount']);

  $order->update_meta_data('_zabilo_referral_processed', '1');
  $order->save();

  $list[$match_idx]['status'] = 'rewarded';
  $list[$match_idx]['rewardAmount'] = $reward;
  $list[$match_idx]['firstOrderId'] = (int) $order->get_id();
  $list[$match_idx]['updatedAt'] = gmdate('c');
  update_option(ZABILO_REFERRALS_OPTION, $list);

  if ($reward > 0) {
    zabilo_credit_user_wallet(
      $referrer_uid,
      $reward,
      'پاداش اولین خرید دوست دعوت‌شده (' . $phone . ')',
      'referral',
      (int) $order->get_id()
    );
  }
}

add_action('woocommerce_order_status_processing', 'zabilo_maybe_reward_referral_on_first_order', 10, 1);
add_action('woocommerce_order_status_out-for-delivery', 'zabilo_maybe_reward_referral_on_first_order', 10, 1);
add_action('woocommerce_order_status_completed', 'zabilo_maybe_reward_referral_on_first_order', 10, 1);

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

// 1. Scoped CORS headers for Zabilo Mobile App & Capacitor WebView
add_action('rest_api_init', function () {
  remove_filter('rest_pre_serve_request', 'rest_send_cors_headers');
  add_filter('rest_pre_serve_request', function ($value) {
    $origin = isset($_SERVER['HTTP_ORIGIN']) ? trim((string) wp_unslash($_SERVER['HTTP_ORIGIN'])) : '';
    if ($origin !== '' && zabilo_is_allowed_origin($origin)) {
      header('Access-Control-Allow-Origin: ' . $origin);
      header('Vary: Origin');
      header('Access-Control-Allow-Credentials: true');
    }
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Authorization, X-Zabilo-Token, Content-Type, X-WP-Nonce, X-Requested-With');
    return $value;
  });
}, 15);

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

// 2. Register Secure REST API Endpoints for Zabilo Mobile App
add_action('rest_api_init', function () {
  // Public app configuration (Banners, Delivery Rules, Version Control, OTP Enabled Flag - NO secrets!)
  register_rest_route('zabilo/v1', '/config', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function () {
      $s = zabilo_get_settings();
      $cold = array_values(array_filter(array_map('trim', explode(',', (string) $s['cold_chain_categories']))));
      $sched = array_values(array_filter(array_map('trim', explode(',', (string) $s['scheduled_only_categories']))));

      $tehran_now = zabilo_tehran_today_info(0);
      $tehran_tomorrow = zabilo_tehran_today_info(1);
      $enriched_slots = array();
      foreach ((array) $s['slots'] as $sl) {
        if (!is_array($sl)) continue;
        $is_same_day = !empty($sl['isSameDay']);
        $date_info = $is_same_day ? $tehran_now : $tehran_tomorrow;
        $max_orders = max(0, (int) ($sl['maxOrders'] ?? 0));
        $booked = zabilo_count_slot_orders((string) ($sl['id'] ?? ''), $date_info['ymd']);
        $remaining = $max_orders > 0 ? max(0, $max_orders - $booked) : null;

        $enriched_slots[] = array_merge($sl, array(
          'maxOrders'         => $max_orders,
          'bookedOrders'      => $booked,
          'remainingCapacity' => $remaining,
          'deliveryDate'      => $date_info['ymd'],
          'deliveryDateJalali'=> $date_info['jalali'],
          'deliveryDateLabel' => $date_info['jalali_label'],
        ));
      }

      $active_bundles = zabilo_get_active_bundles_for_app($s);
      $static_catalog_url = zabilo_get_static_catalog_url();

      $config_resp = rest_ensure_response(array(
        'pluginDetected'        => true,
        'otpEnabled'            => !empty($s['otp_enabled']) && !empty($s['faraz_api_key']) && !empty($s['faraz_pattern_code']),
        'supportPhone'          => (string) $s['support_phone'],
        'expressBannerTitle'    => (string) $s['express_banner_title'],
        'expressBannerSubtitle' => (string) $s['express_banner_subtitle'],
        'banners'               => is_array($s['banners']) ? array_values($s['banners']) : array(),
        'payment'               => call_user_func(function () use ($s) {
          $ap_ready = zabilo_aqayepardakht_is_ready($s);
          $zp_ready = zabilo_zarinpal_is_ready($s);
          $bp_ready = zabilo_behpardakht_is_ready($s);
          $ap_title = sanitize_text_field((string) ($s['aqayepardakht_title'] ?? 'درگاه پرداخت آنلاین آقای پرداخت')) ?: 'درگاه پرداخت آنلاین آقای پرداخت';
          $zp_title = sanitize_text_field((string) ($s['zarinpal_title'] ?? 'درگاه پرداخت آنلاین زرین‌پال')) ?: 'درگاه پرداخت آنلاین زرین‌پال';
          $bp_title = sanitize_text_field((string) ($s['behpardakht_title'] ?? 'درگاه پرداخت آنلاین به‌پرداخت ملت')) ?: 'درگاه پرداخت آنلاین به‌پرداخت ملت';
          $default_provider = $ap_ready ? 'aqayepardakht' : ($zp_ready ? 'zarinpal' : ($bp_ready ? 'behpardakht' : 'aqayepardakht'));
          $default_title = $default_provider === 'zarinpal' ? $zp_title : ($default_provider === 'behpardakht' ? $bp_title : $ap_title);
          $default_sandbox = $default_provider === 'zarinpal' ? !empty($s['zarinpal_sandbox']) : ($default_provider === 'behpardakht' ? false : !empty($s['aqayepardakht_sandbox']));
          return array(
            'onlineEnabled' => ($ap_ready || $zp_ready || $bp_ready),
            'provider'      => $default_provider,
            'title'         => $default_title,
            'sandbox'       => $default_sandbox,
            'gateways'      => array(
              array(
                'id'      => 'aqayepardakht',
                'enabled' => $ap_ready,
                'title'   => $ap_title,
                'sandbox' => !empty($s['aqayepardakht_sandbox']),
              ),
              array(
                'id'      => 'zarinpal',
                'enabled' => $zp_ready,
                'title'   => $zp_title,
                'sandbox' => !empty($s['zarinpal_sandbox']),
              ),
              array(
                'id'      => 'behpardakht',
                'enabled' => $bp_ready,
                'title'   => $bp_title,
                'sandbox' => false,
              ),
            ),
          );
        }),
        'delivery'              => array(
          'freeShippingThreshold'   => (int) $s['free_shipping_threshold'],
          'standardDeliveryFee'     => (int) $s['standard_delivery_fee'],
          'expressDeliveryFee'      => (int) $s['express_delivery_fee'],
          'expressEnabled'          => !empty($s['express_enabled']),
          'coldChainCategories'     => $cold,
          'scheduledOnlyCategories' => $sched,
          'sameDayCutoffHour'       => (int) $s['same_day_cutoff_hour'],
          'serverHourTehran'        => (int) $tehran_now['hour'],
          'serverMinuteTehran'      => (int) $tehran_now['minute'],
          'serverDateTehran'        => $tehran_now['ymd'],
          'serverDateJalali'        => $tehran_now['jalali'],
          'slots'                   => $enriched_slots,
        ),
        'appUpdate'             => zabilo_build_app_update_payload($s),
        'bundles'               => $active_bundles,
        'bundleProducts'        => zabilo_get_bundle_products_for_app($active_bundles),
        'personalBundle'        => array(
          'enabled'         => !empty($s['personal_bundle_enabled']),
          'discountPercent' => min(50, max(0, (int) ($s['personal_bundle_discount_percent'] ?? 0))),
        ),
        'staticCatalogUrl'      => $static_catalog_url,
        'updatedAt'             => gmdate('c'),
      ));
      $config_resp->header('X-Zabilo-Unescaped-Json', '1');
      return $config_resp;
    },
  ));

  register_rest_route('zabilo/v1', '/app-version', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function () {
      $s = zabilo_get_settings();
      return rest_ensure_response(zabilo_build_app_update_payload($s));
    },
  ));

  $zabilo_bump_catalog_cache = function () {
    update_option('zabilo_catalog_cache_ver', (int) get_option('zabilo_catalog_cache_ver', 1) + 1, false);
  };
  add_action('woocommerce_update_product', $zabilo_bump_catalog_cache);
  add_action('woocommerce_new_product', $zabilo_bump_catalog_cache);
  add_action('save_post_product', $zabilo_bump_catalog_cache);
  add_action('edited_product_cat', $zabilo_bump_catalog_cache);
  add_action('created_product_cat', $zabilo_bump_catalog_cache);
  add_action('delete_product_cat', $zabilo_bump_catalog_cache);

  // Public read-only published WooCommerce catalog (NO secrets exposed)
  register_rest_route('zabilo/v1', '/catalog', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_products')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }

      $raw_category_param = trim((string) $req->get_param('category'));
      $category_param = $raw_category_param !== '' ? trim(sanitize_text_field(rawurldecode($raw_category_param))) : '';
      $search_param = trim(sanitize_text_field((string) $req->get_param('search')));
      $per_page_param = absint($req->get_param('per_page'));
      $page_param = max(1, absint($req->get_param('page')));
      $skip_cache = ($req->get_param('sync') === '1');
      $compact_mode = ($req->get_param('compact') === '1');

      $cache_ver = (int) get_option('zabilo_catalog_cache_ver', 1);
      $cache_key = 'zabilo_cat_' . $cache_ver . '_' . md5($category_param . '|' . $search_param . '|' . $per_page_param . '|' . $page_param . '|' . ($compact_mode ? 'c' : 'f'));
      if (!$skip_cache) {
        $cached_payload = get_transient($cache_key);
        if (is_array($cached_payload) && !empty($cached_payload['ok'])) {
          if ($compact_mode && $category_param === '' && $search_param === '' && $per_page_param === 0 && zabilo_get_static_catalog_url() === '') {
            zabilo_write_static_catalog_snapshot($cached_payload, $cache_ver);
          }
          $cached_resp = rest_ensure_response($cached_payload);
          $cached_resp->header('X-Zabilo-Unescaped-Json', '1');
          return $cached_resp;
        }
      }

      $query_args = array(
        'status'  => 'publish',
        'limit'   => $per_page_param > 0 ? min(1000, $per_page_param) : -1,
        'orderby' => 'date',
        'order'   => 'DESC',
      );
      if ($per_page_param > 0) {
        $query_args['page'] = $page_param;
      }

      $resolved_cat_term = null;
      if ($category_param !== '') {
        if (ctype_digit($category_param)) {
          $t = get_term((int) $category_param, 'product_cat');
          if ($t && !is_wp_error($t)) {
            $resolved_cat_term = $t;
          }
        }
        if (!$resolved_cat_term) {
          $t = get_term_by('slug', $category_param, 'product_cat');
          if (!$t || is_wp_error($t)) {
            $decoded_slug = rawurldecode($category_param);
            $t = get_term_by('slug', sanitize_title($decoded_slug), 'product_cat');
          }
          if (!$t || is_wp_error($t)) {
            $t = get_term_by('name', rawurldecode($category_param), 'product_cat');
          }
          if ($t && !is_wp_error($t)) {
            $resolved_cat_term = $t;
          }
        }
        if ($resolved_cat_term) {
          $query_args['category'] = array($resolved_cat_term->slug);
        }
      }

      if ($search_param !== '') {
        $query_args['s'] = $search_param;
      }

      $wc_products = ($category_param !== '' && !$resolved_cat_term)
        ? array()
        : wc_get_products($query_args);
      $weight_unit = (string) get_option('woocommerce_weight_unit', 'kg');
      $products = array();
      foreach ($wc_products as $p) {
        $serialized = zabilo_serialize_wc_product($p, $compact_mode, $weight_unit);
        if (is_array($serialized)) {
          $products[] = $serialized;
        }
      }

      $terms = get_terms(array(
        'taxonomy'   => 'product_cat',
        'hide_empty' => true,
        'number'     => 0,
      ));
      $categories = array();
      if (is_array($terms)) {
        foreach ($terms as $t) {
          $thumb_id = get_term_meta($t->term_id, 'thumbnail_id', true);
          $thumb_url = $thumb_id
            ? (wp_get_attachment_image_url($thumb_id, 'woocommerce_thumbnail') ?: wp_get_attachment_image_url($thumb_id, 'medium') ?: wp_get_attachment_image_url($thumb_id, 'full'))
            : '';
          $categories[] = array(
            'id'     => (int) $t->term_id,
            'name'   => $t->name,
            'slug'   => $t->slug,
            'count'  => (int) $t->count,
            'parent' => (int) $t->parent,
            'image'  => $thumb_url ? array('src' => $thumb_url) : null,
          );
        }
      }

      $response_payload = array(
        'ok'                 => true,
        'filteredByCategory' => ($category_param !== ''),
        'filteredBySearch'   => ($search_param !== ''),
        'cacheVer'           => $cache_ver,
        'products'           => $products,
        'categories'         => $categories,
      );
      set_transient($cache_key, $response_payload, 15 * MINUTE_IN_SECONDS);

      if ($compact_mode && $category_param === '' && $search_param === '' && $per_page_param === 0) {
        zabilo_write_static_catalog_snapshot($response_payload, $cache_ver);
      }

      $resp = rest_ensure_response($response_payload);
      $resp->header('X-Zabilo-Unescaped-Json', '1');
      return $resp;
    },
  ));

  // Output unescaped UTF-8 JSON for /zabilo/v1/catalog (saves ~1.66MB of \u06xx escapes on Persian catalogs)
  add_filter('rest_pre_serve_request', function ($served, $result, $request) {
    if ($served || !($result instanceof WP_REST_Response)) {
      return $served;
    }
    $headers = $result->get_headers();
    if (empty($headers['X-Zabilo-Unescaped-Json'])) {
      return $served;
    }
    $json = wp_json_encode($result->get_data(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (!is_string($json)) {
      return $served;
    }
    echo $json;
    return true;
  }, 10, 3);

  // Validate a single WooCommerce coupon safely without exposing all store coupons
  register_rest_route('zabilo/v1', '/coupons/validate', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      if (!class_exists('WC_Coupon')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }

      $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'unknown';
      $rl_key = 'zabilo_cpn_rl_' . md5($ip);
      $attempts = (int) get_transient($rl_key);
      if ($attempts >= 20) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد تلاش بیش از حد مجاز است. لطفاً کمی صبر کنید.'), 429);
      }
      set_transient($rl_key, $attempts + 1, 300);

      $code = strtoupper(sanitize_text_field((string) $req->get_param('code')));
      if ($code === '') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'کد تخفیف را وارد کنید.'), 400);
      }

      $coupon_id = function_exists('wc_get_coupon_id_by_code') ? wc_get_coupon_id_by_code($code) : 0;
      if (!$coupon_id) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'کد تخفیف وارد شده معتبر نیست یا یافت نشد.'), 404);
      }

      $coupon = new WC_Coupon($coupon_id);
      if (is_callable(array($coupon, 'get_date_expires')) && $coupon->get_date_expires()) {
        if ($coupon->get_date_expires()->getTimestamp() < time()) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'مهلت استفاده از این کد تخفیف به پایان رسیده است.'), 400);
        }
      }
      $usage_limit = (int) $coupon->get_usage_limit();
      if ($usage_limit > 0 && (int) $coupon->get_usage_count() >= $usage_limit) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ظرفیت استفاده از این کد تخفیف تکمیل شده است.'), 400);
      }

      return rest_ensure_response(array(
        'ok'     => true,
        'coupon' => array(
          'code'          => strtoupper((string) $coupon->get_code()),
          'discount_type' => (string) $coupon->get_discount_type(),
          'amount'        => (string) $coupon->get_amount(),
          'free_shipping' => (bool) $coupon->get_free_shipping(),
          'description'   => (string) $coupon->get_description(),
        ),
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
          'message' => 'ارسال پیامک فراز اس‌ام‌اس در تنظیمات افزونه وردپرس (اپلیکیشن زبیلو) فعال یا تکمیل نشده است.',
        ), 400);
      }

      $rate_key = 'zabilo_otp_rl_' . md5($phone);
      if (get_transient($rate_key)) {
        return new WP_REST_Response(array(
          'ok'      => false,
          'message' => 'لطفاً یک دقیقه تا ارسال مجدد کد صبر کنید.',
        ), 429);
      }

      $otp = (string) random_int(100000, 999999);
      $var_name = !empty($s['faraz_pattern_var']) ? sanitize_text_field($s['faraz_pattern_var']) : 'code';
      $api_key = trim((string) $s['faraz_api_key']);
      $line_number = trim((string) $s['faraz_originator']);
      $pattern_code = trim((string) $s['faraz_pattern_code']);

      $response = wp_remote_post('https://api.iranpayamak.com/ws/v1/sms/pattern', array(
        'timeout' => 15,
        'headers' => array(
          'Content-Type' => 'application/json',
          'Accept'       => 'application/json',
          'Api-Key'      => $api_key,
        ),
        'body' => wp_json_encode(array(
          'code'          => $pattern_code,
          'recipient'     => $phone,
          'attributes'    => array(
            $var_name => $otp,
          ),
          'line_number'   => $line_number,
          'number_format' => 'english',
        )),
      ));

      if (is_wp_error($response)) {
        return new WP_REST_Response(array(
          'ok'      => false,
          'message' => 'خطا در اتصال به فراز اس‌ام‌اس: ' . $response->get_error_message(),
        ), 502);
      }

      $code = (int) wp_remote_retrieve_response_code($response);
      $raw_body = wp_remote_retrieve_body($response);
      $parsed_body = json_decode((string) $raw_body, true);
      $api_status = is_array($parsed_body) && isset($parsed_body['status'])
        ? strtolower((string) $parsed_body['status'])
        : '';
      $is_status_failure = $api_status !== '' && !in_array($api_status, array('success', 'ok', 'true', '1'), true);

      if ($code < 200 || $code >= 300 || $is_status_failure) {
        $provider_msg = '';
        if (is_array($parsed_body)) {
          $provider_msg = (string) ($parsed_body['message'] ?? $parsed_body['error_message'] ?? ($parsed_body['meta']['message'] ?? ''));
        }
        return new WP_REST_Response(array(
          'ok'      => false,
          'message' => 'پاسخ نامعتبر از فراز اس‌ام‌اس (کد ' . $code . ')' . ($provider_msg ? ': ' . $provider_msg : '. کلید دسترسی (Api-Key)، کد پترن و شماره خط ارسال‌کننده را بررسی کنید.'),
        ), 502);
      }

      $otp_hmac = hash_hmac('sha256', $phone . '|' . $otp, zabilo_get_signing_secret());
      set_transient('zabilo_otp_' . md5($phone), $otp_hmac, 180);
      delete_transient('zabilo_otp_att_' . md5($phone));
      set_transient($rate_key, 1, 60);

      return rest_ensure_response(array(
        'ok'      => true,
        'message' => 'کد تایید ارسال شد.',
      ));
    },
  ));

  // Verify OTP code and issue signed customer Bearer session token
  register_rest_route('zabilo/v1', '/otp/verify', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $phone = zabilo_normalize_iran_phone($req->get_param('phone'));
      $otp = preg_replace('/\D+/', '', (string) $req->get_param('code'));
      if (!preg_match('/^09\d{9}$/', $phone) || strlen($otp) !== 6) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'شماره یا کد تایید معتبر نیست.'), 400);
      }

      $att_key = 'zabilo_otp_att_' . md5($phone);
      $attempts = (int) get_transient($att_key);
      if ($attempts >= 5) {
        delete_transient('zabilo_otp_' . md5($phone));
        return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد تلاش‌های اشتباه بیش از حد مجاز بود. لطفاً کد جدید دریافت کنید.'), 429);
      }

      $stored_hash = get_transient('zabilo_otp_' . md5($phone));
      $candidate_hash = hash_hmac('sha256', $phone . '|' . $otp, zabilo_get_signing_secret());
      if (!$stored_hash || !hash_equals((string) $stored_hash, $candidate_hash)) {
        set_transient($att_key, $attempts + 1, 180);
        return new WP_REST_Response(array('ok' => false, 'message' => 'کد تایید اشتباه یا منقضی شده است.'), 401);
      }

      delete_transient('zabilo_otp_' . md5($phone));
      delete_transient($att_key);

      $requested_name = sanitize_text_field((string) ($req->get_param('name') ?: ''));
      $existing_before = zabilo_find_user_by_phone($phone);
      $is_new_account = !($existing_before instanceof WP_User);
      $wp_user = zabilo_find_or_create_customer_by_phone($phone, $requested_name, true);
      zabilo_mark_referral_registered($phone);
      $profile = $wp_user instanceof WP_User
        ? zabilo_format_customer_profile($wp_user, $phone)
        : array(
            'name'          => $requested_name !== '' ? $requested_name : 'کاربر زبیلو',
            'phone'         => $phone,
            'email'         => '',
            'avatar'        => '',
            'walletBalance' => 0,
          );
      $needs_profile_name = ($profile['name'] === '' || $profile['name'] === 'کاربر زبیلو');

      $token = zabilo_issue_customer_token($phone);

      return rest_ensure_response(array(
        'ok'        => true,
        'isNewUser' => ($is_new_account || $needs_profile_name),
        'token'     => $token,
        'customer'  => $profile,
      ));
    },
  ));

  // Fetch authenticated customer profile synced with WordPress user
  register_rest_route('zabilo/v1', '/profile', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      if (!($wp_user instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'حساب کاربری یافت نشد.'), 404);
      }
      return rest_ensure_response(array(
        'ok'       => true,
        'customer' => zabilo_format_customer_profile($wp_user, $verified_phone),
      ));
    },
  ));

  // Update authenticated customer profile (name, email, avatar, addresses) in WordPress
  register_rest_route('zabilo/v1', '/profile', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      if (!($wp_user instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'حساب کاربری یافت نشد.'), 404);
      }

      $name = trim(preg_replace('/\s+/', ' ', sanitize_text_field((string) ($req->get_param('name') ?: ''))));
      $email = trim(sanitize_email((string) ($req->get_param('email') ?: '')));
      $avatar_raw = $req->get_param('avatar');
      $addresses_raw = $req->get_param('addresses');

      $update_args = array('ID' => $wp_user->ID);
      if ($name !== '') {
        $name_len = function_exists('mb_strlen') ? mb_strlen($name, 'UTF-8') : strlen($name);
        if ($name_len < 2 || $name_len > 80) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'نام و نام خانوادگی باید بین ۲ تا ۸۰ کاراکتر باشد.'), 400);
        }
        list($first_name, $last_name) = zabilo_split_full_name($name);
        $update_args['first_name'] = $first_name;
        $update_args['last_name'] = $last_name;
        $update_args['display_name'] = $name;
        update_user_meta($wp_user->ID, 'billing_first_name', $first_name);
        update_user_meta($wp_user->ID, 'billing_last_name', $last_name);
      }

      if ($email !== '') {
        if (!is_email($email)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'فرمت ایمیل واردشده معتبر نیست.'), 400);
        }
        $existing_owner = email_exists($email);
        if ($existing_owner && (int) $existing_owner !== (int) $wp_user->ID) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'این ایمیل قبلاً برای کاربر دیگری ثبت شده است.'), 409);
        }
        $update_args['user_email'] = $email;
        update_user_meta($wp_user->ID, 'billing_email', $email);
        delete_user_meta($wp_user->ID, '_zabilo_placeholder_email');
      }

      if ($avatar_raw !== null) {
        $clean_avatar = zabilo_sanitize_avatar_value((string) $avatar_raw);
        if ($clean_avatar !== '') {
          update_user_meta($wp_user->ID, '_zabilo_avatar', $clean_avatar);
        } else {
          delete_user_meta($wp_user->ID, '_zabilo_avatar');
        }
      }

      if (is_array($addresses_raw)) {
        $existing_addresses = zabilo_get_customer_addresses($wp_user);
        if (!zabilo_validate_addresses_have_coords($addresses_raw, $existing_addresses)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'برای ذخیره آدرس جدید یا ویرایش‌شده، ثبت موقعیت دقیق روی نقشه الزامی است.'), 400);
        }
        zabilo_save_customer_addresses($wp_user, $addresses_raw);
      }

      $res = wp_update_user($update_args);
      if (is_wp_error($res)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'خطا در بروزرسانی پروفایل کاربری.'), 500);
      }

      $fresh_user = get_userdata($wp_user->ID);
      return rest_ensure_response(array(
        'ok'       => true,
        'customer' => zabilo_format_customer_profile($fresh_user, $verified_phone),
      ));
    },
  ));

  // Fetch and sync authenticated customer's saved delivery addresses with WordPress user
  register_rest_route('zabilo/v1', '/addresses', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      if (!($wp_user instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'حساب کاربری یافت نشد.'), 404);
      }
      return rest_ensure_response(array(
        'ok'        => true,
        'addresses' => zabilo_get_customer_addresses($wp_user),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/addresses', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      if (!($wp_user instanceof WP_User)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'حساب کاربری یافت نشد.'), 404);
      }
      $raw_list = $req->get_param('addresses');
      if (!is_array($raw_list)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'لیست آدرس‌ها نامعتبر است.'), 400);
      }
      $existing_addresses = zabilo_get_customer_addresses($wp_user);
      if (!zabilo_validate_addresses_have_coords($raw_list, $existing_addresses)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'برای ذخیره آدرس جدید یا ویرایش‌شده، ثبت موقعیت دقیق روی نقشه الزامی است.'), 400);
      }
      $saved = zabilo_save_customer_addresses($wp_user, $raw_list);
      return rest_ensure_response(array(
        'ok'        => true,
        'addresses' => $saved,
      ));
    },
  ));

  // Fetch authenticated customer's own WooCommerce orders ONLY (HPOS + legacy postmeta safe)
  register_rest_route('zabilo/v1', '/orders', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_orders')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }

      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $alt_phone = '+98' . substr($verified_phone, 1);
      $no_zero = substr($verified_phone, 1);
      $phone_variants = array($verified_phone, $alt_phone, $no_zero);
      $wp_user = zabilo_find_user_by_phone($verified_phone);

      $orders_by_id = array();

      if ($wp_user instanceof WP_User) {
        $by_customer = wc_get_orders(array(
          'limit'       => 30,
          'customer_id' => (int) $wp_user->ID,
          'orderby'     => 'date',
          'order'       => 'DESC',
        ));
        foreach ((array) $by_customer as $ord) {
          if ($ord instanceof WC_Order) {
            $orders_by_id[(int) $ord->get_id()] = $ord;
          }
        }
      }

      foreach ($phone_variants as $candidate_phone) {
        $by_billing_phone = wc_get_orders(array(
          'limit'         => 25,
          'billing_phone' => $candidate_phone,
          'orderby'       => 'date',
          'order'         => 'DESC',
        ));
        foreach ((array) $by_billing_phone as $ord) {
          if ($ord instanceof WC_Order) {
            $orders_by_id[(int) $ord->get_id()] = $ord;
          }
        }
      }

      $by_legacy_meta = wc_get_orders(array(
        'limit'      => 25,
        'orderby'    => 'date',
        'order'      => 'DESC',
        'meta_query' => array(
          array(
            'key'     => '_billing_phone',
            'value'   => $phone_variants,
            'compare' => 'IN',
          ),
        ),
      ));
      foreach ((array) $by_legacy_meta as $ord) {
        if ($ord instanceof WC_Order) {
          $orders_by_id[(int) $ord->get_id()] = $ord;
        }
      }

      $merged = array_values($orders_by_id);
      usort($merged, function ($a, $b) {
        $da = $a->get_date_created();
        $db = $b->get_date_created();
        $ta = $da ? $da->getTimestamp() : 0;
        $tb = $db ? $db->getTimestamp() : 0;
        return $tb - $ta;
      });
      $merged = array_slice($merged, 0, 30);

      $formatted = array();
      foreach ($merged as $order) {
        $formatted[] = zabilo_format_wc_order_for_app($order);
      }

      return rest_ensure_response(array(
        'ok'     => true,
        'orders' => $formatted,
      ));
    },
  ));

  // Create a verified WooCommerce order with server-side prices, shipping fees, and coupons
  register_rest_route('zabilo/v1', '/orders', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_create_order') || !function_exists('wc_get_product')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }

      global $wpdb;
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $order_lock_name = 'zabilo_ord_' . md5($verified_phone);
      $got_order_lock = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 2)', $order_lock_name));
      if ((string) $got_order_lock !== '1') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش قبلی شما در حال ثبت است. لطفاً چند لحظه صبر کنید.'), 429);
      }

      try {
        $rate_key = 'zabilo_ord_rl_' . md5($verified_phone);
        if (get_transient($rate_key)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'لطفاً چند لحظه پیش از ثبت سفارش جدید صبر کنید.'), 429);
        }

        $items_input = $req->get_param('items');
        if (!is_array($items_input) || count($items_input) === 0 || count($items_input) > 50) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'سبد خرید خالی یا نامعتبر است.'), 400);
        }

        $address_input = $req->get_param('address');
        if (!is_array($address_input) || empty($address_input['addressLine'])) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'آدرس تحویل الزامی است.'), 400);
        }
        $valid_coords = zabilo_extract_valid_coords($address_input['lat'] ?? null, $address_input['lng'] ?? null);
        if (!is_array($valid_coords)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'برای ثبت سفارش و مسیریابی پیک، ارسال موقعیت دقیق روی نقشه الزامی است.'), 400);
        }

        $idem_key = sanitize_text_field((string) ($req->get_param('idempotencyKey') ?: ''));
        $idem_transient_key = $idem_key !== '' ? ('zabilo_ord_idem_' . md5($verified_phone . '|' . $idem_key)) : '';
        if ($idem_transient_key !== '') {
          $existing_order_id = absint(get_transient($idem_transient_key));
          if ($existing_order_id > 0) {
            $existing_order = wc_get_order($existing_order_id);
            if ($existing_order instanceof WC_Order) {
              $existing_uid = (int) $existing_order->get_customer_id();
              return rest_ensure_response(array(
                'ok'            => true,
                'order'         => zabilo_format_wc_order_for_app($existing_order),
                'walletBalance' => $existing_uid > 0 ? zabilo_get_user_wallet_balance($existing_uid) : 0,
              ));
            }
          }
        }

        $slot_input = $req->get_param('deliverySlot');
        $shipping_method = sanitize_text_field((string) ($req->get_param('shippingMethod') ?: 'standard'));
        if (!in_array($shipping_method, array('standard', 'express', 'cold_chain'), true)) {
          $shipping_method = 'standard';
        }

        $s = zabilo_get_settings();
        $slot_id = is_array($slot_input) ? sanitize_key((string) ($slot_input['id'] ?? '')) : '';
        $matched_slot = null;
        if ($slot_id !== '') {
          foreach ((array) $s['slots'] as $cfg_slot) {
            if (is_array($cfg_slot) && ($cfg_slot['id'] ?? '') === $slot_id) {
              $matched_slot = $cfg_slot;
              break;
            }
          }
        }
        if (!is_array($matched_slot)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'بازه زمانی انتخاب‌شده معتبر نیست. لطفاً بازه تحویل را مجدداً انتخاب کنید.'), 400);
        }

        // Validate cart items and shipping rules before creating the WooCommerce order
        $resolved_items = array();
        $scheduled_only_cats = array_values(array_filter(array_map(function ($v) {
          return strtolower(trim((string) $v));
        }, explode(',', (string) ($s['scheduled_only_categories'] ?? '')))));
        $has_scheduled_only_items = false;

        foreach ($items_input as $entry) {
          if (!is_array($entry)) continue;
          $pid = isset($entry['productId']) ? absint($entry['productId']) : 0;
          $qty = isset($entry['quantity']) ? max(1, min(99, absint($entry['quantity']))) : 1;
          $product = $pid > 0 ? wc_get_product($pid) : null;
          if (!$product || $product->get_status() !== 'publish') {
            continue;
          }
          if (!$product->is_in_stock()) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'محصول «' . $product->get_name() . '» در حال حاضر ناموجود است.'), 409);
          }
          if (!empty($scheduled_only_cats) && !$has_scheduled_only_items) {
            $term_ids = $product->get_category_ids();
            foreach ((array) $term_ids as $tid) {
              $term = get_term((int) $tid, 'product_cat');
              if ($term && !is_wp_error($term)) {
                $t_slug = strtolower((string) $term->slug);
                $t_name = strtolower((string) $term->name);
                if (in_array($t_slug, $scheduled_only_cats, true) || in_array($t_name, $scheduled_only_cats, true)) {
                  $has_scheduled_only_items = true;
                  break;
                }
              }
            }
          }
          $resolved_items[] = array('product' => $product, 'qty' => $qty);
        }

        if (empty($resolved_items)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'محصول معتبری در سبد خرید یافت نشد.'), 400);
        }

        if ($shipping_method === 'express' && (empty($s['express_enabled']) || $has_scheduled_only_items)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'ارسال سریع برای اقلام سبد خرید یا در تنظیمات فروشگاه فعال نیست.'), 422);
        }

        $allowed_methods = !empty($matched_slot['allowedShippingMethods']) && is_array($matched_slot['allowedShippingMethods'])
          ? $matched_slot['allowedShippingMethods']
          : array('standard');
        if (!in_array($shipping_method, $allowed_methods, true)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'بازه انتخاب‌شده با روش ارسال هماهنگ نیست.'), 422);
        }
        if ($shipping_method === 'express' && empty($matched_slot['isExpress']) && empty($matched_slot['isSameDay'])) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'برای پیک سریع باید بازه ارسال سریع را انتخاب کنید.'), 422);
        }
        if ($shipping_method === 'standard' && !empty($matched_slot['isExpress'])) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'برای این بازه باید روش ارسال سریع را انتخاب کنید.'), 422);
        }

        $tehran_now = zabilo_tehran_today_info(0);
        $is_same_day = !empty($matched_slot['isSameDay']);
        $delivery_date_info = $is_same_day ? $tehran_now : zabilo_tehran_today_info(1);
        $cutoff_hour = (int) ($s['same_day_cutoff_hour'] ?? 20);
        $start_hour = (int) ($matched_slot['startHour'] ?? 0);
        $end_hour = (int) ($matched_slot['endHour'] ?? 0);

        if ($is_same_day) {
          if ($tehran_now['hour'] >= $cutoff_hour) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'مهلت ثبت سفارش برای تحویل امروز به پایان رسیده است. لطفاً بازه فردا را انتخاب کنید.'), 422);
          }
          if (!empty($matched_slot['isExpress']) && $end_hour > 0 && $tehran_now['hour'] >= $end_hour) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'بازه ارسال سریع برای امروز به پایان رسیده است.'), 422);
          }
          if (empty($matched_slot['isExpress']) && $start_hour > 0 && $tehran_now['hour'] >= $start_hour) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'زمان شروع بازه انتخابی گذشته است. لطفاً بازه دیگری را انتخاب کنید.'), 422);
          }
        }

        $payment_method = strtolower(trim(sanitize_text_field((string) ($req->get_param('paymentMethod') ?: 'online'))));
        if ($payment_method === 'cod') {
          return new WP_REST_Response(array('ok' => false, 'message' => 'پرداخت درب منزل غیرفعال شده است. لطفاً پرداخت آنلاین یا کیف پول را انتخاب کنید.'), 400);
        }
        if (!in_array($payment_method, array('online', 'wallet'), true)) {
          $payment_method = 'online';
        }
        $requested_gateway = strtolower(trim(sanitize_text_field((string) ($req->get_param('paymentGateway') ?: ''))));
        if (!in_array($requested_gateway, array('aqayepardakht', 'zarinpal', 'behpardakht'), true)) {
          $requested_gateway = '';
        }
        $use_wallet = !empty($req->get_param('useWallet')) || $payment_method === 'wallet';

        $customer_name = sanitize_text_field((string) ($req->get_param('customerName') ?: 'کاربر زبیلو'));
        $customer_note = sanitize_textarea_field((string) ($req->get_param('customerNote') ?: ''));
        $is_other_recipient = !empty($req->get_param('isOtherRecipient'));
        $recipient_name = sanitize_text_field((string) ($req->get_param('recipientName') ?: ''));
        $recipient_phone = zabilo_normalize_iran_phone($req->get_param('recipientPhone'));
        if ($is_other_recipient && $recipient_name !== '' && preg_match('/^09\d{9}$/', $recipient_phone)) {
          $recipient_note_line = 'تحویل به شخص دیگر: ' . $recipient_name . ' — ' . $recipient_phone;
          $customer_note = $customer_note !== '' ? ($customer_note . "\n" . $recipient_note_line) : $recipient_note_line;
        } else {
          $is_other_recipient = false;
        }
        $coupon_code = strtoupper(sanitize_text_field((string) ($req->get_param('couponCode') ?: '')));

        $slot_lock_name = 'zabilo_slot_' . md5($slot_id . '|' . $delivery_date_info['ymd']);
        $got_slot_lock = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 3)', $slot_lock_name));
        if ((string) $got_slot_lock !== '1') {
          return new WP_REST_Response(array('ok' => false, 'message' => 'ترافیک ثبت سفارش در این بازه بالاست. لطفاً چند لحظه دیگر تلاش کنید.'), 429);
        }

        $debited_wallet_uid = 0;
        $debited_wallet_amt = 0;
        $order = null;

        try {
          $max_orders = max(0, (int) ($matched_slot['maxOrders'] ?? 0));
          if ($max_orders > 0 && zabilo_count_slot_orders($slot_id, $delivery_date_info['ymd']) >= $max_orders) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'ظرفیت ثبت سفارش در این بازه زمانی تکمیل شده است. لطفاً بازه دیگری را انتخاب کنید.'), 409);
          }

          // Set rate-limit once order creation is actually starting
          set_transient($rate_key, 1, 8);

          $order = wc_create_order();
          if (is_wp_error($order)) {
            delete_transient($rate_key);
            return new WP_REST_Response(array('ok' => false, 'message' => 'خطا در ایجاد سفارش ووکامرس.'), 500);
          }

          $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone, $customer_name);
          if ($wp_user instanceof WP_User) {
            $order->set_customer_id((int) $wp_user->ID);
          }

          $subtotal = 0;
          foreach ($resolved_items as $entry) {
            $order->add_product($entry['product'], $entry['qty']);
            $subtotal += ((float) $entry['product']->get_price()) * $entry['qty'];
          }

          $name_parts = preg_split('/\s+/', trim($customer_name));
          $first_name = !empty($name_parts[0]) ? $name_parts[0] : 'کاربر';
          $last_name = count($name_parts) > 1 ? implode(' ', array_slice($name_parts, 1)) : 'زبیلو';

          $billing_email = ($wp_user instanceof WP_User && get_user_meta($wp_user->ID, '_zabilo_placeholder_email', true) !== '1' && is_email($wp_user->user_email))
            ? $wp_user->user_email
            : '';

          $order->set_address(array(
            'first_name' => $first_name,
            'last_name'  => $last_name,
            'phone'      => $verified_phone,
            'email'      => $billing_email,
            'address_1'  => sanitize_text_field((string) $address_input['addressLine']),
            'city'       => sanitize_text_field((string) ($address_input['city'] ?? '')),
            'postcode'   => sanitize_text_field((string) ($address_input['postalCode'] ?? '')),
            'country'    => 'IR',
          ), 'billing');

          $order->set_address(array(
            'first_name' => $first_name,
            'last_name'  => $last_name,
            'address_1'  => sanitize_text_field((string) $address_input['addressLine']),
            'city'       => sanitize_text_field((string) ($address_input['city'] ?? '')),
            'postcode'   => sanitize_text_field((string) ($address_input['postalCode'] ?? '')),
            'country'    => 'IR',
          ), 'shipping');

          $free_threshold = (int) $s['free_shipping_threshold'];
          $base_fee = ($free_threshold > 0 && $subtotal >= $free_threshold) ? 0 : (int) $s['standard_delivery_fee'];
          $express_fee = ($shipping_method === 'express' && !empty($s['express_enabled'])) ? (int) $s['express_delivery_fee'] : 0;

          $slot_extra = max(0, (int) ($matched_slot['extraFee'] ?? 0));
          $delivery_window_label = trim(($matched_slot['dayLabel'] ?? '') . ' · ' . $delivery_date_info['jalali_label'] . ' (' . ($matched_slot['timeLabel'] ?? '') . ')');

          if ($coupon_code !== '') {
            $coupon_result = $order->apply_coupon($coupon_code);
            if (!is_wp_error($coupon_result) && class_exists('WC_Coupon')) {
              $c = new WC_Coupon($coupon_code);
              if ($c->get_free_shipping()) {
                $base_fee = 0;
              }
            }
          }

          $total_shipping = max(0, $base_fee + $express_fee + $slot_extra);
          $shipping_item = new WC_Order_Item_Shipping();
          $shipping_item->set_method_title($shipping_method === 'express' ? 'پیک سریع زبیلو' : 'ارسال استاندارد زبیلو');
          $shipping_item->set_total($total_shipping);
          $order->add_item($shipping_item);

          $payment_titles = array(
            'online' => 'پرداخت آنلاین بانکی',
            'wallet' => 'کیف پول زبیلو',
          );
          $order->set_payment_method($payment_method);
          $order->set_payment_method_title($payment_titles[$payment_method] ?? 'پرداخت آنلاین');
          if ($customer_note !== '') {
            $order->set_customer_note($customer_note);
          }

          $order->update_meta_data('_zabilo_source', 'mobile_app');
          $order->update_meta_data('_zabilo_slot_id', $slot_id);
          $order->update_meta_data('_zabilo_delivery_date', $delivery_date_info['ymd']);
          $order->update_meta_data('_zabilo_delivery_date_jalali', $delivery_date_info['jalali']);
          $order->update_meta_data('_zabilo_delivery_date_jalali_label', $delivery_date_info['jalali_label']);
          $order->update_meta_data('_zabilo_delivery_start_hour', (string) $start_hour);
          $order->update_meta_data('_zabilo_delivery_end_hour', (string) $end_hour);
          $order->update_meta_data('_zabilo_delivery_window', $delivery_window_label);
          $order->update_meta_data('_zabilo_shipping_method', $shipping_method);
          $sub_policy = sanitize_key((string) ($req->get_param('substitutionPolicy') ?: 'call_first'));
          if (!in_array($sub_policy, array('call_first', 'replace_similar', 'refund_wallet'), true)) {
            $sub_policy = 'call_first';
          }
          $order->update_meta_data('_zabilo_substitution_policy', $sub_policy);
          if ($is_other_recipient) {
            $order->update_meta_data('_zabilo_is_other_recipient', '1');
            $order->update_meta_data('_zabilo_recipient_name', $recipient_name);
            $order->update_meta_data('_zabilo_recipient_phone', $recipient_phone);
          }
          zabilo_ensure_order_delivery_code($order);

          $lat_str = number_format($valid_coords['lat'], 6, '.', '');
          $lng_str = number_format($valid_coords['lng'], 6, '.', '');
          $order->update_meta_data('_zabilo_delivery_lat', $lat_str);
          $order->update_meta_data('_zabilo_delivery_lng', $lng_str);
          $order->update_meta_data('_zabilo_map_url', 'https://maps.google.com/?q=' . $lat_str . ',' . $lng_str);

          $bundle_eval = zabilo_evaluate_order_bundle_discount($resolved_items, $s);
          $bundle_discount = min((int) ($bundle_eval['discount'] ?? 0), max(0, (int) round($subtotal)));
          if ($bundle_discount > 0) {
            $bundle_fee = new WC_Order_Item_Fee();
            $bundle_fee->set_name('تخفیف پکیج: ' . ($bundle_eval['title'] ?: 'پکیج اقتصادی'));
            $bundle_fee->set_tax_status('none');
            $bundle_fee->set_amount(-$bundle_discount);
            $bundle_fee->set_total(-$bundle_discount);
            $order->add_item($bundle_fee);
            $order->update_meta_data('_zabilo_bundle_discount', (string) $bundle_discount);
            if (!empty($bundle_eval['id'])) {
              $order->update_meta_data('_zabilo_bundle_id', (string) $bundle_eval['id']);
            }
          }

          $order->calculate_totals();

          $payable_before_wallet = max(0, (int) round((float) $order->get_total()));
          $wallet_used = 0;

          if ($use_wallet && $payable_before_wallet > 0) {
            if (!($wp_user instanceof WP_User)) {
              $order->delete(true);
              return new WP_REST_Response(array('ok' => false, 'message' => 'حساب کاربری برای استفاده از کیف پول یافت نشد.'), 400);
            }

            $actual_wallet = zabilo_get_user_wallet_balance($wp_user->ID);
            $wallet_used = min($actual_wallet, $payable_before_wallet);

            if ($payment_method === 'wallet' && $wallet_used < $payable_before_wallet) {
              $order->delete(true);
              return new WP_REST_Response(array('ok' => false, 'message' => 'موجودی کیف پول شما برای پرداخت کامل این سفارش کافی نیست.'), 400);
            }
          }

          $remaining_after_wallet = max(0, $payable_before_wallet - $wallet_used);
          $needs_online_gateway = ($remaining_after_wallet > 0 && $payment_method === 'online');
          $selected_gateway = '';

          if ($needs_online_gateway) {
            $ap_ready = zabilo_aqayepardakht_is_ready($s);
            $zp_ready = zabilo_zarinpal_is_ready($s);
            $bp_ready = zabilo_behpardakht_is_ready($s);
            if ($requested_gateway === 'zarinpal') {
              if (!$zp_ready) {
                $order->delete(true);
                return new WP_REST_Response(array('ok' => false, 'message' => 'درگاه پرداخت آنلاین زرین‌پال در حال حاضر غیرفعال است.'), 422);
              }
              $selected_gateway = 'zarinpal';
            } elseif ($requested_gateway === 'behpardakht') {
              if (!$bp_ready) {
                $order->delete(true);
                return new WP_REST_Response(array('ok' => false, 'message' => 'درگاه پرداخت آنلاین به‌پرداخت ملت در حال حاضر غیرفعال است.'), 422);
              }
              $selected_gateway = 'behpardakht';
            } elseif ($requested_gateway === 'aqayepardakht') {
              if (!$ap_ready) {
                $order->delete(true);
                return new WP_REST_Response(array('ok' => false, 'message' => 'درگاه پرداخت آنلاین آقای پرداخت در حال حاضر غیرفعال است.'), 422);
              }
              $selected_gateway = 'aqayepardakht';
            } elseif ($ap_ready) {
              $selected_gateway = 'aqayepardakht';
            } elseif ($zp_ready) {
              $selected_gateway = 'zarinpal';
            } elseif ($bp_ready) {
              $selected_gateway = 'behpardakht';
            } else {
              $order->delete(true);
              return new WP_REST_Response(array('ok' => false, 'message' => 'درگاه پرداخت آنلاین در حال حاضر غیرفعال است.'), 422);
            }
            if ($remaining_after_wallet < 1000 || $remaining_after_wallet > 400000000) {
              $order->delete(true);
              return new WP_REST_Response(array('ok' => false, 'message' => 'مبلغ قابل پرداخت آنلاین باید بین ۱,۰۰۰ تا ۴۰۰,۰۰۰,۰۰۰ تومان باشد.'), 422);
            }
          }

          if ($wallet_used > 0 && $wp_user instanceof WP_User) {
            $wallet_fee = new WC_Order_Item_Fee();
            $wallet_fee->set_name('کسر از کیف پول زبیلو');
            $wallet_fee->set_tax_status('none');
            $wallet_fee->set_amount(-$wallet_used);
            $wallet_fee->set_total(-$wallet_used);
            $order->add_item($wallet_fee);
            $order->calculate_totals();

            $oid_int = (int) $order->get_id();
            $debit_idem = $idem_key !== ''
              ? ('ord_idem_' . md5($verified_phone . '|' . $idem_key))
              : ($oid_int > 0 ? ('order_debit_' . $oid_int) : ('order_debit_' . wp_generate_password(10, false, false)));

            $wallet_res = zabilo_debit_user_wallet(
              $wp_user->ID,
              $wallet_used,
              $wallet_used >= $payable_before_wallet
                ? ('پرداخت کامل سفارش #' . $order->get_order_number())
                : ('کسر بخشی از مبلغ سفارش #' . $order->get_order_number()),
              (int) $order->get_id(),
              $debit_idem
            );
            if (is_wp_error($wallet_res)) {
              $order->delete(true);
              $err_data = $wallet_res->get_error_data();
              $err_status = (is_array($err_data) && !empty($err_data['status'])) ? (int) $err_data['status'] : 400;
              return new WP_REST_Response(array('ok' => false, 'message' => $wallet_res->get_error_message()), $err_status);
            }

            $debited_wallet_uid = (int) $wp_user->ID;
            $debited_wallet_amt = (int) $wallet_used;

            $order->update_meta_data('_zabilo_wallet_used', (string) $wallet_used);

            if ($remaining_after_wallet === 0) {
              $order->set_payment_method('wallet');
              $order->set_payment_method_title('کیف پول زبیلو');
              $order->update_meta_data('_zabilo_payment_channel', 'wallet');
              $order->set_date_paid(time());
            } else {
              $order->set_payment_method('online');
              $order->set_payment_method_title('پرداخت آنلاین (مابقی پس از کسر کیف پول)');
              $order->update_meta_data('_zabilo_payment_channel', 'online');
            }
          } else {
            $order->update_meta_data('_zabilo_payment_channel', $payment_method);
            if ($payment_method === 'online') {
              if ($selected_gateway === 'zarinpal') {
                $zp_title = sanitize_text_field((string) ($s['zarinpal_title'] ?? 'درگاه پرداخت آنلاین زرین‌پال'));
                $order->set_payment_method('online');
                $order->set_payment_method_title($zp_title ?: 'درگاه پرداخت آنلاین زرین‌پال');
              } elseif ($selected_gateway === 'behpardakht') {
                $bp_title = sanitize_text_field((string) ($s['behpardakht_title'] ?? 'درگاه پرداخت آنلاین به‌پرداخت ملت'));
                $order->set_payment_method('online');
                $order->set_payment_method_title($bp_title ?: 'درگاه پرداخت آنلاین به‌پرداخت ملت');
              } else {
                $ap_title = sanitize_text_field((string) ($s['aqayepardakht_title'] ?? 'درگاه پرداخت آنلاین آقای پرداخت'));
                $order->set_payment_method('online');
                $order->set_payment_method_title($ap_title ?: 'درگاه پرداخت آنلاین آقای پرداخت');
              }
            }
          }

          $payment_session = null;
          if ($needs_online_gateway) {
            if ($selected_gateway === 'zarinpal') {
              $order->update_status('pending', 'در انتظار پرداخت آنلاین از طریق درگاه زرین‌پال');
              $order->save();

              $zp_create = zabilo_zarinpal_create_transaction(
                $order,
                $remaining_after_wallet,
                (string) ($req->get_param('paymentReturnUrl') ?: '')
              );
              if (is_wp_error($zp_create)) {
                throw new \RuntimeException($zp_create->get_error_message(), 422);
              }
              $payment_session = $zp_create;
            } elseif ($selected_gateway === 'behpardakht') {
              $order->update_status('pending', 'در انتظار پرداخت آنلاین از طریق درگاه به‌پرداخت ملت');
              $order->save();

              $bp_create = zabilo_behpardakht_create_transaction(
                $order,
                $remaining_after_wallet,
                (string) ($req->get_param('paymentReturnUrl') ?: '')
              );
              if (is_wp_error($bp_create)) {
                throw new \RuntimeException($bp_create->get_error_message(), 422);
              }
              $payment_session = $bp_create;
            } else {
              $order->update_status('pending', 'در انتظار پرداخت آنلاین از طریق درگاه آقای پرداخت');
              $order->save();

              $ap_create = zabilo_aqayepardakht_create_transaction(
                $order,
                $remaining_after_wallet,
                (string) ($req->get_param('paymentReturnUrl') ?: '')
              );
              if (is_wp_error($ap_create)) {
                throw new \RuntimeException($ap_create->get_error_message(), 422);
              }
              $payment_session = $ap_create;
            }
          } else {
            $order->update_status('processing', 'ثبت‌شده از طریق اپلیکیشن زبیلو');
            $order->save();
          }
        } catch (\Throwable $e) {
          $failed_oid = ($order instanceof WC_Order) ? (int) $order->get_id() : 0;
          if ($debited_wallet_uid > 0 && $debited_wallet_amt > 0) {
            zabilo_credit_user_wallet(
              $debited_wallet_uid,
              $debited_wallet_amt,
              'بازگشت خودکار وجه به دلیل خطا در ثبت نهایی سفارش',
              'refund',
              $failed_oid,
              'refund_ord_' . ($failed_oid > 0 ? $failed_oid : wp_generate_password(8, false, false))
            );
          }
          if ($order instanceof WC_Order) {
            $order->delete(true);
          }
          $code = (int) $e->getCode() === 422 ? 422 : 500;
          $msg = $code === 422 && $e->getMessage() !== ''
            ? $e->getMessage()
            : 'خطا در ثبت نهایی سفارش. مبلغی از کیف پول کسر نشده است.';
          return new WP_REST_Response(array('ok' => false, 'message' => $msg), $code);
        } finally {
          $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $slot_lock_name));
        }

        if (!$needs_online_gateway) {
          zabilo_maybe_reward_referral_on_first_order($order);
        }

        if ($wp_user instanceof WP_User && is_array($address_input)) {
          zabilo_upsert_order_address_for_user($wp_user, $address_input);
        }

        if ($idem_transient_key !== '') {
          set_transient($idem_transient_key, (int) $order->get_id(), 120);
        }

        $resp_payload = array(
          'ok'            => true,
          'order'         => zabilo_format_wc_order_for_app($order),
          'walletBalance' => $wp_user instanceof WP_User ? zabilo_get_user_wallet_balance($wp_user->ID) : 0,
        );
        if (is_array($payment_session)) {
          $resp_payload['payment'] = $payment_session;
        }
        return rest_ensure_response($resp_payload);
      } finally {
        $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $order_lock_name));
      }
    },
  ));

  // Aqayepardakht REST callback alias + authenticated payment status, retry, and pending cancellation
  register_rest_route('zabilo/v1', '/payment/aqayepardakht/callback', array(
    'methods'             => 'GET, POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $oid = absint($req->get_param('oid'));
      $sig = sanitize_text_field((string) $req->get_param('sig'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_ap_nonce') : '';
      $expected = $nonce !== '' ? zabilo_aqayepardakht_sign($oid, $nonce, 'callback') : '';
      if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'امضای بازگشت پرداخت نامعتبر است.'), 403);
      }
      $res = zabilo_aqayepardakht_verify_order(
        $order,
        (string) $req->get_param('transid'),
        $req->get_param('status'),
        array(
          'tracking_number' => (string) $req->get_param('tracking_number'),
          'cardnumber'      => (string) $req->get_param('cardnumber'),
          'bank'            => (string) $req->get_param('bank'),
        )
      );
      if (is_wp_error($res)) {
        return new WP_REST_Response(array('ok' => false, 'message' => $res->get_error_message()), 400);
      }
      $verified_order = $res['order'] instanceof WC_Order ? $res['order'] : $order;
      return rest_ensure_response(array(
        'ok'      => !empty($res['ok']),
        'message' => (string) ($res['message'] ?? ''),
        'order'   => zabilo_format_wc_order_for_app($verified_order),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/payment/aqayepardakht/status', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $oid = absint($req->get_param('orderId'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      if (!($order instanceof WC_Order)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش یافت نشد.'), 404);
      }
      $wp_user = zabilo_find_user_by_phone($verified_phone);
      $ord_phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
      $owns = ($wp_user instanceof WP_User && (int) $order->get_customer_id() === (int) $wp_user->ID)
        || ($ord_phone !== '' && $ord_phone === $verified_phone);
      if (!$owns) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'دسترسی به این سفارش مجاز نیست.'), 403);
      }

      // If still pending and has an active gateway transaction, perform a live verify check safely
      if ($order->get_status() === 'pending' && !$order->is_paid()) {
        $gw_provider = (string) $order->get_meta('_zabilo_gateway_provider');
        if ($gw_provider === 'zarinpal' && (string) $order->get_meta('_zabilo_zp_authority') !== '') {
          $v_res = zabilo_zarinpal_verify_order($order, '', 'OK');
          if (!is_wp_error($v_res) && ($v_res['order'] instanceof WC_Order)) {
            $order = $v_res['order'];
          }
        } elseif ($gw_provider === 'behpardakht' && (string) $order->get_meta('_zabilo_bp_sale_reference_id') !== '') {
          $v_res = zabilo_behpardakht_verify_order(
            $order,
            '0',
            (string) $order->get_meta('_zabilo_bp_ref_id'),
            (string) $order->get_meta('_zabilo_bp_sale_order_id'),
            (string) $order->get_meta('_zabilo_bp_sale_reference_id'),
            ''
          );
          if (!is_wp_error($v_res) && ($v_res['order'] instanceof WC_Order)) {
            $order = $v_res['order'];
          }
        } elseif ((string) $order->get_meta('_zabilo_ap_transid') !== '') {
          $v_res = zabilo_aqayepardakht_verify_order($order, '', '1', array());
          if (!is_wp_error($v_res) && ($v_res['order'] instanceof WC_Order)) {
            $order = $v_res['order'];
          }
        }
      }

      $uid = (int) $order->get_customer_id();
      $paid = $order->is_paid() || in_array($order->get_status(), array('processing', 'completed'), true);
      $cancelled = in_array($order->get_status(), array('cancelled', 'refunded', 'failed', 'trash'), true);
      return rest_ensure_response(array(
        'ok'            => true,
        'paid'          => $paid,
        'cancelled'     => $cancelled,
        'order'         => zabilo_format_wc_order_for_app($order),
        'walletBalance' => $uid > 0 ? zabilo_get_user_wallet_balance($uid) : 0,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/payment/zarinpal/callback', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $oid = absint($req->get_param('oid'));
      $sig = sanitize_text_field((string) $req->get_param('sig'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_zp_nonce') : '';
      $expected = $nonce !== '' ? zabilo_zarinpal_sign($oid, $nonce, 'callback') : '';
      if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'امضای بازگشت پرداخت نامعتبر است.'), 403);
      }
      $res = zabilo_zarinpal_verify_order(
        $order,
        (string) $req->get_param('Authority'),
        (string) $req->get_param('Status')
      );
      if (is_wp_error($res)) {
        return new WP_REST_Response(array('ok' => false, 'message' => $res->get_error_message()), 400);
      }
      $verified_order = $res['order'] instanceof WC_Order ? $res['order'] : $order;
      return rest_ensure_response(array(
        'ok'      => !empty($res['ok']),
        'message' => (string) ($res['message'] ?? ''),
        'order'   => zabilo_format_wc_order_for_app($verified_order),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/payment/behpardakht/callback', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $oid = absint($req->get_param('oid'));
      $sig = sanitize_text_field((string) $req->get_param('sig'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      $nonce = ($order instanceof WC_Order) ? (string) $order->get_meta('_zabilo_bp_nonce') : '';
      $expected = $nonce !== '' ? zabilo_behpardakht_sign($oid, $nonce, 'callback') : '';
      if (!$order || $expected === '' || !hash_equals($expected, $sig)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'امضای بازگشت پرداخت نامعتبر است.'), 403);
      }
      $res = zabilo_behpardakht_verify_order(
        $order,
        (string) $req->get_param('ResCode'),
        (string) $req->get_param('RefId'),
        (string) $req->get_param('SaleOrderId'),
        (string) $req->get_param('SaleReferenceId'),
        (string) $req->get_param('CardHolderPan')
      );
      if (is_wp_error($res)) {
        return new WP_REST_Response(array('ok' => false, 'message' => $res->get_error_message()), 400);
      }
      $verified_order = $res['order'] instanceof WC_Order ? $res['order'] : $order;
      return rest_ensure_response(array(
        'ok'      => !empty($res['ok']),
        'message' => (string) ($res['message'] ?? ''),
        'order'   => zabilo_format_wc_order_for_app($verified_order),
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/payment/aqayepardakht/retry', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $oid = absint($req->get_param('orderId'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      if (!($order instanceof WC_Order)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش یافت نشد.'), 404);
      }
      $wp_user = zabilo_find_user_by_phone($verified_phone);
      $ord_phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
      $owns = ($wp_user instanceof WP_User && (int) $order->get_customer_id() === (int) $wp_user->ID)
        || ($ord_phone !== '' && $ord_phone === $verified_phone);
      if (!$owns) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'دسترسی به این سفارش مجاز نیست.'), 403);
      }
      if ($order->is_paid() || in_array($order->get_status(), array('processing', 'completed'), true)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'این سفارش قبلاً پرداخت شده است.'), 409);
      }
      if ($order->get_status() !== 'pending') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'امکان پرداخت مجدد برای وضعیت فعلی سفارش وجود ندارد.'), 409);
      }

      $amount = max(0, (int) round((float) $order->get_total()));
      $req_gw = strtolower(trim(sanitize_text_field((string) ($req->get_param('paymentGateway') ?: ''))));
      $order_gw = (string) $order->get_meta('_zabilo_gateway_provider');
      $target_gw = in_array($req_gw, array('aqayepardakht', 'zarinpal', 'behpardakht'), true)
        ? $req_gw
        : ($order_gw === 'zarinpal' ? 'zarinpal' : ($order_gw === 'behpardakht' ? 'behpardakht' : 'aqayepardakht'));

      $s = zabilo_get_settings();
      if ($target_gw === 'zarinpal' && zabilo_zarinpal_is_ready($s)) {
        $gw_create = zabilo_zarinpal_create_transaction(
          $order,
          $amount,
          (string) ($req->get_param('paymentReturnUrl') ?: '')
        );
      } elseif ($target_gw === 'behpardakht' && zabilo_behpardakht_is_ready($s)) {
        $gw_create = zabilo_behpardakht_create_transaction(
          $order,
          $amount,
          (string) ($req->get_param('paymentReturnUrl') ?: '')
        );
      } elseif (zabilo_aqayepardakht_is_ready($s)) {
        $gw_create = zabilo_aqayepardakht_create_transaction(
          $order,
          $amount,
          (string) ($req->get_param('paymentReturnUrl') ?: '')
        );
      } elseif (zabilo_zarinpal_is_ready($s)) {
        $gw_create = zabilo_zarinpal_create_transaction(
          $order,
          $amount,
          (string) ($req->get_param('paymentReturnUrl') ?: '')
        );
      } elseif (zabilo_behpardakht_is_ready($s)) {
        $gw_create = zabilo_behpardakht_create_transaction(
          $order,
          $amount,
          (string) ($req->get_param('paymentReturnUrl') ?: '')
        );
      } else {
        return new WP_REST_Response(array('ok' => false, 'message' => 'درگاه پرداخت آنلاین در حال حاضر غیرفعال است.'), 422);
      }
      if (is_wp_error($gw_create)) {
        return new WP_REST_Response(array('ok' => false, 'message' => $gw_create->get_error_message()), 422);
      }

      return rest_ensure_response(array(
        'ok'      => true,
        'order'   => zabilo_format_wc_order_for_app($order),
        'payment' => $gw_create,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/orders/(?P<id>\d+)/cancel-pending', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      global $wpdb;
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $oid = absint($req->get_param('id'));
      $lock_name = 'zabilo_ord_cancel_' . $oid;
      $got_lock = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 3)', $lock_name));
      if ((string) $got_lock !== '1') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'درخواست در حال بررسی است.'), 409);
      }

      try {
        $order = $oid > 0 ? wc_get_order($oid) : null;
        if (!($order instanceof WC_Order)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش یافت نشد.'), 404);
        }
        $wp_user = zabilo_find_user_by_phone($verified_phone);
        $ord_phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
        $owns = ($wp_user instanceof WP_User && (int) $order->get_customer_id() === (int) $wp_user->ID)
          || ($ord_phone !== '' && $ord_phone === $verified_phone);
        if (!$owns) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'دسترسی به این سفارش مجاز نیست.'), 403);
        }
        if ($order->is_paid() || in_array($order->get_status(), array('processing', 'completed'), true)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'این سفارش پرداخت شده و قابل لغو نیست.'), 409);
        }
        if ($order->get_status() !== 'pending') {
          return rest_ensure_response(array(
            'ok'            => true,
            'order'         => zabilo_format_wc_order_for_app($order),
            'walletBalance' => $wp_user instanceof WP_User ? zabilo_get_user_wallet_balance($wp_user->ID) : 0,
          ));
        }

        $cancel_res = zabilo_cancel_unpaid_order_and_refund_wallet(
          $order,
          'لغو سفارش در انتظار پرداخت توسط مشتری از اپلیکیشن زبیلو',
          'refund_cancel_'
        );
        if (is_wp_error($cancel_res)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'خطا در بازگشت مبلغ به کیف پول.'), 500);
        }
        $uid = (int) $order->get_customer_id();
        if ($uid <= 0 && $wp_user instanceof WP_User) {
          $uid = (int) $wp_user->ID;
        }

        return rest_ensure_response(array(
          'ok'            => true,
          'order'         => zabilo_format_wc_order_for_app($order),
          'walletBalance' => $uid > 0 ? zabilo_get_user_wallet_balance($uid) : 0,
        ));
      } finally {
        $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock_name));
      }
    },
  ));

  register_rest_route('zabilo/v1', '/orders/(?P<id>\d+)/add-items', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      if (!function_exists('wc_get_order') || !function_exists('wc_get_product')) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
      }
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $oid = absint($req->get_param('id'));
      $order = $oid > 0 ? wc_get_order($oid) : null;
      if (!($order instanceof WC_Order)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'سفارش یافت نشد.'), 404);
      }
      $wp_user = zabilo_find_user_by_phone($verified_phone);
      $ord_phone = zabilo_normalize_iran_phone((string) $order->get_billing_phone());
      $owns = ($wp_user instanceof WP_User && (int) $order->get_customer_id() === (int) $wp_user->ID)
        || ($ord_phone !== '' && $ord_phone === $verified_phone);
      if (!$owns) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'دسترسی به این سفارش مجاز نیست.'), 403);
      }
      if (!in_array((string) $order->get_status(), array('pending', 'on-hold', 'processing'), true)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'این سفارش وارد مرحله ارسال شده و امکان افزودن کالا ندارد.'), 409);
      }
      $raw_items = $req->get_param('items');
      if (!is_array($raw_items) || empty($raw_items)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'کالایی برای افزودن ارسال نشده است.'), 400);
      }
      $added_count = 0;
      foreach ($raw_items as $entry) {
        if (!is_array($entry)) continue;
        $pid = absint($entry['productId'] ?? 0);
        $qty = max(1, min(50, (int) ($entry['quantity'] ?? 1)));
        if ($pid <= 0) continue;
        $product = wc_get_product($pid);
        if (!$product || !$product->is_in_stock() || (float) $product->get_price() <= 0) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'یکی از کالاهای انتخابی ناموجود است.'), 422);
        }
        $order->add_product($product, $qty);
        $added_count += $qty;
      }
      if ($added_count === 0) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'کالای معتبری برای افزودن یافت نشد.'), 400);
      }
      $order->calculate_totals();
      $order->add_order_note('تعداد ' . $added_count . ' قلم کالای فراموش‌شده از اپلیکیشن زبیلو به این سفارش اضافه شد.');
      $order->save();

      return rest_ensure_response(array(
        'ok'      => true,
        'order'   => zabilo_format_wc_order_for_app($order),
        'message' => 'اقلام انتخاب‌شده با موفقیت به سفارش #' . $order->get_order_number() . ' اضافه شدند.',
      ));
    },
  ));

  // Save Product Request from mobile app (rate-limited + optional authenticated user enrichment)
  register_rest_route('zabilo/v1', '/product-request', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'unknown';
      $rl_key = 'zabilo_req_rl_' . md5($ip);
      $count = (int) get_transient($rl_key);
      if ($count >= 15) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد درخواست بیش از حد مجاز است.'), 429);
      }
      set_transient($rl_key, $count + 1, 3600);

      $query = sanitize_text_field((string) $req->get_param('query'));
      if (!$query || mb_strlen($query) < 2) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'نام محصول باید حداقل ۲ حرف باشد.'), 400);
      }

      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $phone = $verified_phone ?: zabilo_normalize_iran_phone($req->get_param('phone'));
      $customer_name = sanitize_text_field((string) ($req->get_param('customerName') ?: ''));
      $wp_user = $phone ? zabilo_find_user_by_phone($phone) : null;
      if ($wp_user instanceof WP_User && $customer_name === '') {
        $customer_name = trim($wp_user->first_name . ' ' . $wp_user->last_name) ?: (string) $wp_user->display_name;
      }

      $list = get_option(ZABILO_REQUESTS_OPTION, array());
      if (!is_array($list)) {
        $list = array();
      }
      $entry_id = 'req_' . wp_generate_password(8, false, false);
      array_unshift($list, array(
        'id'           => $entry_id,
        'query'        => $query,
        'phone'        => $phone,
        'customerName' => $customer_name,
        'status'       => 'new',
        'createdAt'    => gmdate('c'),
      ));
      update_option(ZABILO_REQUESTS_OPTION, array_slice($list, 0, 200));

      return rest_ensure_response(array(
        'ok'      => true,
        'id'      => $entry_id,
        'message' => 'درخواست «' . $query . '» با موفقیت برای تیم تامین زبیلو ثبت شد.',
      ));
    },
  ));

  // Track out-of-stock product demand (watch clicks & out-of-stock views) with lightweight dedupe
  register_rest_route('zabilo/v1', '/demand/restock', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'unknown';
      $wp_product_id = absint($req->get_param('wpProductId') ?? 0);
      $product_id = absint($req->get_param('productId') ?? 0);
      $canonical_id = $wp_product_id > 0 ? $wp_product_id : $product_id;
      $product_name = sanitize_text_field((string) ($req->get_param('productName') ?? ''));
      $source = sanitize_key((string) ($req->get_param('source') ?? 'view'));
      if ($source !== 'watch') {
        $source = 'view';
      }
      if ($canonical_id <= 0 || $product_name === '') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'اطلاعات کالا ناقص است.'), 400);
      }

      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $actor = $verified_phone !== '' ? $verified_phone : $ip;
      $dedupe_key = 'zabilo_rst_' . md5($actor . '|' . $canonical_id . '|' . $source);
      if (get_transient($dedupe_key)) {
        return rest_ensure_response(array('ok' => true, 'deduped' => true));
      }
      set_transient($dedupe_key, 1, 6 * HOUR_IN_SECONDS);

      $stats = get_option(ZABILO_RESTOCK_DEMAND_OPTION, array());
      if (!is_array($stats)) {
        $stats = array();
      }
      $key = (string) $canonical_id;
      $existing = isset($stats[$key]) && is_array($stats[$key]) ? $stats[$key] : array(
        'productId'   => $product_id,
        'wpProductId' => $wp_product_id,
        'productName' => $product_name,
        'watchCount'  => 0,
        'viewCount'   => 0,
        'lastAt'      => gmdate('c'),
      );
      $existing['productName'] = $product_name;
      if ($wp_product_id > 0) {
        $existing['wpProductId'] = $wp_product_id;
      }
      if ($source === 'watch') {
        $existing['watchCount'] = (int) ($existing['watchCount'] ?? 0) + 1;
      } else {
        $existing['viewCount'] = (int) ($existing['viewCount'] ?? 0) + 1;
      }
      $existing['lastAt'] = gmdate('c');
      $stats[$key] = $existing;

      uasort($stats, function ($a, $b) {
        $score_a = ((int) ($a['watchCount'] ?? 0)) * 3 + (int) ($a['viewCount'] ?? 0);
        $score_b = ((int) ($b['watchCount'] ?? 0)) * 3 + (int) ($b['viewCount'] ?? 0);
        if ($score_b !== $score_a) {
          return $score_b - $score_a;
        }
        return strcmp((string) ($b['lastAt'] ?? ''), (string) ($a['lastAt'] ?? ''));
      });
      if (count($stats) > 200) {
        $stats = array_slice($stats, 0, 200, true);
      }
      update_option(ZABILO_RESTOCK_DEMAND_OPTION, $stats, false);

      return rest_ensure_response(array('ok' => true));
    },
  ));

  // Authenticated customer cart heartbeat for abandoned-cart reminders
  register_rest_route('zabilo/v1', '/cart/heartbeat', array(
    'methods'             => 'POST',
    'permission_callback' => '__return_true',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      if ($verified_phone === '') {
        return new WP_REST_Response(array('ok' => false, 'message' => 'نیاز به ورود به حساب کاربری.'), 401);
      }

      $items_count = max(0, (int) $req->get_param('itemsCount'));
      $total_price = max(0, (int) $req->get_param('totalPrice'));
      $sample_item = sanitize_text_field((string) ($req->get_param('sampleItemName') ?? ''));

      if ($items_count <= 0) {
        zabilo_clear_abandoned_cart_for_phone($verified_phone);
        return rest_ensure_response(array('ok' => true, 'cleared' => true));
      }

      $carts = get_option(ZABILO_ABANDONED_CARTS_OPTION, array());
      if (!is_array($carts)) {
        $carts = array();
      }
      $wp_user = zabilo_find_user_by_phone($verified_phone);
      $carts[$verified_phone] = array(
        'phone'          => $verified_phone,
        'userId'         => $wp_user instanceof WP_User ? (int) $wp_user->ID : 0,
        'itemsCount'     => $items_count,
        'totalPrice'     => $total_price,
        'sampleItemName' => $sample_item,
        'updatedAt'      => time(),
        'reminded'       => false,
      );

      if (count($carts) > 300) {
        uasort($carts, function ($a, $b) {
          return ((int) ($b['updatedAt'] ?? 0)) - ((int) ($a['updatedAt'] ?? 0));
        });
        $carts = array_slice($carts, 0, 300, true);
      }
      update_option(ZABILO_ABANDONED_CARTS_OPTION, $carts, false);

      return rest_ensure_response(array('ok' => true));
    },
  ));

  // Public FAQs managed from WordPress Admin
  register_rest_route('zabilo/v1', '/faqs', array(
    'methods'             => 'GET',
    'permission_callback' => '__return_true',
    'callback'            => function () {
      return rest_ensure_response(array(
        'ok'   => true,
        'faqs' => zabilo_get_faqs(),
      ));
    },
  ));

  // Public product reviews + authenticated customer review submission
  register_rest_route('zabilo/v1', '/products/(?P<id>\d+)/reviews', array(
    array(
      'methods'             => 'GET',
      'permission_callback' => '__return_true',
      'callback'            => function (WP_REST_Request $req) {
        if (!function_exists('wc_get_product')) {
          return new WP_REST_Response(array('ok' => false, 'reviews' => array(), 'message' => 'ووکامرس فعال نیست.'), 404);
        }
        $pid = absint($req['id']);
        $product = $pid > 0 ? wc_get_product($pid) : null;
        if (!$product || $product->get_status() !== 'publish') {
          return new WP_REST_Response(array('ok' => false, 'reviews' => array(), 'message' => 'محصول یافت نشد.'), 404);
        }

        $comments = get_comments(array(
          'post_id' => $pid,
          'status'  => 'approve',
          'type'    => 'review',
          'orderby' => 'comment_date_gmt',
          'order'   => 'DESC',
          'number'  => 100,
        ));

        $reviews = array();
        if (is_array($comments)) {
          foreach ($comments as $comment) {
            if ($comment instanceof WP_Comment) {
              $reviews[] = zabilo_format_product_review_for_app($comment);
            }
          }
        }

        $summary = zabilo_build_product_review_summary($reviews, $product);
        return rest_ensure_response(array(
          'ok'      => true,
          'reviews' => $reviews,
          'summary' => $summary,
        ));
      },
    ),
    array(
      'methods'             => 'POST',
      'permission_callback' => 'zabilo_rest_require_customer_token',
      'callback'            => function (WP_REST_Request $req) {
        if (!function_exists('wc_get_product')) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'ووکامرس فعال نیست.'), 404);
        }
        $verified_phone = zabilo_verify_customer_token_from_request($req);
        $rl_key = 'zabilo_rev_rl_' . md5($verified_phone);
        $attempts = (int) get_transient($rl_key);
        if ($attempts >= 5) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد نظرات ارسالی در این بازه به حد مجاز رسیده است. لطفاً کمی صبر کنید.'), 429);
        }

        $pid = absint($req['id']);
        $product = $pid > 0 ? wc_get_product($pid) : null;
        if (!$product || $product->get_status() !== 'publish') {
          return new WP_REST_Response(array('ok' => false, 'message' => 'محصول مورد نظر یافت نشد.'), 404);
        }

        $rating = (int) round((float) $req->get_param('rating'));
        if ($rating < 1 || $rating > 5) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'لطفاً امتیاز خود را بین ۱ تا ۵ ستاره انتخاب کنید.'), 400);
        }

        $comment_raw = (string) ($req->get_param('comment') ?: '');
        $comment_text = trim(preg_replace('/\s+/u', ' ', sanitize_textarea_field($comment_raw)));
        if (mb_strlen($comment_text) < 3) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'لطفاً متن نظر خود را با حداقل ۳ حرف بنویسید.'), 400);
        }
        if (mb_strlen($comment_text) > 1000) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'متن نظر نباید بیشتر از ۱۰۰۰ حرف باشد.'), 400);
        }

        $dup_key = 'zabilo_rev_dup_' . md5($verified_phone . '|' . $pid . '|' . $comment_text);
        if (get_transient($dup_key)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'این دیدگاه هم‌اکنون ثبت شده است.'), 409);
        }

        $wp_user = zabilo_find_user_by_phone($verified_phone);
        $author_name = 'کاربر زبیلو';
        $author_email = '';
        $user_id = 0;
        if ($wp_user instanceof WP_User) {
          $user_id = (int) $wp_user->ID;
          $full_name = trim($wp_user->first_name . ' ' . $wp_user->last_name);
          $author_name = $full_name !== '' ? $full_name : ((string) $wp_user->display_name ?: 'کاربر زبیلو');
          $author_email = is_email($wp_user->user_email) ? $wp_user->user_email : '';
        }

        $verified_buyer = false;
        if (function_exists('wc_customer_bought_product') && $user_id > 0) {
          $verified_buyer = (bool) wc_customer_bought_product($author_email, $user_id, $pid);
        }

        $comment_id = wp_insert_comment(wp_slash(array(
          'comment_post_ID'      => $pid,
          'comment_author'       => $author_name,
          'comment_author_email' => $author_email,
          'comment_content'      => $comment_text,
          'comment_type'         => 'review',
          'comment_parent'       => 0,
          'user_id'              => $user_id,
          'comment_approved'     => 1,
        )));

        if (!$comment_id || is_wp_error($comment_id)) {
          return new WP_REST_Response(array('ok' => false, 'message' => 'ثبت دیدگاه در فروشگاه ناموفق بود.'), 500);
        }

        update_comment_meta($comment_id, 'rating', $rating);
        update_comment_meta($comment_id, 'verified', $verified_buyer ? 1 : 0);

        if (class_exists('WC_Comments') && method_exists('WC_Comments', 'clear_transients')) {
          WC_Comments::clear_transients($pid);
        }

        set_transient($rl_key, $attempts + 1, 600);
        set_transient($dup_key, 1, 60);

        $created_comment = get_comment($comment_id);
        $formatted = $created_comment instanceof WP_Comment
          ? zabilo_format_product_review_for_app($created_comment)
          : array(
              'id'             => (int) $comment_id,
              'productId'      => $pid,
              'reviewerName'   => $author_name,
              'rating'         => $rating,
              'comment'        => $comment_text,
              'verified'       => $verified_buyer,
              'createdAtIso'   => gmdate('c'),
              'createdAtLabel' => zabilo_tehran_today_info(0)['jalali_label'],
            );

        $fresh_product = wc_get_product($pid);
        $comments = get_comments(array(
          'post_id' => $pid,
          'status'  => 'approve',
          'type'    => 'review',
          'orderby' => 'comment_date_gmt',
          'order'   => 'DESC',
          'number'  => 100,
        ));
        $reviews = array();
        if (is_array($comments)) {
          foreach ($comments as $c) {
            if ($c instanceof WP_Comment) {
              $reviews[] = zabilo_format_product_review_for_app($c);
            }
          }
        }
        $summary = zabilo_build_product_review_summary($reviews, $fresh_product ?: $product);

        return new WP_REST_Response(array(
          'ok'      => true,
          'review'  => $formatted,
          'summary' => $summary,
          'message' => 'نظر و امتیاز شما با موفقیت ثبت شد.',
        ), 201);
      },
    ),
  ));

  // Authenticated customer Support Tickets (list & create)
  register_rest_route('zabilo/v1', '/tickets', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $all = zabilo_get_tickets();
      $mine = array();
      foreach ($all as $t) {
        if (!is_array($t)) continue;
        $t_phone = zabilo_normalize_iran_phone((string) ($t['phone'] ?? ''));
        if ($t_phone === $verified_phone) {
          $mine[] = $t;
        }
      }
      return rest_ensure_response(array(
        'ok'      => true,
        'tickets' => $mine,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/tickets', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $rl_key = 'zabilo_tkt_rl_' . md5($verified_phone);
      $count = (int) get_transient($rl_key);
      if ($count >= 10) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'تعداد تیکت‌های ارسالی در این ساعت به حد مجاز رسیده است.'), 429);
      }

      $subject = sanitize_text_field((string) $req->get_param('subject'));
      $message = sanitize_textarea_field((string) $req->get_param('message'));
      if (mb_strlen($subject) < 2) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'موضوع تیکت باید حداقل ۲ حرف باشد.'), 400);
      }
      if (mb_strlen($message) < 5) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'متن پیام تیکت باید حداقل ۵ حرف باشد.'), 400);
      }

      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      $cname = $wp_user instanceof WP_User
        ? (trim($wp_user->first_name . ' ' . $wp_user->last_name) ?: (string) $wp_user->display_name)
        : 'کاربر زبیلو';

      $ticket = array(
        'id'           => 'tkt_' . wp_generate_password(8, false, false),
        'userId'       => $wp_user instanceof WP_User ? (int) $wp_user->ID : 0,
        'phone'        => $verified_phone,
        'customerName' => $cname,
        'subject'      => $subject,
        'message'      => $message,
        'status'       => 'open',
        'adminReply'   => '',
        'createdAt'    => gmdate('c'),
        'updatedAt'    => gmdate('c'),
      );

      $all = zabilo_get_tickets();
      array_unshift($all, $ticket);
      update_option(ZABILO_TICKETS_OPTION, array_slice($all, 0, 300));
      set_transient($rl_key, $count + 1, 3600);

      return rest_ensure_response(array(
        'ok'      => true,
        'ticket'  => $ticket,
        'message' => 'تیکت شما با موفقیت ثبت شد و پس از بررسی پاسخ داده می‌شود.',
      ));
    },
  ));

  // Authenticated customer Wallet balance + transactions + referral configuration
  register_rest_route('zabilo/v1', '/wallet', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      $uid = $wp_user instanceof WP_User ? (int) $wp_user->ID : 0;
      $cfg = zabilo_get_wallet_referral_settings();

      $all_refs = zabilo_get_referrals();
      $my_refs = array();
      foreach ($all_refs as $ref) {
        if (!is_array($ref)) continue;
        $r_phone = zabilo_normalize_iran_phone((string) ($ref['referrerPhone'] ?? ''));
        if (($uid > 0 && (int) ($ref['referrerUserId'] ?? 0) === $uid) || $r_phone === $verified_phone) {
          $my_refs[] = array(
            'id'           => (string) ($ref['id'] ?? ''),
            'friendPhone'  => (string) ($ref['friendPhone'] ?? ''),
            'status'       => (string) ($ref['status'] ?? 'invited'),
            'rewardAmount' => (int) ($ref['rewardAmount'] ?? $cfg['reward_amount']),
            'createdAt'    => (string) ($ref['createdAt'] ?? ''),
            'updatedAt'    => (string) ($ref['updatedAt'] ?? ''),
          );
        }
      }

      return rest_ensure_response(array(
        'ok'             => true,
        'balance'        => zabilo_get_user_wallet_balance($uid),
        'transactions'   => zabilo_get_user_wallet_transactions($uid),
        'referralConfig' => array(
          'rewardAmount'     => (int) $cfg['reward_amount'],
          'signupGiftAmount' => (int) ($cfg['signup_gift_amount'] ?? 25000),
          'downloadUrl'      => (string) $cfg['download_url'],
          'inviteTemplate'   => (string) $cfg['invite_template'],
        ),
        'referrals'      => $my_refs,
      ));
    },
  ));

  // Authenticated customer Referrals (list & invite friend by mobile number)
  register_rest_route('zabilo/v1', '/referrals', array(
    'methods'             => 'GET',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      $uid = $wp_user instanceof WP_User ? (int) $wp_user->ID : 0;
      $cfg = zabilo_get_wallet_referral_settings();
      $all_refs = zabilo_get_referrals();
      $my_refs = array();
      foreach ($all_refs as $ref) {
        if (!is_array($ref)) continue;
        $r_phone = zabilo_normalize_iran_phone((string) ($ref['referrerPhone'] ?? ''));
        if (($uid > 0 && (int) ($ref['referrerUserId'] ?? 0) === $uid) || $r_phone === $verified_phone) {
          $my_refs[] = array(
            'id'           => (string) ($ref['id'] ?? ''),
            'friendPhone'  => (string) ($ref['friendPhone'] ?? ''),
            'status'       => (string) ($ref['status'] ?? 'invited'),
            'rewardAmount' => (int) ($ref['rewardAmount'] ?? $cfg['reward_amount']),
            'createdAt'    => (string) ($ref['createdAt'] ?? ''),
            'updatedAt'    => (string) ($ref['updatedAt'] ?? ''),
          );
        }
      }
      return rest_ensure_response(array(
        'ok'             => true,
        'balance'        => zabilo_get_user_wallet_balance($uid),
        'referralConfig' => array(
          'rewardAmount'     => (int) $cfg['reward_amount'],
          'signupGiftAmount' => (int) ($cfg['signup_gift_amount'] ?? 25000),
          'downloadUrl'      => (string) $cfg['download_url'],
          'inviteTemplate'   => (string) $cfg['invite_template'],
        ),
        'referrals'      => $my_refs,
      ));
    },
  ));

  register_rest_route('zabilo/v1', '/referrals', array(
    'methods'             => 'POST',
    'permission_callback' => 'zabilo_rest_require_customer_token',
    'callback'            => function (WP_REST_Request $req) {
      $verified_phone = zabilo_verify_customer_token_from_request($req);
      $friend_phone = zabilo_normalize_iran_phone($req->get_param('friendPhone'));
      if (!preg_match('/^09\d{9}$/', $friend_phone)) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'شماره موبایل دوست واردشده معتبر نیست.'), 400);
      }
      if ($friend_phone === $verified_phone) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'امکان دعوت شماره موبایل خودتان وجود ندارد.'), 400);
      }

      $wp_user = zabilo_find_or_create_customer_by_phone($verified_phone);
      $uid = $wp_user instanceof WP_User ? (int) $wp_user->ID : 0;

      $friend_user = zabilo_find_user_by_phone($friend_phone);
      $friend_uid = $friend_user instanceof WP_User ? (int) $friend_user->ID : 0;
      if (zabilo_count_customer_qualifying_orders($friend_phone, $friend_uid) > 0) {
        return new WP_REST_Response(array('ok' => false, 'message' => 'این شماره قبلاً در فروشگاه سفارش ثبت کرده و مشمول هدیه دعوت نیست.'), 400);
      }

      $cfg = zabilo_get_wallet_referral_settings();
      $all_refs = zabilo_get_referrals();
      foreach ($all_refs as $ref) {
        if (!is_array($ref)) continue;
        $fp = zabilo_normalize_iran_phone((string) ($ref['friendPhone'] ?? ''));
        if ($fp === $friend_phone) {
          $owner_phone = zabilo_normalize_iran_phone((string) ($ref['referrerPhone'] ?? ''));
          if ($owner_phone !== $verified_phone) {
            return new WP_REST_Response(array('ok' => false, 'message' => 'این شماره قبلاً توسط کاربر دیگری دعوت شده است.'), 409);
          }
          // Already in this user's invite list; return success so they can re-copy/send SMS
          $invite_msg = str_replace('{link}', (string) $cfg['download_url'], (string) $cfg['invite_template']);
          if (strpos((string) $cfg['invite_template'], '{link}') === false) {
            $invite_msg = trim((string) $cfg['invite_template']) . "\n" . (string) $cfg['download_url'];
          }
          return rest_ensure_response(array(
            'ok'            => true,
            'alreadyAdded'  => true,
            'referral'      => $ref,
            'inviteMessage' => $invite_msg,
            'referralConfig'=> array(
              'rewardAmount'   => (int) $cfg['reward_amount'],
              'downloadUrl'    => (string) $cfg['download_url'],
              'inviteTemplate' => (string) $cfg['invite_template'],
            ),
          ));
        }
      }

      $new_ref = array(
        'id'             => 'ref_' . wp_generate_password(8, false, false),
        'referrerUserId' => $uid,
        'referrerPhone'  => $verified_phone,
        'friendPhone'    => $friend_phone,
        'status'         => $friend_user instanceof WP_User ? 'registered' : 'invited',
        'rewardAmount'   => (int) $cfg['reward_amount'],
        'firstOrderId'   => 0,
        'createdAt'      => gmdate('c'),
        'updatedAt'      => gmdate('c'),
      );
      array_unshift($all_refs, $new_ref);
      update_option(ZABILO_REFERRALS_OPTION, array_slice($all_refs, 0, 500));

      $invite_msg = str_replace('{link}', (string) $cfg['download_url'], (string) $cfg['invite_template']);
      if (strpos((string) $cfg['invite_template'], '{link}') === false) {
        $invite_msg = trim((string) $cfg['invite_template']) . "\n" . (string) $cfg['download_url'];
      }

      return rest_ensure_response(array(
        'ok'            => true,
        'referral'      => $new_ref,
        'inviteMessage' => $invite_msg,
        'referralConfig'=> array(
          'rewardAmount'   => (int) $cfg['reward_amount'],
          'downloadUrl'    => (string) $cfg['download_url'],
          'inviteTemplate' => (string) $cfg['invite_template'],
        ),
      ));
    },
  ));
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
    $reward_amount = max(0, (int) ($_POST['reward_amount'] ?? 50000));
    $signup_gift_amount = max(0, (int) ($_POST['signup_gift_amount'] ?? 0));
    $download_url = esc_url_raw(wp_unslash((string) ($_POST['download_url'] ?? '')), array('http', 'https')) ?: home_url('/');
    $invite_template = sanitize_textarea_field(wp_unslash((string) ($_POST['invite_template'] ?? '')));
    update_option(ZABILO_WALLET_SETTINGS_OPTION, array(
      'reward_amount'      => $reward_amount,
      'signup_gift_amount' => $signup_gift_amount,
      'download_url'       => $download_url,
      'invite_template'    => $invite_template ?: "سلام! برای خرید آنلاین محصولات تازه، اپلیکیشن زبیلو را نصب کن:\n{link}",
    ));
    $notice = 'تنظیمات هدیه ثبت‌نام، پاداش دعوت از دوستان و لینک دانلود ذخیره شد.';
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
  if (isset($_POST['zabilo_clear_restock_demand']) && check_admin_referer('zabilo_clear_restock_demand')) {
    delete_option(ZABILO_RESTOCK_DEMAND_OPTION);
    $saved_notice = 'گزارش کالاهای ناموجودِ پرتقاضا با موفقیت پاک‌سازی شد.';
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

    <form method="post">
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
