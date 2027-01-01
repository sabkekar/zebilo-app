import {
  computeProfileCompletion,
  getJalaliMonthMaxDays,
  isRealUserEmail,
  PROFILE_INTEREST_OPTIONS,
  type ExtendedProfileData,
  type ProfileBirthdayValue,
  type ProfileGender,
  type ProfileHouseholdSize,
  type ProfileInterestSlug,
} from '../../src/lib/storeLogic.ts';
import { generateId } from '../core/crypto.ts';
import { query, withTransaction } from '../db/client.ts';

const VALID_GENDERS = new Set<ProfileGender>(['', 'male', 'female', 'unspecified']);
const VALID_HOUSEHOLDS = new Set<ProfileHouseholdSize>(['', '1', '2', '3_4', '5_plus']);
const VALID_INTERESTS = new Set<ProfileInterestSlug>(
  PROFILE_INTEREST_OPTIONS.map((item) => item.slug)
);

interface LoyaltyProfileRewardConfig {
  enabled: boolean;
  points: number;
}

async function readProfileRewardConfig(
  execQuery: (text: string, params?: unknown[]) => Promise<{ rows: Array<{ value: Record<string, unknown> }>; rowCount: number | null }>
): Promise<LoyaltyProfileRewardConfig> {
  const res = await execQuery(
    "SELECT value FROM store_config WHERE key = 'loyalty_rules' LIMIT 1"
  );
  if (!res.rowCount || res.rowCount === 0) {
    return { enabled: true, points: 50 };
  }
  const val = res.rows[0].value || {};
  return {
    enabled: Boolean(val.profile_completion_enabled ?? true),
    points: Math.max(0, Math.min(100_000, Number(val.profile_completion_points ?? 50) || 0)),
  };
}

export async function getExtendedProfile(userId: string): Promise<ExtendedProfileData | null> {
  const res = await query<{
    full_name: string;
    email: string | null;
    gender: ProfileGender | null;
    household_size: ProfileHouseholdSize | null;
    interests: ProfileInterestSlug[] | null;
    birth_jalali_year: number | null;
    birth_jalali_month: number | null;
    birth_jalali_day: number | null;
    reward_claimed_at: Date | null;
    has_mapped_address: boolean;
  }>(
    `SELECT u.full_name, u.email,
            p.gender, p.household_size, p.interests,
            p.birth_jalali_year, p.birth_jalali_month, p.birth_jalali_day,
            p.reward_claimed_at,
            EXISTS (
              SELECT 1 FROM addresses a
              WHERE a.user_id = u.id AND a.lat IS NOT NULL AND a.lng IS NOT NULL
            ) AS has_mapped_address
     FROM users u
     LEFT JOIN user_profiles_extended p ON p.user_id = u.id
     WHERE u.id = $1 AND u.is_active = TRUE
     LIMIT 1`,
    [userId]
  );

  if (!res.rowCount || res.rowCount === 0) return null;
  const row = res.rows[0];
  const rewardCfg = await readProfileRewardConfig(query);

  const birthday: ProfileBirthdayValue | null =
    row.birth_jalali_year && row.birth_jalali_month && row.birth_jalali_day
      ? {
          year: row.birth_jalali_year,
          month: row.birth_jalali_month,
          day: row.birth_jalali_day,
          calendarType: 'jalali',
        }
      : null;

  const interests = Array.isArray(row.interests)
    ? row.interests.filter((s) => VALID_INTERESTS.has(s))
    : [];

  const gender: ProfileGender = row.gender && VALID_GENDERS.has(row.gender) ? row.gender : '';
  const householdSize: ProfileHouseholdSize =
    row.household_size && VALID_HOUSEHOLDS.has(row.household_size) ? row.household_size : '';

  const completion = computeProfileCompletion({
    name: row.full_name,
    email: row.email || '',
    birthday,
    hasMappedAddress: Boolean(row.has_mapped_address),
    gender,
    householdSize,
    interests,
  });

  return {
    ok: true,
    name: row.full_name,
    email: row.email || '',
    gender,
    householdSize,
    interests,
    birthday,
    birthdayLocked: Boolean(birthday),
    birthdayChangesLeft: birthday ? 0 : 1,
    hasMappedAddress: Boolean(row.has_mapped_address),
    completionPercent: completion.percent,
    missingFields: completion.missingFields,
    rewardEnabled: rewardCfg.enabled && rewardCfg.points > 0,
    rewardPoints: rewardCfg.points,
    rewardClaimed: Boolean(row.reward_claimed_at),
  };
}

export interface SaveExtendedProfileInput {
  name?: string;
  email?: string;
  gender?: string;
  householdSize?: string;
  interests?: unknown;
  birthday?: { year?: number; month?: number; day?: number } | null;
}

export async function saveExtendedProfile(
  userId: string,
  input: SaveExtendedProfileInput
): Promise<{ ok: boolean; status: number; data?: ExtendedProfileData; message?: string }> {
  return withTransaction(async (client) => {
    const userRes = await client.query<{
      id: string;
      full_name: string;
      email: string | null;
    }>('SELECT id, full_name, email FROM users WHERE id = $1 AND is_active = TRUE FOR UPDATE', [
      userId,
    ]);

    if (!userRes.rowCount || userRes.rowCount === 0) {
      return { ok: false, status: 404, message: 'کاربر یافت نشد.' };
    }

    const user = userRes.rows[0];
    let nextName = user.full_name;
    let nextEmail = user.email || '';

    if (typeof input.name === 'string') {
      const cleaned = input.name.replace(/\s+/g, ' ').trim();
      if (cleaned.length >= 2 && cleaned.length <= 80) {
        nextName = cleaned;
      }
    }

    if (typeof input.email === 'string') {
      const cleaned = input.email.trim().toLowerCase();
      if (cleaned.length === 0) {
        nextEmail = '';
      } else if (isRealUserEmail(cleaned)) {
        nextEmail = cleaned;
      } else {
        return { ok: false, status: 400, message: 'فرمت ایمیل وارد شده معتبر نیست.' };
      }
    }

    await client.query(
      'UPDATE users SET full_name = $2, email = $3, updated_at = NOW() WHERE id = $1',
      [userId, nextName, nextEmail || null]
    );

    const extRes = await client.query<{
      gender: ProfileGender;
      household_size: ProfileHouseholdSize;
      interests: ProfileInterestSlug[];
      birth_jalali_year: number | null;
      birth_jalali_month: number | null;
      birth_jalali_day: number | null;
      reward_claimed_at: Date | null;
    }>(
      `INSERT INTO user_profiles_extended (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
       RETURNING gender, household_size, interests,
                 birth_jalali_year, birth_jalali_month, birth_jalali_day, reward_claimed_at`,
      [userId]
    );
    const current = extRes.rows[0];

    const nextGender: ProfileGender =
      typeof input.gender === 'string' && VALID_GENDERS.has(input.gender as ProfileGender)
        ? (input.gender as ProfileGender)
        : current.gender;

    const nextHousehold: ProfileHouseholdSize =
      typeof input.householdSize === 'string' &&
      VALID_HOUSEHOLDS.has(input.householdSize as ProfileHouseholdSize)
        ? (input.householdSize as ProfileHouseholdSize)
        : current.household_size;

    const nextInterests: ProfileInterestSlug[] = Array.isArray(input.interests)
      ? Array.from(
          new Set(
            input.interests
              .map((s) => String(s || '').trim() as ProfileInterestSlug)
              .filter((s) => VALID_INTERESTS.has(s))
          )
        )
      : Array.isArray(current.interests)
        ? current.interests
        : [];

    let birthYear = current.birth_jalali_year;
    let birthMonth = current.birth_jalali_month;
    let birthDay = current.birth_jalali_day;

    if (input.birthday && typeof input.birthday === 'object') {
      const y = Number(input.birthday.year || 0);
      const m = Number(input.birthday.month || 0);
      const d = Number(input.birthday.day || 0);
      if (y > 0 && m >= 1 && m <= 12 && d >= 1) {
        const maxDay = getJalaliMonthMaxDays(y, m);
        if (y < 1300 || y > 1405 || d > maxDay) {
          return { ok: false, status: 400, message: 'تاریخ تولد شمسی وارد شده معتبر نیست.' };
        }
        birthYear = y;
        birthMonth = m;
        birthDay = d;

        await client.query(
          `INSERT INTO loyalty_birthdays (user_id, jalali_year, jalali_month, jalali_day, updated_at)
           VALUES ($1, $2, $3, $4, NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             jalali_year = EXCLUDED.jalali_year,
             jalali_month = EXCLUDED.jalali_month,
             jalali_day = EXCLUDED.jalali_day,
             updated_at = NOW()`,
          [userId, y, m, d]
        );
      }
    }

    const addrCheck = await client.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM addresses
         WHERE user_id = $1 AND lat IS NOT NULL AND lng IS NOT NULL
       ) AS exists`,
      [userId]
    );
    const hasMappedAddress = Boolean(addrCheck.rows[0]?.exists);

    const birthday: ProfileBirthdayValue | null =
      birthYear && birthMonth && birthDay
        ? { year: birthYear, month: birthMonth, day: birthDay, calendarType: 'jalali' }
        : null;

    const completion = computeProfileCompletion({
      name: nextName,
      email: nextEmail,
      birthday,
      hasMappedAddress,
      gender: nextGender,
      householdSize: nextHousehold,
      interests: nextInterests,
    });

    await client.query(
      `UPDATE user_profiles_extended
       SET gender = $2,
           household_size = $3,
           interests = $4::jsonb,
           birth_jalali_year = $5,
           birth_jalali_month = $6,
           birth_jalali_day = $7,
           completion_percent = $8,
           updated_at = NOW()
       WHERE user_id = $1`,
      [
        userId,
        nextGender,
        nextHousehold,
        JSON.stringify(nextInterests),
        birthYear,
        birthMonth,
        birthDay,
        completion.percent,
      ]
    );

    // One-time atomic loyalty reward when profile reaches 100%
    const rewardCfg = await readProfileRewardConfig((t, p) => client.query(t, p));
    let rewardAwarded = false;
    let awardedPoints = 0;

    if (
      completion.percent >= 100 &&
      !current.reward_claimed_at &&
      rewardCfg.enabled &&
      rewardCfg.points > 0
    ) {
      const idempKey = `profile_completion:${userId}`;
      await client.query(
        'INSERT INTO loyalty_accounts (user_id, points_balance, lifetime_points) VALUES ($1, 0, 0) ON CONFLICT DO NOTHING',
        [userId]
      );
      const acctRes = await client.query<{ points_balance: number; lifetime_points: number }>(
        'SELECT points_balance, lifetime_points FROM loyalty_accounts WHERE user_id = $1 FOR UPDATE',
        [userId]
      );
      const nextBalance = Number(acctRes.rows[0]?.points_balance || 0) + rewardCfg.points;
      const nextLifetime = Number(acctRes.rows[0]?.lifetime_points || 0) + rewardCfg.points;

      const ledgerRes = await client.query(
        `INSERT INTO loyalty_ledger
           (id, user_id, entry_type, points_delta, balance_after, reason_code, description, idempotency_key)
         VALUES ($1, $2, 'bonus', $3, $4, 'profile_completion', 'امتیاز هدیه تکمیل پروفایل کاربری', $5)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [generateId(), userId, rewardCfg.points, nextBalance, idempKey]
      );

      if (ledgerRes.rowCount && ledgerRes.rowCount > 0) {
        await client.query(
          `UPDATE loyalty_accounts
           SET points_balance = $2, lifetime_points = $3, updated_at = NOW()
           WHERE user_id = $1`,
          [userId, nextBalance, nextLifetime]
        );
        await client.query(
          `UPDATE user_profiles_extended
           SET reward_claimed_at = NOW(), reward_points_awarded = $2
           WHERE user_id = $1`,
          [userId, rewardCfg.points]
        );
        rewardAwarded = true;
        awardedPoints = rewardCfg.points;
      }
    }

    return {
      ok: true,
      status: 200,
      data: {
        ok: true,
        name: nextName,
        email: nextEmail,
        gender: nextGender,
        householdSize: nextHousehold,
        interests: nextInterests,
        birthday,
        birthdayLocked: Boolean(birthday),
        birthdayChangesLeft: birthday ? 0 : 1,
        hasMappedAddress,
        completionPercent: completion.percent,
        missingFields: completion.missingFields,
        rewardEnabled: rewardCfg.enabled && rewardCfg.points > 0,
        rewardPoints: rewardCfg.points,
        rewardClaimed: Boolean(current.reward_claimed_at) || rewardAwarded,
        rewardAwarded,
        awardedPoints,
        message: rewardAwarded
          ? `پروفایل با موفقیت تکمیل شد و ${awardedPoints} امتیاز باشگاه مشتریان به حساب شما اضافه شد.`
          : 'اطلاعات پروفایل با موفقیت ذخیره شد.',
      },
    };
  });
}
