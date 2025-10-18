// Check if the test event was delivered
const Stripe = require('stripe');

async function checkEventDelivery() {
  const liveKey = 'sk_live_REDACTED';
  const stripe = new Stripe(liveKey, {
    apiVersion: '2025-08-27.basil',
  });

  const eventId = 'evt_1SFvcxHXTjPUMyJTQsnOvvBM'; // The test event we just created

  console.log(`\nChecking delivery status for event: ${eventId}\n`);

  try {
    const event = await stripe.events.retrieve(eventId);

    console.log(`Event Type: ${event.type}`);
    console.log(`Created: ${new Date(event.created * 1000).toISOString()}`);
    console.log(`Webhooks Delivered At: ${event.webhooks_delivered_at ? new Date(event.webhooks_delivered_at * 1000).toISOString() : 'NOT DELIVERED'}`);
    console.log(`Livemode: ${event.livemode}`);
    console.log(`API Version: ${event.api_version}`);

    if (event.webhooks_delivered_at) {
      console.log('\n✓ WEBHOOK WAS DELIVERED!');
      const deliveryTime = event.webhooks_delivered_at - event.created;
      console.log(`Delivery took: ${deliveryTime} seconds`);
    } else {
      console.log('\n✗ WEBHOOK STILL NOT DELIVERED');

      // Check webhook endpoint status
      const endpoints = await stripe.webhookEndpoints.list({ limit: 5 });
      const endpoint = endpoints.data.find(e => e.url.includes('agentalex.ai'));

      if (endpoint) {
        console.log(`\nEndpoint Status: ${endpoint.status}`);
        console.log(`Endpoint URL: ${endpoint.url}`);
        console.log(`Events Subscribed: ${endpoint.enabled_events.join(', ')}`);
        console.log(`Includes checkout.session.expired? ${endpoint.enabled_events.includes('checkout.session.expired') ? 'YES' : 'NO - PROBLEM!'}`);
      }
    }

    // Check recent events to see delivery pattern
    console.log('\n--- Recent Events Delivery Pattern ---');
    const recentEvents = await stripe.events.list({ limit: 20 });

    let delivered = 0;
    let notDelivered = 0;

    for (const evt of recentEvents.data) {
      if (evt.webhooks_delivered_at) {
        delivered++;
      } else {
        notDelivered++;
      }
    }

    console.log(`Last 20 events: ${delivered} delivered, ${notDelivered} not delivered`);
    console.log(`Delivery rate: ${((delivered / recentEvents.data.length) * 100).toFixed(1)}%`);

  } catch (error) {
    console.error('ERROR:', error.message);
  }
}

checkEventDelivery();
