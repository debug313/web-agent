# Stripe Customer Portal API Configuration Research Report

## Executive Summary

Research conducted on 2025-09-28 reveals that Stripe provides comprehensive API support for configuring Customer Portals programmatically. This functionality is available through both the Stripe API and CLI, allowing full control over portal features without requiring manual dashboard configuration.

## Key Finding

The Stripe Customer Portal CAN be configured programmatically via API at the endpoint `/v1/billing_portal/configurations`. This is a relatively recent addition to the Stripe API that provides developers with programmatic control over portal settings.

## API Documentation Sources

### Primary Documentation
- Customer Portal Configuration API Reference: https://docs.stripe.com/api/customer_portal/configurations
- Create Portal Configuration: https://docs.stripe.com/api/customer_portal/configurations/create
- Update Portal Configuration: https://docs.stripe.com/api/customer_portal/configurations/update
- List Portal Configurations: https://docs.stripe.com/api/customer_portal/configurations/list
- Configuration Object Reference: https://docs.stripe.com/api/customer_portal/configurations/object

### Integration Documentation
- Integrate Customer Portal with API: https://docs.stripe.com/customer-management/integrate-customer-portal
- Configure the Customer Portal: https://docs.stripe.com/customer-management/configure-portal
- Customer Self-Service Overview: https://docs.stripe.com/customer-management
- No-Code Portal Setup: https://docs.stripe.com/no-code/customer-portal

### CLI Documentation
- Stripe CLI Reference: https://docs.stripe.com/cli
- Use the Stripe CLI: https://docs.stripe.com/stripe-cli/use-cli
- Stripe CLI GitHub Repository: https://github.com/stripe/stripe-cli

## API Endpoints

### Primary Endpoint
```
POST   /v1/billing_portal/configurations  - Create configuration
GET    /v1/billing_portal/configurations  - List configurations
GET    /v1/billing_portal/configurations/:id  - Retrieve configuration
POST   /v1/billing_portal/configurations/:id  - Update configuration
```

## Configurable Parameters

### Core Configuration Parameters

#### 1. Basic Settings
- **active** (boolean): Whether configuration is active and can be used for portal sessions
- **name** (string): Name of the configuration for internal reference
- **metadata** (object): Key-value pairs for storing additional information
- **default_return_url** (string): Default URL to redirect customers when leaving portal

#### 2. Business Profile
- **business_profile[headline]** (string): Headline shown to customers in portal
- **business_profile[privacy_policy_url]** (string): Link to privacy policy
- **business_profile[terms_of_service_url]** (string): Link to terms of service

#### 3. Login Page Settings
- **login_page[enabled]** (boolean): Whether to use hosted login page
- **login_page[url]** (string): URL of the hosted login page

### Feature Configuration

#### 1. Customer Update Feature
Controls customer information updates.

**Parameters:**
- **features[customer_update][enabled]** (boolean): Enable/disable feature
- **features[customer_update][allowed_updates][]** (array): Allowed fields
  - Possible values: "email", "tax_id", "address", "shipping", "phone"

#### 2. Invoice History Feature
Controls invoice viewing and downloading.

**Parameters:**
- **features[invoice_history][enabled]** (boolean): Enable/disable feature

#### 3. Payment Method Update Feature
Controls payment method management.

**Parameters:**
- **features[payment_method_update][enabled]** (boolean): Enable/disable feature

#### 4. Subscription Cancellation Feature
Controls subscription cancellation options.

**Parameters:**
- **features[subscription_cancel][enabled]** (boolean): Enable/disable feature
- **features[subscription_cancel][mode]** (string): Cancellation timing
  - Values: "at_period_end" or "immediately"
- **features[subscription_cancel][proration_behavior]** (string): Proration handling
  - Values: "none", "create_prorations", "always_invoice"
- **features[subscription_cancel][cancellation_reason][enabled]** (boolean): Collect reasons
- **features[subscription_cancel][cancellation_reason][options][]** (array): Reason options
  - Values: "too_expensive", "missing_features", "switched_service", "unused", "other"

#### 5. Subscription Update Feature
Controls subscription plan changes.

**Parameters:**
- **features[subscription_update][enabled]** (boolean): Enable/disable feature
- **features[subscription_update][default_allowed_updates][]** (array): Allowed updates
  - Values: "price", "quantity", "promotion_code"
- **features[subscription_update][proration_behavior]** (string): Proration handling
- **features[subscription_update][products][]** (array): Product IDs customers can switch to

#### 6. Subscription Pause Feature
Controls temporary subscription pausing.

**Parameters:**
- **features[subscription_pause][enabled]** (boolean): Enable/disable feature

## Implementation Methods

### Method 1: Direct API with cURL

```bash
curl https://api.stripe.com/v1/billing_portal/configurations \
  -u "sk_test_YOUR_SECRET_KEY:" \
  -d "business_profile[headline]"="Manage Your Subscription" \
  -d "business_profile[privacy_policy_url]"="https://example.com/privacy" \
  -d "business_profile[terms_of_service_url]"="https://example.com/terms" \
  -d "default_return_url"="https://example.com" \
  -d "features[customer_update][enabled]"=true \
  -d "features[customer_update][allowed_updates][]"=email \
  -d "features[customer_update][allowed_updates][]"=tax_id \
  -d "features[invoice_history][enabled]"=true \
  -d "features[payment_method_update][enabled]"=true \
  -d "features[subscription_cancel][enabled]"=true \
  -d "features[subscription_cancel][mode]"="at_period_end" \
  -d "features[subscription_update][enabled]"=true
```

### Method 2: Stripe CLI

```bash
stripe billing_portal configurations create \
  --business-profile.headline="Manage Your Subscription" \
  --business-profile.privacy-policy-url="https://example.com/privacy" \
  --business-profile.terms-of-service-url="https://example.com/terms" \
  --default-return-url="https://example.com" \
  --features.customer-update.enabled=true \
  --features.customer-update.allowed-updates="['email','tax_id']" \
  --features.invoice-history.enabled=true \
  --features.payment-method-update.enabled=true \
  --features.subscription-cancel.enabled=true \
  --features.subscription-cancel.mode="at_period_end" \
  --features.subscription-update.enabled=true
```

### Method 3: Node.js with Stripe SDK

```javascript
const stripe = require('stripe')('sk_test_YOUR_SECRET_KEY');

const configuration = await stripe.billingPortal.configurations.create({
  business_profile: {
    headline: 'Manage Your Subscription',
    privacy_policy_url: 'https://example.com/privacy',
    terms_of_service_url: 'https://example.com/terms'
  },
  default_return_url: 'https://example.com',
  features: {
    customer_update: {
      enabled: true,
      allowed_updates: ['email', 'tax_id']
    },
    invoice_history: {
      enabled: true
    },
    payment_method_update: {
      enabled: true
    },
    subscription_cancel: {
      enabled: true,
      mode: 'at_period_end'
    },
    subscription_update: {
      enabled: true
    }
  }
});
```

## Portal Session Creation

Once a configuration exists, create portal sessions for customers:

### API Endpoint
```
POST /v1/billing_portal/sessions
```

### Parameters
- **customer** (required): Stripe customer ID
- **return_url** (optional): Override default return URL
- **configuration** (optional): Specific configuration ID to use

### Example
```bash
curl https://api.stripe.com/v1/billing_portal/sessions \
  -u "sk_test_YOUR_SECRET_KEY:" \
  -d "customer"="cus_ABC123" \
  -d "return_url"="https://example.com/account"
```

## Multiple Configurations

The API supports creating multiple portal configurations for different customer segments:

1. **Default Configuration**: One configuration can be marked as default
2. **Custom Configurations**: Create specific configurations for different tiers
3. **Connect Platforms**: Manage configurations for connected accounts

### Listing Configurations
```bash
stripe billing_portal configurations list --active=true
```

### Retrieving Specific Configuration
```bash
stripe billing_portal configurations retrieve bpc_1ABC123XYZ
```

## Important Considerations

### Configuration Limits
- Maximum of 10 products can be specified for plan switching
- Configuration must be active to create portal sessions
- Default configuration can be managed via Dashboard or API

### Feature Interactions
- Trialing subscription modifications end free trials immediately
- Paused subscriptions have limited modification options
- Some features are mutually exclusive

### Security
- Portal sessions are temporary and expire after 15 minutes
- Each session URL is unique and single-use
- Customer authentication is handled by Stripe

## Comparison: Dashboard vs API Configuration

### Dashboard Configuration
- **Pros**: Visual interface, immediate preview, simpler for basic needs
- **Cons**: Manual process, single configuration, no automation
- **Access**: https://dashboard.stripe.com/settings/billing/portal

### API Configuration
- **Pros**: Programmatic control, multiple configurations, automation-ready
- **Cons**: Requires development effort, no visual preview
- **Use Cases**: Multi-tier setups, dynamic configurations, CI/CD integration

## Implementation Recommendations

### For Basic Needs
Use Dashboard configuration if:
- Single portal configuration needed
- Standard features sufficient
- Manual setup acceptable

### For Advanced Needs
Use API configuration if:
- Multiple customer tiers require different features
- Programmatic deployment required
- Dynamic configuration changes needed
- Connect platform with multiple accounts

## Testing Recommendations

### Sandbox Testing
1. Create configuration in test mode
2. Use test customer accounts
3. Verify all features work as expected
4. Test edge cases (cancellations, upgrades, downgrades)

### Production Deployment
1. Create configuration with production API key
2. Test with limited customer group
3. Monitor usage and feedback
4. Adjust configuration as needed

## Related Documentation

### Subscription Management
- Cancel Subscriptions: https://docs.stripe.com/billing/subscriptions/cancel
- Modify Subscriptions: https://docs.stripe.com/billing/subscriptions/change
- Pause Payment Collection: https://docs.stripe.com/billing/subscriptions/pause-payment
- Update Payment Methods: https://docs.stripe.com/billing/subscriptions/payment-methods-setting

### Support Resources
- Billing Customer Portal Help: https://support.stripe.com/questions/billing-customer-portal
- Subscription Management Help: https://support.stripe.com/questions/create-update-and-schedule-subscriptions

## Conclusion

Stripe provides comprehensive API support for Customer Portal configuration, enabling full programmatic control over portal features and behavior. This eliminates the need for manual dashboard configuration and enables automated deployment workflows. The API offers more flexibility than dashboard configuration, supporting multiple configurations and dynamic updates.

## Next Steps

1. Determine required portal features for the application
2. Create portal configuration using preferred method (API, CLI, or SDK)
3. Implement portal session creation in application code
4. Test thoroughly in sandbox environment
5. Deploy to production with monitoring

---

*Report compiled from official Stripe documentation on 2025-09-28*
*All links verified as of report date*