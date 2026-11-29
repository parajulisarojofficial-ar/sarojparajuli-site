#!/usr/bin/env node
/**
 * ============================================================================
 * Interactive Zoho Mail REST API OAuth Setup Helper (Forever Free Compatible)
 * Exchanges a one-time Zoho Self-Client Grant Code for a persistent
 * ZOHO_REFRESH_TOKEN, discovers ZOHO_ACCOUNT_ID, verifies alert@sarojparajuli.com.np,
 * and optionally sends a live test email!
 *
 * Security: Never writes secrets to Git-tracked files.
 * Usage: node scripts/setup-zoho-mail.js
 * ============================================================================
 */

const readline = require('readline');
const { spawnSync } = require('child_process');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function ask(q) {
  return new Promise((resolve) => rl.question(q, (ans) => resolve(ans.trim())));
}

async function main() {
  console.log('\n=== Zoho Mail REST API Setup (alert@sarojparajuli.com.np) ===\n');
  console.log('Before running this helper:');
  console.log('1. In Zoho Mail Admin (https://mailadmin.zoho.com), create alert@sarojparajuli.com.np');
  console.log('   (either as a new User or as an Email Alias on your admin account).');
  console.log('2. Open https://api-console.zoho.com/ -> Add Client -> Self Client -> Create.');
  console.log('3. In "Generate Code" tab, enter Scope:');
  console.log('   ZohoMail.accounts.READ,ZohoMail.messages.CREATE');
  console.log('   Set Time Duration to 10 minutes and click Create.\n');

  const region = (await ask('Zoho Region [com]: ')) || 'com';
  const clientId = await ask('Zoho Client ID: ');
  const clientSecret = await ask('Zoho Client Secret: ');
  const grantCode = await ask('One-Time Grant Code: ');
  const fromEmail = (await ask('Sender Email [alert@sarojparajuli.com.np]: ')) || 'alert@sarojparajuli.com.np';

  if (!clientId || !clientSecret || !grantCode) {
    console.error('\nError: Client ID, Client Secret, and Grant Code are all required.');
    rl.close();
    process.exit(1);
  }

  console.log('\n[1/3] Exchanging grant code for refresh token...');
  const params = new URLSearchParams({
    code: grantCode,
    grant_type: 'authorization_code',
    client_id: clientId,
    client_secret: clientSecret
  });

  const tokenResp = await fetch(`https://accounts.zoho.${region}/oauth/v2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });
  const tokenData = await tokenResp.json().catch(() => ({}));

  if (!tokenResp.ok || !tokenData.access_token || !tokenData.refresh_token) {
    console.error('Failed to exchange token:', tokenData);
    rl.close();
    process.exit(1);
  }

  console.log('Refresh token obtained successfully!');
  console.log('\n[2/3] Fetching Zoho Mail Account ID...');

  const accResp = await fetch(`https://mail.zoho.${region}/api/accounts`, {
    headers: {
      Authorization: `Zoho-oauthtoken ${tokenData.access_token}`,
      Accept: 'application/json'
    }
  });
  const accData = await accResp.json().catch(() => ({}));
  const accounts = Array.isArray(accData.data) ? accData.data : [];

  if (!accResp.ok || accounts.length === 0) {
    console.error('Could not list Zoho Mail accounts:', accData);
    rl.close();
    process.exit(1);
  }

  const lowerFrom = fromEmail.toLowerCase();
  const matched =
    accounts.find((acc) => {
      if (String(acc.primaryEmailAddress || '').toLowerCase() === lowerFrom) return true;
      if (String(acc.mailboxAddress || '').toLowerCase() === lowerFrom) return true;
      const sendDetails = Array.isArray(acc.sendMailDetails) ? acc.sendMailDetails : [];
      return sendDetails.some((d) => String(d.fromAddress || '').toLowerCase() === lowerFrom);
    }) || accounts[0];

  const accountId = String(matched.accountId);
  console.log(`Found Zoho Account ID: ${accountId} (${matched.primaryEmailAddress || matched.mailboxAddress})`);

  const testTo = await ask('\n[3/3] Send a test verification email? Enter recipient email (or press Enter to skip): ');
  if (testTo) {
    const sendResp = await fetch(`https://mail.zoho.${region}/api/accounts/${encodeURIComponent(accountId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Zoho-oauthtoken ${tokenData.access_token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        fromAddress: fromEmail,
        toAddress: testTo,
        subject: 'Super Typist Mail Setup Verified',
        content: `<p>Your Zoho Mail REST API integration for <strong>${fromEmail}</strong> is live and ready to send verification codes!</p>`,
        mailFormat: 'html'
      })
    });
    const sendData = await sendResp.json().catch(() => ({}));
    if (sendResp.ok) {
      console.log(`Test email sent successfully to ${testTo}!`);
    } else {
      console.error('Test email failed:', sendData);
    }
  }

  console.log('\n=== Zoho Mail Credentials Ready ===');
  console.log(`ZOHO_REGION=${region}`);
  console.log(`ZOHO_FROM_EMAIL=${fromEmail}`);
  console.log(`ZOHO_ACCOUNT_ID=${accountId}`);
  console.log('ZOHO_CLIENT_ID / ZOHO_CLIENT_SECRET / ZOHO_REFRESH_TOKEN: [ready in memory]');

  const pushVercel = (await ask('\n[4/4] Save all 6 variables directly to Vercel Production & redeploy now? (y/N): ')).toLowerCase();
  if (pushVercel === 'y' || pushVercel === 'yes') {
    const vars = [
      { key: 'ZOHO_REGION', val: region, sensitive: false },
      { key: 'ZOHO_FROM_EMAIL', val: fromEmail, sensitive: false },
      { key: 'ZOHO_ACCOUNT_ID', val: accountId, sensitive: false },
      { key: 'ZOHO_CLIENT_ID', val: clientId, sensitive: true },
      { key: 'ZOHO_CLIENT_SECRET', val: clientSecret, sensitive: true },
      { key: 'ZOHO_REFRESH_TOKEN', val: tokenData.refresh_token, sensitive: true }
    ];

    let allOk = true;
    for (const item of vars) {
      const args = [
        'env', 'add', item.key,
        '--environment', 'production',
        item.sensitive ? '--sensitive' : '--no-sensitive',
        '--force', '--yes'
      ];
      const res = spawnSync('vercel', args, {
        input: item.val,
        encoding: 'utf8',
        shell: true,
        stdio: ['pipe', 'inherit', 'inherit']
      });
      if (res.status !== 0) {
        console.error(`Failed to add ${item.key} to Vercel.`);
        allOk = false;
        break;
      }
    }

    if (allOk) {
      console.log('\nDeploying updated production build to https://sarojparajuli.com.np ...');
      const dep = spawnSync('vercel', ['--prod', '--yes'], {
        shell: true,
        stdio: 'inherit'
      });
      if (dep.status === 0) {
        console.log('\nALL DONE! Live verification emails from ' + fromEmail + ' are now ACTIVE on https://sarojparajuli.com.np!');
      } else {
        console.error('\nEnv vars were saved, but deploy failed. Run: vercel --prod --yes');
      }
    }
  } else {
    console.log('\nManual Vercel commands (if you prefer adding them yourself):');
    console.log('  vercel env add ZOHO_REGION --environment production --no-sensitive --force --yes');
    console.log('  vercel env add ZOHO_FROM_EMAIL --environment production --no-sensitive --force --yes');
    console.log('  vercel env add ZOHO_ACCOUNT_ID --environment production --no-sensitive --force --yes');
    console.log('  vercel env add ZOHO_CLIENT_ID --environment production --sensitive --force --yes');
    console.log('  vercel env add ZOHO_CLIENT_SECRET --environment production --sensitive --force --yes');
    console.log('  vercel env add ZOHO_REFRESH_TOKEN --environment production --sensitive --force --yes');
    console.log('  vercel --prod --yes\n');
  }

  rl.close();
}

main().catch((err) => {
  console.error('Unexpected error:', err);
  rl.close();
  process.exit(1);
});
