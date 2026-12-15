import {Hono} from 'hono';
import {z} from 'zod';
import type {AppDeps, AppEnv} from '../deps.js';
import {AppError} from '../lib/errors.js';
import {profilePatchSchema, profilePatchToUserPatch, validationDetails} from '../lib/profile.js';
import {requireAuth} from '../middleware/auth.js';
import {loyaltySummary} from '../services/loyalty.service.js';
import type {SessionServiceDeps} from '../services/session.service.js';
import {addressDto, enquiryDto, loyaltyDto, profileDto} from './dto.js';

const addressSchema = z.object({
  label: z.string().trim().max(60, 'Use at most 60 characters.').optional(),
  full_name: z.string().trim().min(1, 'Enter the recipient name.').max(160, 'Use at most 160 characters.'),
  phone: z.string().trim().max(50, 'Use at most 50 characters.').optional(),
  line1: z.string().trim().min(1, 'Enter the address.').max(160, 'Use at most 160 characters.'),
  line2: z.string().trim().max(160, 'Use at most 160 characters.').optional(),
  city: z.string().trim().min(1, 'Enter the city.').max(100, 'Use at most 100 characters.'),
  region: z.string().trim().max(100, 'Use at most 100 characters.').optional(),
  postal_code: z.string().trim().max(20, 'Use at most 20 characters.').optional(),
  country: z.string().trim().min(1, 'Enter the country.').max(100, 'Use at most 100 characters.'),
});

const addressPatchSchema = addressSchema.partial();

/**
 * The enquiry bag.
 *
 * The site keeps the selection in the browser; the account makes it portable.
 * Product and variant ids are catalogue slugs — the catalogue itself still
 * lives in the frontend, so the server checks the shape, not the catalogue.
 */
const catalogueId = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9-]+$/, 'Use a valid catalogue id.');

const cartSchema = z.object({
  items: z
    .array(
      z.object({
        product: catalogueId,
        variant: catalogueId,
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .max(200),
});

const wishlistSchema = z.object({product_id: catalogueId});

const preferenceSchema = z.object({
  country: z.string().trim().min(1).max(100),
  currency: z.string().trim().min(1).max(8),
  language: z.string().trim().min(1).max(16),
});

export function createAccountRoutes(deps: AppDeps, sessions: SessionServiceDeps) {
  const app = new Hono<AppEnv>();
  const auth = requireAuth({store: deps.store, sessions});

  // ── profile ─────────────────────────────────────────────────────────────
  app.get('/profile', auth, async c => {
    return c.json({profile: profileDto(c.get('user'))});
  });

  app.patch('/profile', auth, async c => {
    const body = await readJson(c);
    const parsed = profilePatchSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('validation_failed', 'Please check the details you entered.', {
        details: validationDetails(parsed.error),
      });
    }

    const user = await deps.store.updateUser(c.get('user').id, profilePatchToUserPatch(parsed.data));
    return c.json({profile: profileDto(user)});
  });

  // ── addresses ───────────────────────────────────────────────────────────
  app.get('/addresses', auth, async c => {
    const user = c.get('user');
    const addresses = await deps.store.listAddresses(user.id);
    return c.json({
      addresses: addresses.map(address => addressDto(address, address.id === user.defaultAddressId)),
    });
  });

  app.post('/addresses', auth, async c => {
    const body = await readJson(c);
    const parsed = addressSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('validation_failed', 'Please check the address you entered.', {
        details: validationDetails(parsed.error),
      });
    }

    const user = c.get('user');
    const address = await deps.store.createAddress({
      userId: user.id,
      label: parsed.data.label ?? null,
      fullName: parsed.data.full_name,
      phone: parsed.data.phone ?? null,
      line1: parsed.data.line1,
      line2: parsed.data.line2 ?? null,
      city: parsed.data.city,
      region: parsed.data.region ?? null,
      postalCode: parsed.data.postal_code ?? null,
      country: parsed.data.country,
    });

    // The first address a customer saves is their default.
    const existing = await deps.store.listAddresses(user.id);
    if (!user.defaultAddressId && existing.length === 1) {
      await deps.store.updateUser(user.id, {defaultAddressId: address.id});
    }

    return c.json({address: addressDto(address, address.id === user.defaultAddressId)}, 201);
  });

  app.patch('/addresses/:id', auth, async c => {
    const body = await readJson(c);
    const parsed = addressPatchSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('validation_failed', 'Please check the address you entered.', {
        details: validationDetails(parsed.error),
      });
    }

    const user = c.get('user');
    const address = await deps.store.findAddress(user.id, c.req.param('id'));
    if (!address) {
      throw new AppError('not_found', 'That address could not be found.');
    }

    const updated = await deps.store.updateAddress(address.id, {
      ...(parsed.data.label !== undefined ? {label: parsed.data.label || null} : {}),
      ...(parsed.data.full_name !== undefined ? {fullName: parsed.data.full_name} : {}),
      ...(parsed.data.phone !== undefined ? {phone: parsed.data.phone || null} : {}),
      ...(parsed.data.line1 !== undefined ? {line1: parsed.data.line1} : {}),
      ...(parsed.data.line2 !== undefined ? {line2: parsed.data.line2 || null} : {}),
      ...(parsed.data.city !== undefined ? {city: parsed.data.city} : {}),
      ...(parsed.data.region !== undefined ? {region: parsed.data.region || null} : {}),
      ...(parsed.data.postal_code !== undefined ? {postalCode: parsed.data.postal_code || null} : {}),
      ...(parsed.data.country !== undefined ? {country: parsed.data.country} : {}),
    });

    return c.json({address: addressDto(updated, updated.id === user.defaultAddressId)});
  });

  app.delete('/addresses/:id', auth, async c => {
    const user = c.get('user');
    const address = await deps.store.findAddress(user.id, c.req.param('id'));
    if (!address) {
      throw new AppError('not_found', 'That address could not be found.');
    }

    await deps.store.deleteAddress(address.id);

    // Promote the next address when the default one is removed.
    if (user.defaultAddressId === address.id) {
      const remaining = await deps.store.listAddresses(user.id);
      await deps.store.updateUser(user.id, {defaultAddressId: remaining[0]?.id ?? null});
    }

    return c.body(null, 204);
  });

  // ── loyalty ─────────────────────────────────────────────────────────────
  app.get('/loyalty', auth, async c => {
    const user = c.get('user');
    const summary = await loyaltySummary(deps.store, user.id);
    const entries = summary.account
      ? await deps.store.listLoyaltyEntries(summary.account.id, 20)
      : [];

    return c.json({
      ...loyaltyDto(summary.account, summary.tier, summary.nextTier),
      recent_entries: entries.map(entry => ({
        id: entry.id,
        type: entry.type,
        points: entry.points,
        balance_after: entry.balanceAfter,
        reason: entry.reason,
        reference: entry.reference,
        created_at: entry.createdAt.toISOString(),
      })),
    });
  });

  // ── enquiries ────────────────────────────────────────────────────────────
  app.get('/enquiries', auth, async c => {
    const user = c.get('user');
    const [coffee, greenCoffee] = await Promise.all([
      deps.store.listEnquiriesForUser(user.id),
      deps.store.listGreenCoffeeEnquiriesForUser(user.id),
    ]);

    return c.json({
      enquiries: [...coffee, ...greenCoffee]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(enquiry => enquiryDto(enquiry)),
    });
  });

  // ── enquiry bag ─────────────────────────────────────────────────────────
  app.get('/cart', auth, async c => {
    const user = c.get('user');
    const cart = await deps.store.findCart(user.id);
    const items = cart ? await deps.store.listCartItems(cart.id) : [];
    return c.json({items: items.map(cartItemDto)});
  });

  app.put('/cart', auth, async c => {
    const body = await readJson(c);
    const parsed = cartSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('validation_failed', 'Please check the details you entered.', {
        details: validationDetails(parsed.error),
      });
    }

    const user = c.get('user');
    const cart = (await deps.store.findCart(user.id)) ?? (await deps.store.createCart(user.id));

    // The same product and packaging version must appear only once.
    const merged = new Map<string, {productId: string; variantId: string; quantity: number}>();
    for (const item of parsed.data.items) {
      const key = `${item.product}::${item.variant}`;
      const existing = merged.get(key);
      merged.set(key, {
        productId: item.product,
        variantId: item.variant,
        quantity: Math.min(99, (existing?.quantity ?? 0) + item.quantity),
      });
    }

    const items = await deps.store.replaceCartItems(cart.id, [...merged.values()]);
    return c.json({items: items.map(cartItemDto)});
  });

  // ── wishlist ────────────────────────────────────────────────────────────
  app.get('/wishlist', auth, async c => {
    const items = await deps.store.listWishlistItems(c.get('user').id);
    return c.json({product_ids: items.map(item => item.productId)});
  });

  app.post('/wishlist', auth, async c => {
    const body = await readJson(c);
    const parsed = wishlistSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('validation_failed', 'Please check the details you entered.', {
        details: validationDetails(parsed.error),
      });
    }

    await deps.store.addWishlistItem(c.get('user').id, parsed.data.product_id);
    const items = await deps.store.listWishlistItems(c.get('user').id);
    return c.json({product_ids: items.map(item => item.productId)}, 201);
  });

  app.delete('/wishlist/:productId', auth, async c => {
    const productId = c.req.param('productId');
    if (!/^[a-z0-9-]{1,80}$/.test(productId)) {
      throw new AppError('not_found', 'That coffee could not be found.');
    }

    await deps.store.removeWishlistItem(c.get('user').id, productId);
    const items = await deps.store.listWishlistItems(c.get('user').id);
    return c.json({product_ids: items.map(item => item.productId)});
  });

  // ── preferences ─────────────────────────────────────────────────────────
  app.get('/preferences', auth, async c => {
    const preference = await deps.store.findPreference(c.get('user').id);
    return c.json({
      preferences: preference
        ? {
            country: preference.country,
            currency: preference.currency,
            language: preference.language,
          }
        : null,
    });
  });

  app.put('/preferences', auth, async c => {
    const body = await readJson(c);
    const parsed = preferenceSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('validation_failed', 'Please check the details you entered.', {
        details: validationDetails(parsed.error),
      });
    }

    const preference = await deps.store.savePreference({userId: c.get('user').id, ...parsed.data});
    return c.json({
      preferences: {
        country: preference.country,
        currency: preference.currency,
        language: preference.language,
      },
    });
  });

  return app;
}

/** A bag line, in the shape the frontend's `salia-selection` uses. */
function cartItemDto(item: {productId: string; variantId: string; quantity: number}) {
  return {product: item.productId, variant: item.variantId, quantity: item.quantity};
}

async function readJson(c: {req: {json(): Promise<unknown>}}): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
}
