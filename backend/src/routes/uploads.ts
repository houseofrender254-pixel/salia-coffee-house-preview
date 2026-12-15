import {Hono} from 'hono';
import {z} from 'zod';
import type {AppDeps, AppEnv} from '../deps.js';
import {AppError} from '../lib/errors.js';
import {validationDetails} from '../lib/profile.js';
import {attachmentPath, createSignedDownload, createSignedUpload, safeFileName, type StorageClient} from '../lib/storage.js';
import {optionalAuth} from '../middleware/auth.js';
import {rateLimit} from '../middleware/rate-limit.js';
import type {SessionServiceDeps} from '../services/session.service.js';
import type {AccountUser, EnquiryRecord, GreenCoffeeEnquiryRecord} from '../types.js';

/**
 * File uploads.
 *
 * The bucket is private, so a file is never fetched by its path. The browser
 * asks for a signed upload URL, sends the file straight to Supabase Storage,
 * and then confirms the upload. Only then does the API write the row that
 * records the attachment.
 *
 * Three steps on purpose:
 *   1. `POST /sign`   — the API checks the enquiry and the file, and hands
 *                       out a short-lived upload URL.
 *   2. the browser PUTs the file to Storage — the bytes never pass through
 *                       the API.
 *   3. `POST /confirm` — the API records what was uploaded.
 *
 * A file that was signed but never uploaded leaves no row behind.
 */

/** The file types the bucket accepts, and the API refuses to sign. */
const ALLOWED_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/csv',
  'text/plain',
] as const;

/** The extension each allowed type must have. */
const EXTENSION_FOR_TYPE: Record<string, string[]> = {
  'application/pdf': ['pdf'],
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'text/csv': ['csv'],
  'text/plain': ['txt'],
};

const MAX_BYTES = 10 * 1024 * 1024;

const signSchema = z.object({
  enquiry_id: z.string().trim().uuid('That enquiry could not be found.'),
  file_name: z.string().trim().min(1, 'Choose a file to attach.').max(200),
  content_type: z.string().trim().min(1).max(100),
  size: z.number().int().positive().max(MAX_BYTES, 'Files must be 10 MB or smaller.'),
});

const confirmSchema = z.object({
  enquiry_id: z.string().trim().uuid('That enquiry could not be found.'),
  path: z.string().trim().min(1).max(512),
  file_name: z.string().trim().min(1).max(200),
  content_type: z.string().trim().min(1).max(100),
  size: z.number().int().positive().max(MAX_BYTES, 'Files must be 10 MB or smaller.'),
});

export function createUploadRoutes(deps: AppDeps, sessions: SessionServiceDeps) {
  const app = new Hono<AppEnv>();
  const viewer = optionalAuth({store: deps.store, sessions});

  /** Prepare an upload. */
  app.post(
    '/sign',
    viewer,
    rateLimit({limit: 20, windowMs: 10 * 60_000}),
    async c => {
      const storage = requireStorage(deps);
      const body = await readJson(c);
      const parsed = signSchema.safeParse(body);
      if (!parsed.success) {
        throw new AppError('validation_failed', 'Please check the file you are attaching.', {
          details: validationDetails(parsed.error),
        });
      }

      const data = parsed.data;
      const enquiry = await loadEnquiry(deps, data.enquiry_id);
      await authorize(deps, c.get('viewer') ?? null, enquiry, readEmail(body));

      checkFile(data.content_type, data.file_name);

      const path = attachmentPath(enquiry.record.id, data.file_name);
      const signed = await createSignedUpload(storage, path);

      return c.json(
        {
          upload: {
            url: signed.uploadUrl,
            path: signed.path,
            expires_in: signed.expiresIn,
          },
        },
        201,
      );
    },
  );

  /** Record an upload that has finished. */
  app.post(
    '/confirm',
    viewer,
    rateLimit({limit: 20, windowMs: 10 * 60_000}),
    async c => {
      const storage = requireStorage(deps);
      const body = await readJson(c);
      const parsed = confirmSchema.safeParse(body);
      if (!parsed.success) {
        throw new AppError('validation_failed', 'Please check the file you are attaching.', {
          details: validationDetails(parsed.error),
        });
      }

      const data = parsed.data;
      const enquiry = await loadEnquiry(deps, data.enquiry_id);
      const viewerUser = c.get('viewer') ?? null;
      await authorize(deps, viewerUser, enquiry, readEmail(body));

      checkFile(data.content_type, data.file_name);

      // The path must be one this API handed out: it starts with the
      // enquiry's id and the file name is sanitised again on the way in.
      const expectedPrefix = `enquiries/${enquiry.record.id}/`;
      if (!data.path.startsWith(expectedPrefix)) {
        throw new AppError('forbidden', 'That file does not belong to this enquiry.');
      }

      const greenCoffeeEnquiryId = enquiry.kind === 'green-coffee' ? enquiry.record.id : null;

      const attachment = await deps.store.createEnquiryAttachment({
        enquiryId: enquiry.kind === 'coffee' ? enquiry.record.id : null,
        greenCoffeeEnquiryId,
        objectPath: data.path,
        fileName: safeFileName(data.file_name),
        contentType: data.content_type,
        byteSize: data.size,
        uploadedBy: viewerUser?.id ?? null,
      });

      return c.json(
        {
          attachment: {
            id: attachment.id,
            file_name: attachment.fileName,
            content_type: attachment.contentType,
            size: attachment.byteSize,
            created_at: attachment.createdAt.toISOString(),
          },
        },
        201,
      );
    },
  );

  /** A short-lived download URL for one attachment. */
  app.get('/:id/url', viewer, async c => {
    const storage = requireStorage(deps);
    const id = c.req.param('id');

    const attachment = await deps.store.findEnquiryAttachmentById(id);
    if (!attachment) {
      throw new AppError('not_found', 'That file could not be found.');
    }

    const record = attachment.enquiryId
      ? await deps.store.findEnquiryById(attachment.enquiryId)
      : await deps.store.findGreenCoffeeEnquiryById(attachment.greenCoffeeEnquiryId ?? '');

    if (!record) {
      throw new AppError('not_found', 'That file could not be found.');
    }

    const enquiry: LoadedEnquiry = {
      kind: attachment.enquiryId ? 'coffee' : 'green-coffee',
      record,
    };

    // A guest proves the enquiry is theirs with the email address they used.
    await authorize(deps, c.get('viewer') ?? null, enquiry, c.req.query('email') ?? null);

    const url = await createSignedDownload(storage, attachment.objectPath);
    return c.json({url, expires_in: 60});
  });

  return app;
}

// ── helpers ─────────────────────────────────────────────────────────────────

interface LoadedEnquiry {
  kind: 'coffee' | 'green-coffee';
  record: EnquiryRecord | GreenCoffeeEnquiryRecord;
}

async function loadEnquiry(deps: AppDeps, enquiryId: string): Promise<LoadedEnquiry> {
  const enquiry = await deps.store.findEnquiryById(enquiryId);
  if (enquiry) return {kind: 'coffee', record: enquiry};

  const green = await deps.store.findGreenCoffeeEnquiryById(enquiryId);
  if (green) return {kind: 'green-coffee', record: green};

  throw new AppError('not_found', 'That enquiry could not be found.');
}

/**
 * Decide whether this caller may attach a file to this enquiry.
 *
 * A signed-in customer may attach to their own enquiries. A guest may attach
 * to the enquiry they just sent, and proves it by giving the same email
 * address the enquiry was sent from — the enquiry id alone is not enough,
 * because ids are guessable by anyone who has read the address bar.
 */
async function authorize(
  deps: AppDeps,
  viewer: AccountUser | null,
  enquiry: LoadedEnquiry,
  email: string | null,
): Promise<void> {
  const owner = enquiry.record.userId;

  if (viewer) {
    if (owner === viewer.id) return;
    // A guest enquiry may be claimed by the customer whose email it carries.
    if (owner === null && enquiry.record.email.toLowerCase() === viewer.email?.toLowerCase()) return;
    throw new AppError('forbidden', 'That enquiry does not belong to you.');
  }

  if (email && email.toLowerCase() === enquiry.record.email.toLowerCase()) return;

  throw new AppError('unauthenticated', 'Please sign in to attach a file, or give the email address you used.');
}

function readEmail(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const value = (body as {email?: unknown}).email;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** Reject a file the bucket would not accept anyway. */
function checkFile(contentType: string, fileName: string): void {
  const type = contentType.toLowerCase().split(';')[0]?.trim() ?? '';

  if (!(ALLOWED_TYPES as readonly string[]).includes(type)) {
    throw new AppError('validation_failed', 'Attach a PDF, an image, a CSV or a text file.');
  }

  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  const allowed = EXTENSION_FOR_TYPE[type] ?? [];
  if (!allowed.includes(extension)) {
    throw new AppError('validation_failed', 'That file type does not match its name.');
  }
}

function requireStorage(deps: AppDeps): StorageClient {
  const supabase = deps.config.supabase;
  if (!supabase) {
    throw new AppError('service_unavailable', 'File attachments are not available right now. Please contact SALIA.');
  }
  return {
    url: supabase.url,
    serviceRoleKey: supabase.serviceRoleKey,
    bucket: supabase.bucket,
  };
}

async function readJson(c: {req: {json(): Promise<unknown>}}): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
}
