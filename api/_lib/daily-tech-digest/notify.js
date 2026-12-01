/**
 * ============================================================================
 * Stage 6: Telemetry Notifications (Zoho Mail / ZeptoMail) & IndexNow Ping
 * Reuses your existing alert@sarojparajuli.com.np Zoho Mail configuration and
 * your already-deployed IndexNow verification key (ce499fe8e50851eec8e6084263051b03).
 * ============================================================================
 */

const SITE_HOST = 'sarojparajuli.com.np';
const SITE_ORIGIN = `https://${SITE_HOST}`;
const DEFAULT_INDEXNOW_KEY = 'ce499fe8e50851eec8e6084263051b03';
const VALID_ZOHO_REGIONS = new Set(['com', 'in', 'eu', 'com.au', 'jp', 'ca', 'sa', 'uk']);

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getZohoRegion() {
  const raw = String(process.env.ZOHO_REGION || 'com').trim().toLowerCase();
  return VALID_ZOHO_REGIONS.has(raw) ? raw : 'com';
}

function getFromEmail() {
  return String(process.env.ZOHO_FROM_EMAIL || 'alert@sarojparajuli.com.np').trim();
}

async function sendAlertEmail({ toEmail, subject, html, text }) {
  if (!toEmail) return { skipped: true, reason: 'No notify_email configured' };

  const region = getZohoRegion();
  const fromEmail = getFromEmail();

  // 1. ZeptoMail REST API
  if (process.env.ZEPTOMAIL_API_KEY && process.env.ZEPTOMAIL_API_KEY.trim().length > 10) {
    const rawKey = process.env.ZEPTOMAIL_API_KEY.trim();
    const authHeader = rawKey.toLowerCase().startsWith('zoho-enczapikey ')
      ? rawKey
      : `Zoho-enczapikey ${rawKey}`;

    const resp = await fetch(`https://api.zeptomail.${region}/v1.1/email`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        from: { address: fromEmail, name: 'Saroj Tech Desk · Automation' },
        to: [{ email_address: { address: toEmail, name: 'Saroj Parajuli' } }],
        subject,
        htmlbody: html,
        textbody: text || subject
      })
    });
    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      throw new Error(`ZeptoMail error (${resp.status}): ${body.slice(0, 200)}`);
    }
    return { sent: true, provider: 'zeptomail' };
  }

  // 2. Zoho Mail OAuth REST API
  if (process.env.ZOHO_CLIENT_ID && process.env.ZOHO_CLIENT_SECRET && process.env.ZOHO_REFRESH_TOKEN) {
    const tokenParams = new URLSearchParams({
      refresh_token: process.env.ZOHO_REFRESH_TOKEN.trim(),
      client_id: process.env.ZOHO_CLIENT_ID.trim(),
      client_secret: process.env.ZOHO_CLIENT_SECRET.trim(),
      grant_type: 'refresh_token'
    });
    const tokenResp = await fetch(`https://accounts.zoho.${region}/oauth/v2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenParams.toString()
    });
    const tokenData = await tokenResp.json().catch(() => ({}));
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(`Zoho OAuth token failed: ${tokenData.error || tokenResp.status}`);
    }

    let accountId = (process.env.ZOHO_ACCOUNT_ID || '').trim();
    if (!accountId) {
      const accResp = await fetch(`https://mail.zoho.${region}/api/accounts`, {
        headers: { Authorization: `Zoho-oauthtoken ${tokenData.access_token}`, Accept: 'application/json' }
      });
      const accData = await accResp.json().catch(() => ({}));
      const accounts = Array.isArray(accData.data) ? accData.data : [];
      if (accounts.length === 0) throw new Error('Unable to resolve Zoho Mail accountId');
      accountId = String(accounts[0].accountId);
    }

    const sendResp = await fetch(`https://mail.zoho.${region}/api/accounts/${encodeURIComponent(accountId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Zoho-oauthtoken ${tokenData.access_token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        fromAddress: fromEmail,
        toAddress: toEmail,
        subject,
        content: html,
        mailFormat: 'html'
      })
    });
    if (!sendResp.ok) {
      const body = await sendResp.text().catch(() => '');
      throw new Error(`Zoho Mail API send error (${sendResp.status}): ${body.slice(0, 200)}`);
    }
    return { sent: true, provider: 'zoho_rest' };
  }

  return { skipped: true, reason: 'Zoho Mail / ZeptoMail credentials not set in environment' };
}

function buildSuccessEmail({ status, title, slug, digestDate, tldr = [], stats = {} }) {
  const isDraft = status === 'draft_saved';
  const liveUrl = `${SITE_ORIGIN}/blogs/${encodeURIComponent(slug)}`;
  const adminUrl = `${SITE_ORIGIN}/admin`;
  const subject = isDraft
    ? `[Shadow Draft Ready] ${title}`
    : `[Published Live] ${title}`;

  const tldrHtml = tldr.length > 0
    ? `<ul style="padding-left:18px;color:#334155;font-size:14px;line-height:1.6;">${tldr.map((b) => `<li style="margin-bottom:6px;">${escapeHtml(b)}</li>`).join('')}</ul>`
    : '';

  const html = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:620px;margin:0 auto;padding:24px;background:#f8fafc;color:#0f172a;">
    <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${isDraft ? '#d97706' : '#0284c7'};margin-bottom:8px;">
        ${isDraft ? 'Shadow Mode Draft · Pending Review' : 'Published Automatically · Live on Site'}
      </div>
      <h2 style="margin:0 0 12px;font-size:20px;color:#0f172a;">${escapeHtml(title)}</h2>
      <p style="margin:0 0 14px;font-size:13px;color:#475569;">
        Edition Date: <strong>${escapeHtml(digestDate)} (NPT)</strong> &middot;
        Sources Verified: <strong>${Number(stats.verifiedSources || 0)}</strong> &middot;
        Words: <strong>${Number(stats.wordCount || 0)}</strong> &middot;
        Model: <code>${escapeHtml(stats.modelUsed || 'n/a')}</code>
      </p>
      ${tldrHtml}
      <div style="margin-top:20px;">
        ${!isDraft ? `<a href="${liveUrl}" style="display:inline-block;padding:10px 18px;background:#0284c7;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:600;font-size:13px;margin-right:10px;">Read Live Post</a>` : ''}
        <a href="${adminUrl}" style="display:inline-block;padding:10px 18px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:600;font-size:13px;">Open CMS Studio</a>
      </div>
    </div>
  </div>`;

  return { subject, html, text: `${subject}\n${liveUrl}\nAdmin: ${adminUrl}` };
}

function buildFailureEmail({ digestDate, errorMessage, stage }) {
  const subject = `[Action Needed] Daily AI & Tech Digest Failed (${digestDate})`;
  const html = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:620px;margin:0 auto;padding:24px;background:#fef2f2;color:#0f172a;">
    <div style="background:#ffffff;border:1px solid #fecaca;border-radius:16px;padding:24px;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#dc2626;margin-bottom:8px;">
        Autonomous Quality Guard Aborted Publish
      </div>
      <h2 style="margin:0 0 10px;font-size:18px;color:#991b1b;">Daily Tech Digest did not publish for ${escapeHtml(digestDate)}</h2>
      <p style="font-size:13px;color:#334155;">Stage: <strong>${escapeHtml(stage || 'pipeline')}</strong></p>
      <pre style="background:#0f172a;color:#fca5a5;padding:12px;border-radius:10px;font-size:12px;overflow-x:auto;white-space:pre-wrap;">${escapeHtml(errorMessage)}</pre>
      <p style="font-size:13px;color:#475569;margin-top:14px;">Nothing broken was published to your site. You can inspect logs in GitHub Actions or trigger a manual re-run from <a href="${SITE_ORIGIN}/admin">CMS Studio</a>.</p>
    </div>
  </div>`;

  return { subject, html, text: `${subject}\nStage: ${stage}\nError: ${errorMessage}` };
}

async function pingIndexNow(slug) {
  const key = (process.env.INDEXNOW_KEY || DEFAULT_INDEXNOW_KEY).trim();
  if (!key || !slug) return { skipped: true };

  const payload = {
    host: SITE_HOST,
    key,
    keyLocation: `${SITE_ORIGIN}/${key}.txt`,
    urlList: [
      `${SITE_ORIGIN}/blogs/${encodeURIComponent(slug)}`,
      `${SITE_ORIGIN}/blogs`,
      `${SITE_ORIGIN}/blogs/archive`,
      `${SITE_ORIGIN}/sitemap.xml`,
      `${SITE_ORIGIN}/news-sitemap.xml`,
      `${SITE_ORIGIN}/llms.txt`
    ]
  };

  try {
    const resp = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return { ok: resp.ok, status: resp.status };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  sendAlertEmail,
  buildSuccessEmail,
  buildFailureEmail,
  pingIndexNow
};
