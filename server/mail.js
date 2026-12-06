// Outbound email. Provider is chosen by env.MAIL_PROVIDER ('brevo' by default); add others here.
import { fail } from './lib.js';

const T = {
  en: {
    subject: 'Your TCKR sign-in link',
    pre: 'Sign in to TCKR',
    body: 'Click the button below to sign in to TCKR. The link works once and expires in 15 minutes.',
    btn: 'Sign in to TCKR',
    alt: 'Or paste this link into your browser:',
    ignore: 'If you didn’t request this email, you can safely ignore it — nobody can sign in without the link.',
  },
  uk: {
    subject: 'Посилання для входу в TCKR',
    pre: 'Вхід у TCKR',
    body: 'Натисни кнопку нижче, щоб увійти в TCKR. Посилання одноразове й діє 15 хвилин.',
    btn: 'Увійти в TCKR',
    alt: 'Або встав це посилання в браузер:',
    ignore: 'Якщо ти не запитував цей лист — просто проігноруй його: без посилання ніхто не увійде.',
  },
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function loginEmail(link, lang) {
  const t = T[lang] || T.en;
  const html = `<!doctype html><html><body style="margin:0;background:#F4F4F5;font-family:Inter,Segoe UI,Arial,sans-serif;color:#111">
<div style="display:none">${esc(t.pre)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #E4E4E7">
<tr><td style="padding:28px 32px 8px;font-size:20px;font-weight:700;letter-spacing:.04em">TCKR</td></tr>
<tr><td style="padding:8px 32px 0;font-size:15px;line-height:1.55">${esc(t.body)}</td></tr>
<tr><td style="padding:24px 32px"><a href="${esc(link)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 22px;font-weight:600;font-size:15px">${esc(t.btn)}</a></td></tr>
<tr><td style="padding:0 32px 8px;font-size:12px;color:#71717A">${esc(t.alt)}<br><a href="${esc(link)}" style="color:#71717A;word-break:break-all">${esc(link)}</a></td></tr>
<tr><td style="padding:16px 32px 28px;font-size:12px;color:#71717A;border-top:1px solid #E4E4E7">${esc(t.ignore)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${t.body}\n\n${link}\n\n${t.ignore}`;
  return { subject: t.subject, html, text };
}

export async function sendMail(env, to, msg) {
  const provider = (env.MAIL_PROVIDER || 'brevo').toLowerCase();
  const from = env.MAIL_FROM || 'login@tckr.trade', fromName = env.MAIL_FROM_NAME || 'TCKR';
  if (provider === 'log') { console.log('MAIL to', to, msg.subject, msg.text); return { ok: true, logged: true }; }
  if (provider === 'brevo') {
    if (!env.BREVO_API_KEY) fail(503, 'mail_not_configured');
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: { name: fromName, email: from }, to: [{ email: to }], subject: msg.subject, htmlContent: msg.html, textContent: msg.text, tags: ['login'] }),
    });
    if (!r.ok) { console.log('brevo error', r.status, (await r.text()).slice(0, 300)); fail(502, 'mail_failed'); }
    return { ok: true };
  }
  fail(500, 'mail_provider_unknown');
}
