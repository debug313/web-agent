const Stripe = require('stripe');

// Using live mode secret key
const stripe = new Stripe('sk_live_REDACTED');

async function checkRecentWebhooks() {
  try {
    console.log('Checking webhook delivery attempts...\n');

    // Get the webhook endpoints
    const webhooks = await stripe.webhookEndpoints.list({ limit: 5 });

    for (const webhook of webhooks.data) {
      console.log(`\nWebhook: ${webhook.url}`);
      console.log(`ID: ${webhook.id}`);
      console.log(`Status: ${webhook.status}`);
      console.log(`Created: ${new Date(webhook.created * 1000).toISOString()}`);

      // Try to get recent delivery attempts using events
      const events = await stripe.events.list({
        limit: 10,
        delivery_success: false, // Get failed deliveries
      });

      const failedDeliveries = events.data.filter(event => {
        // Check if this event was attempted for this webhook
        return event.request && event.request.idempotency_key;
      });

      if (failedDeliveries.length > 0) {
        console.log(`\nFailed deliveries for this webhook:`);
        failedDeliveries.forEach(event => {
          console.log(`  - ${event.type} at ${new Date(event.created * 1000).toISOString()}`);
        });
      }
    }

    // Get recent events and check their delivery status
    console.log('\n\nRecent Events (last 10):');
    const recentEvents = await stripe.events.list({
      limit: 10,
      types: ['checkout.session.completed', 'invoice.payment_succeeded', 'customer.subscription.created']
    });

    for (const event of recentEvents.data) {
      console.log(`\n${event.type}`);
      console.log(`  ID: ${event.id}`);
      console.log(`  Created: ${new Date(event.created * 1000).toISOString()}`);
      console.log(`  Webhooks delivered at: ${event.webhooks_delivered_at ? new Date(event.webhooks_delivered_at * 1000).toISOString() : 'NONE'}`);

      // Check if for our customer
      const customer = event.data?.object?.customer;
      const email = event.data?.object?.customer_email;
      if (customer === 'cus_TBwfPpXDvTRtRw' || email === 'chancewoodle@gmail.com') {
        console.log(`  >>> FOR chancewoodle@gmail.com`);
      }
    }

  } catch (error) {
    console.error('Error:', error.message);
  }
}

checkRecentWebhooks();
