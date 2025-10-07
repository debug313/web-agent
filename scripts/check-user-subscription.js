const Stripe = require('stripe');

// Using live mode secret key
const stripe = new Stripe('sk_live_REDACTED');

async function checkUserSubscription() {
  try {
    console.log('Searching for customer: chancewoodle@gmail.com\n');

    // Find customer by email
    const customers = await stripe.customers.list({
      email: 'chancewoodle@gmail.com',
      limit: 1
    });

    if (customers.data.length === 0) {
      console.log('No customer found with that email');
      return;
    }

    const customer = customers.data[0];
    console.log('Customer found:');
    console.log('- ID:', customer.id);
    console.log('- Email:', customer.email);
    console.log('- Created:', new Date(customer.created * 1000).toISOString());
    console.log();

    // Get subscriptions
    const subscriptions = await stripe.subscriptions.list({
      customer: customer.id,
      limit: 10
    });

    console.log('Subscriptions:', subscriptions.data.length);
    console.log();

    subscriptions.data.forEach((sub, i) => {
      console.log(`Subscription ${i + 1}:`);
      console.log('- ID:', sub.id);
      console.log('- Status:', sub.status);
      console.log('- Price ID:', sub.items.data[0]?.price.id);
      console.log('- Amount:', sub.items.data[0]?.price.unit_amount / 100, sub.items.data[0]?.price.currency.toUpperCase());
      console.log('- Created:', new Date(sub.created * 1000).toISOString());
      console.log('- Current period:', new Date(sub.current_period_start * 1000).toISOString(), '-', new Date(sub.current_period_end * 1000).toISOString());
      console.log();
    });

  } catch (error) {
    console.error('Error:', error.message);
  }
}

checkUserSubscription();
