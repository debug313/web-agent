const Stripe = require('stripe');
const stripe = new Stripe('sk_live_REDACTED');

async function checkDashboardErrors() {
  console.log('=== CHECKING WHY STRIPE CANNOT DELIVER ===\n');
  console.log('Investigating the delivery failure\n');

  try {
    // Get the endpoint
    const endpoints = await stripe.webhookEndpoints.list({ limit: 1 });
    const endpoint = endpoints.data[0];

    console.log('Webhook Endpoint Details:\n');
    console.log(`  URL: ${endpoint.url}`);
    console.log(`  ID: ${endpoint.id}`);
    console.log(`  Status: ${endpoint.status}`);
    console.log(`  Disabled: ${endpoint.disabled || false}`);

    if (endpoint.disabled_reason) {
      console.log(`  ❌ DISABLED REASON: ${endpoint.disabled_reason}`);
      console.log('\n  This is why webhooks are not being delivered!');
    } else {
      console.log(`  ✅ Not disabled`);
    }

    console.log(`  Description: ${endpoint.description || 'none'}`);
    console.log(`  API Version: ${endpoint.api_version || 'default'}`);

    // Unfortunately, Stripe API doesn't expose delivery attempt details
    // The detailed logs are only in the Dashboard

    console.log('\n' + '='.repeat(70));
    console.log('STRIPE DASHBOARD INVESTIGATION REQUIRED');
    console.log('='.repeat(70));

    console.log('\nThe API doesn\'t show WHY deliveries are failing.');
    console.log('You MUST check the Stripe Dashboard for detailed error logs:\n');

    console.log('📋 STEPS:\n');
    console.log('1. Go to Stripe Dashboard:');
    console.log('   https://dashboard.stripe.com/webhooks/' + endpoint.id);
    console.log('');
    console.log('2. Look for the "Logs" or "Attempts" tab');
    console.log('');
    console.log('3. Find the recent failed delivery attempt');
    console.log('   (Event: checkout.session.expired)');
    console.log('   (Time: just now - ' + new Date().toISOString() + ')');
    console.log('');
    console.log('4. Click on it to see the error details');
    console.log('');
    console.log('5. Look for error messages like:');
    console.log('   - "Connection timeout"');
    console.log('   - "SSL certificate error"');
    console.log('   - "Connection refused"');
    console.log('   - "Invalid signature" (shouldn\'t be this)');
    console.log('   - "500 Internal Server Error"');
    console.log('   - "DNS resolution failed"');
    console.log('');
    console.log('6. Report back EXACTLY what error you see');
    console.log('');

    console.log('⏰ THIS IS THE MOST CRITICAL STEP');
    console.log('   Without the error message, we\'re guessing');
    console.log('   The Stripe Dashboard will show the exact error\n');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

checkDashboardErrors();
