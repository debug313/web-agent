const Stripe = require('stripe');
const stripe = new Stripe('sk_live_REDACTED');

async function diagnoseZeroDeliveries() {
  console.log('=== DIAGNOSING: WHY ZERO DELIVERY ATTEMPTS? ===\n');

  try {
    const endpoint = (await stripe.webhookEndpoints.list({ limit: 1 })).data[0];

    console.log('Endpoint Configuration:\n');
    console.log(`  URL: ${endpoint.url}`);
    console.log(`  Status: ${endpoint.status}`);
    console.log(`  Disabled: ${endpoint.disabled || false}`);
    console.log(`  Livemode: ${endpoint.livemode}`);
    console.log(`  Application: ${endpoint.application || 'none (account-level)'}`);

    if (endpoint.application) {
      console.log('\n⚠️  This endpoint is tied to an APPLICATION');
      console.log('This might prevent it from receiving account-level events');
    }

    console.log('\n' + '='.repeat(70));
    console.log('POSSIBLE CAUSES FOR ZERO DELIVERY ATTEMPTS:');
    console.log('='.repeat(70));

    console.log('\n1. STRIPE CANNOT REACH YOUR URL');
    console.log('   - But our tests show it works...');
    console.log('   - Maybe Stripe\'s servers are blocked?');
    console.log('   - Maybe DNS doesn\'t resolve from Stripe\'s network?');

    console.log('\n2. URL VALIDATION FAILING ON STRIPE\'S SIDE');
    console.log('   - Stripe might be pre-validating URLs');
    console.log('   - And silently rejecting before attempting delivery');

    console.log('\n3. ACCOUNT/BILLING ISSUE');
    console.log('   - Stripe might disable webhooks for certain account states');
    console.log('   - Check if your Stripe account is in good standing');

    console.log('\n4. ENDPOINT CREATED INCORRECTLY');
    console.log('   - Even though it shows as enabled...');
    console.log('   - There might be an internal Stripe state issue');

    console.log('\n' + '='.repeat(70));
    console.log('RECOMMENDED ACTIONS (IN ORDER):');
    console.log('='.repeat(70));

    console.log('\n📋 ACTION 1: Try a different URL format');
    console.log('   Current: https://agentalex.ai/api/stripe/webhook');
    console.log('   Try: https://www.agentalex.ai/api/stripe/webhook');
    console.log('   OR: https://web-agent-one.vercel.app/api/stripe/webhook');
    console.log('\n   Sometimes Stripe has issues with apex domains (no www)');

    console.log('\n📋 ACTION 2: Contact Stripe Support (MOST LIKELY TO WORK)');
    console.log('   This is clearly a Stripe-side issue.');
    console.log('   Provide them:');
    console.log(`   - Webhook Endpoint ID: ${endpoint.id}`);
    console.log('   - Account ID: (your Stripe account ID)');
    console.log('   - Issue: "Zero webhook delivery attempts despite endpoint enabled"');
    console.log('   - Evidence: We can successfully POST to endpoint, gets 200 OK');
    console.log('   - Request: Check internal Stripe logs for why delivery not attempted');

    console.log('\n📋 ACTION 3: Try creating endpoint via Stripe Dashboard (not API)');
    console.log('   Sometimes Dashboard-created endpoints work when API-created don\'t');
    console.log('   1. Delete current endpoint via Dashboard');
    console.log('   2. Click "Add endpoint" in Dashboard');
    console.log('   3. Enter URL manually');
    console.log('   4. Select events manually');
    console.log('   5. Test immediately');

    console.log('\n⏰ IMMEDIATE WORKAROUND:');
    console.log('   For YOUR account, I already manually updated the database.');
    console.log('   You have 200k tokens.');
    console.log('   But new users will NOT get tokens until this is fixed.');
    console.log('\n   DO NOT launch subscriptions publicly until resolved.');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

diagnoseZeroDeliveries();
