# Integrate the customer portal with the API

Learn how to integrate the customer portal using the Stripe API.

With the customer portal, you can provide subscription, billing, and invoicing management to your customers without building it yourself. After you configure and integrate the portal, customers redirect to a co-branded dashboard where they can manage their account based on the functionality you configured.

To integrate your application with the customer portal:

1. [Configure](https://docs.stripe.com/customer-management/integrate-customer-portal.md#configure) the portal’s features and user interface (UI). You can do this in the Dashboard.
1. [Implement a redirect](https://docs.stripe.com/customer-management/integrate-customer-portal.md#redirect) to integrate the portal with your application.
1. [Listen to webhooks](https://docs.stripe.com/customer-management/integrate-customer-portal.md#webhooks) to receive updates to customers’ subscriptions and payment methods.
1. [Go live](https://docs.stripe.com/customer-management/integrate-customer-portal.md#go-live) to use the portal in your production environment.

You can optionally [customize](https://docs.stripe.com/customer-management/integrate-customer-portal.md#customize) portal sessions to enable different features for different customers.

## Configure the portal

Before you integrate the customer portal, use the Dashboard to define what your users can do with the portal. Choose your settings for *sandboxes* (A sandbox is an isolated test environment that allows you to test Stripe functionality in your account without affecting your live integration. Use sandboxes to safely experiment with new features and changes) and live mode, based on your product and price catalog.

> If you’re using the customer portal with Stripe Connect, make sure you configure the customer portal for the platform, not a connected account.

If you want to create multiple portal configurations for different sets of customers (or if you’re a *Connect* (Connect is Stripe's solution for multi-party businesses, such as marketplace or software platforms, to route payments between sellers, customers, and other recipients) platform and want to manage configurations for your connected accounts), you can do so using the [API](https://docs.stripe.com/api/customer_portal/configuration.md):

```curl
curl https://api.stripe.com/v1/billing_portal/configurations \
  -u "<<YOUR_SECRET_KEY>>:" \
  -d "features[invoice_history][enabled]"=true
```

```cli
stripe billing_portal configurations create  \
  -d "features[invoice_history][enabled]"=true
```

```ruby
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
Stripe.api_key = '<<YOUR_SECRET_KEY>>'

configuration = Stripe::BillingPortal::Configuration.create({
  features: {invoice_history: {enabled: true}},
})
```

```ruby
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
client = Stripe::StripeClient.new("<<YOUR_SECRET_KEY>>")

configuration = client.v1.billing_portal.configurations.create({
  features: {invoice_history: {enabled: true}},
})
```

```python
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
import stripe
stripe.api_key = "<<YOUR_SECRET_KEY>>"

configuration = stripe.billing_portal.Configuration.create(
  features={"invoice_history": {"enabled": True}},
)
```

```python
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
client = StripeClient("<<YOUR_SECRET_KEY>>")

# For SDK versions 12.4.0 or lower, remove '.v1' from the following line.
configuration = client.v1.billing_portal.configurations.create({
  "features": {"invoice_history": {"enabled": True}},
})
```

```php
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
$stripe = new \Stripe\StripeClient('<<YOUR_SECRET_KEY>>');

$configuration = $stripe->billingPortal->configurations->create([
  'features' => ['invoice_history' => ['enabled' => true]],
]);
```

```java
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
Stripe.apiKey = "<<YOUR_SECRET_KEY>>";

ConfigurationCreateParams params =
  ConfigurationCreateParams.builder()
    .setFeatures(
      ConfigurationCreateParams.Features.builder()
        .setInvoiceHistory(
          ConfigurationCreateParams.Features.InvoiceHistory.builder()
            .setEnabled(true)
            .build()
        )
        .build()
    )
    .build();

Configuration configuration = Configuration.create(params);
```

```java
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
StripeClient client = new StripeClient("<<YOUR_SECRET_KEY>>");

ConfigurationCreateParams params =
  ConfigurationCreateParams.builder()
    .setFeatures(
      ConfigurationCreateParams.Features.builder()
        .setInvoiceHistory(
          ConfigurationCreateParams.Features.InvoiceHistory.builder()
            .setEnabled(true)
            .build()
        )
        .build()
    )
    .build();

// For SDK versions 29.4.0 or lower, remove '.v1()' from the following line.
Configuration configuration = client.v1().billingPortal().configurations().create(params);
```

```node
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
const stripe = require('stripe')('<<YOUR_SECRET_KEY>>');

const configuration = await stripe.billingPortal.configurations.create({
  features: {
    invoice_history: {
      enabled: true,
    },
  },
});
```

```go
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
stripe.Key = "<<YOUR_SECRET_KEY>>"

params := &stripe.BillingPortalConfigurationParams{
  Features: &stripe.BillingPortalConfigurationFeaturesParams{
    InvoiceHistory: &stripe.BillingPortalConfigurationFeaturesInvoiceHistoryParams{
      Enabled: stripe.Bool(true),
    },
  },
}
result, err := configuration.New(params)
```

```go
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
sc := stripe.NewClient("<<YOUR_SECRET_KEY>>")
params := &stripe.BillingPortalConfigurationCreateParams{
  Features: &stripe.BillingPortalConfigurationCreateFeaturesParams{
    InvoiceHistory: &stripe.BillingPortalConfigurationCreateFeaturesInvoiceHistoryParams{
      Enabled: stripe.Bool(true),
    },
  },
}
result, err := sc.V1BillingPortalConfigurations.Create(context.TODO(), params)
```

```dotnet
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
StripeConfiguration.ApiKey = "<<YOUR_SECRET_KEY>>";

var options = new Stripe.BillingPortal.ConfigurationCreateOptions
{
    Features = new Stripe.BillingPortal.ConfigurationFeaturesOptions
    {
        InvoiceHistory = new Stripe.BillingPortal.ConfigurationFeaturesInvoiceHistoryOptions
        {
            Enabled = true,
        },
    },
};
var service = new Stripe.BillingPortal.ConfigurationService();
Stripe.BillingPortal.Configuration configuration = service.Create(options);
```

```dotnet
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
var options = new Stripe.BillingPortal.ConfigurationCreateOptions
{
    Features = new Stripe.BillingPortal.ConfigurationFeaturesOptions
    {
        InvoiceHistory = new Stripe.BillingPortal.ConfigurationFeaturesInvoiceHistoryOptions
        {
            Enabled = true,
        },
    },
};
var client = new StripeClient("<<YOUR_SECRET_KEY>>");
var service = client.V1.BillingPortal.Configurations;
Stripe.BillingPortal.Configuration configuration = service.Create(options);
```

### Set a product catalog 

If you allow customers to upgrade, downgrade, or change the quantities of their subscriptions, you must also set a product catalog. This includes the products and prices that your customers can upgrade or downgrade to, and the subscriptions they can update quantities on. See how to [create a product](https://docs.stripe.com/products-prices/manage-prices.md#create-product) for more details about creating products and prices. If you’re using the customer portal for invoicing only, you don’t need to set a product catalog.

The portal displays the following attributes of your product catalog:

- **Product name and description**—These attributes are editable in the Dashboard and API.
- **Quantity restrictions per product**—These attributes are editable in the Dashboard.
- **Price amount, currency, and billing interval**—These attributes are fixed, and you can only set them when you create them in the Dashboard and API.

### Enable tax ID collection 

If you use [Stripe Tax](https://docs.stripe.com/tax.md) to automatically collect taxes for subscriptions or invoices, you can let customers set and update their tax IDs in the customer portal. Stripe Billing adds the tax IDs to the customers’ *invoices* (Invoices are statements of amounts owed by a customer. They track the status of payments from draft through paid or otherwise finalized. Subscriptions automatically generate invoices, or you can manually create a one-off invoice). To allow customers to set their tax IDs, go to the [Customer portal settings](https://dashboard.stripe.com/settings/billing/portal) and toggle on **Tax ID**. For more information, see how customer tax IDs work with [subscriptions](https://docs.stripe.com/billing/customer/tax-ids.md) and [invoices](https://docs.stripe.com/invoicing/taxes/account-tax-ids.md).

Learn how to [set up Stripe Tax](https://docs.stripe.com/tax/set-up.md), [collect taxes for recurring payments](https://docs.stripe.com/billing/taxes/collect-taxes.md), [collect taxes in your custom payment flows](https://docs.stripe.com/tax/custom.md#existing-customer) and [set tax rates for line items and invoices](https://docs.stripe.com/tax/invoicing.md).

### Preview and test 

As you configure your settings, click **Preview** to preview the portal. This launches a read-only version of the portal that lets you see how your customers might manage their subscriptions and billing details.

After saving your settings, you can launch the portal and test it by using a customer in a sandbox. Go to a customer in the Dashboard, click **Actions**, and then select **Open customer portal**.

You can only preview the portal as a read-only version when your Dashboard is in a sandbox. If you can’t preview and test the portal, check your settings to make sure that your configuration is saved in a sandbox. For previewing and testing to work, you also need to have edit permissions in the Dashboard.

## Implement a redirect on your site [Client-side] [Server-side]

A portal session is the entry point into the customer portal. It provides a unique, temporary link to the portal. When a customer wants to manage their billing or invoicing, create a new portal session and redirect them to the session’s `url`.

On your site, add a button that customers can click to enter the portal. Use a POST request to create a portal session:

```html
<form method="POST" action="/create-customer-portal-session">
  <button type="submit">Manage billing</button>
</form>
```

Next, add an endpoint that creates a portal session and redirects your customers. Make sure to authenticate customers on your site before creating sessions for them. To [create a session](https://docs.stripe.com/api/customer_portal/sessions/create.md), you need the customer’s ID and a `return_url`, which is required if a default return URL isn’t set in the Dashboard configuration.

When you create a portal session, Stripe returns the `portal session object`, which contains the session’s [short-lived URL](https://docs.stripe.com/api/customer_portal/session.md?lang=curl#portal_session_object-url) that your customers use to access the customer portal.

```curl
curl https://api.stripe.com/v1/billing_portal/sessions \
  -u "<<YOUR_SECRET_KEY>>:" \
  -d customer={{CUSTOMER_ID}} \
  --data-urlencode return_url="https://example.com/account"
```

```cli
stripe billing_portal sessions create  \
  --customer={{CUSTOMER_ID}} \
  --return-url="https://example.com/account"
```

```ruby
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
Stripe.api_key = '<<YOUR_SECRET_KEY>>'

session = Stripe::BillingPortal::Session.create({
  customer: '{{CUSTOMER_ID}}',
  return_url: 'https://example.com/account',
})
```

```ruby
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
client = Stripe::StripeClient.new("<<YOUR_SECRET_KEY>>")

session = client.v1.billing_portal.sessions.create({
  customer: '{{CUSTOMER_ID}}',
  return_url: 'https://example.com/account',
})
```

```python
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
import stripe
stripe.api_key = "<<YOUR_SECRET_KEY>>"

session = stripe.billing_portal.Session.create(
  customer="{{CUSTOMER_ID}}",
  return_url="https://example.com/account",
)
```

```python
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
client = StripeClient("<<YOUR_SECRET_KEY>>")

# For SDK versions 12.4.0 or lower, remove '.v1' from the following line.
session = client.v1.billing_portal.sessions.create({
  "customer": "{{CUSTOMER_ID}}",
  "return_url": "https://example.com/account",
})
```

```php
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
$stripe = new \Stripe\StripeClient('<<YOUR_SECRET_KEY>>');

$session = $stripe->billingPortal->sessions->create([
  'customer' => '{{CUSTOMER_ID}}',
  'return_url' => 'https://example.com/account',
]);
```

```java
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
Stripe.apiKey = "<<YOUR_SECRET_KEY>>";

SessionCreateParams params =
  SessionCreateParams.builder()
    .setCustomer("{{CUSTOMER_ID}}")
    .setReturnUrl("https://example.com/account")
    .build();

Session session = Session.create(params);
```

```java
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
StripeClient client = new StripeClient("<<YOUR_SECRET_KEY>>");

SessionCreateParams params =
  SessionCreateParams.builder()
    .setCustomer("{{CUSTOMER_ID}}")
    .setReturnUrl("https://example.com/account")
    .build();

// For SDK versions 29.4.0 or lower, remove '.v1()' from the following line.
Session session = client.v1().billingPortal().sessions().create(params);
```

```node
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
const stripe = require('stripe')('<<YOUR_SECRET_KEY>>');

const session = await stripe.billingPortal.sessions.create({
  customer: '{{CUSTOMER_ID}}',
  return_url: 'https://example.com/account',
});
```

```go
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
stripe.Key = "<<YOUR_SECRET_KEY>>"

params := &stripe.BillingPortalSessionParams{
  Customer: stripe.String("{{CUSTOMER_ID}}"),
  ReturnURL: stripe.String("https://example.com/account"),
}
result, err := session.New(params)
```

```go
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
sc := stripe.NewClient("<<YOUR_SECRET_KEY>>")
params := &stripe.BillingPortalSessionCreateParams{
  Customer: stripe.String("{{CUSTOMER_ID}}"),
  ReturnURL: stripe.String("https://example.com/account"),
}
result, err := sc.V1BillingPortalSessions.Create(context.TODO(), params)
```

```dotnet
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
StripeConfiguration.ApiKey = "<<YOUR_SECRET_KEY>>";

var options = new Stripe.BillingPortal.SessionCreateOptions
{
    Customer = "{{CUSTOMER_ID}}",
    ReturnUrl = "https://example.com/account",
};
var service = new Stripe.BillingPortal.SessionService();
Stripe.BillingPortal.Session session = service.Create(options);
```

```dotnet
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
var options = new Stripe.BillingPortal.SessionCreateOptions
{
    Customer = "{{CUSTOMER_ID}}",
    ReturnUrl = "https://example.com/account",
};
var client = new StripeClient("<<YOUR_SECRET_KEY>>");
var service = client.V1.BillingPortal.Sessions;
Stripe.BillingPortal.Session session = service.Create(options);
```

## Listen to webhooks [Server-side]

When subscriptions are upgraded, downgraded, or canceled, you need to make sure that customers receive only the products or services they’re actively subscribed to. Stripe sends notifications of these changes to your integration using *webhooks* (A webhook is a real-time push notification sent to your application as a JSON payload through HTTPS requests). In the `Event` object, look at the ID for the subscription or the customer to determine which customer the event applies to.

Stripe also sends notifications if an invoice is paid to your integration using *webhooks* (A webhook is a real-time push notification sent to your application as a JSON payload through HTTPS requests). In the `Event` object, look at the ID for the invoice or the customer to determine which customer the event applies to.

If you haven’t set up a webhook endpoint with Stripe before, you can use Stripe’s [webhooks documentation](https://docs.stripe.com/webhooks.md) to get started, and then listen for the events described below.

| Event                                                                                                                                | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [customer.subscription.updated](https://docs.stripe.com/api/events/types.md#event_types-customer.subscription.updated)               | Listen to this to monitor subscription upgrades and downgrades. For upgrades, check the `subscription.items.data[0].price` attribute in the subscription object to find the price the customer is subscribed to. Then, grant access to the new product. For downgrades, check the same attribute and adjust or revoke access as needed.

  When a customer uses the portal to upgrade or downgrade a subscription with a [trial](https://docs.stripe.com/billing/subscriptions/trials.md), the subscription’s trial ends immediately when switching to the new price.                                                                                                                                                                                                                                                                                                                                  |
| [customer.subscription.updated](https://docs.stripe.com/api/events/types.md#event_types-customer.subscription.updated)               | Listen to this to monitor updates to the subscription quantity. When you receive this event, check the `subscription.items.data[0].quantity` attribute to find the quantity the customer is subscribed to. Then, grant access to the new quantity.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| [customer.subscription.deleted](https://docs.stripe.com/api/events/types.md#event_types-customer.subscription.deleted)               | Listen to this to monitor subscription cancellations. When you receive this event, revoke the customer’s access to the product. If you configure the portal to cancel subscriptions at the end of a billing period, listen to the [customer.subscription.updated](https://docs.stripe.com/api/events/types.md#event_types-customer.subscription.updated) event to be notified of cancellations before they occur. If `cancel_at_period_end` is `true`, the subscription is canceled at the end of its billing period.

  If a customer changes their mind, they can reactivate their subscription prior to the end of the billing period. When they do this, a [customer.subscription.updated](https://docs.stripe.com/api/events/types.md#event_types-customer.subscription.updated) event is sent. Check that `cancel_at_period_end` is `false` to confirm that they reactivated their subscription. |
| [payment_method.attached](https://docs.stripe.com/api/events/types.md#event_types-payment_method.attached)                           | Occurs when a customer adds a payment method.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| [payment_method.detached](https://docs.stripe.com/api/events/types.md#event_types-payment_method.detached)                           | Occurs when a customer removes a payment method.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| [customer.updated](https://docs.stripe.com/api/events/types.md#event_types-customer.updated)                                         | Check the `invoice_settings.default_payment_method` attribute to find the payment method that a customer selected as the new default. If you have subscriptions that override the customer-level default payment method, customers can remove this override. Check the subscription’s `default_payment_method` attribute when you receive this event to see if the override was removed. Use this webhook to update any relevant information in your database. All updates must be treated as billing information changes only. Don’t use the customer billing email address as a login credential.                                                                                                                                                                                                                                                                                                    |
| [customer.tax_id.created](https://docs.stripe.com/api/events/types.md#event_types-customer.tax_id.created)                           | Occurs when customers manage their tax IDs. Stripe can validate some types of tax IDs. Learn more in the [tax IDs guide](https://docs.stripe.com/billing/customer/tax-ids.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| [customer.tax_id.deleted](https://docs.stripe.com/api/events/types.md#event_types-customer.tax_id.deleted)                           | Occurs when customers manage their tax IDs. Stripe can validate some types of tax IDs. Learn more in the [tax IDs guide](https://docs.stripe.com/billing/customer/tax-ids.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| [customer.tax_id.updated](https://docs.stripe.com/api/events/types.md#event_types-customer.tax_id.updated)                           | Listen to this to get validation updates about customer tax IDs. Learn more in the [tax IDs guide](https://docs.stripe.com/billing/customer/tax-ids.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| [billing_portal.configuration.created](https://docs.stripe.com/api/events/types.md#event_types-billing_portal.configuration.created) | Occurs when a configuration is created.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| [billing_portal.configuration.updated](https://docs.stripe.com/api/events/types.md#event_types-billing_portal.configuration.updated) | Occurs when a configuration is updated.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| [billing_portal.session.created](https://docs.stripe.com/api/events/types.md#event_types-billing_portal.session.created)             | Occurs when a portal session is created.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

## Go live

Make sure to test the portal before enabling it in production. When you’re ready to go live:

When you create a portal session, Stripe returns the `portal session` object, which contains the session’s [short-lived URL](https://docs.stripe.com/api/customer_portal/session.md?lang=curl#portal_session_object-url) that your customers must use to access the customer portal. You can also create one shareable link for each configuration of the portal with the [login_page](https://docs.stripe.com/api/customer_portal/configuration.md#portal_configuration_object-login_page) parameter.

- Turn off **View test data** in the Dashboard.
- [Configure](https://dashboard.stripe.com/settings/billing/portal) the portal in live mode.
- Add your [webhooks](https://dashboard.stripe.com/webhooks) in live mode.

Stripe maintains multiple distinct sets of portal configurations: one for live mode and one for each sandbox. To help you validate your integration, making changes in one mode doesn’t affect your configuration in the other.

## Optional: Deep link to specific pages

You might want to streamline customer actions and further customize workflows between your own app and Stripe. Customer portal deep links allow you to link directly to a page with the specified action to complete, and to customize the redirect behavior after the customer completes the action. Learn more about using [customer portal deep links](https://docs.stripe.com/customer-management/portal-deep-links.md).

## Optional: Customize a portal session [Server-side]

You might want to enable a different set of products, prices, or features in the portal for different groups of customers. To use a specific configuration for a portal session, set it as an override when launching the portal. The portal uses the default configuration otherwise.

The Dashboard supports creating and updating the default configuration. You can only manage other configurations using the [API](https://docs.stripe.com/api/customer_portal/configuration.md).

```curl
curl https://api.stripe.com/v1/billing_portal/sessions \
  -u "<<YOUR_SECRET_KEY>>:" \
  -d customer="{{CUSTOMER_ID}}" \
  -d configuration={{CONFIGURATION_ID}}
```

```cli
stripe billing_portal sessions create  \
  --customer="{{CUSTOMER_ID}}" \
  --configuration={{CONFIGURATION_ID}}
```

```ruby
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
Stripe.api_key = '<<YOUR_SECRET_KEY>>'

session = Stripe::BillingPortal::Session.create({
  customer: '{{CUSTOMER_ID}}',
  configuration: '{{CONFIGURATION_ID}}',
})
```

```ruby
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
client = Stripe::StripeClient.new("<<YOUR_SECRET_KEY>>")

session = client.v1.billing_portal.sessions.create({
  customer: '{{CUSTOMER_ID}}',
  configuration: '{{CONFIGURATION_ID}}',
})
```

```python
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
import stripe
stripe.api_key = "<<YOUR_SECRET_KEY>>"

session = stripe.billing_portal.Session.create(
  customer="{{CUSTOMER_ID}}",
  configuration="{{CONFIGURATION_ID}}",
)
```

```python
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
client = StripeClient("<<YOUR_SECRET_KEY>>")

# For SDK versions 12.4.0 or lower, remove '.v1' from the following line.
session = client.v1.billing_portal.sessions.create({
  "customer": "{{CUSTOMER_ID}}",
  "configuration": "{{CONFIGURATION_ID}}",
})
```

```php
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
$stripe = new \Stripe\StripeClient('<<YOUR_SECRET_KEY>>');

$session = $stripe->billingPortal->sessions->create([
  'customer' => '{{CUSTOMER_ID}}',
  'configuration' => '{{CONFIGURATION_ID}}',
]);
```

```java
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
Stripe.apiKey = "<<YOUR_SECRET_KEY>>";

SessionCreateParams params =
  SessionCreateParams.builder()
    .setCustomer("{{CUSTOMER_ID}}")
    .setConfiguration("{{CONFIGURATION_ID}}")
    .build();

Session session = Session.create(params);
```

```java
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
StripeClient client = new StripeClient("<<YOUR_SECRET_KEY>>");

SessionCreateParams params =
  SessionCreateParams.builder()
    .setCustomer("{{CUSTOMER_ID}}")
    .setConfiguration("{{CONFIGURATION_ID}}")
    .build();

// For SDK versions 29.4.0 or lower, remove '.v1()' from the following line.
Session session = client.v1().billingPortal().sessions().create(params);
```

```node
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
const stripe = require('stripe')('<<YOUR_SECRET_KEY>>');

const session = await stripe.billingPortal.sessions.create({
  customer: '{{CUSTOMER_ID}}',
  configuration: '{{CONFIGURATION_ID}}',
});
```

```go
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
stripe.Key = "<<YOUR_SECRET_KEY>>"

params := &stripe.BillingPortalSessionParams{
  Customer: stripe.String("{{CUSTOMER_ID}}"),
  Configuration: stripe.String("{{CONFIGURATION_ID}}"),
}
result, err := session.New(params)
```

```go
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
sc := stripe.NewClient("<<YOUR_SECRET_KEY>>")
params := &stripe.BillingPortalSessionCreateParams{
  Customer: stripe.String("{{CUSTOMER_ID}}"),
  Configuration: stripe.String("{{CONFIGURATION_ID}}"),
}
result, err := sc.V1BillingPortalSessions.Create(context.TODO(), params)
```

```dotnet
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
StripeConfiguration.ApiKey = "<<YOUR_SECRET_KEY>>";

var options = new Stripe.BillingPortal.SessionCreateOptions
{
    Customer = "{{CUSTOMER_ID}}",
    Configuration = "{{CONFIGURATION_ID}}",
};
var service = new Stripe.BillingPortal.SessionService();
Stripe.BillingPortal.Session session = service.Create(options);
```

```dotnet
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
var options = new Stripe.BillingPortal.SessionCreateOptions
{
    Customer = "{{CUSTOMER_ID}}",
    Configuration = "{{CONFIGURATION_ID}}",
};
var client = new StripeClient("<<YOUR_SECRET_KEY>>");
var service = client.V1.BillingPortal.Sessions;
Stripe.BillingPortal.Session session = service.Create(options);
```

If you’re a Connect platform, you can specify `on_behalf_of` when launching the portal. This causes the branding, logo, and business name of the portal session to reflect the `on_behalf_of` account. In addition, the portal only shows subscriptions and invoices with the `on_behalf_of` account specified. To learn more about `on_behalf_of`, see the [on_behalf_of documentation](https://docs.stripe.com/connect/separate-charges-and-transfers.md#settlement-merchant).

```curl
curl https://api.stripe.com/v1/billing_portal/sessions \
  -u "<<YOUR_SECRET_KEY>>:" \
  -d customer="{{CUSTOMER_ID}}" \
  -d configuration={{CONFIGURATION_ID}} \
  -d on_behalf_of={{CONNECTED_ACCOUNT_ID}}
```

```cli
stripe billing_portal sessions create  \
  --customer="{{CUSTOMER_ID}}" \
  --configuration={{CONFIGURATION_ID}} \
  --on-behalf-of={{CONNECTED_ACCOUNT_ID}}
```

```ruby
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
Stripe.api_key = '<<YOUR_SECRET_KEY>>'

session = Stripe::BillingPortal::Session.create({
  customer: '{{CUSTOMER_ID}}',
  configuration: '{{CONFIGURATION_ID}}',
  on_behalf_of: '{{CONNECTED_ACCOUNT_ID}}',
})
```

```ruby
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
client = Stripe::StripeClient.new("<<YOUR_SECRET_KEY>>")

session = client.v1.billing_portal.sessions.create({
  customer: '{{CUSTOMER_ID}}',
  configuration: '{{CONFIGURATION_ID}}',
  on_behalf_of: '{{CONNECTED_ACCOUNT_ID}}',
})
```

```python
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
import stripe
stripe.api_key = "<<YOUR_SECRET_KEY>>"

session = stripe.billing_portal.Session.create(
  customer="{{CUSTOMER_ID}}",
  configuration="{{CONFIGURATION_ID}}",
  on_behalf_of="{{CONNECTED_ACCOUNT_ID}}",
)
```

```python
# Set your secret key. Remember to switch to your live secret key in production.
# See your keys here: https://dashboard.stripe.com/apikeys
client = StripeClient("<<YOUR_SECRET_KEY>>")

# For SDK versions 12.4.0 or lower, remove '.v1' from the following line.
session = client.v1.billing_portal.sessions.create({
  "customer": "{{CUSTOMER_ID}}",
  "configuration": "{{CONFIGURATION_ID}}",
  "on_behalf_of": "{{CONNECTED_ACCOUNT_ID}}",
})
```

```php
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
$stripe = new \Stripe\StripeClient('<<YOUR_SECRET_KEY>>');

$session = $stripe->billingPortal->sessions->create([
  'customer' => '{{CUSTOMER_ID}}',
  'configuration' => '{{CONFIGURATION_ID}}',
  'on_behalf_of' => '{{CONNECTED_ACCOUNT_ID}}',
]);
```

```java
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
Stripe.apiKey = "<<YOUR_SECRET_KEY>>";

SessionCreateParams params =
  SessionCreateParams.builder()
    .setCustomer("{{CUSTOMER_ID}}")
    .setConfiguration("{{CONFIGURATION_ID}}")
    .setOnBehalfOf("{{CONNECTED_ACCOUNT_ID}}")
    .build();

Session session = Session.create(params);
```

```java
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
StripeClient client = new StripeClient("<<YOUR_SECRET_KEY>>");

SessionCreateParams params =
  SessionCreateParams.builder()
    .setCustomer("{{CUSTOMER_ID}}")
    .setConfiguration("{{CONFIGURATION_ID}}")
    .setOnBehalfOf("{{CONNECTED_ACCOUNT_ID}}")
    .build();

// For SDK versions 29.4.0 or lower, remove '.v1()' from the following line.
Session session = client.v1().billingPortal().sessions().create(params);
```

```node
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
const stripe = require('stripe')('<<YOUR_SECRET_KEY>>');

const session = await stripe.billingPortal.sessions.create({
  customer: '{{CUSTOMER_ID}}',
  configuration: '{{CONFIGURATION_ID}}',
  on_behalf_of: '{{CONNECTED_ACCOUNT_ID}}',
});
```

```go
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
stripe.Key = "<<YOUR_SECRET_KEY>>"

params := &stripe.BillingPortalSessionParams{
  Customer: stripe.String("{{CUSTOMER_ID}}"),
  Configuration: stripe.String("{{CONFIGURATION_ID}}"),
  OnBehalfOf: stripe.String("{{CONNECTED_ACCOUNT_ID}}"),
}
result, err := session.New(params)
```

```go
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
sc := stripe.NewClient("<<YOUR_SECRET_KEY>>")
params := &stripe.BillingPortalSessionCreateParams{
  Customer: stripe.String("{{CUSTOMER_ID}}"),
  Configuration: stripe.String("{{CONFIGURATION_ID}}"),
  OnBehalfOf: stripe.String("{{CONNECTED_ACCOUNT_ID}}"),
}
result, err := sc.V1BillingPortalSessions.Create(context.TODO(), params)
```

```dotnet
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
StripeConfiguration.ApiKey = "<<YOUR_SECRET_KEY>>";

var options = new Stripe.BillingPortal.SessionCreateOptions
{
    Customer = "{{CUSTOMER_ID}}",
    Configuration = "{{CONFIGURATION_ID}}",
    OnBehalfOf = "{{CONNECTED_ACCOUNT_ID}}",
};
var service = new Stripe.BillingPortal.SessionService();
Stripe.BillingPortal.Session session = service.Create(options);
```

```dotnet
// Set your secret key. Remember to switch to your live secret key in production.
// See your keys here: https://dashboard.stripe.com/apikeys
var options = new Stripe.BillingPortal.SessionCreateOptions
{
    Customer = "{{CUSTOMER_ID}}",
    Configuration = "{{CONFIGURATION_ID}}",
    OnBehalfOf = "{{CONNECTED_ACCOUNT_ID}}",
};
var client = new StripeClient("<<YOUR_SECRET_KEY>>");
var service = client.V1.BillingPortal.Sessions;
Stripe.BillingPortal.Session session = service.Create(options);
```

## Optional: Customize branding

To customize the portal:

1. Go to the [Branding settings](https://dashboard.stripe.com/settings/branding) page, upload your icon or logo, and customize colors.
1. Go to the [Public account settings](https://dashboard.stripe.com/settings/public) page and review your public business name and information.