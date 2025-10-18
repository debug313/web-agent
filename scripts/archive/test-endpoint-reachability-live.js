// Test if agentalex.ai endpoint is reachable
const https = require('https');
const crypto = require('crypto');

const WEBHOOK_URL = 'https://agentalex.ai/api/stripe/webhook';
const WEBHOOK_SECRET = 'whsec_REDACTED'; // Current live secret

console.log('\n=== TESTING ENDPOINT REACHABILITY ===\n');
console.log(`URL: ${WEBHOOK_URL}\n`);

// Test 1: HEAD request
console.log('Test 1: HEAD request (should get 405 - Method Not Allowed)');

const urlObj = new URL(WEBHOOK_URL);

const headOptions = {
  hostname: urlObj.hostname,
  path: urlObj.pathname,
  method: 'HEAD',
  headers: {
    'User-Agent': 'Stripe-Test/1.0'
  }
};

const headReq = https.request(headOptions, (res) => {
  console.log(`Status: ${res.statusCode}`);
  console.log(`Headers:`, res.headers);

  if (res.statusCode === 405) {
    console.log('✓ Endpoint reachable (405 expected for HEAD)\n');
  } else {
    console.log(`✗ Unexpected status code\n`);
  }

  // Test 2: POST with valid Stripe signature
  console.log('Test 2: POST with valid Stripe signature');

  const webhookPayload = {
    id: 'evt_test_' + Date.now(),
    object: 'event',
    api_version: '2025-08-27.basil',
    created: Math.floor(Date.now() / 1000),
    type: 'checkout.session.completed',
    livemode: false,
    data: {
      object: {
        id: 'cs_test_reachability',
        object: 'checkout.session',
        customer: 'cus_test',
        customer_email: 'test@example.com',
        mode: 'subscription',
        payment_status: 'paid',
        status: 'complete'
      }
    }
  };

  const payloadString = JSON.stringify(webhookPayload);
  const timestamp = Math.floor(Date.now() / 1000);
  const signedPayload = `${timestamp}.${payloadString}`;
  const signature = crypto
    .createHmac('sha256', WEBHOOK_SECRET)
    .update(signedPayload, 'utf8')
    .digest('hex');
  const stripeSignature = `t=${timestamp},v1=${signature}`;

  const postOptions = {
    hostname: urlObj.hostname,
    path: urlObj.pathname,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payloadString),
      'stripe-signature': stripeSignature,
      'User-Agent': 'Stripe/1.0'
    }
  };

  const postReq = https.request(postOptions, (postRes) => {
    console.log(`Status: ${postRes.statusCode}`);

    let data = '';
    postRes.on('data', (chunk) => {
      data += chunk;
    });

    postRes.on('end', () => {
      console.log(`Response: ${data}`);

      if (postRes.statusCode === 200) {
        console.log('✓ Endpoint accepting webhooks!\n');
      } else {
        console.log(`✗ Endpoint returned ${postRes.statusCode}\n`);
      }

      // Test 3: Check DNS resolution
      console.log('Test 3: DNS Resolution');
      const dns = require('dns');

      dns.resolve4('agentalex.ai', (err, addresses) => {
        if (err) {
          console.log('✗ DNS resolution failed:', err.message);
        } else {
          console.log('✓ DNS resolved to:', addresses);
        }

        // Test 4: Check if it's behind Vercel
        console.log('\nTest 4: Server info from headers');
        if (postRes.headers.server) {
          console.log(`Server: ${postRes.headers.server}`);
        }
        if (postRes.headers['x-vercel-id']) {
          console.log(`Vercel ID: ${postRes.headers['x-vercel-id']}`);
          console.log('✓ Running on Vercel');
        }
      });
    });
  });

  postReq.on('error', (e) => {
    console.error(`✗ POST request error: ${e.message}`);
  });

  postReq.write(payloadString);
  postReq.end();
});

headReq.on('error', (e) => {
  console.error(`✗ HEAD request error: ${e.message}`);
  console.error('This could indicate DNS issues, SSL problems, or firewall blocking');
});

headReq.end();
