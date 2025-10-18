const Stripe = require('stripe');

// Using live mode secret key
const stripe = new Stripe('sk_live_REDACTED');

async function comprehensiveCheck() {
  try {
    console.log('=== COMPREHENSIVE WEBHOOK DIAGNOSTIC ===\n');

    // 1. Get webhook endpoints
    console.log('1. WEBHOOK ENDPOINTS:');
    const webhooks = await stripe.webhookEndpoints.list({ limit: 10 });
    webhooks.data.forEach(wh => {
      console.log(`\n  URL: ${wh.url}`);
      console.log(`  ID: ${wh.id}`);
      console.log(`  Status: ${wh.status}`);
      console.log(`  Secret: ${wh.secret ? wh.secret.substring(0, 20) + '...' : 'Not returned by API'}`);
      console.log(`  Events: ${wh.enabled_events.join(', ')}`);
    });

    // 2. Get user's subscription events
    console.log('\n\n2. SUBSCRIPTION EVENTS FOR chancewoodle@gmail.com:');
    const events = await stripe.events.list({
      limit: 20,
      types: ['checkout.session.completed', 'invoice.payment_succeeded', 'customer.subscription.created']
    });

    const userEvents = events.data.filter(e => {
      const customer = e.data?.object?.customer;
      const email = e.data?.object?.customer_email;
      return customer === 'cus_TBwfPpXDvTRtRw' || email === 'chancewoodle@gmail.com';
    });

    for (const event of userEvents) {
      console.log(`\n  Event: ${event.type}`);
      console.log(`  ID: ${event.id}`);
      console.log(`  Created: ${new Date(event.created * 1000).toISOString()}`);
      console.log(`  Webhooks delivered at: ${event.webhooks_delivered_at ? new Date(event.webhooks_delivered_at * 1000).toISOString() : 'NOT DELIVERED'}`);

      // Try to get delivery attempts for this event
      try {
        // This API might not exist, but let's try
        const attempts = await stripe.events.listDeliveryAttempts(event.id, { limit: 10 });
        if (attempts && attempts.data) {
          console.log(`  Delivery attempts:`);
          attempts.data.forEach(attempt => {
            console.log(`    - ${attempt.status} at ${new Date(attempt.created * 1000).toISOString()}`);
            if (attempt.response_status_code) {
              console.log(`      HTTP ${attempt.response_status_code}`);
            }
          });
        }
      } catch (e) {
        // API might not exist, that's okay
      }
    }

    // 3. Check if customer.subscription.created is in enabled events
    console.log('\n\n3. MISSING EVENTS CHECK:');
    const hasCustomerSubCreated = webhooks.data.some(wh =>
      wh.enabled_events.includes('customer.subscription.created')
    );
    console.log(`  customer.subscription.created enabled: ${hasCustomerSubCreated ? 'YES' : 'NO (MISSING!)'}`);

    // 4. Check for duplicate webhooks
    console.log('\n\n4. DUPLICATE WEBHOOKS CHECK:');
    const uniqueUrls = new Set(webhooks.data.map(wh => wh.url));
    if (uniqueUrls.size < webhooks.data.length) {
      console.log('  WARNING: Duplicate webhook endpoints found!');
      webhooks.data.forEach(wh => {
        const count = webhooks.data.filter(w => w.url === wh.url).length;
        if (count > 1) {
          console.log(`    ${wh.url} appears ${count} times`);
        }
      });
    } else {
      console.log('  No duplicates found');
    }

    // 5. Get subscription details
    console.log('\n\n5. SUBSCRIPTION STATUS:');
    const subscription = await stripe.subscriptions.retrieve('sub_1SFYm7HXTjPUMyJTl7Z8dTnW');
    console.log(`  ID: ${subscription.id}`);
    console.log(`  Status: ${subscription.status}`);
    console.log(`  Customer: ${subscription.customer}`);
    console.log(`  Price ID: ${subscription.items.data[0]?.price.id}`);
    console.log(`  Current period: ${new Date(subscription.current_period_start * 1000).toISOString()} to ${new Date(subscription.current_period_end * 1000).toISOString()}`);

    console.log('\n\n=== END DIAGNOSTIC ===');

  } catch (error) {
    console.error('Error:', error.message);
  }
}

comprehensiveCheck();
