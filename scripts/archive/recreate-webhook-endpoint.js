const Stripe = require('stripe');
const stripe = new Stripe('sk_live_REDACTED');

async function recreateWebhook() {
  console.log('=== RECREATING STRIPE WEBHOOK ENDPOINT ===\n');

  try {
    // 1. Show current endpoint
    console.log('1. Current webhook endpoint:\n');
    const oldEndpoint = await stripe.webhookEndpoints.retrieve('we_1SFKXTHXTjPUMyJT1ZvAuZ5d');
    console.log(`   URL: ${oldEndpoint.url}`);
    console.log(`   ID: ${oldEndpoint.id}`);
    console.log(`   Status: ${oldEndpoint.status}`);
    console.log(`   Events: ${oldEndpoint.enabled_events.join(', ')}`);

    // 2. Delete old endpoint
    console.log('\n2. Deleting old endpoint...\n');
    await stripe.webhookEndpoints.del('we_1SFKXTHXTjPUMyJT1ZvAuZ5d');
    console.log('   ✅ Old endpoint deleted');

    // 3. Create new endpoint with ALL necessary events
    console.log('\n3. Creating new endpoint...\n');
    const newEndpoint = await stripe.webhookEndpoints.create({
      url: 'https://agentalex.ai/api/stripe/webhook',
      enabled_events: [
        'checkout.session.completed',
        'customer.subscription.created',  // ADDED - was missing!
        'customer.subscription.updated',
        'customer.subscription.deleted',
        'invoice.payment_succeeded',
        'invoice.payment_failed'
      ],
      description: 'Production webhook for subscription management (recreated)',
      api_version: '2025-08-27.basil'
    });

    console.log('   ✅ New endpoint created!');
    console.log(`   URL: ${newEndpoint.url}`);
    console.log(`   ID: ${newEndpoint.id}`);
    console.log(`   Status: ${newEndpoint.status}`);
    console.log(`   Events: ${newEndpoint.enabled_events.length} events enabled`);

    // 4. Output the new signing secret
    console.log('\n' + '='.repeat(70));
    console.log('NEW WEBHOOK SIGNING SECRET');
    console.log('='.repeat(70));
    console.log('\n🔑 COPY THIS SECRET (you will not see it again):\n');
    console.log(`   ${newEndpoint.secret}\n`);
    console.log('='.repeat(70));

    // 5. Instructions
    console.log('\n📋 NEXT STEPS - YOU MUST DO THIS:\n');
    console.log('1. Copy the secret above (starting with whsec_)');
    console.log('');
    console.log('2. Go to Vercel Dashboard:');
    console.log('   https://vercel.com/michaels-projects-48056b15/web-agent/settings/environment-variables');
    console.log('');
    console.log('3. Find STRIPE_WEBHOOK_SECRET in Production environment');
    console.log('');
    console.log('4. Click "Edit" and paste the new secret');
    console.log('');
    console.log('5. Click "Save"');
    console.log('');
    console.log('6. Redeploy (or wait for next deployment)');
    console.log('');
    console.log('7. Test webhook:');
    console.log('   - Go to Stripe Dashboard → Developers → Webhooks');
    console.log('   - Click on your endpoint');
    console.log('   - Click "Send test webhook"');
    console.log('   - Select "checkout.session.completed"');
    console.log('   - Should see 200 OK response');
    console.log('');

    console.log('🎯 WHAT CHANGED:');
    console.log('   - Fresh endpoint (clears any internal Stripe delivery issues)');
    console.log('   - Added customer.subscription.created event (was missing)');
    console.log('   - New signing secret (old one invalid now)');
    console.log('');

    console.log('✅ Webhook endpoint recreated successfully!');
    console.log('   New users should receive tokens once you update Vercel env var.\n');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.raw) {
      console.error('Details:', error.raw.message);
    }
  }
}

recreateWebhook();
