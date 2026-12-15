import {z} from 'zod';
import type {ErrorDetail} from './errors.js';

/**
 * The profile payload, exactly as the frontend sends it.
 * Field names and limits mirror `profileValues()` in the site's account.js.
 */
export const profileSchema = z.object({
  full_name: z.string().trim().min(1, 'Enter your full name.').max(160, 'Use at most 160 characters.'),
  company: z.string().trim().max(160, 'Use at most 160 characters.').default(''),
  country: z.string().trim().max(100, 'Use at most 100 characters.').default(''),
  phone: z.string().trim().max(50, 'Use at most 50 characters.').default(''),
});

export interface ProfileValues {
  full_name: string;
  company: string;
  country: string;
  phone: string;
}

/** A patch may send any subset — `full_name` is required only when present. */
export const profilePatchSchema = z
  .object({
    full_name: z.string().trim().min(1, 'Enter your full name.').max(160, 'Use at most 160 characters.'),
    company: z.string().trim().max(160, 'Use at most 160 characters.'),
    country: z.string().trim().max(100, 'Use at most 100 characters.'),
    phone: z.string().trim().max(50, 'Use at most 50 characters.'),
  })
  .partial();

export type ProfilePatch = z.infer<typeof profilePatchSchema>;

export function validationDetails(error: z.ZodError): ErrorDetail[] {
  return error.issues.map(issue => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

/**
 * Convert a profile patch into the column patch the store expects.
 *
 * Only the fields the caller actually sent are included, so a partial update
 * never wipes a field it did not mention. An empty string means "clear it".
 */
export function profilePatchToUserPatch(patch: ProfilePatch): {
  fullName?: string;
  company?: string | null;
  country?: string | null;
  phone?: string | null;
} {
  const data: {
    fullName?: string;
    company?: string | null;
    country?: string | null;
    phone?: string | null;
  } = {};
  if (patch.full_name !== undefined) data.fullName = patch.full_name;
  if (patch.company !== undefined) data.company = patch.company === '' ? null : patch.company;
  if (patch.country !== undefined) data.country = patch.country === '' ? null : patch.country;
  if (patch.phone !== undefined) data.phone = patch.phone === '' ? null : patch.phone;
  return data;
}
