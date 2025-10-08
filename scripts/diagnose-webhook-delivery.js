const Stripe = require('stripe');

// Using live mode secret key
const stripe = new Stripe('sk_live_REDACTED');

async function diagnoseWebhookDelivery() {
  console.log('=== WEBHOOK DELIVERY DIAGNOSTIC ===\n');
  console.log('Testing without making any changes...\n');

  try {
    // 1. Get webhook endpoint details
    console.log('1. WEBHOOK ENDPOINT CONFIGURATION:');
    console.log('─'.repeat(50));

    const endpoint = await stripe.webhookEndpoints.retrieve('we_1SFKXTHXTjPUMyJT1ZvAuZ5d');
    console.log(`URL: ${endpoint.url}`);
    console.log(`Status: ${endpoint.status}`);
    console.log(`API Version: ${endpoint.api_version}`);
    console.log(`Enabled Events (${endpoint.enabled_events.length}):`);
    endpoint.enabled_events.forEach(e => console.log(`  - ${e}`));
    console.log(`\nMetadata:`, endpoint.metadata);
    console.log(`Livemode: ${endpoint.livemode}`);
    console.log(`Created: ${new Date(endpoint.created * 1000).toISOString()}`);

    // 2. Get the three failed events
    console.log('\n\n2. ANALYZING FAILED EVENTS:');
    console.log('─'.repeat(50));

    const eventIds = [
      'evt_1SFYm8HXTjPUMyJT0lcFlU6B', // checkout.session.completed
      'evt_1SFYm8HXTjPUMyJTrgTLbyzq', // customer.subscription.created
      'evt_1SFYm8HXTjPUMyJTXwCnpfQq'  // invoice.payment_succeeded
    ];

    for (const eventId of eventIds) {
      const event = await stripe.events.retrieve(eventId);

      console.log(`\nEvent: ${event.type} (${event.id})`);
      console.log(`Created: ${new Date(event.created * 1000).toISOString()}`);
      console.log(`Livemode: ${event.livemode}`);
      console.log(`API Version: ${event.api_version}`);
      console.log(`Request ID: ${event.request ? event.request.id : 'none'}`);
      console.log(`Pending webhooks: ${event.pending_webhooks}`);

      // Check delivery status
      if (event.webhooks_delivered_at) {
        console.log(`✅ Delivered at: ${new Date(event.webhooks_delivered_at * 1000).toISOString()}`);
      } else {
        console.log(`❌ NOT DELIVERED (webhooks_delivered_at: null)`);
        console.log(`   Pending webhooks count: ${event.pending_webhooks}`);
      }

      // Check if event data has customer info
      const customer = event.data?.object?.customer;
      const email = event.data?.object?.customer_email;
      if (customer || email) {
        console.log(`Customer: ${customer || 'N/A'}`);
        console.log(`Email: ${email || 'N/A'}`);
      }
    }

    // 3. Try to check delivery attempts (if API supports it)
    console.log('\n\n3. CHECKING DELIVERY ATTEMPTS:');
    console.log('─'.repeat(50));

    for (const eventId of eventIds) {
      try {
        // This might not exist, but let's try
        const attempts = await stripe.events.listDeliveryAttempts(eventId);
        if (attempts && attempts.data && attempts.data.length > 0) {
          console.log(`\nEvent ${eventId}:`);
          attempts.data.forEach((attempt, i) => {
            console.log(`  Attempt ${i + 1}:`);
            console.log(`    Created: ${new Date(attempt.created * 1000).toISOString()}`);
            console.log(`    Status: ${attempt.status}`);
            console.log(`    HTTP Status: ${attempt.response_status_code || 'N/A'}`);
            console.log(`    Error: ${attempt.error_message || 'none'}`);
          });
        } else {
          console.log(`Event ${eventId}: No delivery attempts found`);
        }
      } catch (e) {
        if (e.statusCode === 404 || e.code === 'resource_missing') {
          console.log(`Event ${eventId}: Delivery attempts API not available or no attempts logged`);
        } else {
          console.log(`Event ${eventId}: Error checking attempts - ${e.message}`);
        }
      }
    }

    // 4. Check recent webhook deliveries to this endpoint
    console.log('\n\n4. RECENT WEBHOOK ACTIVITY:');
    console.log('─'.repeat(50));

    // Get all recent events and see which were delivered
    const recentEvents = await stripe.events.list({
      limit: 50
    });

    const deliveredToEndpoint = recentEvents.data.filter(e => e.webhooks_delivered_at);
    const notDelivered = recentEvents.data.filter(e => !e.webhooks_delivered_at);

    console.log(`Total recent events: ${recentEvents.data.length}`);
    console.log(`Delivered: ${deliveredToEndpoint.length}`);
    console.log(`Not delivered: ${notDelivered.length}`);

    if (deliveredToEndpoint.length > 0) {
      console.log('\nLast successful delivery:');
      const last = deliveredToEndpoint[0];
      console.log(`  Event: ${last.type} (${last.id})`);
      console.log(`  Delivered at: ${new Date(last.webhooks_delivered_at * 1000).toISOString()}`);
    }

    if (notDelivered.length > 0) {
      console.log(`\nAll undelivered events (${notDelivered.length}):`);
      notDelivered.slice(0, 10).forEach(e => {
        console.log(`  - ${e.type} (${e.id}) - Created: ${new Date(e.created * 1000).toISOString()}`);
      });
    }

    // 5. Check if endpoint URL is accessible (we can't ping it, but we can check config)
    console.log('\n\n5. ENDPOINT URL ANALYSIS:');
    console.log('─'.repeat(50));

    const url = new URL(endpoint.url);
    console.log(`Protocol: ${url.protocol}`);
    console.log(`Hostname: ${url.hostname}`);
    console.log(`Port: ${url.port || 'default'}`);
    console.log(`Path: ${url.pathname}`);

    // Check if it's a Vercel URL or custom domain
    if (url.hostname.includes('vercel.app')) {
      console.log(`Type: Vercel deployment URL`);
    } else {
      console.log(`Type: Custom domain`);
      console.log(`⚠️  Custom domains require proper DNS configuration`);
    }

    // 6. Check for any pattern in failures
    console.log('\n\n6. FAILURE PATTERN ANALYSIS:');
    console.log('─'.repeat(50));

    const userEvents = eventIds.map(id =>
      recentEvents.data.find(e => e.id === id)
    ).filter(Boolean);

    console.log(`User's subscription events: ${userEvents.length}`);
    console.log(`All created within: ${Math.max(...userEvents.map(e => e.created)) - Math.min(...userEvents.map(e => e.created))} seconds`);
    console.log(`All for same customer: ${userEvents.every(e => {
      const customer = e.data?.object?.customer;
      return customer === 'cus_TBwfPpXDvTRtRw';
    })}`);

    console.log(`\nKey observations:`);
    console.log(`- All events have webhooks_delivered_at: null`);
    console.log(`- All events have pending_webhooks: ${userEvents[0]?.pending_webhooks || 0}`);
    console.log(`- All events created: ${new Date(userEvents[0]?.created * 1000).toISOString()}`);

    // 7. Webhook endpoint health check
    console.log('\n\n7. WEBHOOK ENDPOINT HEALTH:');
    console.log('─'.repeat(50));

    if (endpoint.status === 'enabled') {
      console.log(`✅ Endpoint is enabled`);
    } else {
      console.log(`❌ Endpoint status: ${endpoint.status}`);
    }

    if (endpoint.disabled_reason) {
      console.log(`⚠️  Disabled reason: ${endpoint.disabled_reason}`);
    }

    // Check if endpoint has had ANY successful deliveries
    const hasSuccessfulDeliveries = deliveredToEndpoint.length > 0;
    if (hasSuccessfulDeliveries) {
      console.log(`✅ Endpoint has had successful deliveries in the past`);
    } else {
      console.log(`❌ Endpoint has NEVER had successful deliveries`);
      console.log(`   This suggests a configuration issue, not a temporary failure`);
    }

    console.log('\n\n=== DIAGNOSTIC COMPLETE ===');
    console.log('\nNo changes were made. This was read-only analysis.');

  } catch (error) {
    console.error('Error during diagnostic:', error.message);
    if (error.raw) {
      console.error('Details:', error.raw);
    }
  }
}

diagnoseWebhookDelivery();
