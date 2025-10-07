const Stripe = require('stripe');

// Using live mode secret key
const stripe = new Stripe('sk_live_REDACTED');

async function checkWebhookEvents() {
  try {
    console.log('Checking recent webhook events...\n');

    // Get recent events
    const events = await stripe.events.list({
      limit: 20,
      types: [
        'customer.subscription.created',
        'customer.subscription.updated',
        'customer.subscription.deleted',
        'invoice.payment_succeeded',
        'checkout.session.completed'
      ]
    });

    console.log(`Found ${events.data.length} subscription-related events\n`);

    // Filter for our customer
    const customerEvents = events.data.filter(event => {
      const customer = event.data?.object?.customer;
      const email = event.data?.object?.customer_email;
      return customer === 'cus_TBwfPpXDvTRtRw' || email === 'chancewoodle@gmail.com';
    });

    console.log(`Events for chancewoodle@gmail.com (${customerEvents.length}):\n`);

    customerEvents.forEach(event => {
      console.log(`Event: ${event.type}`);
      console.log(`- ID: ${event.id}`);
      console.log(`- Created: ${new Date(event.created * 1000).toISOString()}`);
      console.log(`- Webhook delivered: ${event.webhooks_delivered_at ? 'Yes (' + new Date(event.webhooks_delivered_at * 1000).toISOString() + ')' : 'No'}`);

      if (event.type === 'customer.subscription.created' || event.type === 'customer.subscription.updated') {
        console.log(`- Subscription ID: ${event.data.object.id}`);
        console.log(`- Status: ${event.data.object.status}`);
        console.log(`- Price ID: ${event.data.object.items.data[0]?.price.id}`);
      }

      if (event.type === 'checkout.session.completed') {
        console.log(`- Session ID: ${event.data.object.id}`);
        console.log(`- Subscription: ${event.data.object.subscription}`);
      }

      console.log();
    });

    // Also check webhook endpoints
    console.log('\nWebhook Endpoints:');
    const webhooks = await stripe.webhookEndpoints.list({ limit: 5 });
    webhooks.data.forEach(wh => {
      console.log(`- ${wh.url}`);
      console.log(`  Status: ${wh.status}`);
      console.log(`  Events: ${wh.enabled_events.join(', ')}`);
      console.log();
    });

  } catch (error) {
    console.error('Error:', error.message);
  }
}

checkWebhookEvents();
