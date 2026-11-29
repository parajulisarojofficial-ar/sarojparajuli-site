if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || 'sb_publishable_I3_EYP6XFV1gqUC1x4r55w_q4aeYwgn';

const ALLOWED_ORIGINS = new Set([
  'https://sarojparajuli.com.np',
  'https://www.sarojparajuli.com.np',
  'https://sarojparajuli-site.vercel.app'
]);
if (process.env.VERCEL_URL) {
  ALLOWED_ORIGINS.add(`https://${process.env.VERCEL_URL}`);
}

let supabase = null;
if (SUPABASE_URL && SUPABASE_KEY) {
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
}

module.exports = async (req, res) => {
  const origin = req.headers.origin || '';
  const isDevLocal =
    process.env.VERCEL_ENV !== 'production' &&
    (/^http:\/\/localhost(:\d+)?$/.test(origin) || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin));

  if (origin && (ALLOWED_ORIGINS.has(origin) || isDevLocal)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  let supabaseStatus = 'disconnected';
  if (supabase) {
    try {
      const { error } = await supabase.from('site_content').select('id').limit(1);
      if (!error) supabaseStatus = 'connected';
    } catch (e) {
      supabaseStatus = 'error';
    }
  }

  return res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    supabase: supabaseStatus,
    domain: 'sarojparajuli.com.np'
  });
};
