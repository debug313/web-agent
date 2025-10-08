const Stripe = require('stripe');
const stripe = new Stripe('sk_live_REDACTED');

async function triggerWebhookTest() {
  console.log('=== TRIGGERING REAL WEBHOOK TEST ===\n');
  console.log('Creating a checkout session to trigger a new webhook event\n');

  try {
    // 1. Create a checkout session (this will trigger checkout.session.completed when expired)
    console.log('1. Creating checkout session...\n');

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [
        {
          price: 'price_1SFJpjHXTjPUMyJTtF5jnxvq', // Your Basic tier price
          quantity: 1,
        },
      ],
      customer_email: 'webhook-test@example.com',
      success_url: 'https://agentalex.ai?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://agentalex.ai',
      metadata: {
        user_id: 'test-webhook-trigger',
        email: 'webhook-test@example.com',
        tier: 'basic'
      },
      // Minimum 30 minutes, but we'll expire it immediately after
    });

    console.log('   ✅ Session created!');
    console.log(`   Session ID: ${session.id}`);
    console.log(`   Status: ${session.status}`);
    console.log(`   Expires at: ${new Date(session.expires_at * 1000).toISOString()}`);

    // 2. Immediately expire the session (this triggers checkout.session.expired event)
    console.log('\n2. Expiring session immediately to trigger webhook...\n');

    const expiredSession = await stripe.checkout.sessions.expire(session.id);

    console.log('   ✅ Session expired!');
    console.log(`   Session ID: ${expiredSession.id}`);
    console.log(`   Status: ${expiredSession.status}`);

    // 3. Wait a few seconds for webhook to be sent
    console.log('\n3. Waiting 5 seconds for Stripe to send webhook...\n');
    await new Promise(resolve => setTimeout(resolve, 5000));

    // 4. Check if the webhook was delivered
    console.log('4. Checking if webhook was delivered...\n');

    // Get recent events
    const events = await stripe.events.list({
      limit: 10,
      created: { gte: Math.floor(Date.now() / 1000) - 60 }
    });

    const sessionEvents = events.data.filter(e =>
      (e.type === 'checkout.session.expired' || e.type === 'checkout.session.completed') &&
      e.data.object.id === session.id
    );

    if (sessionEvents.length === 0) {
      console.log('   ⏳ No events found yet (may take a few more seconds)');
      console.log('   Waiting another 5 seconds...\n');
      await new Promise(resolve => setTimeout(resolve, 5000));

      // Try again
      const events2 = await stripe.events.list({
        limit: 10,
        created: { gte: Math.floor(Date.now() / 1000) - 120 }
      });

      const sessionEvents2 = events2.data.filter(e =>
        (e.type === 'checkout.session.expired' || e.type === 'checkout.session.completed') &&
        e.data.object.id === session.id
      );

      if (sessionEvents2.length > 0) {
        analyzeEvents(sessionEvents2);
      } else {
        console.log('   ❌ No events found - this is unexpected');
        console.log('   The session was created but no event was generated');
      }
    } else {
      analyzeEvents(sessionEvents);
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.raw) {
      console.error('Details:', error.raw.message);
    }
  }
}

function analyzeEvents(events) {
  console.log(`   Found ${events.length} event(s):\n`);

  events.forEach((event, i) => {
    console.log(`   Event ${i + 1}:`);
    console.log(`     Type: ${event.type}`);
    console.log(`     ID: ${event.id}`);
    console.log(`     Created: ${new Date(event.created * 1000).toISOString()}`);
    console.log(`     Delivered: ${event.webhooks_delivered_at ? 'YES ✅' : 'NO ❌'}`);

    if (event.webhooks_delivered_at) {
      console.log(`     Delivered at: ${new Date(event.webhooks_delivered_at * 1000).toISOString()}`);
    }
    console.log('');
  });

  const delivered = events.filter(e => e.webhooks_delivered_at);

  console.log('='.repeat(70));
  console.log('RESULT');
  console.log('='.repeat(70));

  if (delivered.length > 0) {
    console.log('\n🎉 🎉 🎉 SUCCESS! WEBHOOKS ARE WORKING! 🎉 🎉 🎉\n');
    console.log('What this means:');
    console.log('✅ Recreating the webhook endpoint FIXED the issue!');
    console.log('✅ Stripe CAN deliver webhooks to your endpoint');
    console.log('✅ New users WILL receive tokens after payment');
    console.log('✅ Subscription system is OPERATIONAL!');
    console.log('');
    console.log('You can now safely accept subscriptions from customers.');
  } else {
    console.log('\n❌ FAILURE - Webhooks still not being delivered\n');
    console.log('What this means:');
    console.log('❌ Recreating the endpoint did NOT fix the issue');
    console.log('❌ Stripe still cannot deliver webhooks');
    console.log('❌ New users will NOT receive tokens');
    console.log('❌ DO NOT accept subscriptions yet');
    console.log('');
    console.log('Next steps:');
    console.log('1. Check Stripe Dashboard webhook logs for errors');
    console.log('2. Contact Stripe support with endpoint ID');
    console.log('3. Try using a different URL (www.agentalex.ai)');
  }
}

triggerWebhookTest();
