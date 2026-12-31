# Zabilo Loyalty Club — Phase 4 Staging Deployment, Operational Testing & Controlled Release Runbook

> **Plugin**: `wordpress-plugin/zabilo-wp-bridge.zip` (`Version: 2.2.9`)
> **Status Warning**: Automated tests and static checks do **not** declare this plugin production-ready. Execute every section below on an isolated WordPress + WooCommerce Staging environment before any public rollout.

---

## 1. Staging Environment Preparation (Mandatory Isolation)

- Clone WordPress files and database into a **separate** Staging database (never point Staging at Production DB).
- Confirm compatible versions:
  - PHP `>= 7.4` (no PHP 8-only syntax detected in `includes/loyalty/*.php`; PHP `8.1/8.2` recommended for production).
  - WordPress `>= 6.0` with timezone set to **`Asia/Tehran`**.
  - WooCommerce `>= 7.0` (verify HPOS or legacy CPT storage matches Production).
- Disable real customer communications in `wp-config.php`:
  - Disable/sandbox SMS (`FarazSMS`), push notifications (Firebase), and outbound email (use Mailpit/Log Emails plugin).
  - Use WooCommerce **sandbox/test payment gateway** only.
- Enable error logging in Staging `wp-config.php`:
  ```php
  define('WP_DEBUG', true);
  define('WP_DEBUG_LOG', true);
  define('WP_DEBUG_DISPLAY', false);
  ```

---

## 2. Backup & Plugin Deployment

```bash
# 1) Backup Staging DB & previous plugin directory
wp db export backup-staging-$(date +%Y%m%d-%H%M%S).sql
cp -r wp-content/plugins/zabilo-wp-bridge ~/zabilo-wp-bridge-prev

# 2) Deploy updated ZIP (Version remains 2.2.9)
wp plugin install /path/to/zabilo-wp-bridge.zip --force

# 3) Run PHP syntax check on EVERY PHP file
find wp-content/plugins/zabilo-wp-bridge -name '*.php' -exec php -l {} +

# 4) Verify version & DB migration options
wp plugin list | grep zabilo-wp-bridge
wp option get zabilo_loyalty_db_version        # Expect: 2
wp option get zabilo_loyalty_phase3_db_version # Expect: 2
wp option get zabilo_wallet_db_version         # Expect: 1
```

### Verify All Loyalty Tables & Ledger Reconciliation (SQL)

```sql
SHOW TABLES LIKE '%zabilo_loyalty_%';

-- Read-only Ledger Reconciliation (must return diff = 0)
SELECT
  (SELECT COALESCE(SUM(points_balance), 0) FROM wp_zabilo_loyalty_accounts) AS accounts_sum,
  (SELECT COALESCE(SUM(points), 0) FROM wp_zabilo_loyalty_transactions) AS txs_sum,
  (SELECT COALESCE(SUM(points_balance), 0) FROM wp_zabilo_loyalty_accounts)
  - (SELECT COALESCE(SUM(points), 0) FROM wp_zabilo_loyalty_transactions) AS diff;
```

Check `wp-content/debug.log` for zero PHP fatal errors, warnings, or SQL errors.

---

## 3. WooCommerce Order Test Matrix (10 Scenarios)

Run with **test users** and **test products** only. Record expected vs. actual points, order meta, and ledger entries.

| # | Scenario | Expected Result | Status |
|---|---|---|---|
| 1 | Successful order (unpaid -> processing) | Zero earn points until `completed` | نیازمند تست عملیاتی |
| 2 | Failed order | Zero earn points; any redeemed points restored | نیازمند تست عملیاتی |
| 3 | Cancelled order | Zero earn points; redeemed points restored once | نیازمند تست عملیاتی |
| 4 | Order marked `completed` | Base + tier + campaign bonus credited once; `_zabilo_loyalty_earn_processed = 1` | نیازمند تست عملیاتی |
| 5 | Sandbox payment gateway checkout | Same as #4; verify webhook doesn't double-award | نیازمند تست عملیاتی |
| 6 | Redeem loyalty points at checkout | `_zabilo_loyalty_redeemed_points` & `_zabilo_loyalty_redeemed_discount` stored; fee deducted; wallet untouched | نیازمند تست عملیاتی |
| 7 | Combined loyalty points + wallet + gateway | Independent wallet & loyalty deductions; accurate denominator on refund | نیازمند تست عملیاتی |
| 8 | Discounted order (coupon/sale) | Eligible amount uses post-discount line totals (`get_total()`) | نیازمند تست عملیاتی |
| 9 | Multi-product order | Sum of eligible line totals; shipping excluded | نیازمند تست عملیاتی |
| 10 | Mixed eligible & non-eligible products | Excluded products/categories earn 0 points | نیازمند تست عملیاتی |

---

## 4. WooCommerce Refund Test Matrix (7 Scenarios)

1. Full refund (`refunded`) — restores redeemed points once, revokes remaining earned points once, rolls back Phase 3 chain progress once (`_zabilo_loyalty_p3_rolled_back = 1`).
2. Partial refund — proportional revocation using `_zabilo_loyalty_eligible_amount` (or `total + wallet_used + _zabilo_loyalty_redeemed_discount`).
3. Multiple sequential partial refunds — cumulative revoked points never exceed earned points; order count reverted only on full cancel/refund.
4. Cancel after `completed` — revokes remaining un-revoked earned points cleanly.
5. Restore redeemed points on cancel/fail/trash/full refund — idempotent via `loyalty_restore_order_{oid}`.
6. Duplicate refund replay — second invocation of same `refund_id` is blocked and increments `duplicateRequests` in ops log.
7. Post-test Ledger reconciliation — `diff = 0`.

---

## 5. Cron & Tehran Timezone Verification

Navigate to **WP Admin -> باشگاه مشتریان -> گزارش‌ها -> سلامت زمان‌بندی (Cron)**.

1. Confirm displayed timezone is `Asia/Tehran`.
2. Confirm next scheduled run exists for:
   - `zabilo_cron_loyalty_expiry`
   - `zabilo_cron_loyalty_tiers`
   - `zabilo_cron_loyalty_phase3`
3. Trigger each via the safe manual test button (or WP-CLI: `wp cron event run zabilo_cron_loyalty_expiry`).
4. Confirm each run appears in the **Cron log table** with status, processed count, duration (`ms`), and zero errors.
5. If WP-Cron is unreliable under low traffic, disable pseudo-cron (`define('DISABLE_WP_CRON', true);`) and install real server crontab:
   ```cron
   */5 * * * * curl -fsS "https://YOUR-SITE/wp-cron.php?doing_wp_cron" >/dev/null 2>&1
   ```
6. Verify daily/weekly/monthly/seasonal missions (`zabilo_loyalty_get_period_key`) and birthday/occasion checks roll over at Tehran midnight (`wp_date`).

---

## 6. Phase 3 Feature Checklist (All 13 Features)

Test each flag **independently** with test data (`is_test=1` sandbox or dedicated test user):

1. Lucky Wheel (spin with ticket, spin with points, finite stock exhaustion, insert-failure rollback)
2. Birthday Rewards (Jalali leap year Esfand 29/30 & Gregorian, once/year lock)
3. Special Occasions (`target_segment_slug` gating, `budget_toman` cap, `max_claims`)
4. Chain Missions (multi-step order progression, `coupon_fixed` reward, refund rollback)
5. Community Challenges (`challenges_enabled` check, member count increment once, `coupon_fixed` claim)
6. Advanced Referral (self-referral block, duplicate phone/user block, atomic settlement)
7. Personalized Rewards (milestone auto-grant, duplicate block)
8. VIP Benefits (tier gating & display)
9. Achievements (auto-unlock, duplicate claim block, `coupon_fixed` payout)
10. Badges (auto-award, profile display)
11. Event Calendar (upcoming/active/expiring order, Tehran timestamps)
12. Unified History (category filters across earn/spend/wheel/events)
13. Rules Center (public non-PII endpoint, admin edit & nonce)

---

## 7. Concurrency & Stress Testing (Staging Only)

Use parallel requests against Staging test endpoints (never Production):

```bash
# Example: 10 parallel requests to claim the same reward/spin/occasion
seq 1 10 | xargs -P 10 -I {} curl -s -o /dev/null -w "%{http_code}\n" \
  -X POST "https://STAGING/api/store/loyalty/phase3/wheel/spin" \
  -H "Content-Type: application/json" \
  -H "Cookie: zabilo_session=TEST_SESSION" \
  -d '{"wheelId":1}'
```

Verify afterwards:
- At most 1 award/grant row per unique constraint.
- Finite reward stock never goes negative.
- Ledger reconciliation `diff` remains `0`.
- Ops panel records blocked duplicate attempts cleanly.

---

## 8. Controlled Rollout Plan (5 Stages)

1. **Stage 1**: Install on isolated Staging, execute Sections 2–7, resolve every blocker.
2. **Stage 2**: Enable selected feature flags **only for internal test accounts**.
3. **Stage 3**: Monitor `debug.log`, Cron log, and Ops counters during trial window.
4. **Stage 4**: Gradually enable one feature flag at a time for a small cohort of real users (all flags in **WP Admin -> باشگاه مشتریان -> گزارش فاز ۳** and **تنظیمات امتیازدهی** are independent and reversible).
5. **Stage 5**: Full public release **only after** zero Ledger mismatches, zero critical errors, and confirmed Rollback readiness.

---

## 9. Safe Rollback Procedure

**Never blindly restore an old database dump over live transactions!**

If a defect appears after deployment:
1. Immediately disable **only the affected feature toggle** in WP Admin.
2. Do **not** delete user records, redemptions, or ledger transactions.
3. If code rollback is required, restore the previous plugin folder (`~/zabilo-wp-bridge-prev`) **without** wiping `wp_zabilo_loyalty_*` tables.
4. Run the read-only Ledger reconciliation SQL in Section 2 and document any discrepancies for manual reconciliation (append-only adjusting entries via WP Admin).
5. Export the Ops log (`zabilo_loyalty_ops_log_v1`) and `wp-content/debug.log` for root-cause analysis.
