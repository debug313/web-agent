const https = require('https');
const http = require('http');

// Test both domains
const endpoints = [
  'https://agentalex.ai/api/stripe/webhook',
  'https://web-agent-one.vercel.app/api/stripe/webhook'
];

function testEndpoint(url) {
  return new Promise((resolve) => {
    const urlObj = new URL(url);
    const protocol = urlObj.protocol === 'https:' ? https : http;

    console.log(`\nTesting: ${url}`);
    console.log('─'.repeat(60));

    const req = protocol.request({
      hostname: urlObj.hostname,
      port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
      path: urlObj.pathname,
      method: 'GET',
      timeout: 10000,
      headers: {
        'User-Agent': 'Webhook-Test/1.0'
      }
    }, (res) => {
      console.log(`✅ CONNECTION SUCCESSFUL`);
      console.log(`   Status Code: ${res.statusCode} ${res.statusMessage}`);
      console.log(`   Headers:`);
      Object.entries(res.headers).forEach(([key, value]) => {
        console.log(`     ${key}: ${value}`);
      });

      // Check for redirect
      if (res.statusCode >= 300 && res.statusCode < 400) {
        console.log(`\n⚠️  REDIRECT DETECTED!`);
        console.log(`   Location: ${res.headers.location}`);
        console.log(`   This is likely why webhooks fail - Stripe won't follow redirects`);
      }

      // Check if it's a valid response for webhook endpoint
      if (res.statusCode === 405) {
        console.log(`\n✅ GOOD: 405 Method Not Allowed means endpoint exists`);
        console.log(`   (It only accepts POST, not GET)`);
      } else if (res.statusCode === 404) {
        console.log(`\n❌ BAD: 404 Not Found - endpoint doesn't exist`);
      }

      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (data) {
          console.log(`\n   Response body: ${data.substring(0, 200)}`);
        }
        resolve({ url, success: true, statusCode: res.statusCode, headers: res.headers });
      });
    });

    req.on('error', (error) => {
      console.log(`❌ CONNECTION FAILED`);
      console.log(`   Error: ${error.message}`);
      console.log(`   Code: ${error.code}`);

      if (error.code === 'ENOTFOUND') {
        console.log(`\n   DNS Resolution Failed - domain doesn't resolve`);
      } else if (error.code === 'ECONNREFUSED') {
        console.log(`\n   Connection Refused - server not accepting connections`);
      } else if (error.code === 'ETIMEDOUT') {
        console.log(`\n   Timeout - server not responding`);
      }

      resolve({ url, success: false, error: error.message, code: error.code });
    });

    req.on('timeout', () => {
      console.log(`❌ REQUEST TIMEOUT`);
      req.destroy();
      resolve({ url, success: false, error: 'Timeout', code: 'ETIMEDOUT' });
    });

    req.end();
  });
}

async function runTests() {
  console.log('=== ENDPOINT REACHABILITY TEST ===');
  console.log('Testing webhook endpoints from Node.js (similar to how Stripe would)\n');

  const results = [];

  for (const endpoint of endpoints) {
    const result = await testEndpoint(endpoint);
    results.push(result);
  }

  console.log('\n\n=== SUMMARY ===');
  console.log('─'.repeat(60));

  results.forEach(r => {
    if (r.success) {
      const emoji = r.statusCode === 405 ? '✅' : (r.statusCode >= 300 && r.statusCode < 400 ? '⚠️' : '❓');
      console.log(`${emoji} ${r.url}: ${r.statusCode}`);
    } else {
      console.log(`❌ ${r.url}: ${r.error} (${r.code})`);
    }
  });

  console.log('\n=== INTERPRETATION ===');
  console.log('─'.repeat(60));

  const customDomain = results.find(r => r.url.includes('agentalex.ai'));
  const vercelDomain = results.find(r => r.url.includes('vercel.app'));

  if (!customDomain.success) {
    console.log('\n❌ PROBLEM FOUND: Custom domain (agentalex.ai) is NOT reachable');
    console.log('   This explains why webhooks have webhooks_delivered_at: null');
    console.log('   Stripe cannot connect to the endpoint');
    console.log('\n   Possible causes:');
    console.log('   1. DNS not configured to point to Vercel');
    console.log('   2. Domain not added to Vercel project');
    console.log('   3. SSL certificate issues');
  } else if (customDomain.statusCode >= 300 && customDomain.statusCode < 400) {
    console.log('\n❌ PROBLEM FOUND: Custom domain returns redirect');
    console.log(`   Status: ${customDomain.statusCode}`);
    console.log(`   Location: ${customDomain.headers?.location}`);
    console.log('   Stripe refuses to follow redirects for security');
    console.log('\n   Fix: Change Vercel domain settings from "Redirect" to "Production"');
  } else if (customDomain.statusCode === 405) {
    console.log('\n✅ Custom domain endpoint is reachable and working!');
    console.log('   But webhooks still failing - this is strange...');
    console.log('   May need to check Stripe webhook signing or other issues');
  }

  if (vercelDomain.success && vercelDomain.statusCode === 405) {
    console.log('\n✅ Vercel direct URL works fine');
    console.log('   WORKAROUND: Could use this URL in Stripe webhook temporarily');
  }

  console.log('\n=== END TEST ===');
}

runTests().catch(console.error);
