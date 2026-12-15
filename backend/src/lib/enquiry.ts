import {z} from 'zod';

/**
 * Enquiry validation.
 *
 * The rules mirror the site's own form checks (see `export-selection.js` in
 * the frontend) so a message that the browser accepts is never rejected by
 * the server, and vice versa. The server remains the authority.
 */

/** The cultivars the export form offers for Arabica. */
export const ARABICA_CULTIVARS = ['SL28', 'SL34', 'Ruiru 11', 'Batian', 'Please advise'] as const;

/** The grades each species may be requested at. */
export const COFFEE_GRADES: Record<string, readonly string[]> = {
  Arabica: ['AA', 'AB', 'PB', 'C', 'TT', 'T', 'E', 'UG1', 'UG2', 'UG3', 'MH', 'ML'],
  Robusta: ['Screen 18', 'Screen 16', 'Screen 14', 'Screen 12'],
};

export const EXPORT_REQUEST_TYPES = ['Quotation', 'Sample assessment', 'Quotation and samples'] as const;

export const EXPORT_PROCESSING = ['Please advise', 'Washed', 'Natural', 'Honey'] as const;

export const EXPORT_TERMS = ['FOB', 'EXW', 'FOT', 'CIF', 'To discuss'] as const;

export const ENQUIRY_TYPES = ['CUSTOMER', 'WHOLESALE', 'PRODUCT_INFORMATION'] as const;

/** The labels the frontend uses for the enquiry-type select. */
const ENQUIRY_TYPE_BY_LABEL: Record<string, (typeof ENQUIRY_TYPES)[number]> = {
  'Customer enquiry': 'CUSTOMER',
  'Wholesale enquiry': 'WHOLESALE',
  'Product information': 'PRODUCT_INFORMATION',
};

export function enquiryTypeFromLabel(label: string | undefined | null): (typeof ENQUIRY_TYPES)[number] | null {
  if (!label) return null;
  return ENQUIRY_TYPE_BY_LABEL[label] ?? null;
}

const email = z
  .string()
  .trim()
  .min(1, 'Enter an email address.')
  .max(254, 'Use no more than 254 characters.')
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.');

/**
 * The coffee enquiry form.
 *
 * `consent` must be true: the form's checkbox is what the customer agreed to,
 * so an enquiry without it is never stored.
 */
export const enquirySchema = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(160, 'Use no more than 160 characters.'),
  email,
  country: z.string().trim().min(1, 'Enter your country.').max(100, 'Use no more than 100 characters.'),
  phone: z.string().trim().max(50, 'Use no more than 50 characters.').optional().or(z.literal('')),
  company: z.string().trim().max(160, 'Use no more than 160 characters.').optional().or(z.literal('')),
  message: z.string().trim().min(1, 'Enter your enquiry.').max(4000, 'Use no more than 4000 characters.'),
  /** The saved selection, rendered as text by the form. */
  selection: z.string().max(4000).optional().or(z.literal('')),
  enquiry_type: z.string().optional().or(z.literal('')),
  consent: z.literal(true, {error: 'Please agree that SALIA may use these details to respond.'}),
  /** The honeypot. A filled field means a bot, not a customer. */
  'bot-field': z.string().max(0).optional().or(z.literal('')),
});

/**
 * The green-coffee export enquiry form.
 *
 * `lot_known` is the "do you have a lot reference?" answer; `lot` is required
 * only when it is "yes". `variety` applies to Arabica only.
 */
export const greenCoffeeEnquirySchema = z
  .object({
    company: z.string().trim().min(1, 'Enter your company name.').max(160, 'Use no more than 160 characters.'),
    name: z.string().trim().min(1, 'Enter your name.').max(160, 'Use no more than 160 characters.'),
    email,
    country: z.string().trim().min(1, 'Enter your country.').max(100, 'Use no more than 100 characters.'),
    phone: z.string().trim().max(50, 'Use no more than 50 characters.').optional().or(z.literal('')),
    request_type: z.enum(EXPORT_REQUEST_TYPES, {error: 'Choose one of the available requests.'}),
    species: z.enum(['Arabica', 'Robusta'], {error: 'Choose Arabica or Robusta.'}),
    variety: z.string().trim().max(40).optional().or(z.literal('')),
    grade: z.string().trim().max(20).optional().or(z.literal('')),
    screen: z.string().trim().max(20).optional().or(z.literal('')),
    processing: z.enum(EXPORT_PROCESSING, {error: 'Choose a processing preference.'}),
    lot_known: z.enum(['yes', 'no'], {error: 'Choose whether you have a lot reference.'}),
    lot: z.string().trim().max(120, 'Use no more than 120 characters.').optional().or(z.literal('')),
    quantity: z.coerce.number().int().min(1, 'Enter a whole quantity of at least 1 kg.').max(1_000_000),
    terms: z.enum(EXPORT_TERMS, {error: 'Choose one of the available trade terms.'}),
    message: z.string().trim().min(1, 'Enter your requirements.').max(4000, 'Use no more than 4000 characters.'),
    consent: z.literal(true, {error: 'Please agree that SALIA may use these details to respond.'}),
    'bot-field': z.string().max(0).optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    if (data.species === 'Arabica') {
      if (!data.variety) {
        ctx.addIssue({code: 'custom', path: ['variety'], message: 'Choose an Arabica cultivar or Please advise.'});
      } else if (!ARABICA_CULTIVARS.includes(data.variety as (typeof ARABICA_CULTIVARS)[number])) {
        ctx.addIssue({code: 'custom', path: ['variety'], message: 'Choose an Arabica cultivar or Please advise.'});
      }
    } else if (data.variety) {
      ctx.addIssue({code: 'custom', path: ['variety'], message: 'Arabica cultivars do not apply to Robusta.'});
    }

    const grades = COFFEE_GRADES[data.species] ?? [];
    if (!data.grade) {
      ctx.addIssue({code: 'custom', path: ['grade'], message: 'Choose a grade for the selected species.'});
    } else if (!grades.includes(data.grade)) {
      ctx.addIssue({code: 'custom', path: ['grade'], message: 'Choose a grade for the selected species.'});
    }

    if (data.lot_known === 'yes' && !data.lot) {
      ctx.addIssue({code: 'custom', path: ['lot'], message: 'Enter your lot reference.'});
    }
  });
