# Webhook Secret Mismatch - Final Fix
**Date:** 2025-10-07
**Status:** Error identified - Signature verification failing

---

## The Real Error (From Vercel Logs)

```
Webhook signature verification failed: Error: No signatures found matching
the expected signature for payload. Are you passing the raw request body
you received from Stripe?
```

**This means the webhook signing secret in Vercel does NOT match the endpoint's actual secret.**

---

## How to Fix

### Step 1: Get the CORRECT Signing Secret from Stripe

1. Go to **Stripe Dashboard → Developers → Webhooks** (LIVE mode)

2. Click on: **https://agentalex.ai/api/stripe/webhook**
   - ID: we_1SFKXTHXTjPUMyJT1ZvAuZ5d

3. In the endpoint details page, find **"Signing secret"** section

4. Click **"Reveal"** or **"Show"** to see the actual secret

5. **Copy the ENTIRE secret** (starts with `whsec_`)

### Step 2: Update Vercel Production Environment Variable

1. Go to **Vercel Dashboard → web-agent → Settings → Environment Variables**

2. Find **STRIPE_WEBHOOK_SECRET**

3. Click **"Edit"**

4. **Replace** the current value with the secret you just copied from Stripe

5. Make sure it's set for **Production** environment

6. Click **"Save"**

7. Vercel will automatically redeploy (wait 30-60 seconds)

### Step 3: Test Again

1. Go back to **Stripe Dashboard → Developers → Events**

2. Find event: **evt_1SFYm8HXTjPUMyJT0lcFlU6B**

3. Click **"Resend webhook"**

4. Check webhook logs - should now show **200 OK**

---

## Why This Happened

**You have the wrong webhook secret in Vercel.**

Possible reasons:
1. You copied the secret from the OLD duplicate endpoint (before deleting it)
2. You updated the endpoint and Stripe generated a new secret
3. The secret in Vercel is from test mode instead of live mode
4. Typo when copying/pasting the secret

**The current secret in Vercel:**
```
whsec_REDACTED
```

**This does NOT match the actual signing secret for endpoint we_1SFKXTHXTjPUMyJT1ZvAuZ5d**

---

## How to Verify You Have the Right Secret

After updating the secret in Vercel:

1. Copy the secret from Vercel env vars
2. Copy the secret from Stripe webhook endpoint
3. Compare them character by character
4. They must be EXACTLY the same (including case)

Example correct match:
```
Stripe:  whsec_ABC123xyz789...
Vercel:  whsec_ABC123xyz789...  ← Must be IDENTICAL
```

---

## After Fixing

Once the secrets match:

1. Resend webhook from Stripe
2. Should get **200 OK** in webhook logs
3. Check database:
   ```sql
   SELECT * FROM user_usage
   WHERE user_id = 'e9612794-5fb3-458d-9f5d-8cc05d26986c';
   ```

**Expected result:**
- If user exists: stripe_customer_id and stripe_price_id should be populated
- If user doesn't exist: Will get 200 OK but no database change (need to manually insert user)

---

## Summary

1. **Get signing secret** from Stripe webhook endpoint (reveal/show it)
2. **Copy ENTIRE secret** exactly as shown
3. **Update STRIPE_WEBHOOK_SECRET** in Vercel production
4. **Wait for redeploy** (30-60 seconds)
5. **Resend webhook** to test
6. **Should get 200 OK** instead of 400 ERR

The secret you have in Vercel right now is WRONG. Get the correct one from the active endpoint and update it.
