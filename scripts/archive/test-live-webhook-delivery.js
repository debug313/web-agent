// Test if live mode webhooks are now being delivered
const Stripe = require('stripe');

async function testWebhookDelivery() {
  console.log('\n=== TESTING LIVE MODE WEBHOOK DELIVERY ===\n');

  const liveKey = 'sk_live_REDACTED';
  const stripe = new Stripe(liveKey, {
    apiVersion: '2025-08-27.basil',
  });

  try {
    // Step 1: Create a test checkout session (won't complete it, just testing webhook trigger)
    console.log('Step 1: Creating a test checkout session...');

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price: 'price_1SFJpjHXTjPUMyJTtF5jnxvq', // Basic tier price ID
        quantity: 1,
      }],
      mode: 'subscription',
      customer_email: 'test-webhook@example.com',
      metadata: {
        user_id: 'test-user-id',
        email: 'test-webhook@example.com',
        tier: 'basic'
      },
      success_url: 'https://agentalex.ai/?test=success',
      cancel_url: 'https://agentalex.ai/?test=cancelled',
    });

    console.log(`✓ Checkout session created: ${session.id}`);
    console.log(`  URL: ${session.url}`);

    // Step 2: Expire the session immediately (creates checkout.session.expired event)
    console.log('\nStep 2: Expiring session to trigger webhook event...');

    const expiredSession = await stripe.checkout.sessions.expire(session.id);
    console.log(`✓ Session expired: ${expiredSession.id}`);

    // Step 3: Wait a moment for webhook to be created
    console.log('\nStep 3: Waiting 3 seconds for webhook event to be created...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Step 4: Check recent events for our session
    console.log('\nStep 4: Checking for webhook events...');

    const events = await stripe.events.list({
      limit: 10,
      created: { gte: Math.floor(Date.now() / 1000) - 60 } // Last 60 seconds
    });

    const sessionEvents = events.data.filter(e =>
      e.data.object.id === session.id
    );

    console.log(`\nFound ${sessionEvents.length} events for this session:`);

    for (const event of sessionEvents) {
      console.log(`\n--- Event: ${event.type} (${event.id}) ---`);
      console.log(`Created: ${new Date(event.created * 1000).toISOString()}`);
      console.log(`Webhooks Delivered At: ${event.webhooks_delivered_at ? new Date(event.webhooks_delivered_at * 1000).toISOString() : 'NOT DELIVERED YET'}`);

      if (event.webhooks_delivered_at) {
        console.log('✓ WEBHOOK WAS DELIVERED!');

        // Get delivery details
        const deliveryAttempts = await stripe.events.retrieve(event.id);
        console.log(`Request ID: ${deliveryAttempts.request?.id || 'none'}`);
      } else {
        console.log('✗ WEBHOOK NOT DELIVERED (may still be pending)');
      }
    }

    // Step 5: Check webhook endpoint to see if it received anything
    console.log('\n\nStep 5: Checking webhook endpoint status...');

    const endpoints = await stripe.webhookEndpoints.list({ limit: 5 });
    const liveEndpoint = endpoints.data.find(e =>
      e.url === 'https://agentalex.ai/api/stripe/webhook'
    );

    if (liveEndpoint) {
      console.log(`\nLive Endpoint: ${liveEndpoint.url}`);
      console.log(`Status: ${liveEndpoint.status}`);
      console.log(`Enabled: ${liveEndpoint.status === 'enabled' ? 'YES' : 'NO'}`);
    }

    console.log('\n=== TEST COMPLETE ===');
    console.log('\nSUMMARY:');
    console.log(`- Created checkout session: ${session.id}`);
    console.log(`- Triggered ${sessionEvents.length} events`);
    console.log(`- Webhook delivery status: ${sessionEvents.some(e => e.webhooks_delivered_at) ? 'SUCCESS' : 'PENDING/FAILED'}`);

    if (sessionEvents.length === 0) {
      console.log('\nWARNING: No events found. May need to wait longer or check event subscriptions.');
    }

  } catch (error) {
    console.error('\nERROR:', error.message);
    if (error.type) {
      console.error('Error Type:', error.type);
    }
  }
}

testWebhookDelivery();
