'use client';

import { Button } from './ui/Button';

interface UsageLimitModalProps {
  isOpen: boolean;
  onClose: () => void;
  remainingSeconds?: number;
}

export function UsageLimitModal({ isOpen, onClose, remainingSeconds }: UsageLimitModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-[#2f2f2f] border border-[#404040] rounded-lg p-6 max-w-md w-full mx-4">
        <h2 className="text-xl font-semibold text-[#ececec] mb-4">
          Free Trial Limit Reached
        </h2>

        <p className="text-[#a0a0a0] mb-6">
          You've used your 30-second free trial. Sign up with your email to get an additional 60 seconds of voice chat time.
        </p>

        {remainingSeconds !== undefined && remainingSeconds > 0 && (
          <p className="text-sm text-[#a0a0a0] mb-4">
            Time used: {30 - remainingSeconds} seconds
          </p>
        )}

        <div className="space-y-3">
          <div className="p-4 bg-[#1a1a1a] rounded-lg">
            <p className="text-sm text-[#ececec] font-medium">Coming Soon</p>
            <p className="text-sm text-[#a0a0a0] mt-1">
              Email signup and payment options will be available in the next update.
            </p>
          </div>

          <Button
            onClick={onClose}
            variant="outline"
            className="w-full text-[#ececec]"
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}