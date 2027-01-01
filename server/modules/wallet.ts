import {
  buildInviteMessage,
  normalizeIranPhone,
  validateReferralPhone,
  type ReferralConfig,
  type ReferralEntry,
  type WalletSummary,
  type WalletTransaction,
} from '../../src/lib/storeLogic.ts';
import { SEED_REFERRAL_CONFIG } from '../../src/data/seedCatalog.ts';
import { generateId } from '../core/crypto.ts';
import { query } from '../db/client.ts';

async function loadReferralConfig(): Promise<ReferralConfig> {
  try {
    const res = await query<{ value: Partial<ReferralConfig> }>(
      "SELECT value FROM store_config WHERE key = 'referral_config' LIMIT 1"
    );
    if (res.rowCount && res.rowCount > 0 && res.rows[0].value) {
      return {
        ...SEED_REFERRAL_CONFIG,
        ...res.rows[0].value,
      };
    }
  } catch {
    // Fallback to baseline defaults
  }
  return SEED_REFERRAL_CONFIG;
}

export async function getWalletSummaryForUser(userId: string): Promise<WalletSummary> {
  await query(
    'INSERT INTO wallet_accounts (user_id, balance_toman) VALUES ($1, 0) ON CONFLICT DO NOTHING',
    [userId]
  );

  const [balRes, txRes, refRes, referralConfig] = await Promise.all([
    query<{ balance_toman: string }>(
      'SELECT balance_toman FROM wallet_accounts WHERE user_id = $1 LIMIT 1',
      [userId]
    ),
    query<{
      id: string;
      tx_type: string;
      amount_toman: string;
      description: string;
      reference_type: string;
      created_at: Date;
    }>(
      `SELECT id, tx_type, amount_toman, description, reference_type, created_at
       FROM wallet_transactions
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 60`,
      [userId]
    ),
    query<{
      id: string;
      friend_phone: string;
      status: 'invited' | 'registered' | 'rewarded';
      reward_toman: string;
      created_at: Date;
    }>(
      `SELECT id, friend_phone, status, reward_toman, created_at
       FROM referrals
       WHERE referrer_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [userId]
    ),
    loadReferralConfig(),
  ]);

  const transactions: WalletTransaction[] = txRes.rows.map((r) => {
    const isDebit = r.tx_type === 'debit';
    const sourceMap: Record<string, WalletTransaction['source']> = {
      order: 'order',
      order_cancel: 'refund',
      cashback: 'cashback',
      referral: 'referral',
      signup: 'signup',
    };
    return {
      id: r.id,
      type: isDebit ? 'debit' : 'credit',
      amount: Number(r.amount_toman || 0),
      reason: r.description || (isDebit ? 'برداشت از کیف پول' : 'واریز به کیف پول'),
      source: sourceMap[r.reference_type] || (r.tx_type === 'refund' ? 'refund' : 'admin'),
      createdAt: new Date(r.created_at).toISOString(),
    };
  });

  const referrals: ReferralEntry[] = refRes.rows.map((r) => ({
    id: r.id,
    friendPhone: r.friend_phone,
    status: r.status,
    rewardAmount: Number(r.reward_toman || 0),
    createdAt: new Date(r.created_at).toISOString(),
  }));

  return {
    balance: Number(balRes.rows[0]?.balance_toman || 0),
    transactions,
    referralConfig,
    referrals,
  };
}

export async function createReferralInvite(
  userId: string,
  userPhone: string,
  rawFriendPhone: string
): Promise<{
  ok: boolean;
  status: number;
  message?: string;
  referral?: ReferralEntry;
  referralConfig?: ReferralConfig;
  inviteMessage?: string;
}> {
  const check = validateReferralPhone(rawFriendPhone, userPhone);
  if (!check.ok) {
    return { ok: false, status: 400, message: check.message };
  }
  const friendPhone = normalizeIranPhone(check.phone);

  const dup = await query<{ id: string }>(
    'SELECT id FROM referrals WHERE friend_phone = $1 LIMIT 1',
    [friendPhone]
  );
  if (dup.rowCount && dup.rowCount > 0) {
    return {
      ok: false,
      status: 409,
      message: 'این شماره موبایل قبلاً در لیست دعوت‌ها ثبت شده است.',
    };
  }

  const existingUser = await query<{ id: string }>(
    'SELECT id FROM users WHERE phone = $1 LIMIT 1',
    [friendPhone]
  );
  const id = generateId();
  const status: ReferralEntry['status'] =
    existingUser.rowCount && existingUser.rowCount > 0 ? 'registered' : 'invited';

  await query(
    `INSERT INTO referrals (id, referrer_id, friend_phone, friend_user_id, status, reward_toman)
     VALUES ($1, $2, $3, $4, $5, 0)`,
    [id, userId, friendPhone, existingUser.rows[0]?.id ?? null, status]
  );

  const referralConfig = await loadReferralConfig();
  return {
    ok: true,
    status: 201,
    referral: {
      id,
      friendPhone,
      status,
      rewardAmount: 0,
      createdAt: new Date().toISOString(),
    },
    referralConfig,
    inviteMessage: buildInviteMessage(referralConfig.inviteTemplate, referralConfig.downloadUrl),
  };
}
