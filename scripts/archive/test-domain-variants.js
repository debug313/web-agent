const https = require('https');

const domains = [
  'https://agentalex.ai/api/stripe/webhook',
  'https://www.agentalex.ai/api/stripe/webhook',
  'https://web-agent-one.vercel.app/api/stripe/webhook'
];

console.log('=== TESTING DOMAIN VARIANTS ===\n');
console.log('Checking for redirects between domain variants\n');

function testDomain(url) {
  return new Promise((resolve) => {
    console.log(`Testing: ${url}`);

    const req = https.request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Stripe/1.0'
      }
    }, (res) => {
      console.log(`  Status: ${res.statusCode} ${res.statusMessage}`);

      if (res.statusCode === 307 || res.statusCode === 308 || res.statusCode === 301 || res.statusCode === 302) {
        console.log(`  ⚠️  REDIRECT!`);
        console.log(`  Location: ${res.headers.location}`);
        console.log(`  This is likely the problem!\n`);
      } else if (res.statusCode === 405) {
        console.log(`  ✅ No redirect (405 = method not allowed for empty POST)\n`);
      } else if (res.statusCode === 400) {
        console.log(`  ✅ No redirect (400 = signature verification failed)\n`);
      } else {
        console.log(`  Status headers:`, res.headers);
        console.log('');
      }

      resolve({
        url,
        statusCode: res.statusCode,
        redirect: res.headers.location,
        isRedirect: [301, 302, 307, 308].includes(res.statusCode)
      });
    });

    req.on('error', (err) => {
      console.log(`  ❌ Error: ${err.message}\n`);
      resolve({ url, error: err.message });
    });

    // Send empty body to trigger signature verification
    req.write('{}');
    req.end();
  });
}

async function runTests() {
  const results = [];

  for (const domain of domains) {
    const result = await testDomain(domain);
    results.push(result);
  }

  console.log('='.repeat(70));
  console.log('ANALYSIS');
  console.log('='.repeat(70));

  const redirects = results.filter(r => r.isRedirect);

  if (redirects.length > 0) {
    console.log('\n❌ REDIRECT DETECTED - THIS IS THE PROBLEM!\n');

    redirects.forEach(r => {
      console.log(`${r.url}`);
      console.log(`  → Redirects to: ${r.redirect}`);
      console.log(`  Status: ${r.statusCode}\n`);
    });

    console.log('Why this breaks webhooks:');
    console.log('1. Stripe sends POST request to your URL');
    console.log('2. Server returns 307/308 redirect');
    console.log('3. Stripe follows redirect but:');
    console.log('   - Original signature is invalid for new URL');
    console.log('   - POST body may not be preserved');
    console.log('4. Your endpoint returns 400 (signature verification failed)');
    console.log('5. Stripe marks delivery as failed');
    console.log('6. webhooks_delivered_at stays null');

    console.log('\n🔧 FIX:');
    const workingDomains = results.filter(r => !r.isRedirect && !r.error);
    if (workingDomains.length > 0) {
      console.log(`Update Stripe webhook URL to: ${workingDomains[0].url}`);
      console.log('This domain does NOT redirect.');
    }
  } else {
    console.log('\n✅ No redirects detected on any domain variant');
    console.log('The redirect theory is NOT the issue.');
    console.log('\nAll tested URLs respond without redirecting.');
  }

  console.log('\n📋 CURRENT STRIPE WEBHOOK URL:');
  console.log('   https://agentalex.ai/api/stripe/webhook');
  console.log('\nRECOMMENDATION:');

  const nonRedirecting = results.filter(r => !r.isRedirect && !r.error);
  if (nonRedirecting.length > 0) {
    console.log(`Use this URL: ${nonRedirecting[0].url}`);
    console.log('(No redirects, endpoint exists)');
  }
}

runTests();
