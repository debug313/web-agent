'use client';

import { useState } from 'react';
import { Button } from './ui/Button';
import { supabase } from '@/lib/supabase';
import { USAGE_CONFIG } from '@/lib/config';

interface UsageLimitModalProps {
  isOpen: boolean;
  onClose: () => void;
  remainingSeconds?: number;
}

export function UsageLimitModal({ isOpen, onClose, remainingSeconds }: UsageLimitModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [isReturningUser, setIsReturningUser] = useState(false);

  if (!isOpen) return null;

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-[#2f2f2f] border border-[#404040] rounded-lg p-6 max-w-md w-full mx-4">
        {!emailSent ? (
          // Email Input State
          <>
            <h2 className="text-xl font-semibold text-[#ececec] mb-4">
              Free Trial Limit Reached
            </h2>

            <p className="text-[#a0a0a0] mb-6">
              You've used your {USAGE_CONFIG.ANONYMOUS_LIMIT}-second free trial. Enter your email to get an additional {USAGE_CONFIG.EMAIL_BONUS} seconds of voice chat time.
            </p>

            {/* Show hint for multi-device usage */}
            <div className="p-3 bg-blue-900/20 border border-blue-900/30 rounded-lg mb-4">
              <p className="text-xs text-blue-400">
                <strong>Tip:</strong> Sign in on each device where you want to use the app
              </p>
            </div>

            {remainingSeconds !== undefined && remainingSeconds <= 0 && (
              <p className="text-sm text-[#a0a0a0] mb-4">
                You've reached the {USAGE_CONFIG.ANONYMOUS_LIMIT}-second limit for anonymous users
              </p>
            )}

            <div className="space-y-3">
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
                  We'll send you a sign-in link. Click it to authenticate this device.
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
                ? <>We've sent a sign-in link to <strong className="text-[#ececec]">{email}</strong>. Click it to sign in on this device.</>
                : <>We've sent a verification link to <strong className="text-[#ececec]">{email}</strong></>}
            </p>

            <div className="space-y-4">
              <div className="p-4 bg-[#1a1a1a] rounded-lg">
                <ol className="text-sm text-[#a0a0a0] space-y-2">
                  <li>1. Check your inbox (and spam folder)</li>
                  <li>2. Click the sign-in link</li>
                  <li>3. {isReturningUser
                    ? 'You\'ll be signed in on the device where you click the link'
                    : `Return here for ${USAGE_CONFIG.EMAIL_BONUS} more seconds of voice chat`}</li>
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