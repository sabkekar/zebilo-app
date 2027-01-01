import { Router } from 'express';
import { z } from 'zod';
import { optionalPgAuth, requirePgAuth } from '../core/authMiddleware.ts';
import {
  clearAllUserNotifications,
  deleteSingleNotification,
  getNotificationPreferences,
  listUserNotifications,
  markNotificationRead,
  registerPushDevice,
  unregisterPushDevice,
  updateNotificationPreferences,
} from '../modules/crm.ts';
import {
  getLoyaltySummary,
  listLoyaltyMissions,
  listLoyaltyRewards,
  listMyLoyaltyRedemptions,
  previewLoyaltyRedemption,
  redeemLoyaltyReward,
} from '../modules/loyalty.ts';
import { createReferralInvite, getWalletSummaryForUser } from '../modules/wallet.ts';

const referralSchema = z.object({
  friendPhone: z.string().min(8).max(24),
});

const previewRedemptionSchema = z.object({
  points: z.number().finite().min(0).max(10_000_000),
  subtotal: z.number().finite().min(0).max(500_000_000),
});

const notifPrefsSchema = z.object({
  pushEnabled: z.boolean().optional(),
  offersEnabled: z.boolean().optional(),
  ordersEnabled: z.boolean().optional(),
  loyaltyEnabled: z.boolean().optional(),
});

const pushRegisterSchema = z.object({
  fcm_token: z.string().min(20).max(4096),
  device_id: z.string().min(4).max(128),
  platform: z.string().max(24).optional(),
  appVersion: z.string().max(32).optional(),
  consent: z.boolean().optional(),
});

const pushUnregisterSchema = z.object({
  device_id: z.string().min(4).max(128),
});

export function createPhase3PostgresRouter(): Router {
  const router = Router();

  // --- Wallet & Referrals ---
  router.get('/api/store/wallet', requirePgAuth, async (req, res) => {
    try {
      const summary = await getWalletSummaryForUser(req.pgAuth!.sub);
      res.json({ ok: true, ...summary });
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در دریافت اطلاعات کیف پول.' });
    }
  });

  router.get('/api/store/referrals', requirePgAuth, async (req, res) => {
    try {
      const summary = await getWalletSummaryForUser(req.pgAuth!.sub);
      res.json({
        ok: true,
        referrals: summary.referrals,
        referralConfig: summary.referralConfig,
        balance: summary.balance,
      });
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در دریافت لیست دعوت دوستان.' });
    }
  });

  router.post('/api/store/referrals', requirePgAuth, async (req, res) => {
    const parsed = referralSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'شماره موبایل دوست معتبر نیست.' });
      return;
    }
    try {
      const result = await createReferralInvite(
        req.pgAuth!.sub,
        req.pgAuth!.phone,
        parsed.data.friendPhone
      );
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در ثبت دعوت دوست.' });
    }
  });

  // --- Loyalty Club ---
  router.get('/api/store/loyalty', requirePgAuth, async (req, res) => {
    try {
      res.json(await getLoyaltySummary(req.pgAuth!.sub));
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در دریافت اطلاعات باشگاه مشتریان.' });
    }
  });

  router.post('/api/store/loyalty/preview-redemption', requirePgAuth, async (req, res) => {
    const parsed = previewRedemptionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'مقدار امتیاز یا مبلغ سفارش معتبر نیست.' });
      return;
    }
    try {
      const preview = await previewLoyaltyRedemption(
        req.pgAuth!.sub,
        parsed.data.points,
        parsed.data.subtotal
      );
      res.json(preview);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در محاسبه تبدیل امتیاز.' });
    }
  });

  router.get('/api/store/loyalty/tiers', requirePgAuth, async (req, res) => {
    try {
      const summary = await getLoyaltySummary(req.pgAuth!.sub);
      res.json({ ok: true, tierSlug: summary.tierSlug, tiers: summary.tiers });
    } catch {
      res.status(503).json({ ok: false, tiers: [] });
    }
  });

  router.get('/api/store/loyalty/missions', requirePgAuth, async (_req, res) => {
    try {
      res.json({ ok: true, missions: await listLoyaltyMissions() });
    } catch {
      res.status(503).json({ ok: false, missions: [] });
    }
  });

  router.get('/api/store/loyalty/rewards', requirePgAuth, async (_req, res) => {
    try {
      res.json({ ok: true, rewards: await listLoyaltyRewards() });
    } catch {
      res.status(503).json({ ok: false, rewards: [] });
    }
  });

  router.post('/api/store/loyalty/rewards/:id/redeem', requirePgAuth, async (req, res) => {
    try {
      const result = await redeemLoyaltyReward(req.pgAuth!.sub, String(req.params.id || ''));
      res.status(result.status).json(result);
    } catch {
      res.status(503).json({ ok: false, message: 'خطا در دریافت جایزه.' });
    }
  });

  router.get('/api/store/loyalty/my-rewards', requirePgAuth, async (req, res) => {
    try {
      res.json({ ok: true, rewards: await listMyLoyaltyRedemptions(req.pgAuth!.sub) });
    } catch {
      res.status(503).json({ ok: false, rewards: [] });
    }
  });

  // --- CRM Notifications (with single & clear-all delete) ---
  router.get('/api/store/crm/notifications', requirePgAuth, async (req, res) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 50;
      const notifications = await listUserNotifications(req.pgAuth!.sub, limit);
      res.json({ ok: true, notifications });
    } catch {
      res.status(503).json({ ok: false, notifications: [] });
    }
  });

  router.post('/api/store/crm/notifications/:id/read', requirePgAuth, async (req, res) => {
    try {
      const ok = await markNotificationRead(req.pgAuth!.sub, String(req.params.id || ''));
      res.status(ok ? 200 : 404).json({ ok });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  router.delete('/api/store/crm/notifications/:id', requirePgAuth, async (req, res) => {
    try {
      const ok = await deleteSingleNotification(req.pgAuth!.sub, String(req.params.id || ''));
      res.status(ok ? 200 : 404).json({ ok });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  router.delete('/api/store/crm/notifications', requirePgAuth, async (req, res) => {
    try {
      const deletedCount = await clearAllUserNotifications(req.pgAuth!.sub);
      res.json({ ok: true, deletedCount });
    } catch {
      res.status(503).json({ ok: false, deletedCount: 0 });
    }
  });

  router.get('/api/store/crm/notification-preferences', requirePgAuth, async (req, res) => {
    try {
      res.json(await getNotificationPreferences(req.pgAuth!.sub));
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  router.post('/api/store/crm/notification-preferences', requirePgAuth, async (req, res) => {
    const parsed = notifPrefsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'تنظیمات اعلان معتبر نیست.' });
      return;
    }
    try {
      res.json(await updateNotificationPreferences(req.pgAuth!.sub, parsed.data));
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  // --- Push Devices (replaces separate zebilo-push WP plugin) ---
  router.post('/api/store/push/register', optionalPgAuth, async (req, res) => {
    const parsed = pushRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, success: false, message: 'توکن دستگاه معتبر نیست.' });
      return;
    }
    try {
      const result = await registerPushDevice({
        userId: req.pgAuth?.sub ?? null,
        deviceId: parsed.data.device_id,
        fcmToken: parsed.data.fcm_token,
        platform: parsed.data.platform,
        appVersion: parsed.data.appVersion,
        isEnabled: parsed.data.consent !== false,
      });
      res.json(result);
    } catch {
      res.status(503).json({ ok: false, success: false });
    }
  });

  router.post('/api/store/push/unregister', optionalPgAuth, async (req, res) => {
    const parsed = pushUnregisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, success: false });
      return;
    }
    try {
      res.json(await unregisterPushDevice(parsed.data.device_id, req.pgAuth?.sub ?? null));
    } catch {
      res.status(503).json({ ok: false, success: false });
    }
  });

  router.get('/api/store/push/notifications', requirePgAuth, async (req, res) => {
    try {
      const perPage = req.query.per_page ? Number(req.query.per_page) : 40;
      const notifications = await listUserNotifications(req.pgAuth!.sub, perPage);
      res.json({ ok: true, notifications });
    } catch {
      res.status(503).json({ ok: false, notifications: [] });
    }
  });

  return router;
}
