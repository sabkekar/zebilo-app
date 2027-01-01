import { isValidCoordinatePair, type DeliveryAddress } from '../../src/lib/storeLogic.ts';
import { generateId } from '../core/crypto.ts';
import { query, withTransaction } from '../db/client.ts';

export async function listUserAddresses(userId: string): Promise<DeliveryAddress[]> {
  const res = await query<{
    id: string;
    label: string;
    full_address: string;
    city: string;
    postal_code: string;
    lat: number | null;
    lng: number | null;
    is_default: boolean;
  }>(
    `SELECT id, label, full_address, city, postal_code, lat, lng, is_default
     FROM addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, updated_at DESC`,
    [userId]
  );
  return res.rows.map((row) => ({
    id: row.id,
    label: row.label || 'آدرس',
    addressLine: row.full_address,
    city: row.city || '',
    postalCode: row.postal_code || undefined,
    lat: row.lat ?? undefined,
    lng: row.lng ?? undefined,
    isDefault: row.is_default,
  }));
}

export async function saveUserAddresses(
  userId: string,
  incoming: DeliveryAddress[]
): Promise<DeliveryAddress[]> {
  const sanitized = incoming
    .slice(0, 20)
    .map((addr) => {
      const addressLine = String(addr.addressLine || '').trim().slice(0, 500);
      const hasCoords = isValidCoordinatePair(addr.lat, addr.lng);
      return {
        id:
          typeof addr.id === 'string' && addr.id.trim().length > 0 && addr.id.length <= 64
            ? addr.id.trim()
            : generateId(),
        label: String(addr.label || 'آدرس').trim().slice(0, 64),
        addressLine,
        city: String(addr.city || '').trim().slice(0, 80),
        postalCode: String(addr.postalCode || '').replace(/\D/g, '').slice(0, 20),
        lat: hasCoords ? Number(addr.lat) : null,
        lng: hasCoords ? Number(addr.lng) : null,
        isDefault: Boolean(addr.isDefault),
      };
    })
    .filter((a) => a.addressLine.length >= 4);

  // Ensure exactly one default address when list is non-empty
  if (sanitized.length > 0 && !sanitized.some((a) => a.isDefault)) {
    sanitized[0].isDefault = true;
  } else {
    let seenDefault = false;
    for (const addr of sanitized) {
      if (addr.isDefault && seenDefault) addr.isDefault = false;
      if (addr.isDefault) seenDefault = true;
    }
  }

  await withTransaction(async (client) => {
    await client.query('DELETE FROM addresses WHERE user_id = $1', [userId]);
    for (const addr of sanitized) {
      await client.query(
        `INSERT INTO addresses (id, user_id, label, full_address, city, postal_code, lat, lng, is_default, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
         ON CONFLICT (id) DO UPDATE SET
           label = EXCLUDED.label,
           full_address = EXCLUDED.full_address,
           city = EXCLUDED.city,
           postal_code = EXCLUDED.postal_code,
           lat = EXCLUDED.lat,
           lng = EXCLUDED.lng,
           is_default = EXCLUDED.is_default,
           updated_at = NOW()
         WHERE addresses.user_id = $2`,
        [
          addr.id,
          userId,
          addr.label,
          addr.addressLine,
          addr.city,
          addr.postalCode,
          addr.lat,
          addr.lng,
          addr.isDefault,
        ]
      );
    }
  });

  return listUserAddresses(userId);
}
