const Stripe = require('stripe');
const stripe = new Stripe('sk_live_REDACTED');

async function testNewUserScenario() {
  console.log('=== TESTING: WILL NEW USERS GET THEIR TOKENS? ===\n');
  console.log('Simulating what happens when a new user subscribes RIGHT NOW\n');

  try {
    // 1. Check webhook endpoint status
    console.log('1. Checking webhook endpoint status...\n');
    const endpoint = await stripe.webhookEndpoints.retrieve('we_1SFKXTHXTjPUMyJT1ZvAuZ5d');

    console.log(`   URL: ${endpoint.url}`);
    console.log(`   Status: ${endpoint.status}`);
    console.log(`   Disabled: ${endpoint.disabled || false}`);

    if (endpoint.disabled) {
      console.log('\n   ❌ ENDPOINT IS DISABLED!');
      console.log('   New users will NOT receive tokens!');
      console.log(`   Reason: ${endpoint.disabled_reason}`);
      return;
    } else {
      console.log('   ✅ Endpoint is enabled');
    }

    // 2. Check recent webhook delivery success rate
    console.log('\n2. Checking recent webhook delivery history...\n');

    const events = await stripe.events.list({
      limit: 100,
      created: { gte: Math.floor(new Date('2025-10-06').getTime() / 1000) }
    });

    const delivered = events.data.filter(e => e.webhooks_delivered_at);
    const notDelivered = events.data.filter(e => !e.webhooks_delivered_at);

    console.log(`   Total events since Oct 6: ${events.data.length}`);
    console.log(`   Successfully delivered: ${delivered.length}`);
    console.log(`   Failed to deliver: ${notDelivered.length}`);
    console.log(`   Success rate: ${events.data.length > 0 ? ((delivered.length / events.data.length) * 100).toFixed(1) : 0}%`);

    // 3. Analyze what this means for new users
    console.log('\n3. IMPACT ON NEW USERS:\n');

    if (delivered.length === 0 && notDelivered.length > 0) {
      console.log('   ❌ ❌ ❌ CRITICAL ISSUE ❌ ❌ ❌');
      console.log('   \n   ZERO webhooks have been delivered since Oct 6');
      console.log('   This means:');
      console.log('   - New users subscribe and pay');
      console.log('   - Stripe accepts payment');
      console.log('   - Webhook is NOT delivered to your app');
      console.log('   - Database is NOT updated');
      console.log('   - User does NOT receive tokens');
      console.log('   - User paid but has no access!');
      console.log('\n   STATUS: SUBSCRIPTION SYSTEM IS BROKEN FOR ALL USERS');
    } else if (delivered.length > 0) {
      console.log('   ✅ Some webhooks are being delivered');
      console.log(`   Success rate: ${((delivered.length / events.data.length) * 100).toFixed(1)}%`);

      if (delivered.length / events.data.length < 0.9) {
        console.log('\n   ⚠️  WARNING: Less than 90% success rate');
        console.log('   Some users may not receive tokens after payment');
      } else {
        console.log('\n   ✅ Webhook delivery appears to be working');
      }
    } else {
      console.log('   ℹ️  No recent events to analyze');
      console.log('   Cannot determine if new users would be affected');
    }

    // 4. Check for specific subscription events
    console.log('\n4. Checking subscription-specific events...\n');

    const subscriptionEvents = events.data.filter(e =>
      e.type === 'checkout.session.completed' ||
      e.type === 'customer.subscription.created' ||
      e.type === 'invoice.payment_succeeded'
    );

    console.log(`   Found ${subscriptionEvents.length} subscription-related events`);

    if (subscriptionEvents.length > 0) {
      const deliveredSubs = subscriptionEvents.filter(e => e.webhooks_delivered_at);
      console.log(`   Delivered: ${deliveredSubs.length}/${subscriptionEvents.length}`);

      if (deliveredSubs.length === 0) {
        console.log('\n   ❌ NO subscription webhooks delivered');
        console.log('   New paying customers will NOT receive tokens');
      }
    }

    // 5. Final verdict
    console.log('\n' + '='.repeat(70));
    console.log('FINAL VERDICT: WILL NEW USERS GET THEIR TOKENS?');
    console.log('='.repeat(70));

    if (delivered.length === 0 && events.data.length > 0) {
      console.log('\n❌ NO - New users will NOT receive tokens after payment');
      console.log('\nWhat happens:');
      console.log('1. User clicks "Subscribe" and enters credit card');
      console.log('2. Stripe charges $19.99 successfully');
      console.log('3. Stripe tries to send webhook to your app');
      console.log('4. Webhook delivery fails (same issue affecting ALL webhooks)');
      console.log('5. Your database is never updated');
      console.log('6. User paid $20 but still sees free tier (10k tokens)');
      console.log('7. User is confused and upset');
      console.log('\nRECOMMENDATION: DO NOT ACCEPT NEW SUBSCRIPTIONS until fixed');
      console.log('PRIORITY: CRITICAL - Fix immediately before launch');
    } else if (delivered.length > 0 && delivered.length / events.data.length >= 0.9) {
      console.log('\n✅ YES - New users should receive tokens normally');
      console.log('\nWebhooks are being delivered successfully');
    } else {
      console.log('\n⚠️  UNCERTAIN - Webhook delivery is inconsistent');
      console.log('\nSome users may receive tokens, others may not');
      console.log('Need to fix webhook delivery reliability');
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

testNewUserScenario();
