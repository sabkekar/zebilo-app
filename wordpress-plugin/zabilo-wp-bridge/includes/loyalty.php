<?php
/**
 * Zabilo Loyalty Club — Modular Loader
 * Loaded by zabilo-wp-bridge.php; separates rules, ledger, hooks, REST API, and WP Admin UI.
 */

if (!defined('ABSPATH')) {
  exit;
}

require_once __DIR__ . '/loyalty/rules.php';
require_once __DIR__ . '/loyalty/ledger.php';
require_once __DIR__ . '/loyalty/hooks.php';
require_once __DIR__ . '/loyalty/api.php';

if (is_admin()) {
  require_once __DIR__ . '/loyalty/admin.php';
}
