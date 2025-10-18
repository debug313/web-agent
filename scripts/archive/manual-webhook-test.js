const https = require('https');
const crypto = require('crypto');

const WEBHOOK_URL = 'https://agentalex.ai/api/stripe/webhook';
const WEBHOOK_SECRET = 'whsec_REDACTED'; // NEW secret from recreated endpoint

// Real checkout session data from your subscription
const webhookPayload = {
  id: 'evt_test_manual_' + Date.now(),
  object: 'event',
  api_version: '2025-08-27.basil',
  created: Math.floor(Date.now() / 1000),
  type: 'checkout.session.completed',
  livemode: true,
  data: {
    object: {
      id: 'cs_test_manual',
      object: 'checkout.session',
      customer: 'cus_TBwfPpXDvTRtRw',
      customer_email: 'chancewoodle@gmail.com',
      subscription: 'sub_1SFYm7HXTjPUMyJTl7Z8dTnW',
      metadata: {
        user_id: 'e9612794-5fb3-458d-9f5d-8cc05d26986c',
        email: 'chancewoodle@gmail.com',
        tier: 'basic'
      },
      mode: 'subscription',
      payment_status: 'paid',
      status: 'complete'
    }
  }
};

console.log('=== MANUAL WEBHOOK TEST ===\n');
console.log('Sending test webhook to:', WEBHOOK_URL);
console.log('Simulating Stripe signature verification\n');

// Create payload
const payloadString = JSON.stringify(webhookPayload);
const timestamp = Math.floor(Date.now() / 1000);

// Generate Stripe signature (same way Stripe does it)
const signedPayload = `${timestamp}.${payloadString}`;
const signature = crypto
  .createHmac('sha256', WEBHOOK_SECRET)
  .update(signedPayload, 'utf8')
  .digest('hex');

const stripeSignature = `t=${timestamp},v1=${signature}`;

console.log('Payload:', payloadString.substring(0, 100) + '...');
console.log('Signature:', stripeSignature.substring(0, 50) + '...\n');

// Send the request
const url = new URL(WEBHOOK_URL);

const options = {
  hostname: url.hostname,
  port: 443,
  path: url.pathname,
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Stripe-Signature': stripeSignature,
    'User-Agent': 'Stripe/1.0 (+https://stripe.com/docs/webhooks)'
  },
  timeout: 10000
};

const req = https.request(options, (res) => {
  console.log('─'.repeat(60));
  console.log('RESPONSE RECEIVED');
  console.log('─'.repeat(60));
  console.log(`Status Code: ${res.statusCode} ${res.statusMessage}`);
  console.log('\nHeaders:');
  Object.entries(res.headers).forEach(([key, value]) => {
    console.log(`  ${key}: ${value}`);
  });

  let data = '';
  res.on('data', (chunk) => {
    data += chunk;
  });

  res.on('end', () => {
    console.log('\nResponse Body:');
    if (data) {
      try {
        const parsed = JSON.parse(data);
        console.log(JSON.stringify(parsed, null, 2));
      } catch (e) {
        console.log(data);
      }
    } else {
      console.log('(empty)');
    }

    console.log('\n' + '─'.repeat(60));
    console.log('DIAGNOSIS');
    console.log('─'.repeat(60));

    if (res.statusCode === 200) {
      console.log('\n✅ ✅ ✅ WEBHOOK PROCESSED SUCCESSFULLY! ✅ ✅ ✅');
      console.log('\nThis means:');
      console.log('  - Endpoint is reachable');
      console.log('  - Signature verification passed');
      console.log('  - Code executed without errors');
      console.log('  - Database should have been updated');
      console.log('\nThe problem is NOT with the webhook handler!');
      console.log('The problem is with Stripe not delivering webhooks.');
      console.log('\nPossible causes:');
      console.log('  1. Stripe internal issue');
      console.log('  2. Webhook endpoint disabled in Stripe (check dashboard)');
      console.log('  3. IP whitelist blocking Stripe IPs');
    } else if (res.statusCode === 400) {
      console.log('\n❌ SIGNATURE VERIFICATION FAILED');
      console.log('\nThis means:');
      console.log('  - Endpoint is reachable');
      console.log('  - BUT webhook secret in Vercel production is WRONG');
      console.log(`\nExpected secret: ${WEBHOOK_SECRET}`);
      console.log('Actual secret in Vercel: (different)');
      console.log('\n🔧 FIX:');
      console.log('  1. Go to Vercel Dashboard → web-agent → Settings → Environment Variables');
      console.log('  2. Edit STRIPE_WEBHOOK_SECRET in Production');
      console.log(`  3. Set it to: ${WEBHOOK_SECRET}`);
      console.log('  4. Redeploy');
    } else if (res.statusCode === 500) {
      console.log('\n❌ CODE CRASHED / INTERNAL ERROR');
      console.log('\nThis means:');
      console.log('  - Endpoint is reachable');
      console.log('  - Signature verification passed (or wasn\'t reached)');
      console.log('  - BUT code crashed during processing');
      console.log('\nCheck the response body above for error details');
      console.log('Common causes:');
      console.log('  - Database connection failed');
      console.log('  - Supabase RLS blocking the UPDATE');
      console.log('  - Missing environment variable');
      console.log('  - Code bug');
    } else if (res.statusCode === 405) {
      console.log('\n❌ METHOD NOT ALLOWED');
      console.log('\nThis should not happen for POST requests');
      console.log('Something is wrong with the route configuration');
    } else {
      console.log(`\n❓ UNEXPECTED STATUS: ${res.statusCode}`);
      console.log('Check the response body above for details');
    }

    console.log('\n' + '='.repeat(60));
  });
});

req.on('error', (error) => {
  console.log('\n❌ REQUEST FAILED');
  console.log(`Error: ${error.message}`);
  console.log(`Code: ${error.code}`);

  if (error.code === 'ENOTFOUND') {
    console.log('\n⚠️  DNS resolution failed - domain doesn\'t exist or isn\'t configured');
  } else if (error.code === 'ECONNREFUSED') {
    console.log('\n⚠️  Connection refused - server not accepting connections');
  } else if (error.code === 'ETIMEDOUT') {
    console.log('\n⚠️  Timeout - server not responding');
  }
});

req.on('timeout', () => {
  console.log('\n❌ REQUEST TIMEOUT');
  req.destroy();
});

// Write the payload
req.write(payloadString);
req.end();

console.log('Sending request...\n');
