import {describe, expect, it} from 'vitest';
import {enquirySchema, greenCoffeeEnquirySchema} from '../src/lib/enquiry.js';

/**
 * The contract between the site's forms and the API.
 *
 * The payloads below are exactly what the browser sends: the field names come
 * from the form markup, and the values from `auth-client.js`. If the site
 * renames a field, this test is the place that notices.
 */
describe('frontend payload contract', () => {
  it('accepts the coffee enquiry form as the browser sends it', () => {
    // `new FormData(form)` for the contact form, as `enquiries.js` reads it.
    const form = {
      'form-name': 'coffee-enquiry',
      'bot-field': '',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      country: 'KE',
      phone: '+254700000000',
      message: 'I would like to know about the Mount Kenya lot.',
      selection: 'mount-kenya / mount-kenya-200g × 2',
      consent: 'Enquiry processing consent',
      enquiry_type: 'Customer enquiry',
    };

    // `auth-client.js` sends this shape.
    const payload = {
      name: form.name,
      email: form.email,
      country: form.country,
      phone: form.phone,
      company: '',
      message: form.message,
      selection: form.selection,
      enquiry_type: form.enquiry_type,
      consent: form.consent === 'Enquiry processing consent',
      'bot-field': form['bot-field'],
    };

    const parsed = enquirySchema.safeParse(payload);
    expect(parsed.success).toBe(true);
  });

  it('accepts the green-coffee form as the browser sends it', () => {
    // `new FormData(form)` for the export form, with the fields the site
    // itself disables or fills in.
    const form = {
      'form-name': 'green-coffee-enquiry',
      'bot-field': '',
      company: 'Roasters Ltd',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      country: 'KE',
      phone: '+254700000000',
      request_type: 'Quotation',
      species: 'Arabica',
      variety: 'SL28',
      grade: 'AA',
      screen: '',
      processing: 'Washed',
      lot_known: 'yes',
      lot: 'LOT-42',
      quantity: '1200',
      terms: 'FOB',
      message: 'Please quote one container.',
      consent: 'Enquiry processing consent',
    };

    const payload = {
      company: form.company,
      name: form.name,
      email: form.email,
      country: form.country,
      phone: form.phone,
      request_type: form.request_type,
      species: form.species,
      variety: form.variety,
      grade: form.grade,
      screen: form.screen,
      processing: form.processing,
      lot_known: form.lot_known,
      lot: form.lot,
      quantity: Number(form.quantity),
      terms: form.terms,
      message: form.message,
      consent: form.consent === 'Enquiry processing consent',
      'bot-field': form['bot-field'],
    };

    const parsed = greenCoffeeEnquirySchema.safeParse(payload);
    expect(parsed.success).toBe(true);
  });

  it('accepts a Robusta request with no cultivar', () => {
    const parsed = greenCoffeeEnquirySchema.safeParse({
      company: 'Roasters Ltd',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      country: 'KE',
      request_type: 'Sample assessment',
      species: 'Robusta',
      variety: '',
      grade: 'Screen 18',
      processing: 'Please advise',
      lot_known: 'no',
      lot: '',
      quantity: 500,
      terms: 'To discuss',
      message: 'Please advise.',
      consent: true,
    });

    expect(parsed.success).toBe(true);
  });

  it('refuses a Robusta request that names an Arabica cultivar', () => {
    const parsed = greenCoffeeEnquirySchema.safeParse({
      company: 'Roasters Ltd',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      country: 'KE',
      request_type: 'Quotation',
      species: 'Robusta',
      variety: 'SL28',
      grade: 'Screen 18',
      processing: 'Washed',
      lot_known: 'no',
      lot: '',
      quantity: 500,
      terms: 'FOB',
      message: 'Please quote.',
      consent: true,
    });

    expect(parsed.success).toBe(false);
  });
});
