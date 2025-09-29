Customer Portal Session 
Ask about this section
Copy for LLM

View as Markdown
The Billing customer portal is a Stripe-hosted UI for subscription and billing management.

A portal configuration describes the functionality and features that you want to provide to your customers through the portal.

A portal session describes the instantiation of the customer portal for a particular customer. By visiting the session’s URL, the customer can manage their subscriptions and billing details. For security reasons, sessions are short-lived and will expire if the customer does not visit the URL. Create sessions on-demand when customers intend to manage their subscriptions and billing details.

Related guide: Customer management

Was this section helpful?
Yes
No
Endpoints
POST
/v1/billing_portal/sessions
The Customer Portal Session object 
Ask about this section
Copy for LLM

View as Markdown
Attributes

id
string
Unique identifier for the object.


object
string
String representing the object’s type. Objects of the same type share the same value.


configuration
string
Expandable
The configuration used by this session, describing the features available.


created
timestamp
Time at which the object was created. Measured in seconds since the Unix epoch.


customer
string
The ID of the customer for this session.


flow
nullable object
Information about a specific flow for the customer to go through. See the docs to learn more about using customer portal deep links and flows.

Show child attributes

livemode
boolean
Has the value true if the object exists in live mode or the value false if the object exists in test mode.


locale
nullable enum
The IETF language tag of the locale Customer Portal is displayed in. If blank or auto, the customer’s preferred_locales or browser’s locale is used.


on_behalf_of
nullable string
Connect only
The account for which the session was created on behalf of. When specified, only subscriptions and invoices with this on_behalf_of account appear in the portal. For more information, see the docs. Use the Accounts API to modify the on_behalf_of account’s branding settings, which the portal displays.


return_url
nullable string
The URL to redirect customers to when they click on the portal’s link to return to your website.


url
string
The short-lived URL of the session that gives customers access to the customer portal.

The Customer Portal Session object
{
  "id": "bps_1MrSjzLkdIwHu7ixex0IvU9b",
  "object": "billing_portal.session",
  "configuration": "bpc_1MAhNDLkdIwHu7ixckACO1Jq",
  "created": 1680210639,
  "customer": "cus_NciAYcXfLnqBoz",
  "flow": null,
  "livemode": false,
  "locale": null,
  "on_behalf_of": null,
  "return_url": "https://example.com/account",
  "url": "https://billing.stripe.com/p/session/test_YWNjdF8xTTJKVGtMa2RJd0h1N2l4LF9OY2lBYjJXcHY4a2NPck96UjBEbFVYRnU5bjlwVUF50100BUtQs3bl"
}
Create a portal session 
Ask about this section
Copy for LLM

View as Markdown
Creates a session of the customer portal.

Parameters

customer
string
Required
The ID of an existing customer.


configuration
string
The ID of an existing configuration to use for this session, describing its functionality and features. If not specified, the session uses the default configuration.


flow_data
object
Information about a specific flow for the customer to go through. See the docs to learn more about using customer portal deep links and flows.

Show child parameters

locale
enum
The IETF language tag of the locale customer portal is displayed in. If blank or auto, the customer’s preferred_locales or browser’s locale is used.


on_behalf_of
string
Connect only
The on_behalf_of account to use for this session. When specified, only subscriptions and invoices with this on_behalf_of account appear in the portal. For more information, see the docs. Use the Accounts API to modify the on_behalf_of account’s branding settings, which the portal displays.


return_url
string
The default URL to redirect customers to when they click on the portal’s link to return to your website.

Returns
Returns a portal session object.

POST 
/v1/billing_portal/sessions
Server-side language

cURL
curl https://api.stripe.com/v1/billing_portal/sessions \
  -u "sk_test_REDACTED:" \
  -d customer=cus_NciAYcXfLnqBoz \
  --data-urlencode return_url="https://example.com/account"
Response
{
  "id": "bps_1MrSjzLkdIwHu7ixex0IvU9b",
  "object": "billing_portal.session",
  "configuration": "bpc_1MAhNDLkdIwHu7ixckACO1Jq",
  "created": 1680210639,
  "customer": "cus_NciAYcXfLnqBoz",
  "flow": null,
  "livemode": false,
  "locale": null,
  "on_behalf_of": null,
  "return_url": "https://example.com/account",
  "url": "https://billing.stripe.com/p/session/test_YWNjdF8xTTJKVGtMa2RJd0h1N2l4LF9OY2lBYjJXcHY4a2NPck96UjBEbFVYRnU5bjlwVUF50100BUtQs3bl"
}
Customer Portal Configuration 
Ask about this section
Copy for LLM

View as Markdown
A portal configuration describes the functionality and behavior of a portal session.

Endpoints
POST
/v1/billing_portal/configurations
POST
/v1/billing_portal/configurations/:id
GET
/v1/billing_portal/configurations/:id
GET
/v1/billing_portal/configurations
The Customer portal configuration object 
Ask about this section
Copy for LLM

View as Markdown
Attributes

id
string
Unique identifier for the object.


object
string
String representing the object’s type. Objects of the same type share the same value.


active
boolean
Whether the configuration is active and can be used to create portal sessions.


application
nullable string
Expandable
Connect only
ID of the Connect Application that created the configuration.


business_profile
object
The business information shown to customers in the portal.

Show child attributes

created
timestamp
Time at which the object was created. Measured in seconds since the Unix epoch.


default_return_url
nullable string
The default URL to redirect customers to when they click on the portal’s link to return to your website. This can be overriden when creating the session.


features
object
Information about the features available in the portal.

Show child attributes

is_default
boolean
Whether the configuration is the default. If true, this configuration can be managed in the Dashboard and portal sessions will use this configuration unless it is overriden when creating the session.


livemode
boolean
Has the value true if the object exists in live mode or the value false if the object exists in test mode.


login_page
object
The hosted login page for this configuration. Learn more about the portal login page in our integration docs.

Show child attributes

metadata
nullable object
Set of key-value pairs that you can attach to an object. This can be useful for storing additional information about the object in a structured format.


name
nullable string
The name of the configuration.


updated
timestamp
Time at which the object was last updated. Measured in seconds since the Unix epoch.

The Customer portal configuration object
{
  "id": "bpc_1MrnZsLkdIwHu7ixNiQL1xPM",
  "object": "billing_portal.configuration",
  "active": true,
  "application": null,
  "business_profile": {
    "headline": null,
    "privacy_policy_url": null,
    "terms_of_service_url": null
  },
  "created": 1680290736,
  "default_return_url": null,
  "features": {
    "customer_update": {
      "allowed_updates": [
        "email",
        "tax_id"
      ],
      "enabled": true
    },
    "invoice_history": {
      "enabled": true
    },
    "payment_method_update": {
      "enabled": false
    },
    "subscription_cancel": {
      "cancellation_reason": {
        "enabled": false,
        "options": [
          "too_expensive",
          "missing_features",
          "switched_service",
          "unused",
          "other"
        ]
      },
      "enabled": false,
      "mode": "at_period_end",
      "proration_behavior": "none"
    },
    "subscription_update": {
      "default_allowed_updates": [],
      "enabled": false,
      "proration_behavior": "none"
    }
  },
  "is_default": false,
  "livemode": false,
  "login_page": {
    "enabled": false,
    "url": null
  },
  "metadata": {},
  "updated": 1680290736
}
Create a portal configuration 
Ask about this section
Copy for LLM

View as Markdown
Creates a configuration that describes the functionality and behavior of a PortalSession

Parameters

features
object
Required
Information about the features available in the portal.

Show child parameters

business_profile
object
The business information shown to customers in the portal.

Show child parameters

default_return_url
string
The default URL to redirect customers to when they click on the portal’s link to return to your website. This can be overriden when creating the session.


login_page
object
The hosted login page for this configuration. Learn more about the portal login page in our integration docs.

Show child parameters

metadata
object
Set of key-value pairs that you can attach to an object. This can be useful for storing additional information about the object in a structured format. Individual keys can be unset by posting an empty value to them. All keys can be unset by posting an empty value to metadata.


name
string
The name of the configuration.

Returns
Returns a portal configuration object.

POST 
/v1/billing_portal/configurations
Server-side language

cURL
curl https://api.stripe.com/v1/billing_portal/configurations \
  -u "sk_test_REDACTED:" \
  -d "features[customer_update][allowed_updates][]"=email \
  -d "features[customer_update][allowed_updates][]"=tax_id \
  -d "features[customer_update][enabled]"=true \
  -d "features[invoice_history][enabled]"=true
Response
{
  "id": "bpc_1MrnZsLkdIwHu7ixNiQL1xPM",
  "object": "billing_portal.configuration",
  "active": true,
  "application": null,
  "business_profile": {
    "headline": null,
    "privacy_policy_url": null,
    "terms_of_service_url": null
  },
  "created": 1680290736,
  "default_return_url": null,
  "features": {
    "customer_update": {
      "allowed_updates": [
        "email",
        "tax_id"
      ],
      "enabled": true
    },
    "invoice_history": {
      "enabled": true
    },
    "payment_method_update": {
      "enabled": false
    },
    "subscription_cancel": {
      "cancellation_reason": {
        "enabled": false,
        "options": [
          "too_expensive",
          "missing_features",
          "switched_service",
          "unused",
          "other"
        ]
      },
      "enabled": false,
      "mode": "at_period_end",
      "proration_behavior": "none"
    },
    "subscription_update": {
      "default_allowed_updates": [],
      "enabled": false,
      "proration_behavior": "none"
    }
  },
  "is_default": false,
  "livemode": false,
  "login_page": {
    "enabled": false,
    "url": null
  },
  "metadata": {},
  "updated": 1680290736
}
Update a portal configuration 
Ask about this section
Copy for LLM

View as Markdown
Updates a configuration that describes the functionality of the customer portal.

Parameters

active
boolean
Whether the configuration is active and can be used to create portal sessions.


business_profile
object
The business information shown to customers in the portal.

Show child parameters

default_return_url
string
The default URL to redirect customers to when they click on the portal’s link to return to your website. This can be overriden when creating the session.


features
object
Information about the features available in the portal.

Show child parameters

login_page
object
The hosted login page for this configuration. Learn more about the portal login page in our integration docs.

Show child parameters

metadata
object
Set of key-value pairs that you can attach to an object. This can be useful for storing additional information about the object in a structured format. Individual keys can be unset by posting an empty value to them. All keys can be unset by posting an empty value to metadata.


name
string
The name of the configuration.

Returns
Returns a portal configuration object.

POST 
/v1/billing_portal/configurations/:id
Server-side language

cURL
curl https://api.stripe.com/v1/billing_portal/configurations/bpc_1MrnZsLkdIwHu7ixNiQL1xPM \
  -u "sk_test_REDACTED:" \
  --data-urlencode "business_profile[privacy_policy_url]"="https://example.com/new_privacy_url" \
  --data-urlencode "business_profile[terms_of_service_url]"="https://example.com/new_terms_of_service_url"
Response
{
  "id": "bpc_1MrnZsLkdIwHu7ixNiQL1xPM",
  "object": "billing_portal.configuration",
  "active": true,
  "application": null,
  "business_profile": {
    "headline": null,
    "privacy_policy_url": "https://example.com/new_privacy_url",
    "terms_of_service_url": "https://example.com/new_terms_of_service_url"
  },
  "created": 1680290736,
  "default_return_url": null,
  "features": {
    "customer_update": {
      "allowed_updates": [
        "email",
        "tax_id"
      ],
      "enabled": true
    },
    "invoice_history": {
      "enabled": true
    },
    "payment_method_update": {
      "enabled": false
    },
    "subscription_cancel": {
      "cancellation_reason": {
        "enabled": false,
        "options": [
          "too_expensive",
          "missing_features",
          "switched_service",
          "unused",
          "other"
        ]
      },
      "enabled": false,
      "mode": "at_period_end",
      "proration_behavior": "none"
    },
    "subscription_update": {
      "default_allowed_updates": [],
      "enabled": false,
      "proration_behavior": "none"
    }
  },
  "is_default": false,
  "livemode": false,
  "login_page": {
    "enabled": false,
    "url": null
  },
  "metadata": {},
  "updated": 1688593779
}
Retrieve a portal configuration 
Ask about this section
Copy for LLM

View as Markdown
Retrieves a configuration that describes the functionality of the customer portal.

Parameters
No parameters.

Returns
Returns a portal configuration object.

GET 
/v1/billing_portal/configurations/:id
Server-side language

cURL
curl https://api.stripe.com/v1/billing_portal/configurations/bpc_1MrnZsLkdIwHu7ixNiQL1xPM \
  -u "sk_test_REDACTED:"
Response
{
  "id": "bpc_1MrnZsLkdIwHu7ixNiQL1xPM",
  "object": "billing_portal.configuration",
  "active": true,
  "application": null,
  "business_profile": {
    "headline": null,
    "privacy_policy_url": null,
    "terms_of_service_url": null
  },
  "created": 1680290736,
  "default_return_url": null,
  "features": {
    "customer_update": {
      "allowed_updates": [
        "email",
        "tax_id"
      ],
      "enabled": true
    },
    "invoice_history": {
      "enabled": true
    },
    "payment_method_update": {
      "enabled": false
    },
    "subscription_cancel": {
      "cancellation_reason": {
        "enabled": false,
        "options": [
          "too_expensive",
          "missing_features",
          "switched_service",
          "unused",
          "other"
        ]
      },
      "enabled": false,
      "mode": "at_period_end",
      "proration_behavior": "none"
    },
    "subscription_update": {
      "default_allowed_updates": [],
      "enabled": false,
      "proration_behavior": "none"
    }
  },
  "is_default": false,
  "livemode": false,
  "login_page": {
    "enabled": false,
    "url": null
  },
  "metadata": {},
  "updated": 1680290736
}
List portal configurations 
Ask about this section
Copy for LLM

View as Markdown
Returns a list of configurations that describe the functionality of the customer portal.

Parameters

active
boolean
Only return configurations that are active or inactive (e.g., pass true to only list active configurations).


is_default
boolean
Only return the default or non-default configurations (e.g., pass true to only list the default configuration).

More parameters
Expand all

ending_before
string

limit
integer

starting_after
string
Returns
Returns a list of portal configuration objects.

GET 
/v1/billing_portal/configurations
Server-side language

cURL
curl -G https://api.stripe.com/v1/billing_portal/configurations \
  -u "sk_test_REDACTED:" \
  -d limit=3
Response
{
  "object": "list",
  "url": "/v1/billing_portal/configurations",
  "has_more": false,
  "data": [
    {
      "id": "bpc_1MrnZsLkdIwHu7ixNiQL1xPM",
      "object": "billing_portal.configuration",
      "active": true,
      "application": null,
      "business_profile": {
        "headline": null,
        "privacy_policy_url": null,
        "terms_of_service_url": null
      },
      "created": 1680290736,
      "default_return_url": null,
      "features": {
        "customer_update": {
          "allowed_updates": [
            "email",
            "tax_id"
          ],
          "enabled": true
        },
        "invoice_history": {
          "enabled": true
        },
        "payment_method_update": {
          "enabled": false
        },
        "subscription_cancel": {
          "cancellation_reason": {
            "enabled": false,
            "options": [
              "too_expensive",
              "missing_features",
              "switched_service",
              "unused",
              "other"
            ]
          },
          "enabled": false,
          "mode": "at_period_end",
          "proration_behavior": "none"
        },
        "subscription_update": {
          "default_allowed_updates": [],
          "enabled": false,
          "proration_behavior": "none"
        }
      },
      "is_default": false,
      "livemode": false,
      "login_page": {
        "enabled": false,
        "url": null
      },
      "metadata": {},
      "updated": 1680290736
    }
  ]
}