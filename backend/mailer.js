import './env.js';
import nodemailer from 'nodemailer';
import { isProduction } from './helpers.js';

const DEFAULT_SENDER_NAME = 'FRL Bank';

/**
 * Local-development safety net. When SMTP is not configured or Gmail rejects
 * the connection, print the code and (outside production) include it in the
 * JSON response so the Deposit/Withdraw flow can still be tested.
 */
function devEmailFallback(toEmail, otp, reason) {
  if (isProduction()) {
    // Never print the code in production logs — function logs are readable by
    // the deployment team and would expose a live verification code.
    console.error(`OTP e-mail could not be delivered to ${toEmail}${reason ? ` (${reason})` : ''}.`);
    return { sent: false };
  }

  console.log(`[DEV EMAIL] OTP for ${toEmail}: ${otp}${reason ? ` (${reason})` : ''}`);
  return { sent: false, devOtp: otp };
}

function appPassword() {
  // Gmail displays App Passwords in groups of four characters. Google accepts
  // them with or without the spaces, so strip them before authenticating.
  return String(process.env.SMTP_APP_PASSWORD || '').replace(/\s+/g, '');
}

function transport() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.SMTP_USER,
      pass: appPassword(),
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAmount(amount) {
  const parsed = Number(amount);
  if (!Number.isFinite(parsed) || parsed <= 0) return '';
  return `TK ${parsed.toLocaleString('en-US')}`;
}

function otpTemplate({ otp, purpose, amount }) {
  const purposeLabel = purpose === 'WITHDRAW' ? 'withdrawal' : 'deposit';
  const amountLabel = formatAmount(amount);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>FRL Bank verification code</title>
  </head>
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
            <tr>
              <td style="background:#064e3b;padding:24px 32px;">
                <span style="font-size:20px;font-weight:700;color:#ffffff;letter-spacing:0.5px;">FRL Bank</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 8px;font-size:20px;line-height:1.3;color:#0f172a;">Verify your ${escapeHtml(purposeLabel)}</h1>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;">
                  Use the verification code below to authorise your ${escapeHtml(purposeLabel)}${
                    amountLabel ? ` of <strong>${escapeHtml(amountLabel)}</strong>` : ''
                  }. Never share this code with anyone.
                </p>
                <div style="margin:0 0 24px;padding:20px;border-radius:12px;background:#ecfdf5;border:1px solid #a7f3d0;text-align:center;">
                  <span style="display:block;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#047857;margin-bottom:8px;">Your 6-digit code</span>
                  <span style="font-size:36px;font-weight:700;letter-spacing:10px;color:#065f46;font-family:Consolas,Menlo,monospace;">${escapeHtml(otp)}</span>
                </div>
                <p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#475569;">
                  This code expires in <strong>5 minutes</strong> and can be used only once.
                </p>
                <p style="margin:0;font-size:13px;line-height:1.6;color:#94a3b8;">
                  If you did not request this code, please ignore this email and review your recent account activity.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;">
                FRL Bank · This is an automated message, please do not reply.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/**
 * Send a deposit/withdrawal OTP email.
 *
 * Development safety net: if SMTP credentials are missing or delivery fails we
 * log the code to the console and return `{ sent: false, devOtp }` so the
 * transaction flow is never blocked while testing.
 */
export async function sendOtpEmail(toEmail, otp, purpose, amount) {
  if (!process.env.SMTP_USER || !appPassword()) {
    console.warn(
      'SMTP_USER / SMTP_APP_PASSWORD are not configured; using the development OTP fallback.'
    );
    return devEmailFallback(toEmail, otp, 'SMTP not configured');
  }

  try {
    const info = await transport().sendMail({
      from: `"${DEFAULT_SENDER_NAME}" <${process.env.SMTP_USER}>`,
      to: toEmail,
      subject: `FRL Bank — Your ${purpose} Verification Code: ${otp}`,
      text: `Your FRL Bank ${purpose.toLowerCase()} verification code is ${otp}. It expires in 5 minutes. Do not share this code with anyone.`,
      html: otpTemplate({ otp, purpose, amount }),
    });
    return { sent: true, messageId: info?.messageId || null };
  } catch (error) {
    // Log the exact SMTP failure code and message so auth/network problems are
    // visible in the server log instead of surfacing as an opaque HTTP 500.
    const code = error?.code || error?.responseCode || 'UNKNOWN';
    const message = error?.message || String(error);
    console.error(`OTP e-mail delivery failed [${code}]: ${message}`);
    if (error?.response) {
      console.error(`Gmail SMTP response: ${String(error.response).slice(0, 500)}`);
    }
    return devEmailFallback(toEmail, otp, `delivery failed: ${code}`);
  }
}
