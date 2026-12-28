<?php
/**
 * Zabilo Phase 3 — Explainable Smart Product Recommendations Engine
 * Uses real WooCommerce catalog & CRM profile data (NO fake external AI).
 * Strictly excludes out-of-stock, unpublished, or disabled products.
 * Respects per-placement admin toggles (home, product, cart, loyalty, notifications).
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_crm_is_placement_enabled($placement, $settings = null) {
  $s = is_array($settings) ? $settings : zabilo_get_crm_settings();
  if (empty($s['enabled']) || empty($s['recommendations_enabled'])) {
    return false;
  }
  $map = array(
    'home'          => 'rec_home',
    'product'       => 'rec_product',
    'cart'          => 'rec_cart',
    'loyalty'       => 'rec_loyalty',
    'notifications' => 'rec_notifications',
  );
  $key = $map[$placement] ?? 'rec_home';
  return !empty($s[$key]);
}

function zabilo_crm_format_recommended_product($product, $reason_label = '') {
  if (!($product instanceof WC_Product)) {
    return null;
  }
  if ($product->get_status() !== 'publish' || !$product->is_in_stock()) {
    return null;
  }
  $img_id = $product->get_image_id();
  $img_url = $img_id ? (wp_get_attachment_image_url($img_id, 'woocommerce_thumbnail') ?: '') : '';
  $price = (int) round((float) ($product->get_sale_price() !== '' ? $product->get_sale_price() : $product->get_price()));
  $reg_price = (int) round((float) $product->get_regular_price());
  return array(
    'id'           => (int) $product->get_id(),
    'name'         => (string) $product->get_name(),
    'price'        => max(0, $price),
    'regularPrice' => max(0, $reg_price),
    'image'        => $img_url,
    'inStock'      => true,
    'categoryIds'  => array_values(array_map('absint', (array) $product->get_category_ids())),
    'reason'       => $reason_label,
  );
}

/**
 * Return explainable, in-stock-only product recommendations for a user & placement.
 */
function zabilo_crm_get_recommendations($user_id, $placement = 'home', $context_product_id = 0, $limit = 8) {
  $settings = zabilo_get_crm_settings();
  $clean_place = sanitize_key((string) $placement) ?: 'home';
  if (!zabilo_crm_is_placement_enabled($clean_place, $settings)) {
    return array('ok' => true, 'enabled' => false, 'placement' => $clean_place, 'items' => array());
  }
  if (!function_exists('wc_get_products')) {
    return array('ok' => true, 'enabled' => false, 'placement' => $clean_place, 'items' => array());
  }

  $uid = absint($user_id);
  $ctx_pid = absint($context_product_id);
  $safe_limit = max(1, min(16, (int) $limit));
  $profile = $uid > 0 ? zabilo_crm_get_profile($uid) : null;

  $fav_cats = $profile ? json_decode((string) ($profile['favorite_category_ids_json'] ?? '[]'), true) : array();
  $freq_prods = $profile ? json_decode((string) ($profile['frequent_product_ids_json'] ?? '[]'), true) : array();
  $fav_cats = is_array($fav_cats) ? array_map('absint', $fav_cats) : array();
  $freq_prods = is_array($freq_prods) ? array_map('absint', $freq_prods) : array();

  $results = array();
  $seen_ids = $ctx_pid > 0 ? array($ctx_pid => true) : array();

  $push_item = function ($prod, $reason) use (&$results, &$seen_ids, $safe_limit) {
    if (count($results) >= $safe_limit) return;
    if (!($prod instanceof WC_Product)) return;
    $pid = (int) $prod->get_id();
    if ($pid <= 0 || isset($seen_ids[$pid])) return;
    $formatted = zabilo_crm_format_recommended_product($prod, $reason);
    if (!$formatted) return;
    $seen_ids[$pid] = true;
    $results[] = $formatted;
  };

  // 1. Product detail placement: similar products from the same category
  if ($clean_place === 'product' && $ctx_pid > 0) {
    $ctx_prod = wc_get_product($ctx_pid);
    if ($ctx_prod instanceof WC_Product) {
      $c_cats = (array) $ctx_prod->get_category_ids();
      if (!empty($c_cats)) {
        $similar = wc_get_products(array(
          'status'       => 'publish',
          'stock_status' => 'instock',
          'limit'        => $safe_limit,
          'category'     => array_map(function ($cid) {
            $t = get_term($cid, 'product_cat');
            return ($t && !is_wp_error($t)) ? $t->slug : '';
          }, array_slice($c_cats, 0, 2)),
          'orderby'      => 'popularity',
        ));
        foreach ((array) $similar as $p) {
          $push_item($p, 'مشابه با این محصول');
        }
      }
    }
  }

  // 2. Cart & Home: repeat frequently purchased products that are currently in stock
  if (in_array($clean_place, array('home', 'cart', 'loyalty', 'notifications'), true) && !empty($freq_prods)) {
    foreach (array_slice($freq_prods, 0, 4) as $pid) {
      $p = wc_get_product($pid);
      $push_item($p, 'از خریدهای پرتکرار شما');
    }
  }

  // 3. Favorite categories — top-selling in-stock products
  if (count($results) < $safe_limit && !empty($fav_cats)) {
    $cat_slugs = array();
    foreach (array_slice($fav_cats, 0, 3) as $cid) {
      $t = get_term($cid, 'product_cat');
      if ($t && !is_wp_error($t)) $cat_slugs[] = $t->slug;
    }
    if (!empty($cat_slugs)) {
      $fav_items = wc_get_products(array(
        'status'       => 'publish',
        'stock_status' => 'instock',
        'category'     => $cat_slugs,
        'limit'        => $safe_limit,
        'orderby'      => 'popularity',
      ));
      foreach ((array) $fav_items as $p) {
        $push_item($p, 'بر اساس دسته‌های موردعلاقه شما');
      }
    }
  }

  // 4. Fallback: best-selling in-stock catalog products
  if (count($results) < $safe_limit) {
    $popular = wc_get_products(array(
      'status'       => 'publish',
      'stock_status' => 'instock',
      'limit'        => $safe_limit + 4,
      'orderby'      => 'popularity',
    ));
    foreach ((array) $popular as $p) {
      $push_item($p, 'پرفروش‌ترین‌های زبیلو');
    }
  }

  return array(
    'ok'        => true,
    'enabled'   => true,
    'placement' => $clean_place,
    'items'     => $results,
  );
}
