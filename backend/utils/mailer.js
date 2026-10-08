import dotenv from 'dotenv';

dotenv.config();

const assertSafeHeader = (value, field) => {
  if (!value || /[\r\n]/.test(value)) {
    throw new Error(`Invalid ${field} email header.`);
  }
  return value;
};

/** Sends transactional email through Brevo's HTTPS API. */
export const sendMail = async ({ to, subject, html }) => {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  const senderName = process.env.BREVO_SENDER_NAME || 'RecruitaX';

  if (!apiKey || !senderEmail) {
    throw new Error('BREVO_API_KEY and BREVO_SENDER_EMAIL must be configured.');
  }

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: {
        email: assertSafeHeader(senderEmail, 'From'),
        name: assertSafeHeader(senderName, 'From name'),
      },
      to: [{ email: assertSafeHeader(to, 'To') }],
      subject: assertSafeHeader(subject, 'Subject'),
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(15000),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Brevo email delivery failed (${response.status}): ${payload.message || payload.code || 'Unknown error'}`);
  }

  return payload;
};
