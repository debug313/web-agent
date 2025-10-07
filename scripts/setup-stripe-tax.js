/**
 * Stripe Tax Configuration Script
 *
 * Configures Stripe Tax settings via API:
 * - Sets head office location (origin address for tax calculation)
 * - Sets default tax code for SaaS products
 * - Sets tax behavior to exclusive (tax added on top of price)
 */

const Stripe = require('stripe');

// Use live mode credentials
const LIVE_SECRET = 'sk_live_REDACTED';

const stripe = new Stripe(LIVE_SECRET, { apiVersion: '2025-08-27.basil' });

async function setupStripeTax() {
  console.log('='.repeat(60));
  console.log('STRIPE TAX CONFIGURATION');
  console.log('='.repeat(60));

  try {
    // Check current tax settings status
    console.log('\n[1/3] Checking current tax settings...');
    const currentSettings = await stripe.tax.settings.retrieve();
    console.log(`   Current status: ${currentSettings.status}`);

    // Update tax settings with origin address and defaults
    console.log('\n[2/3] Configuring tax settings...');
    const updatedSettings = await stripe.tax.settings.update({
      head_office: {
        address: {
          line1: '2003 S Lakeshore Dr.',
          city: 'Rockwall',
          state: 'TX',
          postal_code: '75087',
          country: 'US'
        }
      },
      defaults: {
        tax_code: 'txcd_10103000',  // Software as a Service (SaaS)
        tax_behavior: 'exclusive'    // Tax added on top of price
      }
    });

    console.log('   ✅ Tax settings updated!');
    console.log(`   Status: ${updatedSettings.status}`);
    console.log(`   Origin: ${updatedSettings.head_office.address.city}, ${updatedSettings.head_office.address.state}`);
    console.log(`   Tax Code: ${updatedSettings.defaults.tax_code} (SaaS)`);
    console.log(`   Tax Behavior: ${updatedSettings.defaults.tax_behavior}`);

    // Verify final status
    console.log('\n[3/3] Verifying configuration...');
    const finalSettings = await stripe.tax.settings.retrieve();

    if (finalSettings.status === 'active') {
      console.log('   ✅ Stripe Tax is ACTIVE');
    } else {
      console.log(`   ⚠️  Status: ${finalSettings.status}`);
      console.log('   You may need to complete additional setup in Stripe Dashboard');
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ STRIPE TAX CONFIGURATION COMPLETE');
    console.log('='.repeat(60));
    console.log('\n📝 What this enables:');
    console.log('  • Automatic tax calculation based on customer location');
    console.log('  • Tax added on top of $19.99/$39.99 prices');
    console.log('  • Origin: Rockwall, TX (for tax sourcing rules)');
    console.log('  • Product type: SaaS (Software as a Service)');
    console.log('\n💡 Next steps:');
    console.log('  1. Test checkout at https://agentalex.ai');
    console.log('  2. Verify tax calculation appears');
    console.log('  3. Monitor tax obligations in Stripe Dashboard');
    console.log('  4. Register in states when you cross thresholds');
    console.log('\n');

  } catch (error) {
    console.error('\n❌ Configuration failed:', error.message);

    if (error.type === 'StripeInvalidRequestError') {
      console.error('\nPossible reasons:');
      console.error('  • Stripe Tax may not be available in your region');
      console.error('  • Your Stripe account may need additional verification');
      console.error('  • You may need to accept terms in Stripe Dashboard first');
      console.error('\nTry enabling Stripe Tax manually at:');
      console.error('  https://dashboard.stripe.com/settings/tax');
    }

    process.exit(1);
  }
}

// Run the configuration
setupStripeTax();
