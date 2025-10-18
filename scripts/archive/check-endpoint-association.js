const Stripe = require('stripe');
const stripe = new Stripe('sk_live_REDACTED');

async function checkEndpointAssociation() {
  console.log('=== CHECKING WEBHOOK ENDPOINT CONFIGURATION ===\n');

  try {
    // List all webhook endpoints
    const endpoints = await stripe.webhookEndpoints.list({ limit: 10 });

    console.log(`Total webhook endpoints: ${endpoints.data.length}\n`);

    if (endpoints.data.length === 0) {
      console.log('❌ NO webhook endpoints found!');
      console.log('This is the problem - webhook was deleted but not recreated properly');
      return;
    }

    endpoints.data.forEach((ep, i) => {
      console.log(`Endpoint ${i + 1}:`);
      console.log(`  URL: ${ep.url}`);
      console.log(`  ID: ${ep.id}`);
      console.log(`  Status: ${ep.status}`);
      console.log(`  Disabled: ${ep.disabled || false}`);
      console.log(`  Created: ${new Date(ep.created * 1000).toISOString()}`);
      console.log(`  Enabled events: ${ep.enabled_events.length}`);
      console.log(`  Events: ${ep.enabled_events.slice(0, 3).join(', ')}...`);
      console.log('');
    });

    // Check if checkout.session.expired is in the enabled events
    const mainEndpoint = endpoints.data[0];

    console.log('Checking if required events are enabled:\n');

    const requiredEvents = [
      'checkout.session.completed',
      'checkout.session.expired',
      'customer.subscription.created',
      'customer.subscription.updated',
      'invoice.payment_succeeded'
    ];

    requiredEvents.forEach(event => {
      const enabled = mainEndpoint.enabled_events.includes(event);
      console.log(`  ${enabled ? '✅' : '❌'} ${event}`);
    });

    if (!mainEndpoint.enabled_events.includes('checkout.session.expired')) {
      console.log('\n⚠️  FOUND THE PROBLEM!');
      console.log('checkout.session.expired is NOT in enabled events');
      console.log('That\'s why the webhook wasn\'t delivered!');
      console.log('\nWe need to add this event to the webhook configuration.');
    }

    console.log('\n' + '='.repeat(70));
    console.log('THEORY: Stripe might not be sending webhooks because');
    console.log('the events aren\'t in the enabled_events list.');
    console.log('='.repeat(70));

    console.log('\nLet me check what events ARE being sent to the endpoint...');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

checkEndpointAssociation();
