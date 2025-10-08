const Stripe = require('stripe');
const stripe = new Stripe('sk_live_REDACTED');

async function verifyStripeCanDeliver() {
  console.log('=== VERIFYING STRIPE CAN DELIVER WEBHOOKS ===\n');
  console.log('Checking if recreating the endpoint fixed the delivery issue\n');

  try {
    // 1. Get the new endpoint
    const endpoints = await stripe.webhookEndpoints.list({ limit: 5 });
    const newEndpoint = endpoints.data[0]; // Should be the one we just created

    console.log('1. New Webhook Endpoint:\n');
    console.log(`   URL: ${newEndpoint.url}`);
    console.log(`   ID: ${newEndpoint.id}`);
    console.log(`   Status: ${newEndpoint.status}`);
    console.log(`   Created: ${new Date(newEndpoint.created * 1000).toISOString()}`);
    console.log(`   Events: ${newEndpoint.enabled_events.length} enabled`);

    // 2. Check if there are ANY events since we recreated the endpoint
    const endpointCreatedTime = newEndpoint.created;

    console.log('\n2. Checking for events AFTER endpoint recreation:\n');

    const recentEvents = await stripe.events.list({
      limit: 10,
      created: { gte: endpointCreatedTime }
    });

    console.log(`   Events since recreation: ${recentEvents.data.length}`);

    if (recentEvents.data.length === 0) {
      console.log('\n   ℹ️  No new events yet (expected - no new subscriptions)');
      console.log('   We need to trigger a test event to verify delivery works');
    } else {
      const delivered = recentEvents.data.filter(e => e.webhooks_delivered_at);
      console.log(`   Delivered: ${delivered.length}/${recentEvents.data.length}`);

      if (delivered.length > 0) {
        console.log('\n   ✅ WEBHOOKS ARE BEING DELIVERED!');
        console.log('   The recreation fixed the issue!');
      } else {
        console.log('\n   ❌ Still not delivering (issue not fixed)');
      }
    }

    // 3. Instructions for final test
    console.log('\n' + '='.repeat(70));
    console.log('FINAL VERIFICATION STEP - YOU MUST DO THIS');
    console.log('='.repeat(70));

    console.log('\n📋 TEST WEBHOOK DELIVERY FROM STRIPE:\n');
    console.log('1. Go to Stripe Dashboard:');
    console.log('   https://dashboard.stripe.com/webhooks');
    console.log('');
    console.log('2. Click on your webhook endpoint:');
    console.log(`   https://agentalex.ai/api/stripe/webhook`);
    console.log('');
    console.log('3. Click "Send test webhook" button');
    console.log('');
    console.log('4. Select event type: "checkout.session.completed"');
    console.log('');
    console.log('5. Click "Send test webhook"');
    console.log('');
    console.log('6. Check the response:');
    console.log('   - Should see: 200 OK');
    console.log('   - Should see: {"received": true}');
    console.log('');
    console.log('7. If you see 200 OK:');
    console.log('   ✅ Webhooks are working!');
    console.log('   ✅ New users will receive tokens after payment!');
    console.log('   ✅ Subscription system is FIXED!');
    console.log('');
    console.log('8. If you see 400 or 500:');
    console.log('   ❌ Still broken - report back the error');
    console.log('');

    console.log('⏰ THIS TAKES 30 SECONDS - DO IT NOW');
    console.log('   I will wait for your confirmation...\n');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

verifyStripeCanDeliver();
