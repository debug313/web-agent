// Check if webhook endpoints are disabled in Stripe
const Stripe = require('stripe');

async function checkWebhookStatus() {
  console.log('\n=== CHECKING WEBHOOK ENDPOINT STATUS ===\n');

  // Use test mode key (from .env.local)
  const testKey = 'sk_test_REDACTED';

  const stripeTest = new Stripe(testKey, {
    apiVersion: '2025-08-27.basil',
  });

  try {
    // List all webhook endpoints in test mode
    const testEndpoints = await stripeTest.webhookEndpoints.list({ limit: 10 });

    console.log('TEST MODE WEBHOOK ENDPOINTS:');
    console.log(`Total: ${testEndpoints.data.length}\n`);

    for (const endpoint of testEndpoints.data) {
      console.log(`ID: ${endpoint.id}`);
      console.log(`URL: ${endpoint.url}`);
      console.log(`STATUS: ${endpoint.status}`);  // CRITICAL: Check if enabled or disabled
      console.log(`Created: ${new Date(endpoint.created * 1000).toISOString()}`);
      console.log(`Description: ${endpoint.description || 'none'}`);
      console.log(`Disabled Reason: ${endpoint.disabled_reason || 'none'}`);  // CRITICAL
      console.log(`Events: ${endpoint.enabled_events.join(', ')}`);
      console.log('---');
    }

    // Now check LIVE mode
    console.log('\n=== CHECKING LIVE MODE ===\n');

    const liveKey = 'sk_live_REDACTED';
    const stripeLive = new Stripe(liveKey, {
      apiVersion: '2025-08-27.basil',
    });

    const liveEndpoints = await stripeLive.webhookEndpoints.list({ limit: 10 });

    console.log('LIVE MODE WEBHOOK ENDPOINTS:');
    console.log(`Total: ${liveEndpoints.data.length}\n`);

    for (const endpoint of liveEndpoints.data) {
      console.log(`ID: ${endpoint.id}`);
      console.log(`URL: ${endpoint.url}`);
      console.log(`STATUS: ${endpoint.status}`);  // CRITICAL
      console.log(`Created: ${new Date(endpoint.created * 1000).toISOString()}`);
      console.log(`Description: ${endpoint.description || 'none'}`);
      console.log(`Disabled Reason: ${endpoint.disabled_reason || 'none'}`);  // CRITICAL
      console.log(`Events: ${endpoint.enabled_events.join(', ')}`);
      console.log('---');
    }

  } catch (error) {
    console.error('Error:', error.message);
  }
}

checkWebhookStatus();
