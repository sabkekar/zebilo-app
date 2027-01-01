-- Zabilo Unified Backend — PostgreSQL Schema (Phase 1 Baseline + Full Ecosystem Tables)
-- Compatible with PostgreSQL 12+ on cPanel (MihanWebHost) without requiring pgcrypto or uuid-ossp.
-- All primary key UUID strings are generated in Node.js via crypto.randomUUID().
-- All monetary amounts are stored as BIGINT Toman integers (never floats).

-- 0. Store Configuration (Key-Value JSONB)
CREATE TABLE IF NOT EXISTS store_config (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Users & Authentication
CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  phone           VARCHAR(20) NOT NULL UNIQUE,
  full_name       VARCHAR(120) NOT NULL DEFAULT '',
  email           VARCHAR(160),
  avatar_url      TEXT NOT NULL DEFAULT '',
  role            VARCHAR(24) NOT NULL DEFAULT 'customer'
                  CHECK (role IN ('customer', 'courier', 'admin', 'super_admin')),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  referral_code   VARCHAR(24) UNIQUE,
  last_login_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users (phone);
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

CREATE TABLE IF NOT EXISTS user_profiles_extended (
  user_id                 TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  gender                  VARCHAR(24) NOT NULL DEFAULT ''
                          CHECK (gender IN ('', 'male', 'female', 'unspecified')),
  household_size          VARCHAR(16) NOT NULL DEFAULT ''
                          CHECK (household_size IN ('', '1', '2', '3_4', '5_plus')),
  interests               JSONB NOT NULL DEFAULT '[]'::jsonb,
  birth_jalali_year       SMALLINT,
  birth_jalali_month      SMALLINT,
  birth_jalali_day        SMALLINT,
  birth_gregorian_date    DATE,
  completion_percent      SMALLINT NOT NULL DEFAULT 0 CHECK (completion_percent BETWEEN 0 AND 100),
  reward_claimed_at       TIMESTAMPTZ,
  reward_points_awarded   INTEGER NOT NULL DEFAULT 0,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Persistent OTP Challenges (no plaintext codes, no in-memory Maps)
CREATE TABLE IF NOT EXISTS otp_challenges (
  id            TEXT PRIMARY KEY,
  phone         VARCHAR(20) NOT NULL,
  code_hash     TEXT NOT NULL,
  attempts      SMALLINT NOT NULL DEFAULT 0,
  max_attempts  SMALLINT NOT NULL DEFAULT 5,
  consumed_at   TIMESTAMPTZ,
  expires_at    TIMESTAMPTZ NOT NULL,
  request_ip    VARCHAR(64) NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_otp_challenges_phone_created
  ON otp_challenges (phone, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_challenges_expires
  ON otp_challenges (expires_at);

-- Persistent User Sessions (hashed refresh tokens, revocable, multi-device ready)
CREATE TABLE IF NOT EXISTS user_sessions (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash  TEXT NOT NULL UNIQUE,
  device_label        VARCHAR(120) NOT NULL DEFAULT '',
  user_agent          VARCHAR(255) NOT NULL DEFAULT '',
  last_ip             VARCHAR(64) NOT NULL DEFAULT '',
  revoked_at          TIMESTAMPTZ,
  expires_at          TIMESTAMPTZ NOT NULL,
  last_used_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires ON user_sessions (expires_at);

-- 2. Delivery Addresses
CREATE TABLE IF NOT EXISTS addresses (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label           VARCHAR(64) NOT NULL DEFAULT '',
  recipient_name  VARCHAR(120) NOT NULL DEFAULT '',
  phone           VARCHAR(20) NOT NULL DEFAULT '',
  city            VARCHAR(80) NOT NULL DEFAULT '',
  postal_code     VARCHAR(20) NOT NULL DEFAULT '',
  full_address    TEXT NOT NULL,
  lat             DOUBLE PRECISION,
  lng             DOUBLE PRECISION,
  is_default      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses (user_id);

-- 3. Catalog (Categories, Products, FAQs, Reviews, Product Requests)
CREATE TABLE IF NOT EXISTS categories (
  id          TEXT PRIMARY KEY,
  wp_id       INTEGER UNIQUE,
  slug        VARCHAR(120) NOT NULL UNIQUE,
  name        VARCHAR(160) NOT NULL,
  parent_id   TEXT REFERENCES categories(id) ON DELETE SET NULL,
  image_url   TEXT NOT NULL DEFAULT '',
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id              TEXT PRIMARY KEY,
  wp_id           INTEGER UNIQUE,
  sku             VARCHAR(100) UNIQUE,
  slug            VARCHAR(180) NOT NULL UNIQUE,
  title           VARCHAR(255) NOT NULL,
  brand           VARCHAR(120) NOT NULL DEFAULT '',
  description     TEXT NOT NULL DEFAULT '',
  category_id     TEXT REFERENCES categories(id) ON DELETE SET NULL,
  image_url       TEXT NOT NULL DEFAULT '',
  gallery         JSONB NOT NULL DEFAULT '[]'::jsonb,
  price_toman     BIGINT NOT NULL CHECK (price_toman >= 0),
  sale_price_toman BIGINT CHECK (sale_price_toman IS NULL OR sale_price_toman >= 0),
  stock_qty       INTEGER,
  stock_status    VARCHAR(24) NOT NULL DEFAULT 'instock'
                  CHECK (stock_status IN ('instock', 'outofstock', 'onbackorder')),
  unit_label      VARCHAR(60) NOT NULL DEFAULT '',
  tags            JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  source_updated_at TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products (sku);
CREATE INDEX IF NOT EXISTS idx_products_active_stock ON products (is_active, stock_status);

CREATE TABLE IF NOT EXISTS faqs (
  id          TEXT PRIMARY KEY,
  category    VARCHAR(80) NOT NULL DEFAULT 'general',
  question    TEXT NOT NULL,
  answer      TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_reviews (
  id          TEXT PRIMARY KEY,
  product_id  TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
  author_name VARCHAR(120) NOT NULL,
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT NOT NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON product_reviews (product_id, status);

CREATE TABLE IF NOT EXISTS product_requests (
  id            TEXT PRIMARY KEY,
  user_id       TEXT REFERENCES users(id) ON DELETE SET NULL,
  phone         VARCHAR(20) NOT NULL DEFAULT '',
  customer_name VARCHAR(120) NOT NULL DEFAULT '',
  query_text    VARCHAR(255) NOT NULL,
  status        VARCHAR(24) NOT NULL DEFAULT 'open'
                CHECK (status IN ('open', 'reviewed', 'added', 'closed')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Coupons, Orders & Payment Transactions
CREATE TABLE IF NOT EXISTS coupons (
  id                TEXT PRIMARY KEY,
  code              VARCHAR(40) NOT NULL UNIQUE,
  discount_type     VARCHAR(16) NOT NULL CHECK (discount_type IN ('fixed', 'percent')),
  discount_value    BIGINT NOT NULL CHECK (discount_value > 0),
  max_discount_toman BIGINT,
  min_order_toman   BIGINT NOT NULL DEFAULT 0,
  usage_limit       INTEGER,
  usage_count       INTEGER NOT NULL DEFAULT 0,
  user_id           TEXT REFERENCES users(id) ON DELETE CASCADE,
  starts_at         TIMESTAMPTZ,
  expires_at        TIMESTAMPTZ,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id                      TEXT PRIMARY KEY,
  wp_order_id             INTEGER UNIQUE,
  order_number            VARCHAR(40) NOT NULL UNIQUE,
  user_id                 TEXT REFERENCES users(id) ON DELETE SET NULL,
  customer_phone          VARCHAR(20) NOT NULL,
  customer_name           VARCHAR(120) NOT NULL DEFAULT '',
  status                  VARCHAR(32) NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'processing', 'preparing', 'on_the_way', 'completed', 'cancelled', 'failed', 'refunded')),
  payment_method          VARCHAR(32) NOT NULL DEFAULT 'aqayepardakht',
  payment_status          VARCHAR(24) NOT NULL DEFAULT 'unpaid'
                          CHECK (payment_status IN ('unpaid', 'paid', 'failed', 'refunded')),
  shipping_method         VARCHAR(40) NOT NULL DEFAULT 'express',
  delivery_slot           VARCHAR(80) NOT NULL DEFAULT '',
  substitution_policy     VARCHAR(40) NOT NULL DEFAULT 'call',
  address_snapshot        JSONB NOT NULL DEFAULT '{}'::jsonb,
  subtotal_toman          BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_toman >= 0),
  discount_toman          BIGINT NOT NULL DEFAULT 0 CHECK (discount_toman >= 0),
  delivery_fee_toman      BIGINT NOT NULL DEFAULT 0 CHECK (delivery_fee_toman >= 0),
  wallet_used_toman       BIGINT NOT NULL DEFAULT 0 CHECK (wallet_used_toman >= 0),
  loyalty_points_used     INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points_used >= 0),
  loyalty_discount_toman  BIGINT NOT NULL DEFAULT 0 CHECK (loyalty_discount_toman >= 0),
  total_payable_toman     BIGINT NOT NULL DEFAULT 0 CHECK (total_payable_toman >= 0),
  coupon_code             VARCHAR(40),
  delivery_code_hash      TEXT,
  note                    TEXT NOT NULL DEFAULT '',
  paid_at                 TIMESTAMPTZ,
  delivered_at            TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);

CREATE TABLE IF NOT EXISTS order_items (
  id              TEXT PRIMARY KEY,
  order_id        TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id      TEXT REFERENCES products(id) ON DELETE SET NULL,
  sku             VARCHAR(100) NOT NULL DEFAULT '',
  title           VARCHAR(255) NOT NULL,
  unit_price_toman BIGINT NOT NULL CHECK (unit_price_toman >= 0),
  quantity        INTEGER NOT NULL CHECK (quantity > 0),
  total_toman     BIGINT NOT NULL CHECK (total_toman >= 0),
  image_url       TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id              TEXT PRIMARY KEY,
  order_id        TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id         TEXT REFERENCES users(id) ON DELETE SET NULL,
  gateway         VARCHAR(32) NOT NULL CHECK (gateway IN ('aqayepardakht', 'zarinpal', 'behpardakht', 'wallet', 'cod')),
  amount_toman    BIGINT NOT NULL CHECK (amount_toman >= 0),
  authority       VARCHAR(160),
  ref_id          VARCHAR(160),
  nonce           VARCHAR(80) NOT NULL UNIQUE,
  status          VARCHAR(24) NOT NULL DEFAULT 'initiated'
                  CHECK (status IN ('initiated', 'pending', 'verified', 'failed', 'cancelled', 'refunded')),
  is_sandbox      BOOLEAN NOT NULL DEFAULT FALSE,
  raw_meta        JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payment_transactions (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_authority ON payment_transactions (authority);

-- 5. Wallet & Referrals (strictly separated from Loyalty points)
CREATE TABLE IF NOT EXISTS wallet_accounts (
  user_id       TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  balance_toman BIGINT NOT NULL DEFAULT 0 CHECK (balance_toman >= 0),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tx_type           VARCHAR(24) NOT NULL CHECK (tx_type IN ('credit', 'debit', 'cashback', 'referral', 'refund')),
  amount_toman      BIGINT NOT NULL CHECK (amount_toman > 0),
  balance_after     BIGINT NOT NULL CHECK (balance_after >= 0),
  description       TEXT NOT NULL DEFAULT '',
  reference_type    VARCHAR(40) NOT NULL DEFAULT '',
  reference_id      VARCHAR(80) NOT NULL DEFAULT '',
  idempotency_key   VARCHAR(120) UNIQUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_transactions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS referrals (
  id              TEXT PRIMARY KEY,
  referrer_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_phone    VARCHAR(20) NOT NULL,
  friend_user_id  TEXT REFERENCES users(id) ON DELETE SET NULL,
  status          VARCHAR(24) NOT NULL DEFAULT 'invited'
                  CHECK (status IN ('invited', 'registered', 'rewarded')),
  reward_toman    BIGINT NOT NULL DEFAULT 0,
  rewarded_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (referrer_id, friend_phone)
);

-- 6. Loyalty Club
CREATE TABLE IF NOT EXISTS loyalty_accounts (
  user_id           TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  points_balance    INTEGER NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
  lifetime_points   INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_points >= 0),
  tier_slug         VARCHAR(40) NOT NULL DEFAULT 'bronze',
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS loyalty_ledger (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_type        VARCHAR(24) NOT NULL CHECK (entry_type IN ('earn', 'redeem', 'expire', 'adjust', 'bonus')),
  points_delta      INTEGER NOT NULL,
  balance_after     INTEGER NOT NULL CHECK (balance_after >= 0),
  reason_code       VARCHAR(64) NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  reference_id      VARCHAR(80) NOT NULL DEFAULT '',
  idempotency_key   VARCHAR(140) UNIQUE,
  expires_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_user ON loyalty_ledger (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_expires ON loyalty_ledger (expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS loyalty_birthdays (
  user_id         TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  jalali_year     SMALLINT NOT NULL,
  jalali_month    SMALLINT NOT NULL CHECK (jalali_month BETWEEN 1 AND 12),
  jalali_day      SMALLINT NOT NULL CHECK (jalali_day BETWEEN 1 AND 31),
  last_reward_year SMALLINT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS loyalty_tiers (
  slug          VARCHAR(40) PRIMARY KEY,
  title         VARCHAR(80) NOT NULL,
  min_points    INTEGER NOT NULL DEFAULT 0,
  multiplier    NUMERIC(4,2) NOT NULL DEFAULT 1.00,
  benefits      JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS loyalty_missions (
  id            TEXT PRIMARY KEY,
  slug          VARCHAR(80) NOT NULL UNIQUE,
  title         VARCHAR(160) NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  reward_points INTEGER NOT NULL DEFAULT 0,
  target_value  INTEGER NOT NULL DEFAULT 1,
  rule_config   JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS loyalty_rewards (
  id            TEXT PRIMARY KEY,
  title         VARCHAR(160) NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  cost_points   INTEGER NOT NULL CHECK (cost_points > 0),
  reward_type   VARCHAR(32) NOT NULL CHECK (reward_type IN ('coupon', 'free_shipping', 'wallet_credit', 'gift', 'manual')),
  reward_value  JSONB NOT NULL DEFAULT '{}'::jsonb,
  stock_qty     INTEGER,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS loyalty_redemptions (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reward_id     TEXT NOT NULL REFERENCES loyalty_rewards(id) ON DELETE RESTRICT,
  cost_points   INTEGER NOT NULL,
  status        VARCHAR(24) NOT NULL DEFAULT 'completed'
                CHECK (status IN ('pending', 'completed', 'cancelled', 'fulfilled')),
  result_meta   JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. CRM, In-App Notifications & FCM Push Devices
CREATE TABLE IF NOT EXISTS crm_notifications (
  id              TEXT PRIMARY KEY,
  user_id         TEXT REFERENCES users(id) ON DELETE CASCADE,
  target_segment  VARCHAR(64),
  notif_type      VARCHAR(32) NOT NULL DEFAULT 'general',
  title           VARCHAR(160) NOT NULL,
  body            TEXT NOT NULL,
  action_url      TEXT NOT NULL DEFAULT '',
  is_read         BOOLEAN NOT NULL DEFAULT FALSE,
  read_at         TIMESTAMPTZ,
  deleted_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_crm_notif_user ON crm_notifications (user_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS crm_notification_preferences (
  user_id         TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  push_enabled    BOOLEAN NOT NULL DEFAULT TRUE,
  offers_enabled  BOOLEAN NOT NULL DEFAULT TRUE,
  orders_enabled  BOOLEAN NOT NULL DEFAULT TRUE,
  loyalty_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS crm_automations (
  id              TEXT PRIMARY KEY,
  name            VARCHAR(160) NOT NULL,
  trigger_type    VARCHAR(48) NOT NULL,
  trigger_config  JSONB NOT NULL DEFAULT '{}'::jsonb,
  action_type     VARCHAR(48) NOT NULL,
  action_config   JSONB NOT NULL DEFAULT '{}'::jsonb,
  delay_minutes   INTEGER NOT NULL DEFAULT 0,
  max_per_user    INTEGER NOT NULL DEFAULT 1,
  is_active       BOOLEAN NOT NULL DEFAULT FALSE,
  run_count       INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS crm_automation_logs (
  id              TEXT PRIMARY KEY,
  automation_id   TEXT NOT NULL REFERENCES crm_automations(id) ON DELETE CASCADE,
  user_id         TEXT REFERENCES users(id) ON DELETE SET NULL,
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  status          VARCHAR(24) NOT NULL,
  detail          TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS push_devices (
  id            TEXT PRIMARY KEY,
  user_id       TEXT REFERENCES users(id) ON DELETE SET NULL,
  device_id     VARCHAR(128) NOT NULL UNIQUE,
  fcm_token     TEXT NOT NULL,
  platform      VARCHAR(24) NOT NULL DEFAULT 'android',
  app_version   VARCHAR(32) NOT NULL DEFAULT '',
  is_enabled    BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_push_devices_user ON push_devices (user_id);

-- 8. Safir Courier & Live Tracking
CREATE TABLE IF NOT EXISTS courier_users (
  id              TEXT PRIMARY KEY,
  user_id         TEXT REFERENCES users(id) ON DELETE SET NULL,
  username        VARCHAR(80) NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  full_name       VARCHAR(120) NOT NULL,
  phone           VARCHAR(20) NOT NULL DEFAULT '',
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  last_lat        DOUBLE PRECISION,
  last_lng        DOUBLE PRECISION,
  last_heading    DOUBLE PRECISION,
  last_speed      DOUBLE PRECISION,
  last_accuracy   DOUBLE PRECISION,
  last_seen_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS courier_missions (
  id              TEXT PRIMARY KEY,
  order_id        TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  courier_id      TEXT REFERENCES courier_users(id) ON DELETE SET NULL,
  status          VARCHAR(24) NOT NULL DEFAULT 'assigned'
                  CHECK (status IN ('assigned', 'departed', 'delivered', 'cancelled')),
  departed_at     TIMESTAMPTZ,
  delivered_at    TIMESTAMPTZ,
  delivered_lat   DOUBLE PRECISION,
  delivered_lng   DOUBLE PRECISION,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Support Tickets & Taraz Admin Operations
CREATE TABLE IF NOT EXISTS support_tickets (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id    TEXT REFERENCES orders(id) ON DELETE SET NULL,
  subject     VARCHAR(200) NOT NULL,
  status      VARCHAR(24) NOT NULL DEFAULT 'open'
              CHECK (status IN ('open', 'answered', 'closed')),
  priority    VARCHAR(16) NOT NULL DEFAULT 'normal',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ticket_messages (
  id          TEXT PRIMARY KEY,
  ticket_id   TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_role VARCHAR(16) NOT NULL CHECK (sender_role IN ('customer', 'admin')),
  body        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS taraz_tasks (
  id          TEXT PRIMARY KEY,
  title       VARCHAR(200) NOT NULL,
  status      VARCHAR(24) NOT NULL DEFAULT 'todo'
              CHECK (status IN ('todo', 'in_progress', 'done')),
  priority    VARCHAR(16) NOT NULL DEFAULT 'normal',
  due_at      TIMESTAMPTZ,
  notes       TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id            TEXT PRIMARY KEY,
  product_id    TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  delta_qty     INTEGER NOT NULL,
  reason        VARCHAR(80) NOT NULL,
  reference_id  VARCHAR(80) NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS finance_entries (
  id            TEXT PRIMARY KEY,
  entry_kind    VARCHAR(24) NOT NULL CHECK (entry_kind IN ('income', 'expense', 'purchase', 'refund')),
  amount_toman  BIGINT NOT NULL CHECK (amount_toman >= 0),
  title         VARCHAR(200) NOT NULL,
  meta          JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. AI Shopping Assistant Persistence & Daily Quotas
CREATE TABLE IF NOT EXISTS ai_chat_messages (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        VARCHAR(16) NOT NULL CHECK (role IN ('user', 'assistant')),
  content     TEXT NOT NULL,
  meta        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_chat_user ON ai_chat_messages (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_daily_usage (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  usage_date  DATE NOT NULL,
  msg_count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, usage_date)
);
