'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase, type UserUsage } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';
import { USAGE_CONFIG } from '@/lib/config';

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
    // Prevent concurrent calls
    if (isCheckingAuth.current) {
      return;
    }

    isCheckingAuth.current = true;
    setIsLoadingAuth(true);

    try {
      // Check if user is authenticated
      const { data: { user } } = await supabase.auth.getUser();

      if (user) {
        setUser(user);

        // Check if user has a usage record
        const { data: usage, error } = await supabase
          .from('user_usage')
          .select('*')
          .eq('user_id', user.id)
          .single();

        if (error && error.code === 'PGRST116') {
          // No record exists, create one with upsert to handle race conditions
          const { data: newUsage, error: createError } = await supabase
            .from('user_usage')
            .upsert({
              user_id: user.id,
              email: user.email || '',
              total_tokens_granted: USAGE_CONFIG.TOTAL_FREE_TOKENS, // Token limit for authenticated users
              // Transfer current token usage from anonymous session
              text_input_tokens: tokenUsage.textInput,
              text_input_cached_tokens: tokenUsage.textInputCached,
              text_output_tokens: tokenUsage.textOutput,
              audio_input_tokens: tokenUsage.audioInput,
              audio_input_cached_tokens: tokenUsage.audioInputCached,
              audio_output_tokens: tokenUsage.audioOutput,
            }, {
              onConflict: 'user_id'
            })
            .select()
            .single();

          if (!createError && newUsage) {
            const typedUsage = newUsage as UserUsage;
            setUserUsage(typedUsage);
            // Clear token usage from localStorage after successful transfer to database
            localStorage.removeItem('token_usage');

            if (onUserUsageUpdate) {
              onUserUsageUpdate(typedUsage);
            }
          }
        } else if (usage) {
          const typedUsage = usage as UserUsage;
          setUserUsage(typedUsage);

          if (onUserUsageUpdate) {
            onUserUsageUpdate(typedUsage);
          }
        }
      } else {
        // Not authenticated
        setUser(null);
        setUserUsage(null);

        if (onUserUsageUpdate) {
          onUserUsageUpdate(null);
        }
      }
    } finally {
      isCheckingAuth.current = false;
      setIsLoadingAuth(false);
    }
  };

  // Check auth state and load usage on mount
  useEffect(() => {
    checkAuthAndLoadUsage();

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_IN' && session?.user) {
          // User just signed in, update state directly without reload
          // This prevents the flickering issue caused by reload loops
          await checkAuthAndLoadUsage();

          // Clear auth tokens from URL to prevent re-detection
          if (window.location.hash.includes('access_token')) {
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
          setUserUsage(null);

          if (onUserUsageUpdate) {
            onUserUsageUpdate(null);
          }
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

    if (subscriptionStatus === 'success') {
      console.log('Detected return from Stripe checkout - refreshing subscription data');

      // Clean URL immediately to prevent re-triggers
      window.history.replaceState({}, '', window.location.pathname);

      // Initial attempt to load updated data (webhook might be done already)
      checkAuthAndLoadUsage().then(() => {
        // Check if subscription was actually updated
        if (!userUsageRef.current?.stripe_price_id) {
          console.log('Subscription not updated yet, scheduling retry for webhook race condition');

          // Retry after 2 seconds if still on free tier (webhook might be processing)
          setTimeout(async () => {
            console.log('Retrying subscription data fetch');
            await checkAuthAndLoadUsage();

            // Final check after retry
            if (!userUsageRef.current?.stripe_price_id) {
              console.warn('Subscription still not updated after retry - webhook may be delayed');
            } else {
              console.log('Subscription successfully updated after retry');
            }
          }, 2000);
        } else {
          console.log('Subscription already updated on first fetch');
        }
      });
    } else if (subscriptionStatus === 'cancelled') {
      // User cancelled the checkout
      console.log('User cancelled Stripe checkout');
      // Clean URL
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