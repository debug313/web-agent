const Stripe = require('stripe');
const fs = require('fs');

const envContent = fs.readFileSync('.env.local', 'utf8');
const testKey = envContent.match(/STRIPE_SECRET_KEY\s*=\s*(sk_test_[^\s]+)/)[1];
const stripeTest = new Stripe(testKey);
const stripeLive = new Stripe('sk_live_REDACTED');

async function findLastWorkingWebhook() {
  console.log('=== SEARCHING FOR LAST WORKING WEBHOOK EVER ===\n');

  try {
    // Check test mode - go back as far as possible
    console.log('Checking TEST MODE (going back as far as possible)...\n');

    let hasMore = true;
    let lastEventId = null;
    let checkedCount = 0;
    let deliveredEvents = [];

    while (hasMore && checkedCount < 500) {
      const params = { limit: 100 };
      if (lastEventId) params.starting_after = lastEventId;

      const events = await stripeTest.events.list(params);

      checkedCount += events.data.length;

      const delivered = events.data.filter(e => e.webhooks_delivered_at);
      if (delivered.length > 0) {
        deliveredEvents = deliveredEvents.concat(delivered);
      }

      if (events.data.length === 0 || !events.has_more) {
        hasMore = false;
      } else {
        lastEventId = events.data[events.data.length - 1].id;
      }

      if (deliveredEvents.length > 0) {
        break; // Found some, stop searching
      }
    }

    console.log(`Checked ${checkedCount} test mode events`);
    console.log(`Found ${deliveredEvents.length} delivered webhooks\n`);

    if (deliveredEvents.length > 0) {
      const lastSuccess = deliveredEvents[0]; // Most recent
      const oldestSuccess = deliveredEvents[deliveredEvents.length - 1]; // Oldest found

      console.log('✅ LAST SUCCESSFUL WEBHOOK IN TEST MODE:\n');
      console.log(`Event Type: ${lastSuccess.type}`);
      console.log(`Event ID: ${lastSuccess.id}`);
      console.log(`Created: ${new Date(lastSuccess.created * 1000).toISOString()}`);
      console.log(`Delivered: ${new Date(lastSuccess.webhooks_delivered_at * 1000).toISOString()}`);

      const daysAgo = Math.floor((Date.now() - lastSuccess.webhooks_delivered_at * 1000) / (1000 * 60 * 60 * 24));
      console.log(`\nThat was ${daysAgo} days ago\n`);

      if (deliveredEvents.length > 1) {
        console.log(`Total delivered webhooks found: ${deliveredEvents.length}`);
        console.log(`Date range: ${new Date(oldestSuccess.created * 1000).toISOString()} to ${new Date(lastSuccess.created * 1000).toISOString()}`);
      }
    } else {
      console.log('❌ NO delivered webhooks found in test mode');
      console.log(`   Checked ${checkedCount} events (as far back as Stripe keeps them)`);
      console.log('   Webhooks have NEVER worked, or last worked beyond event retention period');
    }

    // Now check live mode
    console.log('\n' + '='.repeat(70));
    console.log('Checking LIVE MODE...\n');

    const liveEvents = await stripeLive.events.list({ limit: 100 });
    const liveDelivered = liveEvents.data.filter(e => e.webhooks_delivered_at);

    console.log(`Checked ${liveEvents.data.length} live mode events`);
    console.log(`Found ${liveDelivered.length} delivered webhooks\n`);

    if (liveDelivered.length > 0) {
      const lastLiveSuccess = liveDelivered[0];
      console.log('✅ LAST SUCCESSFUL WEBHOOK IN LIVE MODE:\n');
      console.log(`Event Type: ${lastLiveSuccess.type}`);
      console.log(`Event ID: ${lastLiveSuccess.id}`);
      console.log(`Created: ${new Date(lastLiveSuccess.created * 1000).toISOString()}`);
      console.log(`Delivered: ${new Date(lastLiveSuccess.webhooks_delivered_at * 1000).toISOString()}`);

      const daysAgoLive = Math.floor((Date.now() - lastLiveSuccess.webhooks_delivered_at * 1000) / (1000 * 60 * 60 * 24));
      console.log(`\nThat was ${daysAgoLive} days ago`);
    } else {
      console.log('❌ NO delivered webhooks found in live mode');
    }

    // Summary
    console.log('\n' + '='.repeat(70));
    console.log('SUMMARY');
    console.log('='.repeat(70));

    if (deliveredEvents.length === 0 && liveDelivered.length === 0) {
      console.log('\n❌ WEBHOOKS HAVE NEVER WORKED');
      console.log('\nThis means:');
      console.log('- When you tested and saw it "working", it wasn\'t via webhooks');
      console.log('- Database was likely updating via a different mechanism');
      console.log('- Possibly: Stripe API polling on redirect');
      console.log('- Possibly: Stripe CLI local forwarding');
      console.log('- Possibly: Manual database updates during testing');
    } else {
      const lastWorking = deliveredEvents.length > 0 ? deliveredEvents[0] : liveDelivered[0];
      const daysAgo = Math.floor((Date.now() - lastWorking.webhooks_delivered_at * 1000) / (1000 * 60 * 60 * 24));

      console.log(`\n✅ Last working webhook was ${daysAgo} days ago`);
      console.log(`Date: ${new Date(lastWorking.webhooks_delivered_at * 1000).toISOString()}`);
      console.log('\nWebhooks stopped working after that date');
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

findLastWorkingWebhook();
