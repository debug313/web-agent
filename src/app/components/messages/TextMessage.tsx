import React from 'react';

type TextMessageProps = {
  text: string;
  isUser: boolean;
};

export function TextMessage({ text, isUser }: TextMessageProps) {
  return (
    <div className="py-3 border-b border-[#404040]/20 last:border-b-0">
      <div className="flex gap-3">
        <div className="flex-shrink-0 w-8 h-8 flex items-center justify-center">
          <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#6366F1] to-[#8B5CF6] flex items-center justify-center text-xs font-medium shadow-lg shadow-purple-900/30">
            {isUser ? 'U' : 'A'}
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[#ececec] leading-relaxed whitespace-pre-wrap">
            {text}
          </div>
        </div>
      </div>
    </div>
  );
}
