<?php
if (!defined('ABSPATH')) {
  exit;
}

if (!defined('ZABILO_OTA_OPTION')) {
  define('ZABILO_OTA_OPTION', 'zabilo_ota_release_v1');
}

if (!defined('ZABILO_OTA_MAX_ZIP_BYTES')) {
  define('ZABILO_OTA_MAX_ZIP_BYTES', 30 * 1024 * 1024); // 30 MB
}

function zabilo_ota_sanitize_semver($raw) {
  $val = trim((string) $raw);
  if (preg_match('/^v?(\d{1,4}\.\d{1,4}\.\d{1,4})$/', $val, $m)) {
    return $m[1];
  }
  return '';
}

function zabilo_ota_sanitize_sha256($raw) {
  $val = strtolower(trim((string) $raw));
  return preg_match('/^[a-f0-9]{64}$/', $val) ? $val : '';
}

function zabilo_ota_sanitize_https_url($raw) {
  $url = esc_url_raw(trim((string) $raw), array('https'));
  if ($url === '') {
    return '';
  }
  $parts = wp_parse_url($url);
  if (!is_array($parts) || strtolower((string) ($parts['scheme'] ?? '')) !== 'https' || empty($parts['host'])) {
    return '';
  }
  $host = strtolower((string) $parts['host']);
  if ($host === 'localhost' || $host === '127.0.0.1' || $host === '::1' || $host === '169.254.169.254') {
    return '';
  }
  if (filter_var($host, FILTER_VALIDATE_IP)) {
    if (!filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
      return '';
    }
  }
  return $url;
}

function zabilo_get_ota_settings() {
  $defaults = array(
    'enabled'            => false,
    'version'            => '',
    'url'                => '',
    'sha256'             => '',
    'size_bytes'         => 0,
    'min_native_version' => '2.9.0',
    'notes'              => '',
    'stored_filename'    => '',
    'updated_at'         => '',
    'history'            => array(),
  );
  $raw = get_option(ZABILO_OTA_OPTION, array());
  if (!is_array($raw)) {
    $raw = array();
  }
  $merged = array_merge($defaults, $raw);
  $merged['enabled']            = !empty($merged['enabled']);
  $merged['version']            = zabilo_ota_sanitize_semver($merged['version']);
  $merged['url']                = zabilo_ota_sanitize_https_url($merged['url']);
  $merged['sha256']             = zabilo_ota_sanitize_sha256($merged['sha256']);
  $merged['size_bytes']         = max(0, (int) $merged['size_bytes']);
  $min_nat                      = zabilo_ota_sanitize_semver($merged['min_native_version']);
  $merged['min_native_version'] = $min_nat !== '' ? $min_nat : '1.0.0';
  $merged['notes']              = sanitize_textarea_field((string) $merged['notes']);
  $merged['stored_filename']    = sanitize_file_name((string) $merged['stored_filename']);
  $merged['updated_at']         = sanitize_text_field((string) $merged['updated_at']);
  $merged['history']            = is_array($merged['history']) ? array_slice($merged['history'], 0, 5) : array();
  return $merged;
}

function zabilo_build_ota_manifest_payload() {
  $ota = zabilo_get_ota_settings();
  $ready = $ota['enabled'] && $ota['version'] !== '' && $ota['url'] !== '' && $ota['sha256'] !== '';
  return array(
    'ok'               => true,
    'enabled'          => $ready,
    'version'          => $ready ? $ota['version'] : '',
    'url'              => $ready ? $ota['url'] : '',
    'sha256'           => $ready ? $ota['sha256'] : '',
    'sizeBytes'        => $ready ? (int) $ota['size_bytes'] : 0,
    'minNativeVersion' => (string) $ota['min_native_version'],
    'notes'            => $ready ? (string) $ota['notes'] : '',
    'updatedAt'        => (string) $ota['updated_at'],
  );
}

function zabilo_ota_ensure_storage_dir() {
  if (!function_exists('wp_upload_dir')) {
    return new WP_Error('no_uploads', 'مسیر آپلود وردپرس در دسترس نیست.');
  }
  $uploads = wp_upload_dir();
  if (!empty($uploads['error']) || empty($uploads['basedir']) || empty($uploads['baseurl'])) {
    return new WP_Error('uploads_error', 'خطا در دسترسی به پوشه آپلود وردپرس.');
  }
  $dir = rtrim((string) $uploads['basedir'], '/\\') . '/zabilo-ota';
  if (!file_exists($dir)) {
    if (!wp_mkdir_p($dir)) {
      return new WP_Error('mkdir_failed', 'ساخت پوشه ذخیره آپدیت زنده (zabilo-ota) انجام نشد.');
    }
  }
  $htaccess = $dir . '/.htaccess';
  if (!file_exists($htaccess)) {
    @file_put_contents(
      $htaccess,
      "Options -Indexes -ExecCGI\n<FilesMatch \"\\.(php|phtml|phar|cgi|pl|py|sh|exe)$\">\n  Require all denied\n</FilesMatch>\n"
    );
  }
  $index_file = $dir . '/index.html';
  if (!file_exists($index_file)) {
    @file_put_contents($index_file, '');
  }
  $base_url = set_url_scheme(rtrim((string) $uploads['baseurl'], '/') . '/zabilo-ota', 'https');
  return array(
    'dir' => $dir,
    'url' => $base_url,
  );
}

function zabilo_ota_validate_zip_file($zip_path) {
  if (!is_string($zip_path) || $zip_path === '' || !file_exists($zip_path)) {
    return new WP_Error('missing_file', 'فایل ZIP یافت نشد.');
  }
  $size = (int) @filesize($zip_path);
  if ($size <= 0 || $size > ZABILO_OTA_MAX_ZIP_BYTES) {
    return new WP_Error('bad_size', 'حجم فایل ZIP باید بیشتر از صفر و کمتر از ۳۰ مگابایت باشد.');
  }
  $fh = @fopen($zip_path, 'rb');
  if (!$fh) {
    return new WP_Error('unreadable', 'امکان خواندن فایل ZIP وجود ندارد.');
  }
  $magic = (string) @fread($fh, 4);
  @fclose($fh);
  if ($magic !== "PK\x03\x04") {
    return new WP_Error('bad_magic', 'فایل انتخاب‌شده یک آرشیو ZIP معتبر نیست.');
  }

  if (!class_exists('ZipArchive')) {
    return new WP_Error('no_ziparchive', 'افزونه PHP ZipArchive روی سرور فعال نیست.');
  }

  $zip = new ZipArchive();
  if ($zip->open($zip_path) !== true) {
    return new WP_Error('zip_open_failed', 'باز کردن فایل ZIP انجام نشد.');
  }

  $num = (int) $zip->numFiles;
  if ($num <= 0 || $num > 2500) {
    $zip->close();
    return new WP_Error('zip_entry_count', 'تعداد فایل‌های داخل ZIP نامعتبر است (حداکثر ۲۵۰۰ فایل).');
  }

  $has_root_index = false;
  $top_dirs = array();
  $has_nested_index = false;
  $total_uncompressed = 0;
  $max_uncompressed = 80 * 1024 * 1024; // 80 MB

  for ($i = 0; $i < $num; $i++) {
    $stat = $zip->statIndex($i);
    if (!is_array($stat)) {
      continue;
    }
    $raw_name = (string) ($stat['name'] ?? '');
    if ($raw_name === '' || strpos($raw_name, "\0") !== false) {
      $zip->close();
      return new WP_Error('zip_bad_name', 'نام یکی از فایل‌های داخل ZIP نامعتبر است.');
    }
    $norm = str_replace('\\', '/', $raw_name);
    if (substr($norm, 0, 1) === '/' || preg_match('#(^|/)\.\.(/|$)#', $norm) || preg_match('#^[a-zA-Z]:#', $norm)) {
      $zip->close();
      return new WP_Error('zip_traversal', 'مسیر غیرامن داخل فایل ZIP شناسایی شد.');
    }
    if (substr($norm, -1) === '/') {
      continue;
    }
    $lower = strtolower($norm);
    if (preg_match('/\.(php\d*|phtml|phar|htaccess|htpasswd|sh|exe|dll|so|apk|dex)$/i', $lower)) {
      $zip->close();
      return new WP_Error('zip_forbidden_ext', 'فایل غیرمجاز داخل ZIP پیدا شد: ' . sanitize_text_field($norm));
    }
    $entry_size = max(0, (int) ($stat['size'] ?? 0));
    $total_uncompressed += $entry_size;
    if ($total_uncompressed > $max_uncompressed) {
      $zip->close();
      return new WP_Error('zip_too_large', 'حجم بازشده فایل ZIP بیش از ۸۰ مگابایت است.');
    }

    if ($lower === 'index.html') {
      $has_root_index = true;
    } else {
      $parts = explode('/', $norm);
      if (count($parts) >= 2) {
        $top_dirs[$parts[0]] = true;
        if (count($parts) === 2 && strtolower($parts[1]) === 'index.html') {
          $has_nested_index = true;
        }
      }
    }
  }
  $zip->close();

  if (!$has_root_index && !($has_nested_index && count($top_dirs) === 1)) {
    $sample = array();
    $zip2 = new ZipArchive();
    if ($zip2->open($zip_path) === true) {
      for ($j = 0; $j < min(5, (int) $zip2->numFiles); $j++) {
        $st = $zip2->statIndex($j);
        if (is_array($st) && !empty($st['name'])) {
          $sample[] = sanitize_text_field((string) $st['name']);
        }
      }
      $zip2->close();
    }
    $hint = !empty($sample) ? ' (محتویات پیدا شده: ' . implode('، ', $sample) . ')' : '';
    return new WP_Error('missing_index', 'فایل index.html در ریشه بسته وب یافت نشد.' . $hint);
  }
  return array(
    'size_bytes' => $size,
    'sha256'     => strtolower((string) hash_file('sha256', $zip_path)),
    'entries'    => $num,
  );
}

/**
 * GitHub Actions upload-artifact wraps files in an outer .zip archive.
 * If the admin uploads that outer artifact zip directly, safely extract the single
 * inner zabilo-ota-bundle-*.zip to a temporary file so normal validation runs on it.
 */
function zabilo_ota_unwrap_github_artifact_zip($outer_zip_path) {
  if (!class_exists('ZipArchive')) {
    return '';
  }
  $zip = new ZipArchive();
  if ($zip->open($outer_zip_path) !== true) {
    return '';
  }
  $num = (int) $zip->numFiles;
  if ($num <= 0 || $num > 20) {
    $zip->close();
    return '';
  }
  $inner_zip_index = -1;
  $inner_zip_count = 0;
  $has_index_html = false;
  for ($i = 0; $i < $num; $i++) {
    $stat = $zip->statIndex($i);
    if (!is_array($stat)) {
      continue;
    }
    $name = str_replace('\\', '/', (string) ($stat['name'] ?? ''));
    if ($name === '' || strpos($name, "\0") !== false || substr($name, 0, 1) === '/' || preg_match('#(^|/)\.\.(/|$)#', $name)) {
      $zip->close();
      return '';
    }
    $base = basename($name);
    if (strtolower($base) === 'index.html' && strpos($name, '/') === false) {
      $has_index_html = true;
      break;
    }
    if (preg_match('/\.zip$/i', $base) && substr($name, -1) !== '/') {
      $inner_zip_count++;
      $inner_zip_index = $i;
    }
  }
  if ($has_index_html || $inner_zip_count !== 1 || $inner_zip_index < 0) {
    $zip->close();
    return '';
  }
  $inner_stat = $zip->statIndex($inner_zip_index);
  $inner_name = (string) ($inner_stat['name'] ?? '');
  $inner_size = max(0, (int) ($inner_stat['size'] ?? 0));
  if ($inner_size <= 0 || $inner_size > ZABILO_OTA_MAX_ZIP_BYTES) {
    $zip->close();
    return '';
  }
  $stream = $zip->getStream($inner_name);
  if (!$stream) {
    $zip->close();
    return '';
  }
  $tmp_out = function_exists('wp_tempnam') ? wp_tempnam('zabilo_ota_inner') : tempnam(sys_get_temp_dir(), 'zabilo_ota_');
  if (!$tmp_out) {
    @fclose($stream);
    $zip->close();
    return '';
  }
  $out_fh = @fopen($tmp_out, 'wb');
  if (!$out_fh) {
    @fclose($stream);
    @unlink($tmp_out);
    $zip->close();
    return '';
  }
  $written = 0;
  $failed = false;
  while (!feof($stream)) {
    $chunk = @fread($stream, 16384);
    if ($chunk === false) {
      $failed = true;
      break;
    }
    $written += strlen($chunk);
    if ($written > ZABILO_OTA_MAX_ZIP_BYTES) {
      $failed = true;
      break;
    }
    if (@fwrite($out_fh, $chunk) === false) {
      $failed = true;
      break;
    }
  }
  @fclose($stream);
  @fclose($out_fh);
  $zip->close();
  if ($failed || $written <= 0) {
    @unlink($tmp_out);
    return '';
  }
  return $tmp_out;
}

function zabilo_ota_handle_admin_post() {
  if (!current_user_can('manage_options')) {
    return new WP_Error('forbidden', 'دسترسی غیرمجاز.');
  }

  $current = zabilo_get_ota_settings();

  // Quick rollback action
  if (isset($_POST['zabilo_ota_rollback_version'])) {
    $target_ver = zabilo_ota_sanitize_semver(wp_unslash((string) $_POST['zabilo_ota_rollback_version']));
    foreach ($current['history'] as $h) {
      if (is_array($h) && ($h['version'] ?? '') === $target_ver && !empty($h['url']) && !empty($h['sha256'])) {
        $next = array(
          'enabled'            => true,
          'version'            => $target_ver,
          'url'                => zabilo_ota_sanitize_https_url($h['url']),
          'sha256'             => zabilo_ota_sanitize_sha256($h['sha256']),
          'size_bytes'         => max(0, (int) ($h['size_bytes'] ?? 0)),
          'min_native_version' => zabilo_ota_sanitize_semver($h['min_native_version'] ?? '') ?: $current['min_native_version'],
          'notes'              => sanitize_textarea_field((string) ($h['notes'] ?? '')),
          'stored_filename'    => sanitize_file_name((string) ($h['stored_filename'] ?? '')),
          'updated_at'         => gmdate('c'),
          'history'            => $current['history'],
        );
        update_option(ZABILO_OTA_OPTION, $next, false);
        return 'آپدیت زنده به نسخه ' . $target_ver . ' برگردانده شد.';
      }
    }
    return new WP_Error('rollback_not_found', 'نسخه انتخاب‌شده برای بازگردانی پیدا نشد.');
  }

  if (empty($_POST['zabilo_ota_form_present'])) {
    return '';
  }

  $enabled = !empty($_POST['ota_enabled']);
  $version = zabilo_ota_sanitize_semver(wp_unslash((string) ($_POST['ota_version'] ?? $current['version'])));
  $min_nat = zabilo_ota_sanitize_semver(wp_unslash((string) ($_POST['ota_min_native_version'] ?? $current['min_native_version'])));
  $notes   = sanitize_textarea_field(wp_unslash((string) ($_POST['ota_notes'] ?? $current['notes'])));
  $url     = $current['url'];
  $sha256  = $current['sha256'];
  $size    = (int) $current['size_bytes'];
  $stored  = (string) $current['stored_filename'];
  $history = is_array($current['history']) ? $current['history'] : array();
  $uploaded_new = false;

  // Check if a new ZIP bundle was uploaded
  if (!empty($_FILES['ota_bundle_zip']) && is_array($_FILES['ota_bundle_zip']) && (int) ($_FILES['ota_bundle_zip']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
    $file = $_FILES['ota_bundle_zip'];
    if ((int) ($file['error'] ?? 0) !== UPLOAD_ERR_OK) {
      return new WP_Error('upload_error', 'آپلود فایل بسته OTA با خطا مواجه شد (کد ' . (int) $file['error'] . ').');
    }
    $orig_name = (string) ($file['name'] ?? '');
    if (!preg_match('/\.zip$/i', $orig_name)) {
      return new WP_Error('bad_ext', 'فقط فایل با پسوند .zip مجاز است.');
    }
    if ($version === '') {
      return new WP_Error('bad_version', 'قبل از آپلود فایل، شماره نسخه (مثلاً 2.9.9) را صحیح وارد کنید.');
    }
    $tmp = (string) ($file['tmp_name'] ?? '');
    if (!is_uploaded_file($tmp)) {
      return new WP_Error('not_uploaded', 'فایل آپلودشده معتبر نیست.');
    }
    $unwrapped_tmp = zabilo_ota_unwrap_github_artifact_zip($tmp);
    $source_zip = $unwrapped_tmp !== '' ? $unwrapped_tmp : $tmp;
    $check = zabilo_ota_validate_zip_file($source_zip);
    if (is_wp_error($check)) {
      if ($unwrapped_tmp !== '') {
        @unlink($unwrapped_tmp);
      }
      return $check;
    }
    $storage = zabilo_ota_ensure_storage_dir();
    if (is_wp_error($storage)) {
      if ($unwrapped_tmp !== '') {
        @unlink($unwrapped_tmp);
      }
      return $storage;
    }
    $filename = 'zabilo-ota-' . $version . '-' . substr($check['sha256'], 0, 12) . '.zip';
    $dest_path = rtrim($storage['dir'], '/\\') . '/' . $filename;
    $saved_ok = $unwrapped_tmp !== ''
      ? (@copy($unwrapped_tmp, $dest_path))
      : (@move_uploaded_file($tmp, $dest_path));
    if ($unwrapped_tmp !== '') {
      @unlink($unwrapped_tmp);
    }
    if (!$saved_ok) {
      return new WP_Error('move_failed', 'ذخیره فایل بسته OTA روی هاست انجام نشد.');
    }
    @chmod($dest_path, 0644);
    $url = rtrim($storage['url'], '/') . '/' . $filename;
    $sha256 = $check['sha256'];
    $size = (int) $check['size_bytes'];
    $stored = $filename;
    $uploaded_new = true;
  } else {
    $posted_url = trim((string) wp_unslash((string) ($_POST['ota_bundle_url'] ?? '')));
    $posted_sha = trim((string) wp_unslash((string) ($_POST['ota_bundle_sha256'] ?? '')));
    if ($posted_url !== '' && $posted_url !== $current['url']) {
      $safe_url = zabilo_ota_sanitize_https_url($posted_url);
      if ($safe_url === '') {
        return new WP_Error('bad_url', 'آدرس بسته OTA باید با https:// شروع شود و دامنه عمومی معتبر باشد.');
      }
      $url = $safe_url;
    }
    if ($posted_sha !== '' && strtolower($posted_sha) !== $current['sha256']) {
      $safe_sha = zabilo_ota_sanitize_sha256($posted_sha);
      if ($safe_sha === '') {
        return new WP_Error('bad_sha', 'کد SHA-256 باید دقیقاً ۶۴ کاراکتر هگزادسیمال باشد.');
      }
      $sha256 = $safe_sha;
    }
  }

  if ($enabled && ($version === '' || $url === '' || $sha256 === '')) {
    return new WP_Error('incomplete_ota', 'برای فعال‌سازی آپدیت زنده، نسخه، فایل ZIP (یا آدرس HTTPS) و کد SHA-256 الزامی است.');
  }

  if ($current['version'] !== '' && $current['url'] !== '' && $current['sha256'] !== '' && ($uploaded_new || $current['version'] !== $version)) {
    $prev_entry = array(
      'version'            => $current['version'],
      'url'                => $current['url'],
      'sha256'             => $current['sha256'],
      'size_bytes'         => (int) $current['size_bytes'],
      'min_native_version' => (string) $current['min_native_version'],
      'notes'              => (string) $current['notes'],
      'stored_filename'    => (string) $current['stored_filename'],
      'updated_at'         => (string) $current['updated_at'],
    );
    $history = array_values(array_filter($history, function ($item) use ($prev_entry, $version) {
      return is_array($item) && ($item['version'] ?? '') !== $prev_entry['version'] && ($item['version'] ?? '') !== $version;
    }));
    array_unshift($history, $prev_entry);
    $history = array_slice($history, 0, 5);
  }

  $saved = array(
    'enabled'            => $enabled,
    'version'            => $version,
    'url'                => $url,
    'sha256'             => $sha256,
    'size_bytes'         => $size,
    'min_native_version' => $min_nat !== '' ? $min_nat : '1.0.0',
    'notes'              => $notes,
    'stored_filename'    => $stored,
    'updated_at'         => gmdate('c'),
    'history'            => $history,
  );
  update_option(ZABILO_OTA_OPTION, $saved, false);

  if ($uploaded_new) {
    return 'بسته آپدیت زنده نسخه ' . $version . ' با موفقیت بررسی، ذخیره و ثبت شد (SHA-256: ' . substr($sha256, 0, 12) . '...).';
  }
  return '';
}

function zabilo_render_ota_admin_section() {
  $ota = zabilo_get_ota_settings();
  $manifest_url = rest_url('zabilo/v1/app-ota/manifest');
  $is_ready = $ota['enabled'] && $ota['version'] !== '' && $ota['url'] !== '' && $ota['sha256'] !== '';
  ?>
  <hr style="margin:24px 0;" />
  <h3>آپدیت زنده محلی (Local-first OTA) — بروزرسانی سریع بدون انتظار تایید مایکت</h3>
  <input type="hidden" name="zabilo_ota_form_present" value="1" />
  <div style="background:<?php echo $is_ready ? '#eef8f0' : '#f8fafc'; ?>;border:1px solid <?php echo $is_ready ? '#86efac' : '#cbd5e1'; ?>;border-radius:8px;padding:12px 16px;margin:10px 0 16px;">
    <strong>وضعیت فعلی OTA:</strong>
    <?php if ($is_ready): ?>
      <span style="color:#166534;">فعال — نسخه <?php echo esc_html($ota['version']); ?></span>
      (حجم: <?php echo esc_html($ota['size_bytes'] > 0 ? round($ota['size_bytes'] / 1024) . ' کیلوبایت' : 'نامشخص'); ?>،
      حداقل پوسته نیتیو: <code dir="ltr"><?php echo esc_html($ota['min_native_version']); ?></code>)
    <?php else: ?>
      <span style="color:#64748b;">غیرفعال (کاربران نسخه داخل APK مایکت را اجرا می‌کنند)</span>
    <?php endif; ?>
    <br />
    <span style="font-size:12px;color:#475569;">آدرس مانیفست: <code dir="ltr"><?php echo esc_html($manifest_url); ?></code></span>
    <p style="margin:6px 0 0;font-size:12px;color:#475569;">
      اپ همیشه از حافظه داخلی گوشی باز می‌شود (بدون افت سرعت). نسخه جدید در پس‌زمینه دانلود و با SHA-256 اعتبارسنجی شده و در اجرای بعدی فعال می‌شود. اگر نسخه‌ای به هر دلیل کرش کند، اپ به‌صورت خودکار به نسخه سالم قبلی برمی‌گردد.
    </p>
  </div>

  <table class="form-table">
    <tr>
      <th>فعال‌سازی آپدیت زنده (OTA)</th>
      <td>
        <label>
          <input type="checkbox" name="ota_enabled" value="1" <?php checked($ota['enabled']); ?> />
          انتشار نسخه OTA برای کاربران اپ اندروید (فقط تغییرات ظاهری، باگ‌ها و امکانات وب‌اپ)
        </label>
      </td>
    </tr>
    <tr>
      <th>شماره نسخه بسته OTA</th>
      <td>
        <input type="text" dir="ltr" class="regular-text" name="ota_version" value="<?php echo esc_attr($ota['version']); ?>" placeholder="مثلاً 2.9.9" />
        <p class="description">باید از نسخه فعلی اپ بالاتر باشد (مثلاً اگر APK مایکت <code>2.9.8</code> است، OTA بعدی <code>2.9.9</code> باشد).</p>
      </td>
    </tr>
    <tr>
      <th>حداقل نسخه پوسته نیتیو (APK)</th>
      <td>
        <input type="text" dir="ltr" class="regular-text" name="ota_min_native_version" value="<?php echo esc_attr($ota['min_native_version']); ?>" placeholder="2.9.8" />
        <p class="description">فقط کاربرانی که پوسته APK نصب‌شده آن‌ها حداقل این نسخه باشد آپدیت زنده را دریافت می‌کنند.</p>
      </td>
    </tr>
    <tr>
      <th>آپلود فایل بسته وب (ZIP)</th>
      <td>
        <input type="file" name="ota_bundle_zip" accept=".zip,application/zip" />
        <p class="description">فایل خروجی <code>zabilo-ota-bundle-vX.Y.Z.zip</code> (ساخته‌شده با GitHub Actions یا <code>npm run build:ota</code>) را آپلود کنید. اعتبارسنجی ZIP و محاسبه SHA-256 به‌صورت خودکار انجام می‌شود (حداکثر ۳۰ مگابایت).</p>
      </td>
    </tr>
    <tr>
      <th>یا آدرس مستقیم HTTPS بسته</th>
      <td>
        <input type="url" dir="ltr" class="large-text" name="ota_bundle_url" value="<?php echo esc_attr($ota['url']); ?>" placeholder="https://zebilo.ir/wp-content/uploads/zabilo-ota/..." />
        <p class="description">اگر فایل را دستی آپلود کرده‌اید، لینک HTTPS مستقیم و کد SHA-256 پایین را وارد کنید.</p>
      </td>
    </tr>
    <tr>
      <th>کد تایید سلامت (SHA-256)</th>
      <td>
        <input type="text" dir="ltr" class="large-text" name="ota_bundle_sha256" value="<?php echo esc_attr($ota['sha256']); ?>" placeholder="64 کاراکتر هگزادسیمال (با آپلود خودکار پر می‌شود)" />
      </td>
    </tr>
    <tr>
      <th>توضیح کوتاه تغییرات</th>
      <td>
        <textarea rows="2" class="large-text" name="ota_notes" placeholder="مثلاً: بهبود بخش دستیار خرید هوشمند و رفع خطای ظاهری"><?php echo esc_textarea($ota['notes']); ?></textarea>
      </td>
    </tr>
  </table>

  <?php if (!empty($ota['history'])): ?>
    <div style="margin-top:12px;">
      <strong>نسخه‌های قبلی ذخیره‌شده (بازگردانی سریع با یک کلیک):</strong>
      <ul style="margin:6px 0 0;list-style:disc;padding-right:20px;">
        <?php foreach ($ota['history'] as $h): if (!is_array($h) || empty($h['version'])) continue; ?>
          <li style="margin-bottom:6px;">
            <code dir="ltr"><?php echo esc_html($h['version']); ?></code>
            <?php if (!empty($h['notes'])): ?>
              — <?php echo esc_html($h['notes']); ?>
            <?php endif; ?>
            <button type="submit" name="zabilo_ota_rollback_version" value="<?php echo esc_attr($h['version']); ?>" class="button button-small" style="margin-right:8px;">
              بازگردانی به این نسخه
            </button>
          </li>
        <?php endforeach; ?>
      </ul>
    </div>
  <?php endif; ?>
  <?php
}
