<?php
/**
 * Zabilo Phase 3 — Smart CRM & Marketing Automation Modular Loader
 * Loaded inside the existing zabilo-wp-bridge plugin (no standalone plugin created).
 */

if (!defined('ABSPATH')) {
  exit;
}

require_once __DIR__ . '/crm/schema.php';
require_once __DIR__ . '/crm/intelligence.php';
require_once __DIR__ . '/crm/segments.php';
require_once __DIR__ . '/crm/notifications.php';
require_once __DIR__ . '/crm/automation.php';
require_once __DIR__ . '/crm/winback.php';
require_once __DIR__ . '/crm/recommendations.php';
require_once __DIR__ . '/crm/sandbox.php';
require_once __DIR__ . '/crm/hooks.php';
require_once __DIR__ . '/crm/api.php';
require_once __DIR__ . '/crm/profile-completion.php';

if (is_admin()) {
  require_once __DIR__ . '/crm/admin-tabs.php';
  require_once __DIR__ . '/crm/admin.php';
}
