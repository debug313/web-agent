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
    console.log('STRIPE CONFIGURATION ANALYSIS:');
    console.log('='.repeat(70));

    // Get customer subscription
    const subs = await stripeRequest('/v1/subscriptions?customer=cus_TBwfPpXDvTRtRw&limit=1');

    if (subs.data.length > 0) {
      const sub = subs.data[0];
      const priceId = sub.items.data[0]?.price.id;

      console.log('\n1. CUSTOMER SUBSCRIPTION:');
      console.log('-'.repeat(70));
      console.log(`   Customer: cus_TBwfPpXDvTRtRw (chancewoodle@gmail.com)`);
      console.log(`   Subscription ID: ${sub.id}`);
      console.log(`   Status: ${sub.status}`);
      console.log(`   Price ID: ${priceId}`);
      console.log(`   Created: ${new Date(sub.created * 1000).toISOString()}`);
      console.log(`   Current Period: ${new Date(sub.current_period_start * 1000).toISOString()}`);
      console.log(`                to ${new Date(sub.current_period_end * 1000).toISOString()}`);
    }

    // Get all active prices
    const prices = await stripeRequest('/v1/prices?active=true&limit=10');

    console.log('\n\n2. ALL ACTIVE STRIPE PRICES:');
    console.log('-'.repeat(70));

    prices.data.forEach(price => {
      console.log(`\n   ${price.nickname || 'Unnamed'}:`);
      console.log(`   Price ID: ${price.id}`);
      console.log(`   Amount: $${(price.unit_amount / 100).toFixed(2)} ${price.currency.toUpperCase()}`);
      console.log(`   Interval: ${price.recurring?.interval || 'one-time'}`);
      console.log(`   Product: ${price.product}`);
    });

    // Check checkout session
    console.log('\n\n3. RECENT CHECKOUT SESSION:');
    console.log('-'.repeat(70));

    const sessions = await stripeRequest('/v1/checkout/sessions?customer=cus_TBwfPpXDvTRtRw&limit=1');

    if (sessions.data.length > 0) {
      const session = sessions.data[0];
      console.log(`   Session ID: ${session.id}`);
      console.log(`   Payment Status: ${session.payment_status}`);
      console.log(`   Customer Email: ${session.customer_email}`);
      console.log(`   Metadata:`);
      if (session.metadata && Object.keys(session.metadata).length > 0) {
        Object.entries(session.metadata).forEach(([key, value]) => {
          console.log(`     ${key}: ${value}`);
        });
      } else {
        console.log('     [EMPTY - THIS IS A PROBLEM!]');
      }
    }

  } catch (error) {
    console.error('ERROR:', error.message);
  }
})();
