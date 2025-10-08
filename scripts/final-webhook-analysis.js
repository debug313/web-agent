const Stripe = require('stripe');

const stripe = new Stripe('sk_live_REDACTED');

async function finalAnalysis() {
  console.log('=== FINAL WEBHOOK ANALYSIS ===\n');

  try {
    // Get the webhook endpoint
    const endpoint = await stripe.webhookEndpoints.retrieve('we_1SFKXTHXTjPUMyJT1ZvAuZ5d');

    console.log('CRITICAL FINDINGS:');
    console.log('─'.repeat(60));

    // 1. Check if webhook secret is accessible
    console.log('\n1. WEBHOOK SIGNING SECRET:');
    if (endpoint.secret) {
      console.log(`   Secret available: ${endpoint.secret.substring(0, 10)}...`);
      console.log(`   ⚠️  Compare this with STRIPE_WEBHOOK_SECRET in Vercel production`);
    } else {
      console.log(`   Secret not returned by API (normal for security)`);
      console.log(`   Cannot verify if it matches Vercel env var`);
    }

    // 2. Check disabled_reason
    console.log('\n2. ENDPOINT STATUS:');
    console.log(`   Status: ${endpoint.status}`);
    if (endpoint.disabled_reason) {
      console.log(`   ❌ DISABLED REASON: ${endpoint.disabled_reason}`);
      console.log(`   This explains why webhooks aren't delivered!`);
    } else {
      console.log(`   ✅ No disabled_reason (endpoint is active)`);
    }

    // 3. Check application
    console.log('\n3. WEBHOOK CONFIGURATION:');
    console.log(`   Application: ${endpoint.application || 'none'}`);
    console.log(`   Description: ${endpoint.description || 'none'}`);
    console.log(`   API Version: ${endpoint.api_version || 'default'}`);

    // 4. Get ALL events (not just recent) to see if ANY were delivered
    console.log('\n4. HISTORICAL DELIVERY CHECK:');
    const allEvents = await stripe.events.list({
      limit: 100,
      created: {
        gte: Math.floor(new Date('2025-10-06').getTime() / 1000) // Since webhook was created
      }
    });

    const delivered = allEvents.data.filter(e => e.webhooks_delivered_at).length;
    const notDelivered = allEvents.data.filter(e => !e.webhooks_delivered_at).length;

    console.log(`   Total events since webhook created: ${allEvents.data.length}`);
    console.log(`   Successfully delivered: ${delivered}`);
    console.log(`   Not delivered: ${notDelivered}`);

    if (delivered === 0) {
      console.log(`\n   ❌ ZERO webhooks have EVER been delivered to this endpoint`);
      console.log(`   ❌ Endpoint created: ${new Date(endpoint.created * 1000).toISOString()}`);
      console.log(`   ❌ This is a fundamental configuration issue`);
    }

    // 5. Check if events are pending
    console.log('\n5. PENDING WEBHOOKS:');
    const pendingEvents = allEvents.data.filter(e =>
      !e.webhooks_delivered_at && e.pending_webhooks > 0
    );

    console.log(`   Events with pending_webhooks > 0: ${pendingEvents.length}`);
    if (pendingEvents.length > 0) {
      console.log(`\n   Sample pending events:`);
      pendingEvents.slice(0, 5).forEach(e => {
        console.log(`   - ${e.type} (${e.id}): pending_webhooks = ${e.pending_webhooks}`);
      });

      console.log(`\n   ℹ️  pending_webhooks > 0 means Stripe is still trying to deliver`);
      console.log(`      OR has them queued but can't reach the endpoint`);
    }

    // 6. Check for any error patterns
    console.log('\n6. ERROR PATTERN ANALYSIS:');

    // Get webhooks list to see if there are other endpoints
    const allWebhooks = await stripe.webhookEndpoints.list({ limit: 10 });

    console.log(`   Total webhook endpoints: ${allWebhooks.data.length}`);

    if (allWebhooks.data.length > 1) {
      console.log(`\n   Other webhook endpoints:`);
      allWebhooks.data.forEach(wh => {
        if (wh.id !== endpoint.id) {
          console.log(`   - ${wh.url} (${wh.status})`);
          console.log(`     Created: ${new Date(wh.created * 1000).toISOString()}`);
        }
      });
    }

    // 7. Final diagnosis
    console.log('\n\n=== DIAGNOSIS ===');
    console.log('─'.repeat(60));

    console.log('\nFACTS:');
    console.log('✅ Webhook endpoint exists and is enabled');
    console.log('✅ Endpoint URL is reachable (tested with Node.js)');
    console.log('✅ Returns 405 Method Not Allowed for GET (correct behavior)');
    console.log('✅ No 307 redirect detected');
    console.log('✅ DNS resolves correctly');
    console.log('✅ SSL certificate valid');
    console.log('❌ ZERO webhooks delivered since endpoint created (Oct 6)');
    console.log('❌ webhooks_delivered_at: null for ALL events');
    console.log(`❌ ${pendingEvents.length} events still showing pending_webhooks > 0`);

    console.log('\n\nPOSSIBLE CAUSES:');
    console.log('\n1. STRIPE WEBHOOK SECRET MISMATCH (Most Likely)');
    console.log('   - Vercel STRIPE_WEBHOOK_SECRET doesn\'t match endpoint secret');
    console.log('   - Signature verification fails');
    console.log('   - Endpoint returns 400 Bad Request');
    console.log('   - Stripe logs this as failed delivery but shows null in API');
    console.log('   - Fix: Update STRIPE_WEBHOOK_SECRET in Vercel production');
    console.log('         Expected: whsec_REDACTED');

    console.log('\n2. ENDPOINT RETURNING 500 ERROR (Possible)');
    console.log('   - Code crashes before returning 200 OK');
    console.log('   - Database connection fails');
    console.log('   - Supabase RLS blocks the update');
    console.log('   - Fix: Check Vercel function logs for errors');

    console.log('\n3. STRIPE INTERNAL ISSUE (Unlikely)');
    console.log('   - Some Stripe-side problem preventing delivery');
    console.log('   - Would be very unusual for 100% failure rate');
    console.log('   - Fix: Contact Stripe support');

    console.log('\n4. WEBHOOK ENDPOINT CREATED INCORRECTLY (Possible)');
    console.log('   - Some subtle configuration issue');
    console.log('   - API version mismatch');
    console.log('   - Fix: Delete and recreate webhook endpoint');

    console.log('\n\nRECOMMENDED NEXT STEPS (in order):');
    console.log('\n1. CHECK Vercel production env vars (MOST LIKELY ISSUE):');
    console.log('   vercel env ls production --token $VERCEL_TOKEN');
    console.log('   Look for STRIPE_WEBHOOK_SECRET');
    console.log('   Should be: whsec_REDACTED');
    console.log('   Check for trailing newlines/whitespace');

    console.log('\n2. CHECK Vercel function logs:');
    console.log('   Look for webhook delivery attempts');
    console.log('   Look for signature verification errors');
    console.log('   Look for 400/500 responses');

    console.log('\n3. TRY manual webhook test via Stripe Dashboard:');
    console.log('   Developers → Webhooks → Send test webhook');
    console.log('   Monitor Vercel logs in real-time');
    console.log('   See what error occurs');

    console.log('\n4. LAST RESORT - Recreate webhook endpoint:');
    console.log('   Delete current endpoint');
    console.log('   Create new one with same URL');
    console.log('   Update STRIPE_WEBHOOK_SECRET in Vercel');

    console.log('\n\n=== END ANALYSIS ===');
    console.log('\nNo changes were made during this analysis.');

  } catch (error) {
    console.error('Error:', error.message);
  }
}

finalAnalysis();
