import {Hono} from 'hono';
import type {AppDeps, AppEnv} from '../deps.js';
import {AppError} from '../lib/errors.js';
import {enquirySchema, enquiryTypeFromLabel, greenCoffeeEnquirySchema} from '../lib/enquiry.js';
import {validationDetails} from '../lib/profile.js';
import {optionalAuth} from '../middleware/auth.js';
import {rateLimit} from '../middleware/rate-limit.js';
import type {SessionServiceDeps} from '../services/session.service.js';

/**
 * The enquiry endpoints.
 *
 * A guest may send an enquiry, so these routes do not require a session. A
 * signed-in customer's enquiry is still linked to their account.
 */
export function createEnquiryRoutes(deps: AppDeps, sessions: SessionServiceDeps) {
  const app = new Hono<AppEnv>();
  const viewer = optionalAuth({store: deps.store, sessions});

  /** A coffee enquiry from the contact form. */
  app.post(
    '/',
    viewer,
    rateLimit({limit: 5, windowMs: 10 * 60_000}),
    async c => {
      const body = await readJson(c);
      const parsed = enquirySchema.safeParse(body);
      if (!parsed.success) {
        throw new AppError('validation_failed', 'Please check the details you entered.', {
          details: validationDetails(parsed.error),
        });
      }

      const data = parsed.data;
      const enquiry = await deps.store.createEnquiry({
        userId: c.get('viewer')?.id ?? null,
        name: data.name,
        email: data.email,
        country: data.country,
        phone: data.phone || null,
        company: data.company || null,
        message: data.message,
        selection: data.selection || null,
        enquiryType: enquiryTypeFromLabel(data.enquiry_type) ?? 'CUSTOMER',
        consent: true,
      });

      return c.json({enquiry: {id: enquiry.id, created_at: enquiry.createdAt.toISOString()}}, 201);
    },
  );

  /** A green-coffee export enquiry. */
  app.post(
    '/green-coffee',
    viewer,
    rateLimit({limit: 5, windowMs: 10 * 60_000}),
    async c => {
      const body = await readJson(c);
      const parsed = greenCoffeeEnquirySchema.safeParse(body);
      if (!parsed.success) {
        throw new AppError('validation_failed', 'Please check the details you entered.', {
          details: validationDetails(parsed.error),
        });
      }

      const data = parsed.data;
      const enquiry = await deps.store.createGreenCoffeeEnquiry({
        userId: c.get('viewer')?.id ?? null,
        company: data.company,
        name: data.name,
        email: data.email,
        country: data.country,
        phone: data.phone || null,
        requestType: data.request_type,
        species: data.species,
        variety: data.variety || null,
        grade: data.grade || null,
        screen: data.screen || null,
        processing: data.processing,
        lotKnown: data.lot_known === 'yes',
        lot: data.lot_known === 'yes' ? data.lot || null : null,
        quantity: data.quantity,
        terms: data.terms,
        message: data.message,
        consent: true,
      });

      return c.json({enquiry: {id: enquiry.id, created_at: enquiry.createdAt.toISOString()}}, 201);
    },
  );

  return app;
}

async function readJson(c: {req: {json(): Promise<unknown>}}): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
}
