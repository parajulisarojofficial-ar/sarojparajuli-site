/**
 * ============================================================================
 * Super Typist — Hardened Authentication & Email Verification API
 * Endpoint: /api/typing-auth
 * Actions: GET (session check), POST (signup, verify, resend, login,
 *          request_reset, reset_password, logout)
 * ============================================================================
 */

const {
  OTP_TTL_MINUTES,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  getServiceSupabase,
  getHmacSecret,
  applySecurityHeaders,
  verifyMutationOrigin,
  getClientIp,
  sanitizeText,
  normalizeEmail,
  validatePassword,
  hashPassword,
  verifyPassword,
  hmacHash,
  timingSafeHexEqual,
  generateOtpCode,
  createSession,
  getAuthenticatedUser,
  revokeCurrentSession,
  checkRateLimit,
  parseJsonBody
} = require('./_lib/typing-security');

const {
  isMailerConfigured,
  getFromEmail,
  sendVerificationCodeEmail
} = require('./_lib/typing-mailer');

const { fetchFullProgress } = require('./_lib/typing-progress-helpers');

// Precomputed valid scrypt dummy hash to equalize login timing for non-existent users
const DUMMY_SCRYPT_HASH =
  'scrypt$16384$8$1$0123456789abcdef0123456789abcdef$' +
  '0000000000000000000000000000000000000000000000000000000000000000' +
  '0000000000000000000000000000000000000000000000000000000000000000';

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    preferences: user.preferences || {},
    totalMinutes: user.total_minutes || 0,
    streakDays: user.streak_days || 0,
    lastPracticeDate: user.last_practice_date || null,
    createdAt: user.created_at
  };
}

async function loadUserProgressPayload(supabase, user) {
  try {
    const full = await fetchFullProgress(supabase, user);
    return { days: full.days, keyStats: full.keyStats };
  } catch (err) {
    console.error('[api/typing-auth loadUserProgressPayload]', err.message);
    return null;
  }
}

async function issueAndSendOtp(supabase, { email, displayName, purpose }) {
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + OTP_TTL_MINUTES * 60 * 1000).toISOString();

  // Invalidate any previous unused codes for this email & purpose
  await supabase
    .from('typing_verification_codes')
    .update({ used_at: nowIso })
    .eq('email', email)
    .eq('purpose', purpose)
    .is('used_at', null);

  const code = generateOtpCode();
  const codeHash = hmacHash(`otp:${purpose}:${email}`, code);

  const { data: inserted, error: insertErr } = await supabase
    .from('typing_verification_codes')
    .insert({
      email,
      purpose,
      code_hash: codeHash,
      attempts: 0,
      expires_at: expiresIso
    })
    .select('id')
    .single();

  if (insertErr) throw insertErr;

  try {
    await sendVerificationCodeEmail({
      toEmail: email,
      displayName,
      code,
      purpose,
      expiresMinutes: OTP_TTL_MINUTES
    });
  } catch (mailErr) {
    // Burn the code if email failed to send so stale codes don't linger
    await supabase
      .from('typing_verification_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('id', inserted.id);
    throw mailErr;
  }

  return { expiresMinutes: OTP_TTL_MINUTES };
}

async function verifyOtpCode(supabase, { email, purpose, code }) {
  const nowIso = new Date().toISOString();
  const { data: record, error } = await supabase
    .from('typing_verification_codes')
    .select('id, code_hash, attempts, expires_at, used_at')
    .eq('email', email)
    .eq('purpose', purpose)
    .is('used_at', null)
    .gt('expires_at', nowIso)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !record) {
    return { ok: false, error: 'Verification code is invalid or expired. Please request a new code.' };
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    await supabase
      .from('typing_verification_codes')
      .update({ used_at: nowIso })
      .eq('id', record.id);
    return { ok: false, error: 'Too many incorrect attempts. Please request a new code.' };
  }

  const expectedHash = hmacHash(`otp:${purpose}:${email}`, code);
  if (!timingSafeHexEqual(expectedHash, record.code_hash)) {
    const nextAttempts = record.attempts + 1;
    const updatePatch = { attempts: nextAttempts };
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      updatePatch.used_at = nowIso;
    }
    await supabase
      .from('typing_verification_codes')
      .update(updatePatch)
      .eq('id', record.id);

    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);
    return {
      ok: false,
      error:
        remaining > 0
          ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Too many incorrect attempts. Please request a new verification code.'
    };
  }

  // Atomically mark code as used (prevents replay / race conditions)
  const { data: consumed, error: consumeErr } = await supabase
    .from('typing_verification_codes')
    .update({ used_at: nowIso })
    .eq('id', record.id)
    .is('used_at', null)
    .select('id')
    .maybeSingle();

  if (consumeErr || !consumed) {
    return { ok: false, error: 'This verification code has already been used. Please request a new code.' };
  }

  return { ok: true };
}

module.exports = async (req, res) => {
  applySecurityHeaders(req, res, 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const supabase = getServiceSupabase();
  if (!supabase || !getHmacSecret()) {
    if (req.method === 'GET') {
      return res.status(200).json({
        authenticated: false,
        user: null,
        mailConfigured: isMailerConfigured(),
        serviceReady: false,
        fromEmail: getFromEmail()
      });
    }
    return res.status(503).json({
      error: 'Typing Tutor account service is currently unavailable. You can still practice offline in Guest Mode.'
    });
  }

  // --------------------------------------------------------------------------
  // GET /api/typing-auth — Current Session Inspection
  // --------------------------------------------------------------------------
  if (req.method === 'GET') {
    try {
      const auth = await getAuthenticatedUser(supabase, req);
      const progress = auth ? await loadUserProgressPayload(supabase, auth.user) : null;
      return res.status(200).json({
        authenticated: Boolean(auth),
        user: auth ? publicUser(auth.user) : null,
        ...(progress ? { days: progress.days, keyStats: progress.keyStats } : {}),
        mailConfigured: isMailerConfigured(),
        fromEmail: getFromEmail()
      });
    } catch (err) {
      console.error('[api/typing-auth GET]', err.message);
      return res.status(200).json({
        authenticated: false,
        user: null,
        mailConfigured: isMailerConfigured(),
        fromEmail: getFromEmail()
      });
    }
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (!verifyMutationOrigin(req)) {
    return res.status(403).json({ error: 'Forbidden origin.' });
  }

  const body = parseJsonBody(req);
  const action = String(body.action || '').trim().toLowerCase();
  const clientIp = getClientIp(req);

  try {
    // ------------------------------------------------------------------------
    // 1. LOGOUT
    // ------------------------------------------------------------------------
    if (action === 'logout') {
      await revokeCurrentSession(supabase, req, res);
      return res.status(200).json({ success: true });
    }

    // ------------------------------------------------------------------------
    // 2. SIGNUP (Creates unverified user + emails 6-digit code via alert@...)
    // ------------------------------------------------------------------------
    if (action === 'signup') {
      if (!isMailerConfigured()) {
        return res.status(503).json({
          error: `Email verification via ${getFromEmail()} is finishing setup. Please use "Start Without Signing In" for now — your progress is saved locally and can be synced once activated.`,
          code: 'MAILER_NOT_CONFIGURED'
        });
      }

      const email = normalizeEmail(body.email);
      const displayName = sanitizeText(body.displayName || body.name || '', 80);
      const password = typeof body.password === 'string' ? body.password : '';

      if (!displayName || displayName.length < 1) {
        return res.status(400).json({ error: 'Please enter your name (used on your Progress Report & Certificate).' });
      }
      if (!email) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      const pwError = validatePassword(password);
      if (pwError) {
        return res.status(400).json({ error: pwError });
      }

      const ipLimit = await checkRateLimit(supabase, `signup:ip:${clientIp}`, 6, 900);
      if (!ipLimit.allowed) {
        return res.status(429).json({
          error: `Too many signup attempts. Please try again in ${Math.ceil(ipLimit.retryAfter / 60)} minute(s).`
        });
      }
      const emailLimit = await checkRateLimit(supabase, `signup:email:${email}`, 3, 900);
      if (!emailLimit.allowed) {
        return res.status(429).json({
          error: `A verification code was recently sent to this email. Please wait ${emailLimit.retryAfter} seconds before trying again.`
        });
      }

      const { data: existing } = await supabase
        .from('typing_users')
        .select('id, is_verified')
        .eq('email', email)
        .maybeSingle();

      if (existing && existing.is_verified) {
        return res.status(409).json({
          error: 'An account with this email is already registered. Please sign in with your password instead.'
        });
      }

      const passwordHash = await hashPassword(password);

      if (existing && !existing.is_verified) {
        const { error: updErr } = await supabase
          .from('typing_users')
          .update({
            display_name: displayName,
            password_hash: passwordHash,
            updated_at: new Date().toISOString()
          })
          .eq('id', existing.id);
        if (updErr) throw updErr;
      } else {
        const { error: insErr } = await supabase.from('typing_users').insert({
          email,
          display_name: displayName,
          password_hash: passwordHash,
          is_verified: false
        });
        if (insErr) throw insErr;
      }

      await issueAndSendOtp(supabase, { email, displayName, purpose: 'signup' });

      return res.status(200).json({
        success: true,
        needsVerification: true,
        email,
        fromEmail: getFromEmail(),
        expiresMinutes: OTP_TTL_MINUTES,
        message: `Verification code sent to ${email} from ${getFromEmail()}.`
      });
    }

    // ------------------------------------------------------------------------
    // 3. VERIFY EMAIL CODE (Activates account & creates HttpOnly session)
    // ------------------------------------------------------------------------
    if (action === 'verify') {
      const email = normalizeEmail(body.email);
      const code = String(body.code || '').replace(/\s+/g, '');

      if (!email || !/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: 'Please enter your email and the 6-digit verification code.' });
      }

      const ipLimit = await checkRateLimit(supabase, `verify:ip:${clientIp}`, 15, 900);
      if (!ipLimit.allowed) {
        return res.status(429).json({ error: 'Too many verification attempts. Please wait a few minutes.' });
      }

      const check = await verifyOtpCode(supabase, { email, purpose: 'signup', code });
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }

      const nowIso = new Date().toISOString();
      const { data: user, error: updErr } = await supabase
        .from('typing_users')
        .update({
          is_verified: true,
          last_login_at: nowIso,
          updated_at: nowIso
        })
        .eq('email', email)
        .select('id, email, display_name, is_verified, preferences, key_stats, total_minutes, streak_days, last_practice_date, created_at')
        .maybeSingle();

      if (updErr || !user) {
        return res.status(404).json({ error: 'Account not found. Please sign up again.' });
      }

      await createSession(supabase, req, res, user.id);
      const progress = await loadUserProgressPayload(supabase, user);

      return res.status(200).json({
        success: true,
        authenticated: true,
        user: publicUser(user),
        ...(progress ? { days: progress.days, keyStats: progress.keyStats } : {}),
        message: 'Email verified! Your typing progress will now sync automatically.'
      });
    }

    // ------------------------------------------------------------------------
    // 4. RESEND VERIFICATION CODE
    // ------------------------------------------------------------------------
    if (action === 'resend') {
      if (!isMailerConfigured()) {
        return res.status(503).json({
          error: `Email verification via ${getFromEmail()} is finishing setup.`,
          code: 'MAILER_NOT_CONFIGURED'
        });
      }

      const email = normalizeEmail(body.email);
      const purpose = body.purpose === 'reset' ? 'reset' : 'signup';
      if (!email) {
        return res.status(400).json({ error: 'Please provide a valid email address.' });
      }

      const cooldown = await checkRateLimit(
        supabase,
        `resend:${purpose}:${email}`,
        1,
        OTP_RESEND_COOLDOWN_SECONDS
      );
      if (!cooldown.allowed) {
        return res.status(429).json({
          error: `Please wait ${cooldown.retryAfter} seconds before requesting another code.`,
          retryAfter: cooldown.retryAfter
        });
      }

      const ipLimit = await checkRateLimit(supabase, `resend:ip:${clientIp}`, 6, 900);
      if (!ipLimit.allowed) {
        return res.status(429).json({ error: 'Too many code requests. Please try again later.' });
      }

      const { data: user } = await supabase
        .from('typing_users')
        .select('id, email, display_name, is_verified')
        .eq('email', email)
        .maybeSingle();

      if (purpose === 'signup') {
        if (!user) {
          return res.status(400).json({ error: 'No pending signup found for this email. Please sign up first.' });
        }
        if (user.is_verified) {
          return res.status(409).json({ error: 'This account is already verified. Please sign in with your password.' });
        }
        await issueAndSendOtp(supabase, { email, displayName: user.display_name, purpose: 'signup' });
        return res.status(200).json({
          success: true,
          message: `A new 6-digit verification code has been sent to ${email}.`
        });
      }

      // purpose === 'reset': anti-enumeration
      if (user && user.is_verified) {
        await issueAndSendOtp(supabase, { email, displayName: user.display_name, purpose: 'reset' });
      }
      return res.status(200).json({
        success: true,
        message: 'If a verified account matches this email, a fresh reset code has been sent.'
      });
    }

    // ------------------------------------------------------------------------
    // 5. LOGIN WITH EMAIL + PASSWORD
    // ------------------------------------------------------------------------
    if (action === 'login') {
      const email = normalizeEmail(body.email);
      const password = typeof body.password === 'string' ? body.password : '';

      if (!email || !password) {
        return res.status(400).json({ error: 'Please enter both your email and password.' });
      }

      const ipLimit = await checkRateLimit(supabase, `login:ip:${clientIp}`, 15, 900);
      if (!ipLimit.allowed) {
        return res.status(429).json({
          error: `Too many sign-in attempts. Please wait ${Math.ceil(ipLimit.retryAfter / 60)} minute(s).`
        });
      }
      const emailLimit = await checkRateLimit(supabase, `login:email:${email}`, 8, 900);
      if (!emailLimit.allowed) {
        return res.status(429).json({
          error: 'Too many failed sign-in attempts for this account. Please try again in 15 minutes or reset your password.'
        });
      }

      const { data: user } = await supabase
        .from('typing_users')
        .select('id, email, display_name, password_hash, is_verified, preferences, key_stats, total_minutes, streak_days, last_practice_date, created_at')
        .eq('email', email)
        .maybeSingle();

      const valid = await verifyPassword(password, user ? user.password_hash : DUMMY_SCRYPT_HASH);
      if (!user || !valid) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      if (!user.is_verified) {
        return res.status(403).json({
          error: 'Your email is not verified yet. Please enter your 6-digit verification code or request a new one.',
          needsVerification: true,
          email: user.email
        });
      }

      const nowIso = new Date().toISOString();
      await supabase
        .from('typing_users')
        .update({ last_login_at: nowIso })
        .eq('id', user.id);

      await createSession(supabase, req, res, user.id);
      const progress = await loadUserProgressPayload(supabase, user);

      return res.status(200).json({
        success: true,
        authenticated: true,
        user: publicUser(user),
        ...(progress ? { days: progress.days, keyStats: progress.keyStats } : {})
      });
    }

    // ------------------------------------------------------------------------
    // 6. REQUEST PASSWORD RESET CODE
    // ------------------------------------------------------------------------
    if (action === 'request_reset') {
      if (!isMailerConfigured()) {
        return res.status(503).json({
          error: `Email service via ${getFromEmail()} is finishing setup.`,
          code: 'MAILER_NOT_CONFIGURED'
        });
      }

      const email = normalizeEmail(body.email);
      if (!email) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }

      const ipLimit = await checkRateLimit(supabase, `reset:ip:${clientIp}`, 5, 900);
      if (!ipLimit.allowed) {
        return res.status(429).json({ error: 'Too many password reset requests. Please try again later.' });
      }
      const emailLimit = await checkRateLimit(supabase, `reset:email:${email}`, 3, 900);
      if (!emailLimit.allowed) {
        return res.status(429).json({ error: 'Please wait a few minutes before requesting another reset code.' });
      }

      const { data: user } = await supabase
        .from('typing_users')
        .select('id, display_name, is_verified')
        .eq('email', email)
        .maybeSingle();

      if (user && user.is_verified) {
        await issueAndSendOtp(supabase, { email, displayName: user.display_name, purpose: 'reset' });
      }

      // Generic response prevents account enumeration
      return res.status(200).json({
        success: true,
        message: 'If a verified account exists for this email, a 6-digit password reset code has been sent.'
      });
    }

    // ------------------------------------------------------------------------
    // 7. CONFIRM PASSWORD RESET (Verifies OTP, updates hash, revokes old sessions)
    // ------------------------------------------------------------------------
    if (action === 'reset_password') {
      const email = normalizeEmail(body.email);
      const code = String(body.code || '').replace(/\s+/g, '');
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

      if (!email || !/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: 'Please enter your email and the 6-digit reset code.' });
      }
      const pwError = validatePassword(newPassword);
      if (pwError) {
        return res.status(400).json({ error: pwError });
      }

      const ipLimit = await checkRateLimit(supabase, `resetconfirm:ip:${clientIp}`, 10, 900);
      if (!ipLimit.allowed) {
        return res.status(429).json({ error: 'Too many reset attempts. Please try again later.' });
      }

      const check = await verifyOtpCode(supabase, { email, purpose: 'reset', code });
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }

      const passwordHash = await hashPassword(newPassword);
      const nowIso = new Date().toISOString();

      const { data: user, error: updErr } = await supabase
        .from('typing_users')
        .update({
          password_hash: passwordHash,
          is_verified: true,
          last_login_at: nowIso,
          updated_at: nowIso
        })
        .eq('email', email)
        .select('id, email, display_name, is_verified, preferences, key_stats, total_minutes, streak_days, last_practice_date, created_at')
        .maybeSingle();

      if (updErr || !user) {
        return res.status(404).json({ error: 'Account not found.' });
      }

      // Revoke all previous sessions after password change
      await supabase.from('typing_sessions').delete().eq('user_id', user.id);
      await createSession(supabase, req, res, user.id);
      const progress = await loadUserProgressPayload(supabase, user);

      return res.status(200).json({
        success: true,
        authenticated: true,
        user: publicUser(user),
        ...(progress ? { days: progress.days, keyStats: progress.keyStats } : {}),
        message: 'Password updated successfully! You are now signed in.'
      });
    }

    return res.status(400).json({ error: 'Unknown authentication action.' });
  } catch (err) {
    if (err && err.code === 'MAILER_NOT_CONFIGURED') {
      return res.status(503).json({
        error: `Email verification via ${getFromEmail()} is not configured yet.`,
        code: 'MAILER_NOT_CONFIGURED'
      });
    }
    console.error('[api/typing-auth POST]', err && err.message ? err.message : err);
    return res.status(500).json({ error: 'Authentication request failed. Please try again shortly.' });
  }
};
