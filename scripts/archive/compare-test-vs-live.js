const Stripe = require('stripe');

// Test mode key (starts with sk_test_)
// Live mode key (starts with sk_live_)

async function compareTestVsLive() {
  console.log('=== COMPARING TEST MODE vs LIVE MODE WEBHOOKS ===\n');
  console.log('Checking what\'s different between working test mode and broken live mode\n');

  try {
    // First, we need the test mode key
    console.log('⚠️  I need your TEST mode secret key to compare');
    console.log('It should start with: sk_test_');
    console.log('');
    console.log('You can find it in:');
    console.log('1. Stripe Dashboard (toggle to Test mode in top left)');
    console.log('2. Developers → API keys');
    console.log('3. Look for "Secret key" starting with sk_test_');
    console.log('');
    console.log('OR check your .env.local file for STRIPE_SECRET_KEY (test mode)');
    console.log('');

    // Check if we have it in local env
    const fs = require('fs');
    const path = require('path');
    const envPath = path.join(__dirname, '..', '.env.local');

    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, 'utf8');
      const testKeyMatch = envContent.match(/STRIPE_SECRET_KEY\s*=\s*(sk_test_[^\s]+)/);

      if (testKeyMatch) {
        const testKey = testKeyMatch[1];
        console.log('✅ Found test key in .env.local!');
        console.log(`   ${testKey.substring(0, 20)}...`);
        console.log('');

        await compareWebhooks(testKey);
      } else {
        console.log('❌ No test key found in .env.local');
        console.log('   Please provide it manually');
      }
    } else {
      console.log('❌ .env.local not found');
      console.log('   Please provide test key manually');
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

async function compareWebhooks(testKey) {
  const stripeTest = new Stripe(testKey);
  const stripeLive = new Stripe('sk_live_REDACTED');

  console.log('Fetching webhook configurations...\n');

  // Get test mode webhooks
  const testEndpoints = await stripeTest.webhookEndpoints.list({ limit: 10 });
  const liveEndpoints = await stripeLive.webhookEndpoints.list({ limit: 10 });

  console.log('='.repeat(70));
  console.log('TEST MODE WEBHOOKS');
  console.log('='.repeat(70));
  console.log(`\nTotal endpoints: ${testEndpoints.data.length}\n`);

  testEndpoints.data.forEach((ep, i) => {
    console.log(`Endpoint ${i + 1}:`);
    console.log(`  URL: ${ep.url}`);
    console.log(`  ID: ${ep.id}`);
    console.log(`  Status: ${ep.status}`);
    console.log(`  Disabled: ${ep.disabled || false}`);
    console.log(`  Created: ${new Date(ep.created * 1000).toISOString()}`);
    console.log(`  API Version: ${ep.api_version || 'default'}`);
    console.log(`  Enabled events (${ep.enabled_events.length}):`);
    ep.enabled_events.forEach(e => console.log(`    - ${e}`));
    console.log('');
  });

  console.log('='.repeat(70));
  console.log('LIVE MODE WEBHOOKS');
  console.log('='.repeat(70));
  console.log(`\nTotal endpoints: ${liveEndpoints.data.length}\n`);

  liveEndpoints.data.forEach((ep, i) => {
    console.log(`Endpoint ${i + 1}:`);
    console.log(`  URL: ${ep.url}`);
    console.log(`  ID: ${ep.id}`);
    console.log(`  Status: ${ep.status}`);
    console.log(`  Disabled: ${ep.disabled || false}`);
    console.log(`  Created: ${new Date(ep.created * 1000).toISOString()}`);
    console.log(`  API Version: ${ep.api_version || 'default'}`);
    console.log(`  Enabled events (${ep.enabled_events.length}):`);
    ep.enabled_events.forEach(e => console.log(`    - ${e}`));
    console.log('');
  });

  // Compare
  console.log('='.repeat(70));
  console.log('COMPARISON');
  console.log('='.repeat(70));

  if (testEndpoints.data.length === 0 && liveEndpoints.data.length > 0) {
    console.log('\n⚠️  Test mode has NO webhooks, but live mode does');
    console.log('This doesn\'t explain the issue since test mode worked for you');
  }

  const testUrl = testEndpoints.data[0]?.url;
  const liveUrl = liveEndpoints.data[0]?.url;

  console.log('\nURL Comparison:');
  console.log(`  Test: ${testUrl || 'none'}`);
  console.log(`  Live: ${liveUrl || 'none'}`);

  if (testUrl !== liveUrl) {
    console.log('\n🔍 URLS ARE DIFFERENT!');
    console.log('This could be the issue.');
    console.log('Test mode might be using a different URL that works.');
  } else {
    console.log('\n✅ URLs are the same');
  }

  // Check if test mode has recent successful deliveries
  console.log('\n\nChecking recent webhook deliveries in TEST MODE...\n');

  const testEvents = await stripeTest.events.list({ limit: 20 });
  const testDelivered = testEvents.data.filter(e => e.webhooks_delivered_at);

  console.log(`Test mode events: ${testEvents.data.length}`);
  console.log(`Test mode delivered: ${testDelivered.length}`);
  console.log(`Test mode success rate: ${testEvents.data.length > 0 ? ((testDelivered.length / testEvents.data.length) * 100).toFixed(1) : 0}%`);

  console.log('\n\nChecking recent webhook deliveries in LIVE MODE...\n');

  const liveEvents = await stripeLive.events.list({ limit: 20 });
  const liveDelivered = liveEvents.data.filter(e => e.webhooks_delivered_at);

  console.log(`Live mode events: ${liveEvents.data.length}`);
  console.log(`Live mode delivered: ${liveDelivered.length}`);
  console.log(`Live mode success rate: ${liveEvents.data.length > 0 ? ((liveDelivered.length / liveEvents.data.length) * 100).toFixed(1) : 0}%`);

  console.log('\n' + '='.repeat(70));
  console.log('DIAGNOSIS');
  console.log('='.repeat(70));

  if (testDelivered.length > 0 && liveDelivered.length === 0) {
    console.log('\n🎯 CONFIRMED: Test mode webhooks work, live mode webhooks don\'t!');
    console.log('\nPossible causes:');
    console.log('1. URL is different between test and live');
    console.log('2. Stripe account verification issue (live mode only)');
    console.log('3. Live mode has stricter security/validation');
    console.log('4. DNS/SSL issue that only affects live mode deliveries');
  }
}

compareTestVsLive();
