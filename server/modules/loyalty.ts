import crypto from 'node:crypto';
import { generateId } from '../core/crypto.ts';
import { query, withTransaction } from '../db/client.ts';

export interface LoyaltyRedemptionPreview {
  ok: boolean;
  pointsBalance: number;
  pointsToRedeem: number;
  discountToman: number;
  maxRedeemablePoints: number;
  pointValueToman: number;
  message: string;
}

export function computeRedemptionPreviewMath(params: {
  pointsBalance: number;
  requestedPoints: number;
  orderSubtotalToman: number;
  pointValueToman: number;
  maxPercentOfOrder: number;
}): LoyaltyRedemptionPreview {
  const balance = Math.max(0, Math.trunc(params.pointsBalance || 0));
  const valuePerPoint = Math.max(1, Math.trunc(params.pointValueToman || 100));
  const subtotal = Math.max(0, Math.trunc(params.orderSubtotalToman || 0));
  const maxPct = Math.min(100, Math.max(1, params.maxPercentOfOrder || 30));

  const maxDiscountByOrder = Math.floor((subtotal * maxPct) / 100);
  const maxPointsByOrder = Math.floor(maxDiscountByOrder / valuePerPoint);
  const maxRedeemablePoints = Math.min(balance, Math.max(0, maxPointsByOrder));
  const pointsToRedeem = Math.min(maxRedeemablePoints, Math.max(0, Math.trunc(params.requestedPoints || 0)));
  const discountToman = pointsToRedeem * valuePerPoint;

  return {
    ok: true,
    pointsBalance: balance,
    pointsToRedeem,
    discountToman,
    maxRedeemablePoints,
    pointValueToman: valuePerPoint,
    message:
      pointsToRedeem > 0
        ? `${pointsToRedeem.toLocaleString('fa-IR')} امتیاز معادل ${discountToman.toLocaleString('fa-IR')} تومان تخفیف است.`
        : 'مقدار امتیاز قابل استفاده برای این سفارش صفر است.',
  };
}

async function readLoyaltyRules() {
  try {
    const res = await query<{ value: Record<string, unknown> }>(
      "SELECT value FROM store_config WHERE key = 'loyalty_rules' LIMIT 1"
    );
    const val = res.rows[0]?.value || {};
    return {
      pointValueToman: Math.max(1, Number(val.point_value_toman ?? 100) || 100),
      maxPercentOfOrder: Math.min(100, Math.max(1, Number(val.max_redemption_percent ?? 30) || 30)),
      profileCompletionEnabled: Boolean(val.profile_completion_enabled ?? true),
      profileCompletionPoints: Math.max(0, Number(val.profile_completion_points ?? 50) || 0),
    };
  } catch {
    return {
      pointValueToman: 100,
      maxPercentOfOrder: 30,
      profileCompletionEnabled: true,
      profileCompletionPoints: 50,
    };
  }
}

export async function getLoyaltySummary(userId: string) {
  await query(
    'INSERT INTO loyalty_accounts (user_id, points_balance, lifetime_points) VALUES ($1, 0, 0) ON CONFLICT DO NOTHING',
    [userId]
  );

  const [acctRes, ledgerRes, tiersRes, rules] = await Promise.all([
    query<{
      points_balance: number;
      lifetime_points: number;
      tier_slug: string;
    }>(
      'SELECT points_balance, lifetime_points, tier_slug FROM loyalty_accounts WHERE user_id = $1 LIMIT 1',
      [userId]
    ),
    query<{
      id: string;
      entry_type: string;
      points_delta: number;
      balance_after: number;
      reason_code: string;
      description: string;
      expires_at: Date | null;
      created_at: Date;
    }>(
      `SELECT id, entry_type, points_delta, balance_after, reason_code, description, expires_at, created_at
       FROM loyalty_ledger
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 60`,
      [userId]
    ),
    query<{
      slug: string;
      title: string;
      min_points: number;
      multiplier: string;
      benefits: unknown[];
    }>('SELECT slug, title, min_points, multiplier, benefits FROM loyalty_tiers ORDER BY sort_order ASC, min_points ASC'),
    readLoyaltyRules(),
  ]);

  const acct = acctRes.rows[0] || { points_balance: 0, lifetime_points: 0, tier_slug: 'bronze' };
  return {
    ok: true,
    enabled: true,
    pointsBalance: Number(acct.points_balance || 0),
    lifetimePoints: Number(acct.lifetime_points || 0),
    tierSlug: acct.tier_slug || 'bronze',
    pointValueToman: rules.pointValueToman,
    profileCompletionEnabled: rules.profileCompletionEnabled,
    profileCompletionPoints: rules.profileCompletionPoints,
    tiers: tiersRes.rows.map((t) => ({
      slug: t.slug,
      title: t.title,
      minPoints: Number(t.min_points || 0),
      multiplier: Number(t.multiplier || 1),
      benefits: Array.isArray(t.benefits) ? t.benefits : [],
    })),
    ledger: ledgerRes.rows.map((r) => ({
      id: r.id,
      type: r.entry_type,
      points: Number(r.points_delta || 0),
      balanceAfter: Number(r.balance_after || 0),
      reasonCode: r.reason_code,
      description: r.description,
      expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : undefined,
      createdAt: new Date(r.created_at).toISOString(),
    })),
  };
}

export async function previewLoyaltyRedemption(
  userId: string,
  requestedPoints: number,
  orderSubtotalToman: number
): Promise<LoyaltyRedemptionPreview> {
  await query(
    'INSERT INTO loyalty_accounts (user_id, points_balance, lifetime_points) VALUES ($1, 0, 0) ON CONFLICT DO NOTHING',
    [userId]
  );
  const [acctRes, rules] = await Promise.all([
    query<{ points_balance: number }>(
      'SELECT points_balance FROM loyalty_accounts WHERE user_id = $1 LIMIT 1',
      [userId]
    ),
    readLoyaltyRules(),
  ]);
  return computeRedemptionPreviewMath({
    pointsBalance: Number(acctRes.rows[0]?.points_balance || 0),
    requestedPoints,
    orderSubtotalToman,
    pointValueToman: rules.pointValueToman,
    maxPercentOfOrder: rules.maxPercentOfOrder,
  });
}

export async function listLoyaltyMissions() {
  const res = await query<{
    id: string;
    slug: string;
    title: string;
    description: string;
    reward_points: number;
    target_value: number;
    rule_config: Record<string, unknown>;
  }>(
    `SELECT id, slug, title, description, reward_points, target_value, rule_config
     FROM loyalty_missions
     WHERE is_active = TRUE
     ORDER BY created_at DESC`
  );
  return res.rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    description: r.description,
    rewardPoints: Number(r.reward_points || 0),
    targetValue: Number(r.target_value || 1),
    ruleConfig: r.rule_config || {},
  }));
}

export async function listLoyaltyRewards() {
  const res = await query<{
    id: string;
    title: string;
    description: string;
    cost_points: number;
    reward_type: string;
    reward_value: Record<string, unknown>;
    stock_qty: number | null;
  }>(
    `SELECT id, title, description, cost_points, reward_type, reward_value, stock_qty
     FROM loyalty_rewards
     WHERE is_active = TRUE
     ORDER BY cost_points ASC`
  );
  return res.rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    costPoints: Number(r.cost_points || 0),
    rewardType: r.reward_type,
    rewardValue: r.reward_value || {},
    stockQty: r.stock_qty,
  }));
}

export async function listMyLoyaltyRedemptions(userId: string) {
  const res = await query<{
    id: string;
    reward_id: string;
    title: string;
    cost_points: number;
    status: string;
    result_meta: Record<string, unknown>;
    created_at: Date;
  }>(
    `SELECT d.id, d.reward_id, r.title, d.cost_points, d.status, d.result_meta, d.created_at
     FROM loyalty_redemptions d
     JOIN loyalty_rewards r ON r.id = d.reward_id
     WHERE d.user_id = $1
     ORDER BY d.created_at DESC
     LIMIT 50`,
    [userId]
  );
  return res.rows.map((r) => ({
    id: r.id,
    rewardId: r.reward_id,
    title: r.title,
    costPoints: Number(r.cost_points || 0),
    status: r.status,
    resultMeta: r.result_meta || {},
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function redeemLoyaltyReward(
  userId: string,
  rewardId: string
): Promise<{
  ok: boolean;
  status: number;
  message: string;
  redemptionId?: string;
  pointsBalance?: number;
  couponCode?: string;
}> {
  return withTransaction(async (client) => {
    const rewardRes = await client.query<{
      id: string;
      title: string;
      cost_points: number;
      reward_type: string;
      reward_value: Record<string, unknown>;
      stock_qty: number | null;
      is_active: boolean;
    }>(
      `SELECT id, title, cost_points, reward_type, reward_value, stock_qty, is_active
       FROM loyalty_rewards
       WHERE id = $1
       LIMIT 1
       FOR UPDATE`,
      [rewardId.trim()]
    );

    if (!rewardRes.rowCount || rewardRes.rowCount === 0 || !rewardRes.rows[0].is_active) {
      return { ok: false, status: 404, message: 'جایزه مورد نظر یافت نشد یا غیرفعال است.' };
    }
    const reward = rewardRes.rows[0];
    if (reward.stock_qty !== null && reward.stock_qty <= 0) {
      return { ok: false, status: 409, message: 'موجودی این جایزه به پایان رسیده است.' };
    }

    await client.query(
      'INSERT INTO loyalty_accounts (user_id, points_balance, lifetime_points) VALUES ($1, 0, 0) ON CONFLICT DO NOTHING',
      [userId]
    );
    const acctRes = await client.query<{ points_balance: number }>(
      'SELECT points_balance FROM loyalty_accounts WHERE user_id = $1 FOR UPDATE',
      [userId]
    );
    const balance = Number(acctRes.rows[0]?.points_balance || 0);
    const cost = Number(reward.cost_points || 0);
    if (balance < cost) {
      return { ok: false, status: 400, message: 'امتیاز شما برای دریافت این جایزه کافی نیست.' };
    }

    const redemptionId = generateId();
    const nextBalance = balance - cost;

    await client.query(
      'UPDATE loyalty_accounts SET points_balance = $2, updated_at = NOW() WHERE user_id = $1',
      [userId, nextBalance]
    );

    await client.query(
      `INSERT INTO loyalty_ledger
         (id, user_id, entry_type, points_delta, balance_after, reason_code, description, reference_id, idempotency_key)
       VALUES ($1, $2, 'redeem', $3, $4, 'reward_redeem', $5, $6, $7)`,
      [
        generateId(),
        userId,
        -cost,
        nextBalance,
        `دریافت جایزه: ${reward.title}`,
        redemptionId,
        `reward_redeem:${redemptionId}`,
      ]
    );

    if (reward.stock_qty !== null) {
      await client.query('UPDATE loyalty_rewards SET stock_qty = stock_qty - 1 WHERE id = $1', [
        reward.id,
      ]);
    }

    let generatedCoupon: string | undefined;
    const resultMeta: Record<string, unknown> = {};
    const val = reward.reward_value || {};

    if (reward.reward_type === 'coupon') {
      const code = `ZBL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const amount = Math.max(1000, Number(val.amount_toman ?? val.amount ?? 20_000));
      const expiresDays = Math.max(1, Number(val.expires_days ?? 30));
      const expiresAt = new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000);
      await client.query(
        `INSERT INTO coupons (id, code, discount_type, discount_value, min_order_toman, usage_limit, user_id, expires_at, is_active)
         VALUES ($1, $2, 'fixed', $3, $4, 1, $5, $6, TRUE)`,
        [generateId(), code, amount, Number(val.min_order_toman ?? 0), userId, expiresAt]
      );
      generatedCoupon = code;
      resultMeta.couponCode = code;
      resultMeta.amountToman = amount;
    } else if (reward.reward_type === 'wallet_credit') {
      const credit = Math.max(1000, Number(val.amount_toman ?? val.amount ?? 10_000));
      await client.query(
        'INSERT INTO wallet_accounts (user_id, balance_toman) VALUES ($1, 0) ON CONFLICT DO NOTHING',
        [userId]
      );
      const wRes = await client.query<{ balance_toman: string }>(
        'SELECT balance_toman FROM wallet_accounts WHERE user_id = $1 FOR UPDATE',
        [userId]
      );
      const nextWallet = Number(wRes.rows[0]?.balance_toman || 0) + credit;
      await client.query(
        'UPDATE wallet_accounts SET balance_toman = $2, updated_at = NOW() WHERE user_id = $1',
        [userId, nextWallet]
      );
      await client.query(
        `INSERT INTO wallet_transactions
           (id, user_id, tx_type, amount_toman, balance_after, description, reference_type, reference_id, idempotency_key)
         VALUES ($1, $2, 'credit', $3, $4, $5, 'admin', $6, $7)`,
        [
          generateId(),
          userId,
          credit,
          nextWallet,
          `اعتبار هدیه باشگاه مشتریان: ${reward.title}`,
          redemptionId,
          `reward_wallet:${redemptionId}`,
        ]
      );
      resultMeta.walletCreditToman = credit;
    }

    await client.query(
      `INSERT INTO loyalty_redemptions (id, user_id, reward_id, cost_points, status, result_meta)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        redemptionId,
        userId,
        reward.id,
        cost,
        reward.reward_type === 'manual' ? 'pending' : 'completed',
        JSON.stringify(resultMeta),
      ]
    );

    return {
      ok: true,
      status: 201,
      redemptionId,
      pointsBalance: nextBalance,
      couponCode: generatedCoupon,
      message: generatedCoupon
        ? `جایزه دریافت شد! کد تخفیف اختصاصی شما: ${generatedCoupon}`
        : `جایزه «${reward.title}» با موفقیت برای شما ثبت شد.`,
    };
  });
}
