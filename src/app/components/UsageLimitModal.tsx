'use client';

import { useState, useEffect } from 'react';
import { Button } from './ui/Button';
import { supabase } from '@/lib/supabase';
import { USAGE_CONFIG } from '@/lib/config';
import { debugLog } from '@/lib/debug';
import { User } from '@supabase/supabase-js';
import { UserUsage } from '@/lib/supabase';

interface UsageLimitModalProps {
  isOpen: boolean;
  onClose: () => void;
  remainingSeconds?: number;
  remainingTokens?: number;
  user?: User | null;
  userUsage?: UserUsage | null;
}

export function UsageLimitModal({ isOpen, onClose, remainingSeconds, remainingTokens, user, userUsage }: UsageLimitModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [isReturningUser, setIsReturningUser] = useState(false);
  const [selectedTier, setSelectedTier] = useState<'basic' | 'pro' | null>(null);
  const [showSubscriptionOptions, setShowSubscriptionOptions] = useState(false);
  const [userTier, setUserTier] = useState<'free' | 'basic' | 'pro'>('free');

  // Determine user tier based on stripe_price_id (independent of subscription_status)
  useEffect(() => {
    if (user && userUsage) {
      const hasExhaustedTokens = remainingTokens !== undefined && remainingTokens <= 0;

      // Debug logging to understand tier detection
      debugLog('UsageLimitModal - Tier Detection Debug:', {
        userEmail: user.email,
        stripe_price_id: userUsage.stripe_price_id,
        stripe_price_id_trimmed: userUsage.stripe_price_id?.trim(),
        BASIC_PRICE_ID: process.env.NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID,
        BASIC_PRICE_ID_trimmed: process.env.NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID?.trim(),
        PRO_PRICE_ID: process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE_ID,
        PRO_PRICE_ID_trimmed: process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE_ID?.trim(),
        comparison_basic: userUsage.stripe_price_id?.trim() === process.env.NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID?.trim(),
        comparison_pro: userUsage.stripe_price_id?.trim() === process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE_ID?.trim(),
        hasExhaustedTokens,
        remainingTokens
      });

      // Determine tier from price ID (using .trim() to handle env var whitespace)
      if (userUsage.stripe_price_id?.trim() === process.env.NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID?.trim()) {
        debugLog('Setting tier to BASIC');
        setUserTier('basic');
        // Basic users who hit limit should see Pro upgrade only
        setShowSubscriptionOptions(hasExhaustedTokens);
      } else if (userUsage.stripe_price_id?.trim() === process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE_ID?.trim()) {
        debugLog('Setting tier to PRO');
        setUserTier('pro');
        // Pro users who hit limit see "coming soon" message
        setShowSubscriptionOptions(hasExhaustedTokens);
      } else {
        debugLog('Setting tier to FREE');
        setUserTier('free');
        // Free users who hit limit see both subscription options
        setShowSubscriptionOptions(hasExhaustedTokens);
      }
    } else {
      debugLog('UsageLimitModal - No user or userUsage:', {
        hasUser: !!user,
        hasUserUsage: !!userUsage,
        userEmail: user?.email,
        userUsageData: userUsage
      });
      setShowSubscriptionOptions(false);
      setUserTier('free');
    }
  }, [user, userUsage, remainingTokens]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
          },
        },
      });

      if (error) {
        setError('Failed to sign in with Google. Please try again.');
        console.error('Google OAuth error:', error);
        setIsLoading(false);
      }
      // User will be redirected to Google, then back to your app
    } catch (err) {
      setError('An unexpected error occurred. Please try again.');
      console.error('Google sign-in error:', err);
      setIsLoading(false);
    }
  };

  const handleMagicLink = async () => {
    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError('Please enter a valid email address');
      return;
    }

    setIsLoading(true);
    setError(null);

    // Check if user already exists in our database
    try {
      const { data: existingUser } = await supabase
        .from('user_usage')
        .select('email, created_at')
        .eq('email', email.toLowerCase())
        .single();

      // Set returning user flag for UI messaging
      setIsReturningUser(!!existingUser);
    } catch (err) {
      // User doesn't exist or error checking - treat as new user
      setIsReturningUser(false);
    }

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: window.location.origin,
          shouldCreateUser: true,
          data: {
            source: 'voice_limit'
          }
        },
      });

      if (error) {
        setError('Failed to send sign-in link. Please try again.');
        console.error('Magic link error:', error);
      } else {
        // Successfully sent magic link
        setEmailSent(true);
      }
    } catch (err) {
      setError('An unexpected error occurred. Please try again.');
      console.error('Sign-in error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCustomerPortal = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        throw new Error('Please sign in to manage your subscription');
      }

      const response = await fetch('/api/subscription/checkout', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to open customer portal');
      }

      // Redirect to Stripe Customer Portal
      if (data.url) {
        window.location.href = data.url;
      } else {
        throw new Error('No portal URL received');
      }
    } catch (err) {
      console.error('Customer portal error:', err);
      setError(err instanceof Error ? err.message : 'Failed to open customer portal');
      setIsLoading(false);
    }
  };

  const handleSubscriptionCheckout = async (tier: 'basic' | 'pro') => {
    setIsLoading(true);
    setError(null);
    setSelectedTier(tier);

    try {
      // Get the current session to pass the access token
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        throw new Error('Please sign in to subscribe to a plan');
      }

      const response = await fetch('/api/subscription/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ tier }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create checkout session');
      }

      // 10-6-25: Handle instant upgrade/downgrade response (Subscriptions API)
      if (data.upgraded) {
        debugLog('Instant tier change successful:', data.message);
        // Reload page to refresh user data and show new token limits
        // TODO: Could add a success message before reload
        window.location.reload();
        return;
      }

      // EXISTING: Redirect to Stripe Checkout for new subscriptions
      if (data.url) {
        window.location.href = data.url;
      } else {
        throw new Error('No checkout URL received');
      }
    } catch (err) {
      console.error('Checkout error:', err);
      setError(err instanceof Error ? err.message : 'Failed to start checkout');
      setIsLoading(false);
      setSelectedTier(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-[#2f2f2f] border border-[#404040] rounded-lg p-6 max-w-md w-full mx-4">
        {showSubscriptionOptions ? (
          // Subscription Options State based on user tier
          <>
            {userTier === 'pro' ? (
              // Pro users at limit - show options
              <>
                <h2 className="text-xl font-semibold text-[#ececec] mb-4">
                  Pro Limit Reached
                </h2>
                <p className="text-[#a0a0a0] mb-6">
                  You&apos;ve used all your Pro tokens. You can manage your subscription or downgrade to Basic.
                </p>

                {/* Downgrade to Basic option */}
                <div className="border border-[#404040] rounded-lg p-4 mb-6">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h3 className="text-lg font-semibold text-[#ececec]">Downgrade to Basic</h3>
                      <p className="text-2xl font-bold text-[#ececec] mt-1">$19.99<span className="text-sm font-normal text-[#a0a0a0]">/month</span></p>
                    </div>
                  </div>
                  <ul className="text-sm text-[#a0a0a0] space-y-1 mb-4">
                    <li>• 4x more usage than free tier</li>
                    <li>• WebRTC voice chat</li>
                    <li>• Phone calling and web search</li>
                    <li>• Email support</li>
                  </ul>
                  <Button
                    onClick={() => handleSubscriptionCheckout('basic')}
                    disabled={isLoading}
                    variant="outline"
                    className="w-full text-[#ececec]"
                  >
                    {isLoading ? 'Processing...' : 'Downgrade to Basic'}
                  </Button>
                </div>

                <Button
                  onClick={handleCustomerPortal}
                  variant="outline"
                  className="w-full mb-4 text-[#ececec]"
                  disabled={isLoading}
                >
                  Manage Subscription
                </Button>
                <Button
                  onClick={onClose}
                  variant="primary"
                  className="w-full text-[#ececec]"
                >
                  Close
                </Button>
              </>
            ) : userTier === 'basic' ? (
              // Basic users at limit - show Pro upgrade only
              <>
                <h2 className="text-xl font-semibold text-[#ececec] mb-4">
                  Upgrade to Pro
                </h2>
                <p className="text-[#a0a0a0] mb-6">
                  You&apos;ve reached your Basic tier limit. Upgrade to Pro for more tokens!
                </p>
                {/* Pro Plan Only */}
                <div className="border border-blue-500 bg-blue-500/10 rounded-lg p-4 mb-6">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h3 className="text-lg font-semibold text-[#ececec]">Pro Plan</h3>
                      <p className="text-2xl font-bold text-[#ececec] mt-1">$39.99<span className="text-sm font-normal text-[#a0a0a0]">/month</span></p>
                    </div>
                    <span className="bg-blue-500 text-white text-xs px-2 py-1 rounded">Recommended</span>
                  </div>
                  <ul className="text-sm text-[#a0a0a0] space-y-1">
                    <li>• 2.5x more usage than Basic</li>
                    <li>• Everything in Basic</li>
                    <li>• Priority support</li>
                  </ul>
                  <Button
                    onClick={() => handleSubscriptionCheckout('pro')}
                    disabled={isLoading}
                    variant="primary"
                    className="w-full mt-4 text-[#ececec]"
                  >
                    {isLoading ? 'Processing...' : 'Upgrade to Pro'}
                  </Button>
                  <button
                    onClick={handleCustomerPortal}
                    disabled={isLoading}
                    className="w-full mt-2 text-sm text-[#a0a0a0] hover:text-[#ececec] underline"
                  >
                    Manage existing subscription
                  </button>
                </div>
                {error && (
                  <div className="p-3 bg-red-900/20 border border-red-900/50 rounded-lg mb-4">
                    <p className="text-sm text-red-400">{error}</p>
                  </div>
                )}
                <Button
                  onClick={onClose}
                  variant="outline"
                  className="w-full text-[#ececec]"
                >
                  Maybe Later
                </Button>
              </>
            ) : (
              // Free users - show both subscription options
              <>
                <h2 className="text-xl font-semibold text-[#ececec] mb-4">
                  Choose Your Plan
                </h2>
                <p className="text-[#a0a0a0] mb-6">
                  You&apos;ve used all your free tokens. Subscribe to continue using the voice agent.
                </p>
                {/* Subscription Tiers */}
                <div className="space-y-4 mb-6">
              {/* Basic Plan */}
              <div className={`border rounded-lg p-4 cursor-pointer transition-all ${
                selectedTier === 'basic'
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-[#404040] hover:border-[#606060]'
              }`}>
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="text-lg font-semibold text-[#ececec]">Basic Plan</h3>
                    <p className="text-2xl font-bold text-[#ececec] mt-1">$19.99<span className="text-sm font-normal text-[#a0a0a0]">/month</span></p>
                  </div>
                </div>
                <ul className="text-sm text-[#a0a0a0] space-y-1">
                  <li>• 4x more usage than free tier</li>
                  <li>• WebRTC voice chat</li>
                  <li>• Phone calling & web search</li>
                  <li>• Email support</li>
                </ul>
                <Button
                  onClick={() => handleSubscriptionCheckout('basic')}
                  disabled={isLoading}
                  variant="primary"
                  className="w-full mt-4 text-[#ececec]"
                >
                  {isLoading && selectedTier === 'basic' ? 'Processing...' : 'Subscribe to Basic'}
                </Button>
              </div>

              {/* Pro Plan */}
              <div className={`border rounded-lg p-4 cursor-pointer transition-all ${
                selectedTier === 'pro'
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-[#404040] hover:border-[#606060]'
              }`}>
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="text-lg font-semibold text-[#ececec]">Pro Plan</h3>
                    <p className="text-2xl font-bold text-[#ececec] mt-1">$39.99<span className="text-sm font-normal text-[#a0a0a0]">/month</span></p>
                  </div>
                  <span className="bg-blue-500 text-white text-xs px-2 py-1 rounded">Popular</span>
                </div>
                <ul className="text-sm text-[#a0a0a0] space-y-1">
                  <li>• 10x more usage than free tier</li>
                  <li>• Everything in Basic</li>
                  <li>• Priority support</li>
                </ul>
                <Button
                  onClick={() => handleSubscriptionCheckout('pro')}
                  disabled={isLoading}
                  variant="primary"
                  className="w-full mt-4 text-[#ececec]"
                >
                  {isLoading && selectedTier === 'pro' ? 'Processing...' : 'Subscribe to Pro'}
                </Button>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="p-3 bg-red-900/20 border border-red-900/50 rounded-lg mb-4">
                <p className="text-sm text-red-400">{error}</p>
              </div>
            )}

            {/* Security Notice */}
            <div className="p-3 bg-[#1a1a1a] rounded-lg mb-4">
              <p className="text-xs text-[#a0a0a0] text-center">
                Secure payment powered by Stripe. Cancel anytime.
              </p>
            </div>

            <Button
              onClick={onClose}
              variant="outline"
              className="w-full text-[#ececec]"
            >
              Maybe Later
            </Button>
              </>
            )}
          </>
        ) : !emailSent ? (
          // Email Input State (first-time free trial)
          <>
            <h2 className="text-xl font-semibold text-[#ececec] mb-4">
              Sign in to use Agent Alex
            </h2>

            <p className="text-[#a0a0a0] mb-6">
              Get started free with your account.
            </p>

            <div className="space-y-3">
              {/* Google Sign-in Button */}
              <Button
                onClick={handleGoogleSignIn}
                disabled={isLoading}
                variant="primary"
                className="w-full text-[#ececec] flex items-center justify-center gap-2"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Continue with Google
              </Button>

              {/* Divider */}
              <div className="flex items-center gap-3">
                <div className="flex-1 border-t border-[#404040]"></div>
                <span className="text-sm text-[#606060]">or</span>
                <div className="flex-1 border-t border-[#404040]"></div>
              </div>

              {/* Email Input Field */}
              <div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isLoading) {
                      handleMagicLink();
                    }
                  }}
                  placeholder="Enter your email address"
                  className="w-full px-4 py-2 bg-[#1a1a1a] border border-[#404040] rounded-lg text-[#ececec] placeholder-[#606060] focus:outline-none focus:border-[#606060] transition-colors"
                  disabled={isLoading}
                />
              </div>

              {/* Submit Button */}
              <Button
                onClick={handleMagicLink}
                disabled={isLoading || !email}
                variant="primary"
                className="w-full text-[#ececec]"
              >
                {isLoading ? 'Sending...' : 'Send Sign-in Link'}
              </Button>

              {/* Error Message */}
              {error && (
                <div className="p-3 bg-red-900/20 border border-red-900/50 rounded-lg">
                  <p className="text-sm text-red-400">{error}</p>
                </div>
              )}

              {/* Info - Dynamic based on user status */}
              <div className="p-3 bg-[#1a1a1a] rounded-lg">
                <p className="text-xs text-[#a0a0a0] text-center">
                  We&apos;ll send you a sign-in link. Click it to authenticate this device.
                </p>
              </div>

              <Button
                onClick={onClose}
                variant="outline"
                className="w-full text-[#ececec]"
              >
                Cancel
              </Button>
            </div>
          </>
        ) : (
          // Email Sent State
          <>
            <h2 className="text-xl font-semibold text-[#ececec] mb-4">
              {isReturningUser ? 'Welcome Back!' : 'Check Your Email!'}
            </h2>

            <p className="text-[#a0a0a0] mb-6">
              {isReturningUser
                ? <>We&apos;ve sent a sign-in link to <strong className="text-[#ececec]">{email}</strong>. Click it to sign in on this device.</>
                : <>We&apos;ve sent a verification link to <strong className="text-[#ececec]">{email}</strong></>}
            </p>

            <div className="space-y-4">
              <div className="p-4 bg-[#1a1a1a] rounded-lg">
                <ol className="text-sm text-[#a0a0a0] space-y-2">
                  <li>1. Check your inbox (and spam folder)</li>
                  <li>2. Click the sign-in link</li>
                  <li>3. {isReturningUser
                    ? 'You\'ll be signed in on the device where you click the link'
                    : 'Return here to continue using the voice agent'}</li>
                </ol>
              </div>

              <div className="text-center text-xs text-[#606060]">
                The link will expire in 1 hour
              </div>

              {/* Additional help for returning users */}
              {isReturningUser && (
                <div className="p-3 bg-green-900/20 border border-green-900/30 rounded-lg">
                  <p className="text-xs text-green-400">
                    <strong>Already signed in elsewhere?</strong> After clicking the link on any device,
                    re-enter your email here to refresh your status.
                  </p>
                </div>
              )}

              <Button
                onClick={() => {
                  setEmailSent(false);
                  setEmail('');
                  setError(null);
                  setIsReturningUser(false);
                }}
                variant="outline"
                className="w-full text-[#ececec]"
              >
                Use Different Email
              </Button>

              <Button
                onClick={onClose}
                variant="primary"
                className="w-full text-[#ececec]"
              >
                Close
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}