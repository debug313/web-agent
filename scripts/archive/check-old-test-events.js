const Stripe = require('stripe');
const fs = require('fs');

const envContent = fs.readFileSync('.env.local', 'utf8');
const testKey = envContent.match(/STRIPE_SECRET_KEY\s*=\s*(sk_test_[^\s]+)/)[1];
const stripe = new Stripe(testKey);

async function checkOldTestEvents() {
  console.log('=== CHECKING TEST MODE WEBHOOKS FROM 1-3 DAYS AGO ===\n');
  console.log('Looking for when test mode was working...\n');

  try {
    // Get events from 3 days ago
    const threeDaysAgo = Math.floor((Date.now() - (3 * 24 * 60 * 60 * 1000)) / 1000);

    const events = await stripe.events.list({
      limit: 100,
      created: { gte: threeDaysAgo }
    });

    console.log(`Total events in last 3 days: ${events.data.length}\n`);

    // Group by day
    const byDay = {};
    events.data.forEach(e => {
      const day = new Date(e.created * 1000).toISOString().split('T')[0];
      if (!byDay[day]) byDay[day] = { total: 0, delivered: 0 };
      byDay[day].total++;
      if (e.webhooks_delivered_at) byDay[day].delivered++;
    });

    console.log('Delivery success by day:\n');
    Object.keys(byDay).sort().reverse().forEach(day => {
      const stats = byDay[day];
      const rate = ((stats.delivered / stats.total) * 100).toFixed(1);
      console.log(`${day}: ${stats.delivered}/${stats.total} delivered (${rate}%)`);
    });

    const delivered = events.data.filter(e => e.webhooks_delivered_at);

    if (delivered.length > 0) {
      console.log(`\n✅ FOUND ${delivered.length} DELIVERED WEBHOOKS IN TEST MODE!\n`);
      console.log('Most recent successful deliveries:\n');

      delivered.slice(0, 5).forEach((e, i) => {
        console.log(`${i + 1}. ${e.type}`);
        console.log(`   Created: ${new Date(e.created * 1000).toISOString()}`);
        console.log(`   Delivered: ${new Date(e.webhooks_delivered_at * 1000).toISOString()}`);
        console.log('');
      });

      // Find when deliveries stopped
      const lastDelivered = delivered[0];
      const firstFailed = events.data.find(e =>
        !e.webhooks_delivered_at && e.created > lastDelivered.created
      );

      console.log('='.repeat(70));
      console.log('TIMELINE ANALYSIS');
      console.log('='.repeat(70));
      console.log(`\nLast successful delivery: ${new Date(lastDelivered.webhooks_delivered_at * 1000).toISOString()}`);
      console.log(`Event type: ${lastDelivered.type}`);

      if (firstFailed) {
        console.log(`\nFirst failed delivery: ${new Date(firstFailed.created * 1000).toISOString()}`);
        console.log(`Event type: ${firstFailed.type}`);
        console.log(`\n🎯 Webhooks stopped working between:`);
        console.log(`   ${new Date(lastDelivered.created * 1000).toISOString()}`);
        console.log(`   ${new Date(firstFailed.created * 1000).toISOString()}`);
        console.log(`\nWhat changed during this time?`);
      }

    } else {
      console.log('\n❌ NO delivered webhooks found in test mode (last 3 days)');
      console.log('Test mode webhooks have been broken for at least 3 days');
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

checkOldTestEvents();
