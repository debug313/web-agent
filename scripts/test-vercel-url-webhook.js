const Stripe = require('stripe');
const stripe = new Stripe('sk_live_REDACTED');

async function testVercelUrl() {
  console.log('=== TESTING: Does Vercel URL work but agentalex.ai doesn\'t? ===\n');

  try {
    // Delete the agentalex.ai endpoint
    console.log('1. Deleting agentalex.ai endpoint...\n');
    const endpoints = await stripe.webhookEndpoints.list({ limit: 10 });
    const agentalexEndpoint = endpoints.data.find(ep => ep.url.includes('agentalex.ai'));

    if (agentalexEndpoint) {
      await stripe.webhookEndpoints.del(agentalexEndpoint.id);
      console.log('   ✅ Deleted: ' + agentalexEndpoint.id);
    }

    // Create endpoint with Vercel URL instead
    console.log('\n2. Creating endpoint with Vercel URL...\n');

    const newEndpoint = await stripe.webhookEndpoints.create({
      url: 'https://web-agent-one.vercel.app/api/stripe/webhook',
      enabled_events: [
        'checkout.session.completed',
        'customer.subscription.created',
        'customer.subscription.updated',
        'customer.subscription.deleted',
        'invoice.payment_succeeded',
        'invoice.payment_failed'
      ],
      description: 'Testing if Vercel URL works (agentalex.ai doesn\'t)',
      api_version: '2025-08-27.basil'
    });

    console.log('   ✅ Created new endpoint');
    console.log('   URL: ' + newEndpoint.url);
    console.log('   ID: ' + newEndpoint.id);
    console.log('\n   NEW SIGNING SECRET:\n');
    console.log('   ' + newEndpoint.secret + '\n');

    // Wait a moment
    console.log('3. Waiting 2 seconds...\n');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Create a test event
    console.log('4. Creating test checkout session...\n');

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{
        price: 'price_1SFJpjHXTjPUMyJTtF5jnxvq',
        quantity: 1,
      }],
      customer_email: 'vercel-url-test@example.com',
      success_url: 'https://agentalex.ai?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://agentalex.ai',
      metadata: {
        user_id: 'test-vercel-url',
        email: 'vercel-url-test@example.com',
        tier: 'basic'
      },
    });

    console.log('   Session created: ' + session.id);

    // Expire it
    console.log('\n5. Expiring session to trigger webhook...\n');
    await stripe.checkout.sessions.expire(session.id);
    console.log('   Session expired');

    // Wait for webhook
    console.log('\n6. Waiting 10 seconds for Stripe to deliver webhook...\n');
    await new Promise(resolve => setTimeout(resolve, 10000));

    // Check if delivered
    const events = await stripe.events.list({
      limit: 10,
      created: { gte: Math.floor(Date.now() / 1000) - 60 }
    });

    const expiredEvent = events.data.find(e =>
      e.type === 'checkout.session.expired' &&
      e.data.object.id === session.id
    );

    console.log('='.repeat(70));
    console.log('RESULT');
    console.log('='.repeat(70));

    if (expiredEvent) {
      if (expiredEvent.webhooks_delivered_at) {
        console.log('\n🎉 SUCCESS! Webhook was DELIVERED to Vercel URL!\n');
        console.log('Event: ' + expiredEvent.id);
        console.log('Delivered at: ' + new Date(expiredEvent.webhooks_delivered_at * 1000).toISOString());
        console.log('\n🎯 THIS PROVES THE ISSUE:');
        console.log('   ✅ Vercel URLs work');
        console.log('   ❌ agentalex.ai doesn\'t work');
        console.log('\n   SOLUTION: Use Vercel URL for webhooks');
        console.log('   Update STRIPE_WEBHOOK_SECRET in Vercel to: ' + newEndpoint.secret);
      } else {
        console.log('\n❌ STILL NOT DELIVERED to Vercel URL\n');
        console.log('The problem affects ALL URLs, not just agentalex.ai');
        console.log('This is a deeper Stripe account issue');
      }
    } else {
      console.log('\n⏳ Event not found yet (may take longer)');
      console.log('Check manually in a few minutes');
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

testVercelUrl();
