'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase, type UserUsage } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';
import { USAGE_CONFIG } from '@/lib/config';
import { debugLog } from '@/lib/debug';

interface TokenUsage {
  textInput: number;
  textInputCached: number;
  textOutput: number;
  audioInput: number;
  audioInputCached: number;
  audioOutput: number;
  total: number;
}

interface UseSubscriptionProps {
  tokenUsage: TokenUsage;
  onUserUsageUpdate?: (userUsage: UserUsage | null) => void;
}

export function useSubscription({ tokenUsage, onUserUsageUpdate }: UseSubscriptionProps) {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [userUsage, setUserUsage] = useState<UserUsage | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  // Refs to access current auth state in event handlers
  const userRef = useRef<User | null>(null);
  const userUsageRef = useRef<UserUsage | null>(null);
  const isCheckingAuth = useRef(false);

  // Update refs whenever state changes
  useEffect(() => {
    userRef.current = user;
    userUsageRef.current = userUsage;
  }, [user, userUsage]);

  // Function to check auth and load usage - extracted for reusability
  const checkAuthAndLoadUsage = async () => {
    debugLog('[AUTH DEBUG] checkAuthAndLoadUsage called, guard status:', isCheckingAuth.current);

    // Prevent concurrent calls
    if (isCheckingAuth.current) {
      debugLog('[AUTH DEBUG] Guard blocked concurrent call');
      return;
    }

    isCheckingAuth.current = true;
    debugLog('[AUTH DEBUG] Setting isLoadingAuth = true');
    setIsLoadingAuth(true);

    // TODO: TEMPORARY YC DEMO BYPASS - DELETE AFTER YC APPLICATION REVIEW
    // Check URL for YC demo parameter - bypasses auth for demo purposes
    const urlParams = typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : null;
    const isDemoMode = urlParams?.get('demo') === '1';

    if (isDemoMode) {
      debugLog('[DEMO] Demo mode activated - creating mock user with 1M tokens');
      // Create mock user for YC demo
      const mockUser = {
        id: 'demo-user-' + Date.now(),
        email: 'demo@example.com',
        aud: 'authenticated',
        role: 'authenticated',
        created_at: new Date().toISOString(),
        app_metadata: {},
        user_metadata: {},
      } as User;

      const mockUsage = {
        user_id: mockUser.id,
        email: mockUser.email,
        total_tokens_granted: 1000000, // 1M tokens for unlimited demo
        purchased_tokens: 0,
        subscription_status: 'free' as const,
        stripe_customer_id: null,
        stripe_price_id: null,
        text_input_tokens: 0,
        text_output_tokens: 0,
        audio_input_tokens: 0,
        audio_output_tokens: 0,
        text_input_cached_tokens: 0,
        audio_input_cached_tokens: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as UserUsage;

      setUser(mockUser);
      setUserUsage(mockUsage);

      if (onUserUsageUpdate) {
        onUserUsageUpdate(mockUsage);
      }

      isCheckingAuth.current = false;
      setIsLoadingAuth(false);
      debugLog('[DEMO] Mock user created successfully');
      return; // Skip normal auth flow
    }
    // END YC DEMO BYPASS

    try {
      // Check if user is authenticated
      debugLog('[AUTH DEBUG] Calling supabase.auth.getUser()');
      const startTime = Date.now();
      const { data: { user } } = await supabase.auth.getUser();
      debugLog('[AUTH DEBUG] getUser() completed in', Date.now() - startTime, 'ms, user:', user?.email || 'null');

      if (user) {
        setUser(user);

        // Check if user has a usage record
        debugLog('[AUTH DEBUG] Querying user_usage for user_id:', user.id);
        const { data: usage, error } = await supabase
          .from('user_usage')
          .select('*')
          .eq('user_id', user.id)
          .single();

        if (error && error.code === 'PGRST116') {
          debugLog('[AUTH DEBUG] No usage record found, creating with upsert');
          // No record exists, create one with upsert to handle race conditions
          const { data: newUsage, error: createError } = await supabase
            .from('user_usage')
            .upsert({
              user_id: user.id,
              email: user.email || '',
              total_tokens_granted: USAGE_CONFIG.TOTAL_FREE_TOKENS, // Token limit for authenticated users
              // LEGACY 2025-10-18: No anonymous token transfer - start fresh at 0
              // Transfer current token usage from anonymous session
              // text_input_tokens: tokenUsage.textInput,
              // text_input_cached_tokens: tokenUsage.textInputCached,
              // text_output_tokens: tokenUsage.textOutput,
              // audio_input_tokens: tokenUsage.audioInput,
              // audio_input_cached_tokens: tokenUsage.audioInputCached,
              // audio_output_tokens: tokenUsage.audioOutput,
              text_input_tokens: 0,
              text_input_cached_tokens: 0,
              text_output_tokens: 0,
              audio_input_tokens: 0,
              audio_input_cached_tokens: 0,
              audio_output_tokens: 0,
            }, {
              onConflict: 'user_id'
            })
            .select()
            .single();

          if (!createError && newUsage) {
            debugLog('[AUTH DEBUG] Usage record created successfully');
            const typedUsage = newUsage as UserUsage;
            setUserUsage(typedUsage);
            // LEGACY 2025-10-18: No localStorage to clear - anonymous users no longer supported
            // Clear token usage from localStorage after successful transfer to database
            // localStorage.removeItem('token_usage');

            if (onUserUsageUpdate) {
              onUserUsageUpdate(typedUsage);
            }
          } else {
            console.error('[AUTH DEBUG] Failed to create usage record:', createError);
          }
        } else if (usage) {
          debugLog('[AUTH DEBUG] Usage record found:', { email: usage.email, stripe_price_id: usage.stripe_price_id });
          const typedUsage = usage as UserUsage;
          setUserUsage(typedUsage);

          if (onUserUsageUpdate) {
            onUserUsageUpdate(typedUsage);
          }
        } else if (error) {
          console.error('[AUTH DEBUG] Error querying user_usage:', error);
        }
      } else {
        // Not authenticated
        debugLog('[AUTH DEBUG] No user authenticated, clearing state');
        setUser(null);
        setUserUsage(null);

        if (onUserUsageUpdate) {
          onUserUsageUpdate(null);
        }
      }
    } finally {
      debugLog('[AUTH DEBUG] Finally block - clearing guard and setting isLoadingAuth = false');
      isCheckingAuth.current = false;
      setIsLoadingAuth(false);
    }
  };

  // Check auth state and load usage on mount
  useEffect(() => {
    debugLog('[AUTH DEBUG] useEffect mount - calling checkAuthAndLoadUsage');
    checkAuthAndLoadUsage();

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        debugLog('[AUTH DEBUG] Auth state change event:', event, 'user:', session?.user?.email || 'null');

        if (event === 'SIGNED_IN' && session?.user) {
          // Only reload if we don't already have this user (prevents tab refocus hang)
          if (!userRef.current || userRef.current.id !== session.user.id) {
            debugLog('[AUTH DEBUG] SIGNED_IN event - new user, calling checkAuthAndLoadUsage');
            // User just signed in, update state directly without reload
            // This prevents the flickering issue caused by reload loops
            await checkAuthAndLoadUsage();

            // Clear auth tokens from URL to prevent re-detection
            if (window.location.hash.includes('access_token')) {
              debugLog('[AUTH DEBUG] Cleaning access_token from URL hash');
              window.history.replaceState({}, document.title, window.location.pathname);
            }
          } else {
            debugLog('[AUTH DEBUG] SIGNED_IN event - user already loaded (tab refocus), skipping checkAuthAndLoadUsage');
          }
        } else if (event === 'SIGNED_OUT') {
          debugLog('[AUTH DEBUG] SIGNED_OUT event - clearing user state');
          setUser(null);
          setUserUsage(null);

          if (onUserUsageUpdate) {
            onUserUsageUpdate(null);
          }
        } else if (event === 'TOKEN_REFRESHED') {
          debugLog('[AUTH DEBUG] TOKEN_REFRESHED event - ignoring (not calling checkAuthAndLoadUsage)');
        } else if (event === 'INITIAL_SESSION') {
          debugLog('[AUTH DEBUG] INITIAL_SESSION event - ignoring (mount handles this)');
        } else {
          debugLog('[AUTH DEBUG] Unhandled auth event:', event);
        }
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, []); // Dependencies handled by checkAuthAndLoadUsage

  // Handle return from Stripe checkout
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const subscriptionStatus = params.get('subscription');
    const purchaseStatus = params.get('purchase');  // 2025-10-27: Token purchase

    // Handle subscription checkout return
    if (subscriptionStatus === 'success') {
      debugLog('Detected return from Stripe subscription checkout - refreshing data');

      // Clean URL immediately to prevent re-triggers
      window.history.replaceState({}, '', window.location.pathname);

      // Initial attempt to load updated data (webhook might be done already)
      checkAuthAndLoadUsage().then(() => {
        // Check if subscription was actually updated
        if (!userUsageRef.current?.stripe_price_id) {
          debugLog('Subscription not updated yet, scheduling retry for webhook race condition');

          // Retry after 2 seconds if still on free tier (webhook might be processing)
          setTimeout(async () => {
            debugLog('Retrying subscription data fetch');
            await checkAuthAndLoadUsage();

            // Final check after retry
            if (!userUsageRef.current?.stripe_price_id) {
              console.warn('Subscription still not updated after retry - webhook may be delayed');
            } else {
              debugLog('Subscription successfully updated after retry');
            }
          }, 2000);
        } else {
          debugLog('Subscription already updated on first fetch');
        }
      });
    } else if (subscriptionStatus === 'cancelled') {
      // User cancelled the subscription checkout
      debugLog('User cancelled Stripe subscription checkout');
      window.history.replaceState({}, '', window.location.pathname);
    }

    // Handle token purchase return (2025-10-27)
    if (purchaseStatus === 'success') {
      debugLog('Detected return from token purchase - refreshing user data');

      // Clean URL immediately to prevent re-triggers
      window.history.replaceState({}, '', window.location.pathname);

      // Initial attempt to load updated data (webhook might be done already)
      checkAuthAndLoadUsage().then(() => {
        // Check if purchased tokens were added
        const hasPurchasedTokens = (userUsageRef.current?.purchased_tokens || 0) > 0;

        if (!hasPurchasedTokens) {
          debugLog('Tokens not added yet, scheduling retry for webhook race condition');

          // Retry after 2 seconds if tokens not added (webhook might be processing)
          setTimeout(async () => {
            debugLog('Retrying token purchase data fetch');
            await checkAuthAndLoadUsage();

            // Final check after retry
            if ((userUsageRef.current?.purchased_tokens || 0) === 0) {
              console.warn('Tokens still not added after retry - webhook may be delayed');
            } else {
              debugLog('Tokens successfully added after retry');
            }
          }, 2000);
        } else {
          debugLog('Tokens already added on first fetch');
        }
      });
    } else if (purchaseStatus === 'cancelled') {
      // User cancelled the token purchase
      debugLog('User cancelled token purchase');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []); // Only run once on mount

  return {
    // State
    user,
    userUsage,
    isLoadingAuth,

    // Refs for accessing current state in event handlers
    userRef,
    userUsageRef,

    // Actions
    checkAuthAndLoadUsage, // TODO: Future cleanup - not used externally, could be made internal

    // For debugging
    refreshSubscriptionData: checkAuthAndLoadUsage, // TODO: Future cleanup - duplicate export, not used externally
  };
}