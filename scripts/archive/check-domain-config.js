const https = require('https');

const TOKEN = 'WS0UFZsWnE0FafIOM0Qn8QV6';
const PROJECT_ID = 'prj_BOz0Zmuph8EHNTJnSUYHLxrB6KaP';

function vercelRequest(path) {
  return new Promise((resolve, reject) => {
    https.request({
      hostname: 'api.vercel.com',
      path: path,
      method: 'GET',
      headers: { 'Authorization': 'Bearer ' + TOKEN }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error('Parse error: ' + data.substring(0, 100)));
        }
      });
    }).on('error', reject).end();
  });
}

(async () => {
  try {
    console.log('VERCEL DOMAIN CONFIGURATION:');
    console.log('='.repeat(80));
    console.log('');

    const result = await vercelRequest('/v9/projects/' + PROJECT_ID + '/domains');

    if (result.error) {
      console.log('Error:', result.error.message);
      return;
    }

    if (!result.domains || result.domains.length === 0) {
      console.log('NO DOMAINS CONFIGURED IN VERCEL!');
      console.log('');
      console.log('This is the problem:');
      console.log('- Your DNS points agentalex.ai somewhere (IP: 216.198.79.1)');
      console.log('- But domain is NOT added to your Vercel project');
      console.log('- When webhooks arrive, they hit a server that redirects');
      console.log('');
      console.log('FIX: Add agentalex.ai as custom domain in Vercel:');
      console.log('  1. Vercel Dashboard > web-agent > Settings > Domains');
      console.log('  2. Click "Add" ');
      console.log('  3. Enter: agentalex.ai');
      console.log('  4. Follow DNS verification steps');
      return;
    }

    console.log('Found ' + result.domains.length + ' domain(s):');
    console.log('');

    result.domains.forEach(domain => {
      console.log('Domain: ' + domain.name);
      console.log('  Verified: ' + domain.verified);
      console.log('  Created: ' + domain.createdAt);

      if (domain.redirect) {
        console.log('  REDIRECT TO: ' + domain.redirect);
        console.log('  ^ THIS CAUSES 307 ERRORS!');
      }

      if (domain.redirectTo) {
        console.log('  REDIRECT TO: ' + domain.redirectTo);
        console.log('  ^ THIS CAUSES 307 ERRORS!');
      }

      console.log('');
    });

    // Check if agentalex.ai is configured
    const agentalexDomain = result.domains.find(d => d.name === 'agentalex.ai');

    console.log('');
    console.log('ANALYSIS:');
    console.log('-'.repeat(80));
    console.log('');

    if (!agentalexDomain) {
      console.log('X agentalex.ai is NOT in Vercel project domains');
      console.log('');
      console.log('Current domains in project:');
      result.domains.forEach(d => console.log('  - ' + d.name));
      console.log('');
      console.log('This is why webhooks fail with 307:');
      console.log('  1. Stripe sends to https://agentalex.ai/api/stripe/webhook');
      console.log('  2. DNS resolves to IP 216.198.79.1 (not Vercel)');
      console.log('  3. That server redirects to actual deployment');
      console.log('  4. Stripe does not follow redirects');
      console.log('  5. Webhook fails with 307 error');
      console.log('');
      console.log('SOLUTION:');
      console.log('  Option A: Add agentalex.ai to Vercel project');
      console.log('  Option B: Change webhook URL in Stripe to use Vercel URL directly');
      console.log('');
      console.log('For Option B (quickest):');
      console.log('  Update webhook in Stripe to:');
      result.domains.forEach(d => {
        if (d.verified && d.name.includes('vercel.app')) {
          console.log('  https://' + d.name + '/api/stripe/webhook');
        }
      });
    } else {
      console.log('✓ agentalex.ai IS configured in Vercel');
      console.log('  Verified: ' + agentalexDomain.verified);

      if (agentalexDomain.redirect || agentalexDomain.redirectTo) {
        console.log('');
        console.log('X BUT it has REDIRECT setting enabled');
        console.log('  Redirecting to: ' + (agentalexDomain.redirect || agentalexDomain.redirectTo));
        console.log('');
        console.log('This causes 307 errors!');
        console.log('');
        console.log('FIX: Remove redirect in Vercel:');
        console.log('  1. Vercel Dashboard > Settings > Domains');
        console.log('  2. Click on agentalex.ai');
        console.log('  3. Edit/Remove redirect setting');
      } else if (!agentalexDomain.verified) {
        console.log('');
        console.log('X BUT domain is NOT verified');
        console.log('');
        console.log('FIX: Complete DNS verification');
      } else {
        console.log('');
        console.log('? Domain configuration looks correct in Vercel');
        console.log('  The 307 redirect might be:');
        console.log('  - From your domain registrar (redirect rule)');
        console.log('  - From DNS provider (HTTP redirect)');
        console.log('  - From intermediate proxy/CDN');
        console.log('');
        console.log('Check your domain registrar settings for redirects.');
      }
    }

  } catch (error) {
    console.error('ERROR:', error.message);
  }
})();
