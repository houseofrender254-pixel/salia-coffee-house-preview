import {AppError} from './errors.js';

/**
 * Supabase Storage, without the client library.
 *
 * The backend talks to Storage over its REST API with the service-role key.
 * That keeps the dependency list as it is — the app is Prisma plus Firebase,
 * and one more npm package would be one more thing to keep up to date.
 *
 * The bucket is private. Nothing is ever fetched by its public path: the
 * browser is handed a short-lived signed URL instead, so the service-role key
 * never leaves the server.
 */

export interface StorageClient {
  url: string;
  serviceRoleKey: string;
  bucket: string;
}

export interface SignedUpload {
  /** The URL the browser PUTs the file to. */
  uploadUrl: string;
  /** The path the object will live at. */
  path: string;
  /** How long the upload URL stays usable, in seconds. */
  expiresIn: number;
}

/** The Storage API answers with several spellings depending on its version. */
interface StorageResponse {
  signedUrl?: string;
  signedURL?: string;
  url?: string;
  token?: string;
  path?: string;
  message?: string;
  error?: string;
}

function headers(client: StorageClient): Record<string, string> {
  return {
    apikey: client.serviceRoleKey,
    Authorization: `Bearer ${client.serviceRoleKey}`,
    'Content-Type': 'application/json',
  };
}

async function readError(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as StorageResponse;
    return payload.message || payload.error || `Storage answered ${response.status}`;
  } catch {
    return `Storage answered ${response.status}`;
  }
}

/**
 * Create a URL the browser can upload one file to.
 *
 * The upload is a single PUT of the raw bytes, with the file's own content
 * type. Storage does not see the file until the browser sends it.
 */
export async function createSignedUpload(
  client: StorageClient,
  path: string,
  options: {upsert?: boolean; expiresIn?: number} = {},
): Promise<SignedUpload> {
  const expiresIn = options.expiresIn ?? 900;

  const response = await fetch(
    `${client.url}/storage/v1/object/upload/sign/${encodePath(client.bucket)}/${encodePath(path)}`,
    {
      method: 'POST',
      headers: headers(client),
      body: JSON.stringify({upsert: options.upsert ?? false}),
    },
  );

  if (!response.ok) {
    throw new AppError('service_unavailable', `The file could not be prepared for upload: ${await readError(response)}`);
  }

  const payload = (await response.json()) as StorageResponse;
  const uploadUrl = payload.signedUrl ?? payload.signedURL ?? payload.url;

  if (!uploadUrl) {
    throw new AppError('service_unavailable', 'The file could not be prepared for upload.');
  }

  // The path is the one this API asked for, not the one Storage echoed back:
  // the caller records the attachment against it, so it must be the path the
  // API chose.
  return {uploadUrl, path, expiresIn};
}

/**
 * Create a URL that downloads one object for a short while.
 *
 * The same URL for everybody who holds it, so it is deliberately short-lived:
 * a minute is enough to open a file in the browser.
 */
export async function createSignedDownload(client: StorageClient, path: string, expiresIn = 60): Promise<string> {
  const response = await fetch(
    `${client.url}/storage/v1/object/sign/${encodePath(client.bucket)}/${encodePath(path)}`,
    {
      method: 'POST',
      headers: headers(client),
      body: JSON.stringify({expiresIn}),
    },
  );

  if (!response.ok) {
    throw new AppError('service_unavailable', `The file could not be prepared for download: ${await readError(response)}`);
  }

  const payload = (await response.json()) as StorageResponse;
  const url = payload.signedURL ?? payload.signedUrl ?? payload.url;

  if (!url) {
    throw new AppError('service_unavailable', 'The file could not be prepared for download.');
  }

  return url;
}

/**
 * Encode each path segment but keep the separators.
 *
 * A file name may contain a slash, a space or a character the URL cannot
 * carry, so the segments are encoded one by one rather than the whole path.
 */
function encodePath(path: string): string {
  return path
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');
}

/**
 * Reduce a file name to something safe to put in an object path.
 *
 * The name a customer uploaded is not trusted: it may contain a path, an
 * extension the bucket does not accept, or characters that break the URL.
 * The extension is kept — the bucket's mime allowlist is checked against it —
 * and everything else is reduced to letters, digits, dots and dashes.
 */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  const cleaned = base
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9.\-_ ]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 120);

  return cleaned || 'file';
}

/** The extension of a file name, lowercased and without the dot. */
export function fileExtension(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const match = /\.([a-zA-Z0-9]+)$/.exec(base);
  return match?.[1]?.toLowerCase() ?? '';
}

/** The object path an attachment lives at. */
export function attachmentPath(enquiryId: string, fileName: string): string {
  return `enquiries/${enquiryId}/${crypto.randomUUID()}-${safeFileName(fileName)}`;
}
