# Webhook Investigation Plan

**Date:** October 8, 2025
**Status:** Webhooks worked in preview/testing, broken in production
**Issue:** Stripe shows zero webhook deliveries ever, but user confirms testing worked

---

## What We Know

### ✅ Confirmed Working (Preview/Testing)
- Tokens updated in UI after test card payment
- Supabase subscription_status changed (free → basic → pro)
- Test token limits worked (2k, 3k, 4k, 4.5k)
- Everything functioned correctly during development

### ❌ Stripe's Records Show
- Zero webhook deliveries in 357 test events checked
- No webhooks delivered in live mode (23 events)
- No delivery attempts logged in Dashboard
- Started checking from as far back as Stripe keeps events

### 🤔 The Mystery
Database WAS updating during testing, but Stripe shows webhooks were NEVER delivered.

---

## Possible Explanations

### Theory 1: Stripe CLI Local Forwarding (Most Likely)
- Stripe CLI command: `stripe listen --forward-to localhost:3000/api/stripe/webhook`
- Webhooks delivered to localhost don't show in Stripe Dashboard logs
- Would explain: Working locally, broken in production
- Would explain: Zero Stripe delivery records

### Theory 2: Different Code Path in Preview
- Preview branch may have had redirect-based update logic
- Code may have called Stripe API directly after checkout
- Database updated without relying on webhooks
- Webhook code added later for production

### Theory 3: Preview URL Actually Worked
- Vercel preview URLs worked: `web-agent-git-stripe-testing...vercel.app`
- Custom domain doesn't work: `agentalex.ai`
- Stripe has issues with custom domains
- Need to test Vercel URL in live mode

### Theory 4: Webhook Endpoint Created Recently
- Working webhooks existed before Oct 5
- Old endpoint was deleted
- New endpoint never worked
- Event retention doesn't go back far enough

---

## Investigation Steps (In Order)

### Step 1: Check Git History (Highest Priority)
**Goal:** See what the code looked like when it was working

```bash
# Find commits from when testing worked
git log --oneline --since="2025-09-20" --until="2025-10-05"

# Checkout to a commit from when it was working
git checkout <commit-hash>

# Check webhook handler code
cat src/app/api/stripe/webhook/route.ts

# Check if there was alternative update logic
grep -r "checkout.session" src/app/api/
grep -r "stripe.checkout.sessions.retrieve" src/
```

**What to look for:**
- Was webhook handler different?
- Was there redirect-based Stripe API polling?
- Were there environment-specific code paths?
- Was webhook URL different?

### Step 2: Test Vercel URL in Live Mode
**Goal:** Determine if custom domain is the issue

```bash
# Delete current webhook endpoint
# Create new endpoint with Vercel URL
node scripts/test-vercel-url-webhook.js

# Or manually in Stripe Dashboard:
# URL: https://web-agent-one.vercel.app/api/stripe/webhook
# Test delivery
```

**What this proves:**
- If works: Custom domain is the problem → Use Vercel URL
- If fails: Deeper Stripe account issue → Contact support

### Step 3: Check Package.json Scripts
**Goal:** See if Stripe CLI was part of dev workflow

```bash
# Check for Stripe CLI in scripts
cat package.json | grep stripe

# Check for webhook forwarding setup
cat package.json | grep listen
```

**What to look for:**
- `"dev": "... && stripe listen"`
- npm scripts that start Stripe CLI
- References to webhook forwarding

### Step 4: Check .gitignore and Logs
**Goal:** Find evidence of local webhook testing

```bash
# Check if Stripe CLI config exists
ls -la ~/.config/stripe/

# Check for Stripe webhook signing secrets
grep -r "whsec_" .env* 2>/dev/null

# Look for multiple webhook secrets (local vs production)
```

### Step 5: Compare Preview vs Production Env Vars
**Goal:** Identify configuration differences

**Check:**
- Preview webhook secret vs Production webhook secret
- Preview Stripe keys vs Production Stripe keys
- Any environment-specific flags

### Step 6: Stripe Dashboard Deep Dive
**Goal:** Check for old working webhook endpoints

**Manual steps:**
1. Stripe Dashboard → Developers → Webhooks
2. Look for "Disabled" or "Deleted" endpoints
3. Check if any show delivery history
4. Compare configurations

---

## Recommended Immediate Action

### Option A: Git History Investigation (Do This First)
```bash
# Checkout to last known working state
git log --oneline --all --graph

# Look for commits before "live mode migration"
# Checkout to that point
# Compare webhook code
```

**Time:** 15 minutes
**Risk:** None (just looking)
**Benefit:** HIGH - Will show exactly what changed

### Option B: Test Vercel URL (Quick Test)
```bash
node scripts/test-vercel-url-webhook.js
```

**Time:** 5 minutes
**Risk:** None (just testing)
**Benefit:** MEDIUM - Might solve immediately

### Option C: Contact Stripe Support (While Investigating)
Submit ticket from `STRIPE_SUPPORT_EMAIL.txt` while investigating.

**Time:** 5 minutes
**Benefit:** HIGH - They can check their internal logs

---

## Expected Outcomes

### Outcome 1: Stripe CLI Was Being Used
- **Finding:** No Stripe CLI in git history, but you were running it manually
- **Solution:** Configure Stripe CLI for production forwarding OR fix production webhooks
- **Next Step:** Get production webhooks working, stop relying on CLI

### Outcome 2: Code Had Alternative Update Path
- **Finding:** Old code polled Stripe API after redirect
- **Solution:** Re-implement that logic OR fix webhooks
- **Next Step:** Choose approach and implement

### Outcome 3: Vercel URL Works
- **Finding:** Custom domain doesn't work, Vercel URL does
- **Solution:** Use `web-agent-one.vercel.app` for webhooks
- **Next Step:** Update webhook URL, update secret, test

### Outcome 4: Old Endpoint Worked
- **Finding:** Different webhook endpoint ID existed before
- **Solution:** Recreate with exact same settings
- **Next Step:** Contact Stripe to restore or replicate

---

## Critical Question to Answer

**"How was the database updating when testing if webhooks were never delivered?"**

This must be answered before proceeding. The answer will determine the fix.

---

## Next Steps (Do In Order)

1. **Checkout git history** from when testing worked (Sept/early Oct)
2. **Compare code** - especially `api/stripe/webhook/route.ts` and `useSubscription.ts`
3. **Check package.json** for Stripe CLI scripts
4. **Document findings** - what was different?
5. **Choose solution** based on findings:
   - If Stripe CLI: Fix production webhooks
   - If alternative code: Re-add that code
   - If Vercel URL: Switch webhook URL
   - If account issue: Stripe support

---

## Files to Investigate

Priority files to compare between working and broken states:

1. `src/app/api/stripe/webhook/route.ts` - Webhook handler
2. `src/app/hooks/useSubscription.ts` - Subscription state management
3. `src/app/api/subscription/checkout/route.ts` - Checkout creation
4. `package.json` - Dev scripts
5. `.env.local` vs Vercel env vars - Configuration differences
6. Git history from Sept 20 - Oct 5

---

## Timeline

- **Before Oct 5:** Working in preview mode (confirmed by user)
- **Oct 5-6:** Switched to live mode / production
- **Oct 6:** Created live webhook endpoint
- **Oct 7:** First paying customer - webhook not delivered
- **Oct 8:** Investigation shows zero webhook deliveries ever

**Gap to explain:** Working preview vs zero Stripe delivery records

---

## Don't Do Yet

- ❌ Don't contact Stripe support yet (until we check git history)
- ❌ Don't make code changes (until we know what worked)
- ❌ Don't delete/recreate more webhooks (tried already)
- ❌ Don't accept new subscriptions (still broken)

## Do Now

- ✅ Checkout old git commits
- ✅ Compare webhook code
- ✅ Document what was different
- ✅ Report findings
