# 307 Redirect Diagnosis
**Date:** 2025-10-07

---

## What I Found

### Vercel Configuration - LOOKS CORRECT ✓

Your Vercel project has 3 domains configured:
1. **agentalex.ai** - Verified ✓
2. **www.agentalex.ai** - Verified ✓
3. **web-agent-one.vercel.app** - Verified ✓

All are properly configured and verified in Vercel.

### But Webhooks Still Fail with 307

**All webhook deliveries show: `307 ERR`**

Since Vercel configuration is correct, the redirect is coming from somewhere else.

---

## Most Likely Cause: WWW Redirect

You have BOTH `agentalex.ai` and `www.agentalex.ai` configured in Vercel.

**What's probably happening:**

Your domain registrar or DNS provider has a redirect rule:
- `agentalex.ai` → redirects to → `www.agentalex.ai`

OR

Vercel has an automatic redirect configured:
- Non-www → www (or vice versa)

**Result:**
1. Stripe sends webhook to `https://agentalex.ai/api/stripe/webhook`
2. Server responds: 307 Redirect to `https://www.agentalex.ai/api/stripe/webhook`
3. Stripe does NOT follow redirects
4. Webhook fails

---

## The Solution

### Option 1: Update Webhook URL to Use WWW (Quickest)

**Update webhook endpoint in Stripe to:**
```
https://www.agentalex.ai/api/stripe/webhook
```

**Steps:**
1. Stripe Dashboard → Developers → Webhooks
2. Click on: `https://agentalex.ai/api/stripe/webhook`
3. Edit → Change URL to: `https://www.agentalex.ai/api/stripe/webhook`
4. Save
5. Resend webhook to test

**This should work if www subdomain doesn't redirect.**

---

### Option 2: Use Vercel Direct URL (Guaranteed to Work)

**Update webhook endpoint in Stripe to:**
```
https://web-agent-one.vercel.app/api/stripe/webhook
```

**This bypasses any domain redirect issues entirely.**

**Steps:**
1. Stripe Dashboard → Developers → Webhooks
2. Edit endpoint
3. Change URL to: `https://web-agent-one.vercel.app/api/stripe/webhook`
4. Save
5. Note the new signing secret that Stripe generates
6. Update `STRIPE_WEBHOOK_SECRET` in Vercel production env vars with new secret
7. Resend webhook to test

---

### Option 3: Remove Domain Redirect (Most Complex)

Find and remove the redirect rule that's causing `agentalex.ai` → `www.agentalex.ai` redirect.

**Where to check:**

1. **Vercel Domain Settings:**
   - Vercel Dashboard → Settings → Domains
   - Click on `agentalex.ai`
   - Check if there's a "Redirect to" setting
   - Remove it if present

2. **Domain Registrar:**
   - Log into your domain registrar (where you bought agentalex.ai)
   - Check for "Forwarding" or "Redirect" settings
   - Remove any redirects

3. **DNS Provider:**
   - Check if DNS has URL forwarding enabled
   - Remove if present

---

## My Recommendation

**Do Option 2 (Vercel direct URL) right now:**
- Fastest solution (5 minutes)
- Guaranteed to work
- No domain configuration needed
- Can fix domain later

**Then later, do Option 3:**
- Figure out what's causing the redirect
- Remove it
- Switch webhook back to custom domain if desired

---

## Why This Happened

You likely set up a redirect from non-www to www (or vice versa) to ensure consistent URL:
- Users who type `agentalex.ai` get redirected to `www.agentalex.ai`
- This is normal for websites
- BUT Stripe webhooks can't follow redirects

**The fix is to use the non-redirecting URL in Stripe webhook configuration.**

---

## Next Steps

1. **Change webhook URL in Stripe** to one of:
   - `https://www.agentalex.ai/api/stripe/webhook` (try this first)
   - `https://web-agent-one.vercel.app/api/stripe/webhook` (guaranteed to work)

2. **Test by resending webhook** from Stripe Dashboard

3. **Check webhook logs** - should show 200 OK instead of 307 ERR

4. **Check database** - should now be updated

Let me know which option you want to try and I can help you through it.
