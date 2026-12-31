<?php
/**
 * Zabilo — Extended Customer Profile & One-Time Profile Completion Loyalty Reward
 * Reuses wp_zabilo_loyalty_birthdays for Jalali DOB and credits points strictly
 * through the central zabilo_loyalty_credit_points() ledger (never touches wallet).
 */

if (!defined('ABSPATH')) {
  exit;
}

function zabilo_profile_allowed_genders() {
  return array('male', 'female', 'unspecified');
}

function zabilo_profile_allowed_households() {
  return array('1', '2', '3_4', '5_plus');
}

function zabilo_profile_allowed_interests() {
  return array(
    'breakfast_dairy',
    'meat_protein',
    'organic_healthy',
    'diet_low_sugar',
    'baby_kids',
    'snacks_party',
    'cleaning_hygiene',
  );
}

function zabilo_profile_is_real_email($email) {
  $clean = strtolower(trim((string) $email));
  if ($clean === '' || !is_email($clean)) {
    return false;
  }
  foreach (array('@zabilo.local', '@otp.zabilo', '@mobile.zabilo', '@example.invalid') as $suffix) {
    if (substr($clean, -strlen($suffix)) === $suffix) {
      return false;
    }
  }
  return true;
}

function zabilo_profile_has_mapped_address($uid) {
  $stored = get_user_meta($uid, '_zabilo_saved_addresses', true);
  if (!is_array($stored)) {
    return false;
  }
  foreach ($stored as $addr) {
    if (!is_array($addr)) continue;
    $lat = isset($addr['lat']) ? (float) $addr['lat'] : 0.0;
    $lng = isset($addr['lng']) ? (float) $addr['lng'] : 0.0;
    if (is_finite($lat) && is_finite($lng) && $lat >= 24.0 && $lat <= 40.5 && $lng >= 43.0 && $lng <= 64.5) {
      return true;
    }
  }
  return false;
}

function zabilo_profile_compute_completion($fields) {
  $checks = array(
    'name'      => array('weight' => 20, 'done' => !empty($fields['hasName'])),
    'birthday'  => array('weight' => 25, 'done' => !empty($fields['hasBirthday'])),
    'address'   => array('weight' => 15, 'done' => !empty($fields['hasAddress'])),
    'email'     => array('weight' => 10, 'done' => !empty($fields['hasEmail'])),
    'gender'    => array('weight' => 10, 'done' => !empty($fields['hasGender'])),
    'household' => array('weight' => 10, 'done' => !empty($fields['hasHousehold'])),
    'interests' => array('weight' => 10, 'done' => !empty($fields['hasInterests'])),
  );
  $percent = 0;
  $missing = array();
  foreach ($checks as $key => $info) {
    if ($info['done']) {
      $percent += (int) $info['weight'];
    } else {
      $missing[] = $key;
    }
  }
  return array(
    'percent' => min(100, $percent),
    'missing' => $missing,
  );
}

function zabilo_get_customer_extended_profile($user_id) {
  global $wpdb;
  $uid = absint($user_id);
  $user = $uid > 0 ? get_userdata($uid) : null;
  if (!$user instanceof WP_User) {
    return new WP_Error('user_not_found', 'کاربر یافت نشد.', array('status' => 404));
  }

  $first = trim((string) get_user_meta($uid, 'first_name', true));
  $last = trim((string) get_user_meta($uid, 'last_name', true));
  $full_name = trim($first . ' ' . $last);
  if ($full_name === '') {
    $disp = trim((string) $user->display_name);
    if ($disp !== '' && !preg_match('/^\+?\d{9,14}$/', preg_replace('/\D+/', '', $disp))) {
      $full_name = $disp;
    }
  }

  $raw_email = trim((string) $user->user_email);
  $real_email = zabilo_profile_is_real_email($raw_email) ? $raw_email : '';

  $gender = sanitize_key((string) get_user_meta($uid, '_zabilo_gender', true));
  if (!in_array($gender, zabilo_profile_allowed_genders(), true)) {
    $gender = '';
  }

  $household = sanitize_text_field((string) get_user_meta($uid, '_zabilo_household_size', true));
  if (!in_array($household, zabilo_profile_allowed_households(), true)) {
    $household = '';
  }

  $raw_interests = get_user_meta($uid, '_zabilo_shopping_interests', true);
  $allowed_interests = zabilo_profile_allowed_interests();
  $interests = array();
  if (is_array($raw_interests)) {
    foreach ($raw_interests as $item) {
      $slug = sanitize_key((string) $item);
      if (in_array($slug, $allowed_interests, true) && !in_array($slug, $interests, true)) {
        $interests[] = $slug;
      }
    }
  }

  $bday_obj = null;
  $bday_locked = false;
  $bday_changes_left = 1;
  if (function_exists('zabilo_loyalty_p3_tables')) {
    if (function_exists('zabilo_ensure_loyalty_phase3_tables')) {
      zabilo_ensure_loyalty_phase3_tables();
    }
    $pt = zabilo_loyalty_p3_tables();
    $bday_row = $wpdb->get_row($wpdb->prepare(
      "SELECT birth_year, birth_month, birth_day, calendar_type, changes_count, last_changed_at FROM {$pt['birthdays']} WHERE user_id = %d LIMIT 1",
      $uid
    ), ARRAY_A);
    if (is_array($bday_row) && !empty($bday_row['birth_year'])) {
      $p3s = function_exists('zabilo_get_loyalty_p3_settings') ? zabilo_get_loyalty_p3_settings() : array();
      $max_changes = (int) ($p3s['birthday_max_changes'] ?? 1);
      $cooldown_days = (int) ($p3s['birthday_allow_change_days'] ?? 180);
      $changes_used = (int) ($bday_row['changes_count'] ?? 0);
      $cooldown_active = false;
      if (!empty($bday_row['last_changed_at'])) {
        $cooldown_active = (time() - strtotime((string) $bday_row['last_changed_at'] . ' UTC')) < ($cooldown_days * DAY_IN_SECONDS);
      }
      $bday_locked = ($changes_used >= $max_changes) || $cooldown_active;
      $bday_changes_left = max(0, $max_changes - $changes_used);
      $bday_obj = array(
        'year'         => (int) $bday_row['birth_year'],
        'month'        => (int) $bday_row['birth_month'],
        'day'          => (int) $bday_row['birth_day'],
        'calendarType' => ($bday_row['calendar_type'] === 'gregorian') ? 'gregorian' : 'jalali',
      );
    }
  }

  $has_address = zabilo_profile_has_mapped_address($uid);
  $completion = zabilo_profile_compute_completion(array(
    'hasName'      => ($full_name !== ''),
    'hasBirthday'  => ($bday_obj !== null),
    'hasAddress'   => $has_address,
    'hasEmail'     => ($real_email !== ''),
    'hasGender'    => ($gender !== ''),
    'hasHousehold' => ($household !== ''),
    'hasInterests' => !empty($interests),
  ));

  $ls = function_exists('zabilo_get_loyalty_settings') ? zabilo_get_loyalty_settings() : array();
  $reward_enabled = !empty($ls['profile_completion_enabled']) && !empty($ls['enabled']) && (int) ($ls['profile_completion_points'] ?? 0) > 0;
  $reward_points = max(0, (int) ($ls['profile_completion_points'] ?? 50));
  $reward_claimed = get_user_meta($uid, '_zabilo_profile_completion_rewarded', true) === '1';

  return array(
    'ok'                 => true,
    'name'               => $full_name,
    'email'              => $real_email,
    'gender'             => $gender,
    'householdSize'      => $household,
    'interests'          => $interests,
    'birthday'           => $bday_obj,
    'birthdayLocked'     => $bday_locked,
    'birthdayChangesLeft'=> $bday_changes_left,
    'hasMappedAddress'   => $has_address,
    'completionPercent'  => $completion['percent'],
    'missingFields'      => $completion['missing'],
    'rewardEnabled'      => $reward_enabled,
    'rewardPoints'       => $reward_points,
    'rewardClaimed'      => $reward_claimed,
  );
}

function zabilo_maybe_award_profile_completion_reward($uid, $completion_percent) {
  if ((int) $completion_percent < 100) {
    return array('awarded' => false, 'points' => 0);
  }
  if (!function_exists('zabilo_get_loyalty_settings') || !function_exists('zabilo_loyalty_credit_points')) {
    return array('awarded' => false, 'points' => 0);
  }
  $ls = zabilo_get_loyalty_settings();
  $pts = max(0, (int) ($ls['profile_completion_points'] ?? 0));
  if (empty($ls['enabled']) || empty($ls['profile_completion_enabled']) || $pts <= 0) {
    return array('awarded' => false, 'points' => 0);
  }
  if (get_user_meta($uid, '_zabilo_profile_completion_rewarded', true) === '1') {
    return array('awarded' => false, 'points' => 0);
  }

  $lock = function_exists('zabilo_loyalty_acquire_named_lock')
    ? zabilo_loyalty_acquire_named_lock('profcomp_' . $uid, 5)
    : (function_exists('zabilo_crm_acquire_lock') ? zabilo_crm_acquire_lock('profcomp_' . $uid, 5) : null);
  if ($lock === false) {
    return array('awarded' => false, 'points' => 0);
  }

  try {
    if (get_user_meta($uid, '_zabilo_profile_completion_rewarded', true) === '1') {
      return array('awarded' => false, 'points' => 0);
    }
    $res = zabilo_loyalty_credit_points(
      $uid,
      $pts,
      'پاداش تکمیل ۱۰۰٪ پروفایل کاربری',
      'reward',
      array(
        'source'          => 'profile_completion',
        'reference_type'  => 'profile_completion',
        'reference_id'    => $uid,
        'idempotency_key' => 'profile_complete_' . $uid,
      )
    );
    if (is_wp_error($res)) {
      return array('awarded' => false, 'points' => 0, 'error' => $res->get_error_message());
    }
    update_user_meta($uid, '_zabilo_profile_completion_rewarded', '1');
    update_user_meta($uid, '_zabilo_profile_completion_rewarded_at', current_time('mysql', true));
    return array(
      'awarded' => empty($res['duplicate']),
      'points'  => empty($res['duplicate']) ? $pts : 0,
    );
  } finally {
    if ($lock !== null && $lock !== false) {
      if (function_exists('zabilo_loyalty_release_lock')) {
        zabilo_loyalty_release_lock($lock);
      } elseif (function_exists('zabilo_crm_release_lock')) {
        zabilo_crm_release_lock($lock);
      }
    }
  }
}

function zabilo_save_customer_extended_profile($user_id, $raw) {
  $uid = absint($user_id);
  $user = $uid > 0 ? get_userdata($uid) : null;
  if (!$user instanceof WP_User) {
    return new WP_Error('user_not_found', 'کاربر یافت نشد.', array('status' => 404));
  }
  $input = is_array($raw) ? $raw : array();

  // Optional name update
  if (array_key_exists('name', $input)) {
    $clean_name = trim(sanitize_text_field((string) $input['name']));
    if ($clean_name !== '') {
      $parts = preg_split('/\s+/', $clean_name, 2);
      $first = (string) ($parts[0] ?? $clean_name);
      $last = (string) ($parts[1] ?? '');
      update_user_meta($uid, 'first_name', $first);
      update_user_meta($uid, 'last_name', $last);
      wp_update_user(array('ID' => $uid, 'display_name' => $clean_name));
    }
  }

  // Optional email update
  if (array_key_exists('email', $input)) {
    $clean_email = trim(sanitize_email((string) $input['email']));
    if ($clean_email !== '' && is_email($clean_email)) {
      $existing_uid = email_exists($clean_email);
      if ($existing_uid && (int) $existing_uid !== $uid) {
        return new WP_Error('email_taken', 'این ایمیل قبلاً برای حساب دیگری ثبت شده است.', array('status' => 409));
      }
      wp_update_user(array('ID' => $uid, 'user_email' => $clean_email));
    }
  }

  // Optional gender
  if (array_key_exists('gender', $input)) {
    $gender = sanitize_key((string) $input['gender']);
    if ($gender === '') {
      delete_user_meta($uid, '_zabilo_gender');
    } elseif (in_array($gender, zabilo_profile_allowed_genders(), true)) {
      update_user_meta($uid, '_zabilo_gender', $gender);
    }
  }

  // Optional household size
  if (array_key_exists('householdSize', $input)) {
    $hh = sanitize_text_field((string) $input['householdSize']);
    if ($hh === '') {
      delete_user_meta($uid, '_zabilo_household_size');
    } elseif (in_array($hh, zabilo_profile_allowed_households(), true)) {
      update_user_meta($uid, '_zabilo_household_size', $hh);
    }
  }

  // Optional shopping interests
  if (array_key_exists('interests', $input) && is_array($input['interests'])) {
    $allowed = zabilo_profile_allowed_interests();
    $clean_list = array();
    foreach ($input['interests'] as $item) {
      $slug = sanitize_key((string) $item);
      if (in_array($slug, $allowed, true) && !in_array($slug, $clean_list, true)) {
        $clean_list[] = $slug;
      }
    }
    update_user_meta($uid, '_zabilo_shopping_interests', $clean_list);
  }

  // Optional Jalali birthday (synced with Loyalty birthdays table)
  $birthday_warning = '';
  if (!empty($input['birthday']) && is_array($input['birthday']) && function_exists('zabilo_loyalty_save_user_birthday')) {
    $by = absint($input['birthday']['year'] ?? 0);
    $bm = absint($input['birthday']['month'] ?? 0);
    $bd = absint($input['birthday']['day'] ?? 0);
    $bcal = (($input['birthday']['calendarType'] ?? 'jalali') === 'gregorian') ? 'gregorian' : 'jalali';
    if ($by > 0 && $bm > 0 && $bd > 0) {
      $b_res = zabilo_loyalty_save_user_birthday($uid, $by, $bm, $bd, $bcal);
      if (is_wp_error($b_res)) {
        $birthday_warning = $b_res->get_error_message();
        // Return hard error only for invalid date format; for cooldown/locked keep other fields saved
        if ($b_res->get_error_code() === 'invalid_dob') {
          return $b_res;
        }
      }
    }
  }

  $profile = zabilo_get_customer_extended_profile($uid);
  if (is_wp_error($profile)) {
    return $profile;
  }

  $reward = zabilo_maybe_award_profile_completion_reward($uid, (int) $profile['completionPercent']);
  if (!empty($reward['awarded'])) {
    $profile['rewardClaimed'] = true;
  }
  $profile['rewardAwarded'] = !empty($reward['awarded']);
  $profile['awardedPoints'] = (int) ($reward['points'] ?? 0);
  if ($birthday_warning !== '') {
    $profile['birthdayWarning'] = $birthday_warning;
  }

  return $profile;
}

add_action('rest_api_init', function () {
  register_rest_route('zabilo/v1', '/customer/profile-extended', array(
    'methods'             => 'GET',
    'permission_callback' => function ($req) {
      $auth = zabilo_crm_require_customer_auth($req);
      return is_wp_error($auth) ? $auth : true;
    },
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_crm_require_customer_auth($req);
      if (is_wp_error($uid)) return $uid;
      $profile = zabilo_get_customer_extended_profile($uid);
      if (is_wp_error($profile)) return $profile;
      // Also check reward eligibility on GET in case user just completed their last field (e.g. map address)
      $reward = zabilo_maybe_award_profile_completion_reward($uid, (int) $profile['completionPercent']);
      if (!empty($reward['awarded'])) {
        $profile['rewardClaimed'] = true;
        $profile['rewardAwarded'] = true;
        $profile['awardedPoints'] = (int) $reward['points'];
      }
      return rest_ensure_response($profile);
    },
  ));

  register_rest_route('zabilo/v1', '/customer/profile-extended', array(
    'methods'             => 'POST',
    'permission_callback' => function ($req) {
      $auth = zabilo_crm_require_customer_auth($req);
      return is_wp_error($auth) ? $auth : true;
    },
    'callback'            => function (WP_REST_Request $req) {
      $uid = zabilo_crm_require_customer_auth($req);
      if (is_wp_error($uid)) return $uid;
      $params = $req->get_json_params();
      if (!is_array($params)) $params = $req->get_params();
      $res = zabilo_save_customer_extended_profile($uid, $params);
      if (is_wp_error($res)) return $res;
      return rest_ensure_response($res);
    },
  ));
});
