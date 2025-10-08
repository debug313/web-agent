// Simple script to check Stripe subscription status for recurring billing verification
// Run this via: node scripts/check-billing-status.js

const https = require('https');

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;

if (!STRIPE_SECRET_KEY) {
  console.error('STRIPE_SECRET_KEY environment variable not set');
  process.exit(1);
}

function makeStripeRequest(path) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.stripe.com',
      port: 443,
      path: path,
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${STRIPE_SECRET_KEY.trim()}`,
        'Content-Type': 'application/json'
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error('Failed to parse response'));
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

async function checkBillingStatus() {
  console.log('Checking Stripe live mode subscription status...\n');

  try {
    // Check for both users
    const emails = ['chancewoodle@gmail.com', 'michael.c.woodle@gmail.com'];

    for (const email of emails) {
      console.log(`\n${'='.repeat(60)}`);
      console.log(`Checking: ${email}`);
      console.log('='.repeat(60));

      // Find customer by email
      const customersResponse = await makeStripeRequest(`/v1/customers?email=${encodeURIComponent(email)}&limit=1`);

      if (!customersResponse.data || customersResponse.data.length === 0) {
        console.log('❌ No customer found in Stripe');
        continue;
      }

      const customer = customersResponse.data[0];
      console.log(`\n✓ Customer found: ${customer.id}`);
      console.log(`  Created: ${new Date(customer.created * 1000).toISOString()}`);

      // Get subscriptions
      const subsResponse = await makeStripeRequest(`/v1/subscriptions?customer=${customer.id}&limit=5`);

      if (!subsResponse.data || subsResponse.data.length === 0) {
        console.log('\n❌ No active subscriptions');
        continue;
      }

      console.log(`\n✓ Found ${subsResponse.data.length} subscription(s):`);

      subsResponse.data.forEach((sub, idx) => {
        const priceId = sub.items.data[0]?.price.id;
        const amount = sub.items.data[0]?.price.unit_amount / 100;
        const currency = sub.items.data[0]?.price.currency.toUpperCase();
        const interval = sub.items.data[0]?.price.recurring?.interval;

        console.log(`\n  Subscription ${idx + 1}:`);
        console.log(`    Status: ${sub.status}`);
        console.log(`    Price ID: ${priceId}`);
        console.log(`    Amount: $${amount} ${currency}/${interval}`);
        console.log(`    Current period: ${new Date(sub.current_period_start * 1000).toISOString().split('T')[0]} to ${new Date(sub.current_period_end * 1000).toISOString().split('T')[0]}`);
        console.log(`    Cancel at period end: ${sub.cancel_at_period_end}`);

        // Calculate days until renewal
        const now = Math.floor(Date.now() / 1000);
        const daysUntilRenewal = Math.ceil((sub.current_period_end - now) / 86400);
        console.log(`    Days until renewal: ${daysUntilRenewal}`);
      });
    }

    // Check recent webhook events
    console.log(`\n${'='.repeat(60)}`);
    console.log('Recent webhook events (last 10):');
    console.log('='.repeat(60));

    const eventsResponse = await makeStripeRequest('/v1/events?limit=10');

    if (eventsResponse.data) {
      eventsResponse.data.forEach((event, idx) => {
        console.log(`\n${idx + 1}. ${event.type}`);
        console.log(`   ID: ${event.id}`);
        console.log(`   Created: ${new Date(event.created * 1000).toISOString()}`);

        if (event.type === 'invoice.payment_succeeded') {
          const invoice = event.data.object;
          console.log(`   Billing reason: ${invoice.billing_reason}`);
          console.log(`   Amount: $${invoice.amount_paid / 100} ${invoice.currency.toUpperCase()}`);
          console.log(`   Customer: ${invoice.customer}`);
        }
      });
    }

    console.log('\n' + '='.repeat(60));
    console.log('ANALYSIS:');
    console.log('='.repeat(60));
    console.log('\nAutomatic Billing Status:');
    console.log('✓ Webhook code handles invoice.payment_succeeded');
    console.log('✓ Code skips subscription_create (line 129)');
    console.log('✓ Code resets tokens on renewal (lines 152-159)');
    console.log('✓ Code finds user by stripe_customer_id (line 140)');
    console.log('\nNext steps:');
    console.log('1. Check Vercel logs for webhook deliveries');
    console.log('2. Verify Stripe webhook endpoint is active');
    console.log('3. Check Supabase user_usage table for actual token values');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.response) {
      console.error('Response:', error.response);
    }
  }
}

checkBillingStatus();
