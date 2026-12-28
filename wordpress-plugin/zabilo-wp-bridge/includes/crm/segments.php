<?php
/**
 * Zabilo Phase 3 — Smart Customer Segmentation Engine
 * Seeds 10 initial marketing segments and supports custom admin segments with AND / OR rule logic.
 * Materializes membership into zabilo_crm_segment_members while preserving full history.
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_crm_seed_default_segments() {
  global $wpdb;
  $tables = zabilo_crm_tables();
  $count = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$tables['segments']}");
  if ($count > 0) {
    return;
  }
  $now = current_time('mysql', true);
  $defaults = array(
    array(
      'slug' => 'new_customers', 'name' => 'مشتریان جدید',
      'description' => 'کاربران تازه‌وارد با حداکثر ۱ خرید موفق',
      'rules_logic' => 'AND',
      'rules' => array(array('field' => 'successful_orders', 'op' => 'lte', 'value' => 1), array('field' => 'days_since_last_order', 'op' => 'lte', 'value' => 30)),
    ),
    array(
      'slug' => 'active_customers', 'name' => 'مشتریان فعال',
      'description' => 'خرید در ۳۰ روز گذشته',
      'rules_logic' => 'AND',
      'rules' => array(array('field' => 'successful_orders', 'op' => 'gte', 'value' => 1), array('field' => 'days_since_last_order', 'op' => 'lte', 'value' => 30)),
    ),
    array(
      'slug' => 'loyal_customers', 'name' => 'مشتریان وفادار',
      'description' => 'حداقل ۵ سفارش موفق و خرید اخیر',
      'rules_logic' => 'AND',
      'rules' => array(array('field' => 'successful_orders', 'op' => 'gte', 'value' => 5), array('field' => 'days_since_last_order', 'op' => 'lte', 'value' => 45)),
    ),
    array(
      'slug' => 'vip_customers', 'name' => 'مشتریان VIP',
      'description' => 'مجموع خرید بالا یا سطح طلایی/پلاتینیوم',
      'rules_logic' => 'OR',
      'rules' => array(array('field' => 'total_spent', 'op' => 'gte', 'value' => 10000000), array('field' => 'tier_slug', 'op' => 'in', 'value' => array('gold', 'platinum'))),
    ),
    array(
      'slug' => 'inactive_customers', 'name' => 'مشتریان غیرفعال',
      'description' => 'عدم خرید بیش از ۶۰ روز',
      'rules_logic' => 'AND',
      'rules' => array(array('field' => 'successful_orders', 'op' => 'gte', 'value' => 1), array('field' => 'days_since_last_order', 'op' => 'gte', 'value' => 60)),
    ),
    array(
      'slug' => 'churn_risk', 'name' => 'مشتریان در معرض ریزش',
      'description' => 'مشتریان با ریسک ریزش بالا یا بحرانی',
      'rules_logic' => 'AND',
      'rules' => array(array('field' => 'churn_risk_level', 'op' => 'in', 'value' => array('high', 'critical'))),
    ),
    array(
      'slug' => 'returning_customers', 'name' => 'مشتریان بازگشته',
      'description' => 'مشتریانی که اخیراً پس از وقفه دوباره خرید کرده‌اند',
      'rules_logic' => 'AND',
      'rules' => array(array('field' => 'successful_orders', 'op' => 'gte', 'value' => 2), array('field' => 'orders_30d', 'op' => 'gte', 'value' => 1), array('field' => 'avg_order_interval_days', 'op' => 'gte', 'value' => 30)),
    ),
    array(
      'slug' => 'frequent_buyers', 'name' => 'مشتریان پرتکرار',
      'description' => 'حداقل ۳ خرید در ۹۰ روز اخیر',
      'rules_logic' => 'AND',
      'rules' => array(array('field' => 'orders_90d', 'op' => 'gte', 'value' => 3)),
    ),
    array(
      'slug' => 'high_aov', 'name' => 'مشتریان با میانگین خرید بالا',
      'description' => 'میانگین ارزش سفارش حداقل ۱ میلیون تومان',
      'rules_logic' => 'AND',
      'rules' => array(array('field' => 'avg_order_value', 'op' => 'gte', 'value' => 1000000)),
    ),
    array(
      'slug' => 'discount_sensitive', 'name' => 'مشتریان حساس به تخفیف',
      'description' => 'حداقل ۲ بار استفاده از کد تخفیف',
      'rules_logic' => 'AND',
      'rules' => array(array('field' => 'discount_usage_count', 'op' => 'gte', 'value' => 2)),
    ),
  );

  foreach ($defaults as $seg) {
    $wpdb->insert($tables['segments'], array(
      'slug'         => $seg['slug'],
      'name'         => $seg['name'],
      'description'  => $seg['description'],
      'segment_type' => 'system',
      'rules_logic'  => $seg['rules_logic'],
      'rules_json'   => wp_json_encode($seg['rules'], JSON_UNESCAPED_UNICODE),
      'member_count' => 0,
      'is_active'    => 1,
      'is_test'      => 0,
      'created_at'   => $now,
      'updated_at'   => $now,
    ));
  }
}

function zabilo_crm_get_segments($only_active = false) {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $sql = $only_active
    ? "SELECT * FROM {$tables['segments']} WHERE is_active = 1 ORDER BY segment_type DESC, id ASC"
    : "SELECT * FROM {$tables['segments']} ORDER BY segment_type DESC, id ASC";
  $rows = $wpdb->get_results($sql, ARRAY_A);
  $out = array();
  foreach ((array) $rows as $r) {
    if (!is_array($r)) continue;
    $rules = json_decode((string) ($r['rules_json'] ?? '[]'), true);
    $r['rules'] = is_array($rules) ? $rules : array();
    $out[] = $r;
  }
  return $out;
}

function zabilo_crm_save_segment($raw) {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $id = absint($raw['id'] ?? 0);
  $name = sanitize_text_field((string) ($raw['name'] ?? ''));
  if ($name === '') {
    return new WP_Error('invalid_segment', 'نام گروه مشتریان الزامی است.');
  }
  $slug = sanitize_key((string) ($raw['slug'] ?? ''));
  if ($slug === '') {
    $slug = 'seg_' . substr(md5($name . '_' . microtime(true)), 0, 10);
  }
  $logic = strtoupper((string) ($raw['rules_logic'] ?? 'AND')) === 'OR' ? 'OR' : 'AND';

  $rules = array();
  if (!empty($raw['rules']) && is_array($raw['rules'])) {
    $rules = $raw['rules'];
  } elseif (!empty($raw['rules_json'])) {
    $decoded = json_decode(wp_unslash((string) $raw['rules_json']), true);
    if (is_array($decoded)) {
      $rules = $decoded;
    }
  }

  $clean_rules = array();
  $allowed_fields = array(
    'successful_orders', 'total_orders', 'total_spent', 'avg_order_value',
    'days_since_last_order', 'orders_30d', 'orders_90d', 'orders_180d',
    'avg_order_interval_days', 'tier_slug', 'points_balance',
    'favorite_category_id', 'discount_usage_count', 'activity_status',
    'rfm_segment', 'churn_risk_level',
  );
  $allowed_ops = array('eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'contains');
  foreach ($rules as $rule) {
    if (!is_array($rule)) continue;
    $field = sanitize_key((string) ($rule['field'] ?? ''));
    $op = sanitize_key((string) ($rule['op'] ?? 'gte'));
    if (!in_array($field, $allowed_fields, true) || !in_array($op, $allowed_ops, true)) {
      continue;
    }
    $clean_rules[] = array('field' => $field, 'op' => $op, 'value' => $rule['value'] ?? '');
  }

  $now = current_time('mysql', true);
  $data = array(
    'slug'        => mb_substr($slug, 0, 64),
    'name'        => mb_substr($name, 0, 120),
    'description' => mb_substr(sanitize_text_field((string) ($raw['description'] ?? '')), 0, 250),
    'rules_logic' => $logic,
    'rules_json'  => wp_json_encode($clean_rules, JSON_UNESCAPED_UNICODE),
    'is_active'   => !empty($raw['is_active']) ? 1 : 0,
    'updated_at'  => $now,
  );

  if ($id > 0) {
    $ok = $wpdb->update($tables['segments'], $data, array('id' => $id));
    if ($ok === false) {
      return new WP_Error('segment_update_failed', 'خطا در به‌روزرسانی گروه مشتریان.');
    }
    return $id;
  }
  $data['segment_type'] = 'custom';
  $data['member_count'] = 0;
  $data['is_test'] = !empty($raw['is_test']) ? 1 : 0;
  $data['created_at'] = $now;
  $ok = $wpdb->insert($tables['segments'], $data);
  if ($ok === false) {
    return new WP_Error('segment_insert_failed', 'خطا در ایجاد گروه (ممکن است slug تکراری باشد).');
  }
  return (int) $wpdb->insert_id;
}

function zabilo_crm_delete_segment($segment_id) {
  global $wpdb;
  $sid = absint($segment_id);
  if ($sid <= 0) return new WP_Error('invalid_segment', 'شناسه گروه نامعتبر است.');
  $tables = zabilo_crm_tables();
  $seg = $wpdb->get_row($wpdb->prepare("SELECT segment_type FROM {$tables['segments']} WHERE id = %d", $sid), ARRAY_A);
  if (!$seg) return new WP_Error('not_found', 'گروه یافت نشد.');
  if (($seg['segment_type'] ?? '') === 'system') {
    return new WP_Error('cannot_delete_system', 'گروه‌های سیستمی پیش‌فرض قابل حذف نیستند (می‌توانید غیرفعال کنید).');
  }
  $wpdb->delete($tables['segment_members'], array('segment_id' => $sid), array('%d'));
  $wpdb->delete($tables['segments'], array('id' => $sid), array('%d'));
  return true;
}

function zabilo_crm_match_rule($profile, $rule) {
  $field = (string) ($rule['field'] ?? '');
  $op = (string) ($rule['op'] ?? 'gte');
  $target = $rule['value'] ?? '';

  if ($field === 'favorite_category_id') {
    $cats = json_decode((string) ($profile['favorite_category_ids_json'] ?? '[]'), true);
    $cats = is_array($cats) ? array_map('absint', $cats) : array();
    return in_array(absint($target), $cats, true);
  }

  $actual = $profile[$field] ?? null;
  if ($op === 'in') {
    $list = is_array($target) ? $target : preg_split('/[\s,،;|]+/', (string) $target);
    $list = array_map('strval', array_filter((array) $list, function ($x) { return $x !== ''; }));
    return in_array((string) $actual, $list, true);
  }
  if ($op === 'contains') {
    return $target !== '' && strpos((string) $actual, (string) $target) !== false;
  }
  if ($op === 'eq') return (string) $actual === (string) $target;
  if ($op === 'neq') return (string) $actual !== (string) $target;

  $num_a = (float) $actual;
  $num_t = (float) $target;
  if ($op === 'gt') return $num_a > $num_t;
  if ($op === 'gte') return $num_a >= $num_t;
  if ($op === 'lt') return $num_a < $num_t;
  if ($op === 'lte') return $num_a <= $num_t;
  return false;
}

function zabilo_crm_profile_matches_segment($profile, $segment) {
  $rules = is_array($segment['rules'] ?? null)
    ? $segment['rules']
    : json_decode((string) ($segment['rules_json'] ?? '[]'), true);
  if (!is_array($rules) || empty($rules)) {
    return false;
  }
  $logic = strtoupper((string) ($segment['rules_logic'] ?? 'AND')) === 'OR' ? 'OR' : 'AND';
  if ($logic === 'OR') {
    foreach ($rules as $rule) {
      if (zabilo_crm_match_rule($profile, $rule)) return true;
    }
    return false;
  }
  foreach ($rules as $rule) {
    if (!zabilo_crm_match_rule($profile, $rule)) return false;
  }
  return true;
}

/**
 * Recompute materialized segment memberships while preserving full join/leave history.
 */
function zabilo_crm_refresh_all_segments() {
  global $wpdb;
  zabilo_ensure_crm_tables();
  $tables = zabilo_crm_tables();
  $segments = zabilo_crm_get_segments(true);
  if (empty($segments)) {
    return 0;
  }

  $profiles = $wpdb->get_results("SELECT * FROM {$tables['profiles']} LIMIT 5000", ARRAY_A);
  $now = current_time('mysql', true);
  $updated_segments = 0;

  foreach ($segments as $seg) {
    $sid = (int) $seg['id'];
    $curr_rows = $wpdb->get_results($wpdb->prepare(
      "SELECT id, user_id FROM {$tables['segment_members']} WHERE segment_id = %d AND is_current = 1",
      $sid
    ), ARRAY_A);
    $curr_map = array();
    foreach ((array) $curr_rows as $cr) {
      $curr_map[(int) $cr['user_id']] = (int) $cr['id'];
    }

    $matched_uids = array();
    foreach ((array) $profiles as $prof) {
      $uid = (int) ($prof['user_id'] ?? 0);
      if ($uid <= 0) continue;
      if (zabilo_crm_profile_matches_segment($prof, $seg)) {
        $matched_uids[$uid] = !empty($prof['is_test']) ? 1 : 0;
      }
    }

    // Mark users who left (preserve history!)
    foreach ($curr_map as $uid => $row_id) {
      if (!isset($matched_uids[$uid])) {
        $wpdb->update(
          $tables['segment_members'],
          array('is_current' => 0, 'left_at' => $now),
          array('id' => $row_id),
          array('%d', '%s'),
          array('%d')
        );
      }
    }

    // Add newly joined users
    foreach ($matched_uids as $uid => $is_test_flag) {
      if (!isset($curr_map[$uid])) {
        $wpdb->insert($tables['segment_members'], array(
          'segment_id' => $sid,
          'user_id'    => $uid,
          'is_current' => 1,
          'joined_at'  => $now,
          'left_at'    => null,
          'is_test'    => $is_test_flag,
        ));
      }
    }

    $wpdb->update(
      $tables['segments'],
      array('member_count' => count($matched_uids), 'updated_at' => $now),
      array('id' => $sid),
      array('%d', '%s'),
      array('%d')
    );
    $updated_segments++;
  }
  return $updated_segments;
}

function zabilo_crm_get_user_segment_slugs($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  if ($uid <= 0) return array();
  $tables = zabilo_crm_tables();
  $slugs = $wpdb->get_col($wpdb->prepare(
    "SELECT s.slug FROM {$tables['segment_members']} m
     INNER JOIN {$tables['segments']} s ON s.id = m.segment_id
     WHERE m.user_id = %d AND m.is_current = 1",
    $uid
  ));
  return is_array($slugs) ? array_values(array_unique(array_map('sanitize_key', $slugs))) : array();
}

function zabilo_crm_get_segment_member_ids($segment_slug, $limit = 500) {
  global $wpdb;
  $tables = zabilo_crm_tables();
  $slug = sanitize_key((string) $segment_slug);
  $safe_limit = max(1, min(2000, (int) $limit));
  $ids = $wpdb->get_col($wpdb->prepare(
    "SELECT m.user_id FROM {$tables['segment_members']} m
     INNER JOIN {$tables['segments']} s ON s.id = m.segment_id
     WHERE s.slug = %s AND m.is_current = 1
     LIMIT %d",
    $slug,
    $safe_limit
  ));
  return is_array($ids) ? array_values(array_map('absint', $ids)) : array();
}

function zabilo_crm_search_segment_members($segment_id, $query = '', $limit = 60) {
  global $wpdb;
  $tables = zabilo_crm_tables();
  $sid = absint($segment_id);
  $safe_limit = max(1, min(200, (int) $limit));
  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT p.*, m.joined_at FROM {$tables['segment_members']} m
     INNER JOIN {$tables['profiles']} p ON p.user_id = m.user_id
     WHERE m.segment_id = %d AND m.is_current = 1
     ORDER BY m.joined_at DESC LIMIT %d",
    $sid,
    $safe_limit
  ), ARRAY_A);

  $clean_q = mb_strtolower(trim((string) $query));
  $out = array();
  foreach ((array) $rows as $r) {
    $uid = (int) ($r['user_id'] ?? 0);
    $u = get_userdata($uid);
    $name = ($u instanceof WP_User) ? (string) ($u->display_name ?: $u->user_login) : ('کاربر #' . $uid);
    $phone = (string) get_user_meta($uid, 'billing_phone', true);
    if ($clean_q !== '') {
      if (mb_stripos($name, $clean_q) === false && mb_stripos($phone, $clean_q) === false && strpos((string) $uid, $clean_q) === false) {
        continue;
      }
    }
    $r['displayName'] = $name;
    $r['phone'] = $phone;
    $out[] = $r;
  }
  return $out;
}
