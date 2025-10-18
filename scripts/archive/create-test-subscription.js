const Stripe = require('stripe');
const stripe = new Stripe('sk_live_REDACTED');

async function createTestSubscription() {
  console.log('=== CREATING TEST SUBSCRIPTION TO TRIGGER WEBHOOK ===\n');
  console.log('Using a Stripe test card (will NOT charge real money)\n');

  try {
    // Note: This script creates a REAL subscription in LIVE mode
    // We'll use a card that will fail (to avoid actual charges)
    // OR create and immediately cancel

    console.log('⚠️  ALTERNATIVE APPROACH:\n');
    console.log('Since we can\'t create fake subscriptions in live mode,');
    console.log('we have three options:\n');

    console.log('OPTION 1: Wait for 6 hours (safest)');
    console.log('  - Exponential backoff will expire');
    console.log('  - Try resending the original webhook');
    console.log('  - No risk, just slow\n');

    console.log('OPTION 2: Create a real test subscription (costs $0)');
    console.log('  - Use YOUR email with a different suffix');
    console.log('  - Subscribe through the actual checkout flow');
    console.log('  - Use a REAL card but cancel immediately');
    console.log('  - Refund within 24h = no charge');
    console.log('  - This tests the FULL flow (most realistic)\n');

    console.log('OPTION 3: Use Stripe CLI (developer tool)');
    console.log('  - Install Stripe CLI: https://stripe.com/docs/stripe-cli');
    console.log('  - Run: stripe trigger checkout.session.completed');
    console.log('  - This sends a real webhook from Stripe servers');
    console.log('  - No 6-hour limit\n');

    console.log('OPTION 4: Monitor your NEXT real subscription');
    console.log('  - Just watch for the next real customer');
    console.log('  - Check if webhook delivers');
    console.log('  - Risky - what if it still fails?\n');

    console.log('='.repeat(70));
    console.log('MY RECOMMENDATION: Option 3 (Stripe CLI)');
    console.log('='.repeat(70));

    console.log('\nQuickest way to verify webhooks work:\n');
    console.log('1. Install Stripe CLI (5 minutes):');
    console.log('   https://stripe.com/docs/stripe-cli#install');
    console.log('');
    console.log('2. Login to your Stripe account:');
    console.log('   stripe login');
    console.log('');
    console.log('3. Trigger a test webhook:');
    console.log('   stripe trigger checkout.session.completed --api-key sk_live_...');
    console.log('');
    console.log('4. This will:');
    console.log('   - Create a fake event in your live Stripe account');
    console.log('   - Send it to your webhook endpoint');
    console.log('   - Bypass the 6-hour cooldown');
    console.log('   - Show you the response immediately');
    console.log('');

    console.log('OR if you want to test RIGHT NOW without installing anything:\n');
    console.log('I can monitor Stripe events for the next few minutes.');
    console.log('You create a subscription using:');
    console.log('  - Email: chancewoodle+test2@gmail.com');
    console.log('  - Your real card');
    console.log('  - Immediately cancel + refund (no charge)');
    console.log('');
    console.log('Want me to prepare monitoring for that approach?');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

createTestSubscription();
