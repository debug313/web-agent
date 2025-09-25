'use client';

import { useState } from 'react';
import { Button } from './ui/Button';
import { supabase } from '@/lib/supabase';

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
              You've used your 30-second free trial. Enter your email to get an additional 30 seconds of voice chat time.
            </p>

            {remainingSeconds !== undefined && remainingSeconds > 0 && (
              <p className="text-sm text-[#a0a0a0] mb-4">
                Time used: {30 - remainingSeconds} seconds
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

              {/* Info */}
              <div className="p-3 bg-[#1a1a1a] rounded-lg">
                <p className="text-xs text-[#a0a0a0] text-center">
                  We'll send you a sign-in link. Click it to get an additional 30 seconds of free voice chat time.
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
              Check Your Email! 📧
            </h2>

            <p className="text-[#a0a0a0] mb-6">
              We've sent a sign-in link to <strong className="text-[#ececec]">{email}</strong>
            </p>

            <div className="space-y-4">
              <div className="p-4 bg-[#1a1a1a] rounded-lg">
                <ol className="text-sm text-[#a0a0a0] space-y-2">
                  <li>1. Check your inbox (and spam folder)</li>
                  <li>2. Click the sign-in link</li>
                  <li>3. Return here for 30 more seconds of voice chat</li>
                </ol>
              </div>

              <div className="text-center text-xs text-[#606060]">
                The link will expire in 1 hour
              </div>

              <Button
                onClick={() => {
                  setEmailSent(false);
                  setEmail('');
                  setError(null);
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