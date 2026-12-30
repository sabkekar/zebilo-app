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
// Phase 3: Gamification, Lucky Wheel & Special Rewards
require_once __DIR__ . '/loyalty/phase3-schema.php';
require_once __DIR__ . '/loyalty/vip-benefits.php';
require_once __DIR__ . '/loyalty/lucky-wheel.php';
require_once __DIR__ . '/loyalty/birthday-rewards.php';
require_once __DIR__ . '/loyalty/occasions.php';
require_once __DIR__ . '/loyalty/advanced-missions.php';
require_once __DIR__ . '/loyalty/community-challenges.php';
require_once __DIR__ . '/loyalty/advanced-referral.php';
require_once __DIR__ . '/loyalty/personalized-rewards.php';
require_once __DIR__ . '/loyalty/achievements.php';
require_once __DIR__ . '/loyalty/badges.php';
require_once __DIR__ . '/loyalty/calendar.php';
require_once __DIR__ . '/loyalty/rules-history.php';
require_once __DIR__ . '/loyalty/phase3-hooks.php';
require_once __DIR__ . '/loyalty/phase3-api.php';

if (is_admin()) {
  require_once __DIR__ . '/loyalty/admin-tabs.php';
  require_once __DIR__ . '/loyalty/phase3-admin.php';
  require_once __DIR__ . '/loyalty/admin.php';
}
