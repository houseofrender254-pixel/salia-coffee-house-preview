import {AppError} from './errors.js';

/**
 * Sending email through Resend.
 *
 * The SALIA account system sends its own sign-in links, so the mail comes
 * from SALIA's own domain rather than from Firebase's shared sender, and the
 * number of messages is not tied to Firebase's quota.
 */

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface Mailer {
  /** Send one message. Throws an AppError when the provider refuses it. */
  send(message: MailMessage): Promise<void>;
}

export interface ResendConfig {
  apiKey: string;
  /** The verified sender, e.g. `SALIA Coffee House <coffee@salia.coffee-house.com>`. */
  from: string;
}

/** A mailer that sends through Resend. */
export function createResendMailer(config: ResendConfig): Mailer {
  return {
    async send(message) {
      const response = await fetch(RESEND_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: config.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          ...(message.html ? {html: message.html} : {}),
        }),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new AppError('service_unavailable', 'The email could not be sent. Please try again.', {
          cause: new Error(`Resend refused the message: ${response.status} ${detail}`),
        });
      }
    },
  };
}

/** A mailer that records the messages instead of sending them — for tests. */
export function createRecordingMailer(): Mailer & {messages: MailMessage[]} {
  const messages: MailMessage[] = [];
  return {
    messages,
    async send(message) {
      messages.push(message);
    },
  };
}
