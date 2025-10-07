# Signature Verification Fix
**Date:** 2025-10-07
**Status:** Redirect fixed, now fixing signature mismatch

---

## Progress Update

✅ **Redirect issue FIXED!** (changed from 307 to production in Vercel)
✅ **Webhook now reaches endpoint** (getting 400 instead of 307)
❌ **Signature verification failing** (Invalid signature error)

---

## Current Problem

**Error from webhook:**
```
400 ERR
Response body: {"error": "Invalid signature"}
```

This happens at line 56 in `src/app/api/stripe/webhook/route.ts`:
```typescript
try {
  event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
} catch (err) {
  console.error('Webhook signature verification failed:', err);
  return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
}
```

---

## Why This Is Happening

**You have 2 DUPLICATE webhook endpoints in Stripe:**

```
Endpoint 1: https://agentalex.ai/api/stripe/webhook
  ID: we_1SFKXTHXTjPUMyJT1ZvAuZ5d
  Created: 2025-10-06T19:57:43Z (NEWER)
  Signing Secret: whsec_REDACTED

Endpoint 2: https://agentalex.ai/api/stripe/webhook
  ID: we_1SFKWdHXTjPUMyJTS28RsnYd
  Created: 2025-10-06T19:56:51Z (OLDER - 52 seconds earlier)
  Signing Secret: whsec_REDACTED
```

**Each endpoint has its OWN signing secret!**

Your Vercel production has:
```
STRIPE_WEBHOOK_SECRET=whsec_REDACTED
```

This matches ONE endpoint's secret, but the webhook is going to the OTHER endpoint.

---

## The Solution

### Option 1: Delete Duplicate Endpoint (RECOMMENDED)

**Steps:**

1. Go to **Stripe Dashboard → Developers → Webhooks** (LIVE mode)

2. You'll see TWO endpoints with same URL. Delete the **OLDER** one:
   - Created: Oct 6, 2025, 7:56:51 PM
   - ID: we_1SFKWdHXTjPUMyJTS28RsnYd

3. Keep the **NEWER** one:
   - Created: Oct 6, 2025, 7:57:43 PM
   - ID: we_1SFKXTHXTjPUMyJT1ZvAuZ5d

4. Click on the remaining endpoint and **reveal its signing secret**

5. **Update Vercel production environment variable** to match:
   - If the secret is `whsec_REDACTED` (already set), you're done!
   - If it's different, update `STRIPE_WEBHOOK_SECRET` in Vercel to the new value

6. **Resend webhook** from Stripe to test

---

### Option 2: Update STRIPE_WEBHOOK_SECRET to Match Other Endpoint

**If you don't want to delete the endpoint:**

1. Go to **Stripe Dashboard → Developers → Webhooks**

2. Click on **BOTH** endpoints one by one

3. Reveal the signing secret for each

4. Find which one's secret is **NOT** `whsec_REDACTED`

5. Update Vercel `STRIPE_WEBHOOK_SECRET` to match the OTHER endpoint's secret

6. Redeploy or wait a moment for Vercel to pick up new env var

7. Resend webhook to test

---

## How to Update Vercel Environment Variable

**If you need to update the webhook secret:**

1. Vercel Dashboard → web-agent → Settings → Environment Variables

2. Find `STRIPE_WEBHOOK_SECRET`

3. Click Edit

4. Change value to the signing secret from the webhook endpoint

5. Make sure it's set for **Production** environment

6. Save

7. Vercel will automatically redeploy with new value

---

## After Fixing

**Test the fix:**

1. Resend webhook from Stripe:
   - Stripe Dashboard → Developers → Events
   - Find evt_1SFYm8HXTjPUMyJT0lcFlU6B
   - Click "Resend webhook"

2. Check webhook logs:
   - Should now show **200 OK** instead of 400 ERR

3. Check database:
   - Should now be updated with subscription info

---

## Why Duplicates Exist

You probably created the webhook endpoint twice by accident:
- Once at 7:56:51 PM
- Again at 7:57:43 PM (52 seconds later)

This can happen when:
- Creating webhook through Stripe Dashboard twice
- Running setup script multiple times
- Testing webhook configuration

**Having duplicates causes:**
- Confusion about which signing secret to use
- Race conditions (both endpoints receive webhook simultaneously)
- Double processing attempts

**Best practice:** Keep only ONE webhook endpoint per URL.

---

## Summary

1. **Delete older duplicate endpoint** in Stripe (we_1SFKWdHXTjPUMyJTS28RsnYd)
2. **Verify signing secret** of remaining endpoint matches Vercel
3. **Update STRIPE_WEBHOOK_SECRET** in Vercel if needed
4. **Resend webhook** to test
5. **Should get 200 OK** and database updates

Let me know when you've deleted the duplicate and I'll help you test!
