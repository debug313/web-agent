const Stripe = require('stripe');

const stripe = new Stripe('sk_live_REDACTED');

async function sendTestWebhook() {
  console.log('=== SENDING TEST WEBHOOK VIA STRIPE API ===\n');
  console.log('This creates a NEW test event instead of resending the old one\n');

  try {
    // Get the webhook endpoint
    const endpoint = await stripe.webhookEndpoints.retrieve('we_1SFKXTHXTjPUMyJT1ZvAuZ5d');
    console.log(`Webhook endpoint: ${endpoint.url}`);
    console.log(`Status: ${endpoint.status}\n`);

    // Unfortunately, Stripe API doesn't have a direct "send test webhook" endpoint
    // We need to use the Dashboard for that
    console.log('❌ Cannot send test webhook via API');
    console.log('   Stripe requires using the Dashboard for test webhooks\n');

    console.log('Alternative options:\n');

    console.log('1. WAIT for exponential backoff to expire (6 hours)');
    console.log('   Then Stripe will retry automatically\n');

    console.log('2. CREATE a new test subscription');
    console.log('   Use a test card, trigger new webhook events');
    console.log('   Won\'t cost money if using test card\n');

    console.log('3. CHECK Vercel function logs RIGHT NOW');
    console.log('   Stripe is probably STILL trying to deliver webhooks');
    console.log('   Check: https://vercel.com/michaels-projects-48056b15/web-agent/logs\n');

    console.log('4. MANUALLY trigger via curl (simulate Stripe)');
    console.log('   I can craft a webhook payload and send it\n');

    // Get the original checkout session to construct a test payload
    console.log('Getting your original checkout session for payload...\n');

    const events = await stripe.events.retrieve('evt_1SFYm8HXTjPUMyJT0lcFlU6B');
    const session = events.data.object;

    console.log('Original checkout session data:');
    console.log(`  Customer: ${session.customer}`);
    console.log(`  Subscription: ${session.subscription}`);
    console.log(`  Email: ${session.customer_email}`);
    console.log(`  Metadata:`, session.metadata);

    console.log('\n=== RECOMMENDATION ===');
    console.log('\nBest approach: Check Vercel logs NOW');
    console.log('Stripe may still be trying to deliver webhooks');
    console.log('Logs will show the exact error (likely "Invalid signature")\n');

    console.log('If logs show signature errors:');
    console.log('1. Webhook secret in Vercel production is wrong');
    console.log('2. Update it to: whsec_REDACTED');
    console.log('3. Redeploy');
    console.log('4. Wait for Stripe retry (or create new test subscription)');

  } catch (error) {
    console.error('Error:', error.message);
  }
}

sendTestWebhook();
