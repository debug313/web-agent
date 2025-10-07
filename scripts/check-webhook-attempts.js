const https = require('https');

const STRIPE_KEY = 'sk_live_REDACTED';

function stripeRequest(path) {
  return new Promise((resolve, reject) => {
    https.request({
      hostname: 'api.stripe.com',
      path: path,
      method: 'GET',
      headers: { 'Authorization': `Bearer ${STRIPE_KEY}` }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject).end();
  });
}

(async () => {
  try {
    console.log('WEBHOOK DELIVERY ATTEMPTS ANALYSIS');
    console.log('='.repeat(80));

    // Get the specific event
    const eventId = 'evt_1SFYm8HXTjPUMyJT0lcFlU6B';
    console.log(`\nFetching event: ${eventId}`);
    console.log('');

    const event = await stripeRequest(`/v1/events/${eventId}`);

    console.log('Event Details:');
    console.log(`  Type: ${event.type}`);
    console.log(`  Created: ${new Date(event.created * 1000).toISOString()}`);
    console.log(`  Livemode: ${event.livemode}`);

    if (event.request) {
      console.log('\n  Request Info:');
      console.log(`    Request ID: ${event.request.id || 'N/A'}`);
      console.log(`    Idempotency Key: ${event.request.idempotency_key || 'N/A'}`);
    }

    // Check if there are webhook delivery attempts
    console.log('\n\nWebhook Delivery Status:');
    console.log('-'.repeat(80));

    // Try to get webhook endpoints
    const endpoints = await stripeRequest('/v1/webhook_endpoints?limit=10');

    console.log(`\nFound ${endpoints.data.length} webhook endpoints`);

    // Get delivery attempts for each endpoint
    for (const endpoint of endpoints.data) {
      if (endpoint.url.includes('agentalex.ai')) {
        console.log(`\n>>> Endpoint: ${endpoint.url}`);
        console.log(`    Endpoint ID: ${endpoint.id}`);
        console.log(`    Created: ${new Date(endpoint.created * 1000).toISOString()}`);
        console.log(`    Status: ${endpoint.status}`);

        // Try to get webhook delivery attempts (may not be available in API)
        console.log('\n    Checking delivery attempts...');

        // Note: Stripe doesn't expose webhook attempt details via API
        // Only available in Dashboard > Developers > Webhooks > [endpoint] > Attempts
        console.log('    (Delivery attempt details only available in Stripe Dashboard)');
        console.log('    Go to: Stripe Dashboard > Developers > Webhooks');
        console.log(`    Select endpoint: ${endpoint.id}`);
        console.log('    Click "Logs" tab to see delivery attempts with response codes');
      }
    }

    // Check if event has any metadata about delivery
    console.log('\n\nEvent Metadata:');
    console.log('-'.repeat(80));

    const session = event.data.object;
    console.log('Session ID:', session.id);
    console.log('Customer:', session.customer);
    console.log('Customer Email:', session.customer_email);
    console.log('Payment Status:', session.payment_status);

    if (session.metadata) {
      console.log('\nSession Metadata:');
      Object.entries(session.metadata).forEach(([key, value]) => {
        console.log(`  ${key}: ${value}`);
      });
    }

    console.log('\n\n' + '='.repeat(80));
    console.log('NEXT STEPS:');
    console.log('='.repeat(80));
    console.log('\n1. Check Stripe Dashboard for webhook delivery attempts:');
    console.log('   - Go to: Developers > Webhooks > [select endpoint]');
    console.log('   - Click "Logs" or "Attempts" tab');
    console.log('   - Filter by date: 2025-10-07');
    console.log('   - Look for response codes (200 = success, 400 = signature fail, 500 = error)');
    console.log('\n2. Each delivery attempt shows:');
    console.log('   - HTTP response code from your endpoint');
    console.log('   - Response body (if any error)');
    console.log('   - Latency');
    console.log('\n3. If response code is 200:');
    console.log('   - Webhook was received and processed without errors');
    console.log('   - Issue is in your business logic (database update, etc)');
    console.log('\n4. If response code is 400:');
    console.log('   - Signature verification failed');
    console.log('   - Check STRIPE_WEBHOOK_SECRET matches endpoint signing secret');
    console.log('\n5. If response code is 500:');
    console.log('   - Server error occurred');
    console.log('   - Check Vercel logs for error details');

  } catch (error) {
    console.error('\nERROR:', error.message);
  }
})();
