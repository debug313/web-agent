# ROOT CAUSE: 307 REDIRECT ERROR
**Date:** 2025-10-07
**Status:** IDENTIFIED - All webhooks failing with 307 redirect

---

## THE SMOKING GUN

**Stripe webhook delivery logs show:**
```
307 ERR  checkout.session.completed  11:06:06 AM
307 ERR  invoice.payment_succeeded   11:10:19 AM
307 ERR  checkout.session.completed  7:09:56 AM
307 ERR  invoice.payment_succeeded   7:10:03 AM
```

**ALL webhooks are failing with HTTP 307 Temporary Redirect!**

---

## What This Means

**307 Temporary Redirect** means:
- Your endpoint URL is redirecting to a different URL
- Stripe sends webhook to https://agentalex.ai/api/stripe/webhook
- Your server responds with "307 Redirect to [other URL]"
- **Stripe DOES NOT follow redirects** (by design, for security)
- Webhook fails, database never updates

**Why Stripe doesn't follow redirects:**
- Security risk (could redirect to malicious endpoint)
- Webhooks contain sensitive data
- Stripe requires direct, non-redirecting endpoint

---

## Common Causes of 307 Redirects

### 1. Domain Not Configured in Vercel (MOST LIKELY)

If agentalex.ai is not properly added to your Vercel project:
- Vercel returns 307 redirect to default deployment URL
- Webhooks fail

**Check:**
- Vercel Dashboard → web-agent → Settings → Domains
- Is agentalex.ai listed and verified?

### 2. WWW vs Non-WWW Redirect

If agentalex.ai redirects to www.agentalex.ai (or vice versa):
- Stripe sends to agentalex.ai
- Gets 307 redirect to www.agentalex.ai
- Webhook fails

**Check:**
- Does https://agentalex.ai load directly?
- Or does it redirect to https://www.agentalex.ai?

### 3. HTTP to HTTPS Redirect

If Stripe is somehow sending to HTTP instead of HTTPS:
- Server responds with 307 redirect to HTTPS
- Webhook fails

(Less likely, as webhook URL in Stripe is HTTPS)

### 4. Trailing Slash Redirect

If server expects /api/stripe/webhook/ (with trailing slash):
- Stripe sends to /api/stripe/webhook (no trailing slash)
- Server responds with 307 redirect
- Webhook fails

---

## How to Fix

### Step 1: Check Vercel Domain Configuration

**Vercel Dashboard → web-agent → Settings → Domains**

Check if agentalex.ai is:
1. **Listed** in domains
2. **Verified** (checkmark or "verified" status)
3. **Set as production domain** (not preview)

**If NOT listed or NOT verified:**
- Add agentalex.ai as a custom domain
- Verify DNS is pointing to Vercel
- Wait for verification

**If already listed and verified:**
- Check if it's set to redirect to another domain
- Ensure "Redirect to" is NOT checked

### Step 2: Test Direct Access

Try accessing these URLs in browser:

1. https://agentalex.ai
   - Does it load directly?
   - Or redirect to www.agentalex.ai or vercel.app?

2. https://agentalex.ai/api/stripe/webhook
   - Should return 405 Method Not Allowed (it only accepts POST)
   - If it redirects or returns 307, that's the issue

3. https://web-agent-one.vercel.app/api/stripe/webhook
   - This is your default Vercel URL
   - Should return 405 Method Not Allowed
   - This URL should work without redirects

### Step 3: Update Webhook URL in Stripe

**Option A: If agentalex.ai can't be fixed to not redirect**

Update webhook URL in Stripe to use Vercel URL directly:
1. Stripe Dashboard → Developers → Webhooks
2. Edit endpoint: https://agentalex.ai/api/stripe/webhook
3. Change URL to: https://web-agent-one.vercel.app/api/stripe/webhook
4. Save

**Option B: If agentalex.ai redirects to www**

Update webhook URL to:
- https://www.agentalex.ai/api/stripe/webhook

**Option C: Fix agentalex.ai to not redirect**

Ensure Vercel domain configuration serves agentalex.ai directly without redirects.

---

## Quick Test

**After fixing domain configuration, test the webhook endpoint:**

### Test 1: Check for redirects
```bash
curl -I https://agentalex.ai/api/stripe/webhook
```

Expected:
```
HTTP/2 405 Method Not Allowed
```

If you see:
```
HTTP/2 307 Temporary Redirect
Location: https://...
```
The redirect issue is still present.

### Test 2: Resend webhook from Stripe

1. Stripe Dashboard → Developers → Events
2. Find any recent failed event (like evt_1SFYm8HXTjPUMyJT0lcFlU6B)
3. Click "Resend webhook"
4. Check webhook logs - should now show 200 OK instead of 307 ERR

---

## Temporary Workaround

**Quickest fix to unblock yourself:**

1. Change webhook URL in Stripe to Vercel direct URL:
   - https://web-agent-one.vercel.app/api/stripe/webhook

2. Update Vercel production STRIPE_WEBHOOK_SECRET if needed
   - Stripe will generate new signing secret for the updated endpoint
   - Update in Vercel env vars

3. This bypasses the domain redirect issue

**Then fix agentalex.ai domain configuration properly later.**

---

## Why This Explains Everything

✅ Webhooks delivered (Stripe sent them)
✅ Configuration correct (secrets match, env vars correct)
✅ Metadata correct (user_id, email present)
❌ But all fail with 307 redirect
❌ Database never updates (webhook handler never runs)

**The 307 redirect prevents the webhook handler code from ever executing.**

---

## Next Steps

1. **Check Vercel domain configuration** (Settings → Domains)
2. **Test if agentalex.ai redirects** (curl or browser)
3. **Either fix the redirect OR change webhook URL** in Stripe
4. **Resend webhook** to test

Report back:
- Is agentalex.ai listed and verified in Vercel domains?
- Does accessing https://agentalex.ai redirect anywhere?
- Do you want to fix the domain or use web-agent-one.vercel.app instead?
