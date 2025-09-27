# API keys

Use API keys to authenticate API requests.

Stripe authenticates your API requests using your account’s API keys. If a request doesn’t include a valid key, Stripe returns an [invalid request error](https://docs.stripe.com/error-handling.md#invalid-request-errors). If a request includes a deleted or expired key, Stripe returns an [authentication error](https://docs.stripe.com/error-handling.md#authentication-errors).

Use the [Developers Dashboard](https://dashboard.stripe.com/test/apikeys) to create, reveal, delete, and rotate API keys. To access your v1 API keys, select the **API Keys** tab in your Dashboard.

## Key types 

By default, all accounts have a total of four API keys, two in a *sandbox* (A sandbox is an isolated test environment that allows you to test Stripe functionality in your account without affecting your live integration. Use sandboxes to safely experiment with new features and changes) and two in live mode:

- **Sandbox secret key**: Use this key to authenticate requests on your server when you’re testing in a sandbox. By default, you can use this key to perform any API request without restriction. Reserve this key for testing and development to make sure that you don’t accidentally modify your live customers or charges.
- **Sandbox publishable key**: Use this key for testing purposes in your web or mobile app’s client-side code. Reserve this key for testing and development to make sure that you don’t accidentally modify your live customers or charges.
- **Live mode secret key**: Use this key to authenticate requests on your server when in live mode. By default, you can use this key to perform any API request without restriction.
- **Live mode publishable key**: Use this key, when you’re ready to launch your app, in your web or mobile app’s client-side code.

Your secret and publishable keys are in the Dashboard in the [API keys](https://dashboard.stripe.com/test/apikeys) tab. If you can’t view your API keys, ask the owner of your Stripe account to add you to their [team](https://docs.stripe.com/get-started/account/teams.md) with the proper permissions.

> #### Restricted API keys
> 
> You can generate [restricted API keys](https://docs.stripe.com/keys-best-practices.md#limit-access) in the Dashboard to enable customizable and limited access to the API. However, Stripe doesn’t offer any restricted keys by default.

When you’re logged in to Stripe, our documentation automatically populates code examples with your test API keys. Only you can see these values. If you’re not logged in, our code examples include randomly generated API keys. You can replace them with your own test keys or log in to see the code examples populated with your test API keys.

The following table shows the test API keys for New business sandbox:

| Type        | Value                                                                                                         | When to use                                                                                                                                                                                                                                                                                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Secret      | `sk_test_51SBkwfQaupB1PjY04IbrfXMZSuVPFQsktaBDpjcRMLGjZTKGNme0RWlWGvQZNsqgcCykpUcpqpiLqgUe2sWJygNj00HtlZC7cT` | **On the server side**: Must be secret and stored securely in your web or mobile app’s server-side code (such as in an environment variable or credential management system) to call Stripe APIs. Don’t expose this key on a website or embed it in a mobile application.                                                                                       |
| Publishable | `pk_test_51SBkwfQaupB1PjY0W3mgJEdF1SPukIoS98MXtmZdHvtgfaimrJOp4knhAkaW9F5n5BMRyJ83Dv1GkQeQYprsilCX000K6N4vQx` | **On the client side**: Can be publicly accessible in your web or mobile app’s client-side code (such as checkout.js) to securely collect payment information, such as with [Stripe Elements](https://docs.stripe.com/payments/elements.md). By default, [Stripe Checkout](https://docs.stripe.com/payments/checkout.md) securely collects payment information. |
| Restricted  | A string that starts with `rk_test_`                                                                          | **In microservices**: Must be secret and stored securely in your microservice code to call Stripe APIs. Don’t expose this key on a website or embed it in a mobile application.                                                                                                                                                                                 |

## Sandbox versus live mode 

All Stripe API requests occur in either a *sandbox* (A sandbox is an isolated test environment that allows you to test Stripe functionality in your account without affecting your live integration. Use sandboxes to safely experiment with new features and changes) or *live mode* (Use this mode when you’re ready to launch your app. Card networks or payment providers process payments). Use a sandbox to access test data, and live mode to access actual account data. Each mode has its own set of API keys. Objects in one mode aren’t accessible to the other. For instance, a sandbox [product object](https://docs.stripe.com/api/products/object.md) can’t be part of a live-mode payment.

> #### Live mode key access
> 
> You can only reveal a live mode secret or restricted API key one time. If you lose it, you can’t retrieve it from the Dashboard. In that case, rotate it or delete it and create a new one.

| Type      | When to use                                                                                                                                                                                 | Objects                                                                                                                                                                                 | How to use                                                                                                                                                   | Considerations                                                                                                                                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| sandboxes | Use a sandbox, and its associated test API keys, as you build your integration. In a sandbox, card networks and payment providers don’t process payments.                                   | API calls return simulated objects. For example, you can retrieve and use test `account`, `payment`, `customer`, `charge`, `refund`, `transfer`, `balance`, and `subscription` objects. | Use [test credit cards and accounts](https://docs.stripe.com/testing.md#cards). You can’t accept real payment methods or work with real accounts.            | [Identity](https://docs.stripe.com/identity.md) doesn’t perform any verification checks. Also, Connect [account objects](https://docs.stripe.com/api/accounts/object.md) don’t return sensitive fields.                                            |
| live mode | Use live mode, and its associated live API keys, when you’re ready to launch your integration and accept real money. In live mode, card networks and payment providers do process payments. | API calls return real objects. For example, you can retrieve and use real `account`, `payment`, `customer`, `charge`, `refund`, `transfer`, `balance`, and `subscription` objects.      | Accept real credit cards and work with customer accounts. You can accept actual payment authorizations, charges, and captures for credit cards and accounts. | Disputes have a more nuanced flow and a simpler [testing process](https://docs.stripe.com/testing.md#disputes). Also, some [payment methods](https://docs.stripe.com/payments/payment-methods.md) have a more nuanced flow and require more steps. |

## Rotate an API key 

Rotating a key revokes it and generates a replacement key. You can rotate a key immediately or schedule a key to rotate after a certain time. Rotate a key in scenarios such as the following examples:

- If you’re in live mode and you lose a secret key or restricted key, you can’t recover it from the Dashboard and must replace it.
- If a secret or restricted key is compromised, you need to revoke it to block any potentially malicious API requests that might use it.
- Your policy requires rotating keys at certain intervals.

To rotate an API key:

1. Open the [API keys](https://dashboard.stripe.com/test/apikeys) page.
1. In the row for the key you want to rotate, click the overflow menu (⋯), then select **Rotate key**.
1. Choose an expiration date from the **Expiration** dropdown.
1. Click **Rotate API key**.
1. The dialog displays the new key value. Copy it by clicking it.
1. Save the key value. You can’t retrieve it later.
1. In the **Add a note** field, enter the location where you saved the key and click **Done** or **Save**.

If you chose **Now** for the **Expiration**, we delete the old key. If you selected a different time, you can see the time remaining until the key expires below its name.

Regardless of the old key’s expiration time, the new key is ready to use immediately.

When you rotate a publishable key, the replacement key’s name is always `Publishable key`. When you rotate a secret key, the replacement key’s name is always `Secret key`. When you rotate a restricted key, the replacement key’s name is the same as the rotated key. You can rename a secret or restricted key by clicking its overflow menu and selecting **Edit key**.

## View the API request logs 

To [open the API request logs](https://docs.stripe.com/development/dashboard/request-logs.md), click the overflow menu (⋯) for any key, then select **View request logs**. Opening the logs redirects you to the main Stripe Dashboard.

## Secret and restricted keys

Use the Dashboard to create, delete, reveal, and modify secret and restricted keys.

### Create a secret API key 

To create a secret API key:

1. Open the [API keys](https://dashboard.stripe.com/test/apikeys) page.
1. Click **Create secret key**.
1. Stripe sends a verification code to your email address or in a text message. (As with any email or text message, it might not arrive immediately.) Enter the code in the dialog. If the dialog doesn’t continue automatically, click **Continue**.
1. Enter a name in the **Key name** field.
1. Click **Create**.
1. The dialog displays the new key value. Copy it by clicking it.
1. Save the key value. You can’t retrieve it later.
1. In the **Add a note** field, enter the location where you saved the key and click **Done**.

### Create a restricted API key 

A [restricted API key](https://docs.stripe.com/keys-best-practices.md#limit-access) only allows the level of access that you specify.

To create a restricted API key:

1. Open the [API keys](https://dashboard.stripe.com/test/apikeys) page.
1. You can create a restricted key from scratch or start by cloning an existing restricted key.
   - To create a restricted key from scratch, click **Create restricted key**. In this case, the default value for all permissions is **None**.
   - To clone an existing key, click the overflow menu (⋯) and select **Duplicate key** in the row for the key you want to clone. In this case, the default value for each permission is its value in the cloned key.
1. In the **Key name** field, enter a name. If you cloned an existing key, the default name is the cloned key’s name.
1. For each resource you want the new key to access, select the permission that you want to allow for the key. If you use Connect, you can also select the permission to allow for this key when accessing connected accounts. Available permissions are **None**, **Read**, or **Write**.
1. Click **Create key**.
1. Stripe sends a verification code to your email address or in a text message. (As with any email or text message, it might not arrive immediately.) Enter the code in the dialog. If the dialog doesn’t continue automatically, click **Continue**.
1. The dialog displays the new key value. Copy it by clicking it.
1. Save the key value. You can’t retrieve it later.
1. In the **Add a note** field, enter the location where you saved the key and click **Done**.

### Delete a secret or restricted API key 

If you delete a key, any code that uses that key can no longer make API calls. After you delete a key, create a new one and update the code to use it.

> You can’t delete a publishable key.

To delete a key:

1. In the Developers Dashboard, select the [API keys](https://dashboard.stripe.com/test/apikeys) tab.
1. Locate the key you want to delete in either the **Standard keys** or **Restricted keys** list. Click the overflow menu (⋯) in the row of that key, then select **Delete key**.
1. If you’re sure that you want to delete the key, click **Delete key** in the **Delete API key** dialog.  Otherwise, click **Cancel**.

### Reveal a secret API key in a sandbox 

With sandboxes, you can reveal a secret API key as many times as you want.

To reveal a secret key in a sandbox:

1. In the Developers Dashboard, select the [API keys](https://dashboard.stripe.com/test/apikeys) tab.
1. In the **Standard keys** list, click **Reveal test key**  in the **Secret key** row.
1. Copy the key value by clicking it.
1. Save the key value.
1. Click **Hide test key**.

### Reveal a secret or restricted API key for live mode 

In live mode, Stripe only shows you a secret or restricted API key one time (for security purposes). Store the key in a place where you won’t lose it. To help yourself remember where you stored it, you can leave a note on the key in the Dashboard. If you lose the key, you can rotate or delete it and create another.

> #### You can't reveal a live mode secret key that you created
> 
> After you create a secret or restricted API key in live mode, we display it before you save it. You must copy the key before saving it because you can’t copy it later. You can only reveal a default secret key or a key generated by a scheduled rotation.

To reveal a secret or restricted key in live mode and attach a note:

> The “API keys” link here opens in live mode.

1. In the Developers Dashboard, select the [API keys](https://dashboard.stripe.com/apikeys) tab.
1. Click **Reveal live key** in the **Standard keys** list or **Restricted keys** list in the row for the key you want to reveal.
1. Copy the key value by clicking it.
1. Save the key value.
1. Click **Hide test key**.
1. Click the overflow menu (⋯) next to the key, and select **Edit key**.
1. In the **Note** field, enter the location where you saved the key, and click **Save**.
1. If you created the key before Stripe introduced this feature, click **Hide live key**.

> Keys that you created before Stripe introduced this feature aren’t automatically hidden when they’re revealed. You must manually hide them.

### Limit secret or restricted keys to a list or range of IP addresses 

To limit API requests using a key to one or more specific IP addresses or to a range of IP addresses:

> #### Valid IP address ranges
> 
> You can specify any valid CIDR range. For example, a valid range could be `100.10.38.0 - 100.10.38.255`, specified as `100.10.38.0/24`. All addresses in the range must start with `100.10.38`.

1. Open the [API keys](https://dashboard.stripe.com/test/apikeys) page.
1. Click the overflow menu (⋯) in the **Standard keys** list or **Restricted keys** list in the row for the key you want to reveal, and select **Manage IP restrictions**.
1. Click **Limit use to a set of IP addresses**.
1. Enter an IP address or range of IP addresses:
   - For an individual IP address, enter it in the **IP address** field.
   - For a range of IP addresses, enter the range in Classless Inter-Domain Routing (CIDR) notation. In the **IP Address** field, enter the first address in the range. In the **CIDR** field, enter the network prefix size.
   - You can also select the **Bulk manage** tab and enter individual IP addresses and ranges, separated by spaces. Changes you make in one tab appear in the other tab.
1. To add another address or range, click **+ Add**.
1. Click **Save**.

### Change a secret or restricted API key’s name or note 

To change the name or note text of a secret or restricted key:

1. Open the [API keys](https://dashboard.stripe.com/test/apikeys) page.
1. Click the overflow menu (⋯) in the row for the key you want to change, and select **Edit key**.
1. If you want to change the name, in **Key name**, enter the new name.
1. If you want to change the note text, in **Note**, enter the new note text.
1. Click **Save**.

## Keep your keys safe 

Anyone can use your live mode secret API key to make any API call on behalf of your account, such as creating a charge or performing a refund. Keep your keys safe by following the [secret API keys best practices](https://docs.stripe.com/keys-best-practices.md).