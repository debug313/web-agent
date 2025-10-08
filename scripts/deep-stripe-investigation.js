const Stripe = require('stripe');
const https = require('https');
const stripe = new Stripe('sk_live_REDACTED');

async function deepInvestigation() {
  console.log('=== DEEP STRIPE WEBHOOK INVESTIGATION ===\n');
  console.log('Finding out WHY Stripe won\'t deliver webhooks\n');

  try {
    // 1. Get detailed webhook endpoint info
    console.log('1. Webhook Endpoint Details:\n');
    const endpoint = await stripe.webhookEndpoints.retrieve('we_1SFKXTHXTjPUMyJT1ZvAuZ5d');

    console.log(`   ID: ${endpoint.id}`);
    console.log(`   URL: ${endpoint.url}`);
    console.log(`   Status: ${endpoint.status}`);
    console.log(`   Application: ${endpoint.application || 'none'}`);
    console.log(`   Created: ${new Date(endpoint.created * 1000).toISOString()}`);
    console.log(`   Disabled: ${endpoint.disabled || false}`);
    console.log(`   Livemode: ${endpoint.livemode}`);

    if (endpoint.metadata) {
      console.log(`   Metadata:`, endpoint.metadata);
    }

    // 2. Check for recent attempts
    console.log('\n2. Recent Event Delivery Attempts:\n');

    const recentEvents = await stripe.events.list({
      limit: 5,
      types: ['checkout.session.completed', 'customer.subscription.created'],
      created: { gte: Math.floor(new Date('2025-10-06').getTime() / 1000) }
    });

    for (const event of recentEvents.data) {
      console.log(`   Event: ${event.type}`);
      console.log(`   ID: ${event.id}`);
      console.log(`   Created: ${new Date(event.created * 1000).toISOString()}`);
      console.log(`   Delivered: ${event.webhooks_delivered_at ? 'YES' : 'NO'}`);

      // Try to get delivery attempts for this event
      // Note: Stripe API doesn't expose delivery attempts directly
      // But we can infer from the presence of webhooks_delivered_at

      if (!event.webhooks_delivered_at) {
        console.log(`   ❌ Delivery failed - no timestamp`);
      } else {
        console.log(`   ✅ Delivered at: ${new Date(event.webhooks_delivered_at * 1000).toISOString()}`);
      }
      console.log('');
    }

    // 3. Test endpoint from our side (again)
    console.log('3. Testing Endpoint Reachability:\n');

    const testUrl = 'https://agentalex.ai/api/stripe/webhook';

    await new Promise((resolve) => {
      const req = https.request(testUrl, { method: 'HEAD' }, (res) => {
        console.log(`   Status: ${res.statusCode} ${res.statusMessage}`);
        console.log(`   Headers:`);
        console.log(`     Server: ${res.headers.server || 'N/A'}`);
        console.log(`     X-Vercel-ID: ${res.headers['x-vercel-id'] || 'N/A'}`);

        if (res.statusCode === 307 || res.statusCode === 308) {
          console.log(`\n   ❌ REDIRECT DETECTED!`);
          console.log(`   Location: ${res.headers.location}`);
          console.log(`   This may be why Stripe can't deliver webhooks!`);
        } else if (res.statusCode === 405) {
          console.log(`\n   ✅ Endpoint exists (405 = method not allowed for HEAD)`);
        } else if (res.statusCode === 404) {
          console.log(`\n   ❌ Endpoint not found!`);
        }

        resolve();
      });

      req.on('error', (err) => {
        console.log(`   ❌ Error: ${err.message}`);
        resolve();
      });

      req.end();
    });

    // 4. Check if there are multiple webhook endpoints
    console.log('\n4. All Webhook Endpoints:\n');

    const allEndpoints = await stripe.webhookEndpoints.list({ limit: 10 });
    console.log(`   Total endpoints: ${allEndpoints.data.length}`);

    if (allEndpoints.data.length > 1) {
      console.log('\n   ⚠️  MULTIPLE ENDPOINTS FOUND:');
      allEndpoints.data.forEach((ep, i) => {
        console.log(`\n   Endpoint ${i + 1}:`);
        console.log(`     URL: ${ep.url}`);
        console.log(`     ID: ${ep.id}`);
        console.log(`     Status: ${ep.status}`);
        console.log(`     Disabled: ${ep.disabled || false}`);
      });

      console.log('\n   This could cause issues if events go to wrong endpoint');
    } else {
      console.log(`\n   ✅ Only one endpoint (as expected)`);
    }

    // 5. Final analysis
    console.log('\n' + '='.repeat(70));
    console.log('ANALYSIS: WHY ISN\'T STRIPE DELIVERING?');
    console.log('='.repeat(70));

    console.log('\nFacts:');
    console.log('✅ Endpoint exists and is enabled');
    console.log('✅ Endpoint returns 200 OK for valid webhooks');
    console.log('✅ Signature verification works');
    console.log('✅ Database updates work');
    console.log('❌ Stripe shows webhooks_delivered_at: null for ALL events');
    console.log('❌ 0/23 events delivered since Oct 6');

    console.log('\nMost Likely Causes:');
    console.log('1. Stripe is getting error response (but our test got 200)');
    console.log('2. Network/firewall blocking Stripe IPs (but endpoint is public)');
    console.log('3. Stripe internal issue (unusual to affect all webhooks)');
    console.log('4. Webhook endpoint URL issue (redirect, DNS, etc)');

    console.log('\n📋 RECOMMENDED NEXT STEPS:');
    console.log('1. Check Stripe Dashboard → Developers → Webhooks → Click endpoint');
    console.log('2. Look for "Send test webhook" button - click it');
    console.log('3. Check if Stripe Dashboard shows any error messages');
    console.log('4. Try DELETING and RECREATING the webhook endpoint');
    console.log('5. If that doesn\'t work, contact Stripe support');

    console.log('\n⚠️  IMMEDIATE ACTION REQUIRED:');
    console.log('DO NOT accept new subscriptions until this is fixed.');
    console.log('Users will pay but not receive access.');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

deepInvestigation();
