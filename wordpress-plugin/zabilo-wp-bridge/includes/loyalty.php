<?php
/**
 * Zabilo Loyalty Club — Modular Loader (Phase 1 + Phase 2)
 * Loaded by zabilo-wp-bridge.php; separates rules, ledger, tiers, campaigns, missions, rewards, hooks, API, and WP Admin UI.
 */

if (!defined('ABSPATH')) {
  exit;
}

require_once __DIR__ . '/loyalty/rules.php';
require_once __DIR__ . '/loyalty/ledger.php';
require_once __DIR__ . '/loyalty/tiers.php';
require_once __DIR__ . '/loyalty/campaigns.php';
require_once __DIR__ . '/loyalty/missions.php';
require_once __DIR__ . '/loyalty/rewards.php';
require_once __DIR__ . '/loyalty/hooks.php';
require_once __DIR__ . '/loyalty/api.php';

if (is_admin()) {
  require_once __DIR__ . '/loyalty/admin-tabs.php';
  require_once __DIR__ . '/loyalty/admin.php';
}
