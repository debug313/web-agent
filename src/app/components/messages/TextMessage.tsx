import React from 'react';

type TextMessageProps = {
  text: string;
  isUser: boolean;
};

export function TextMessage({ text, isUser }: TextMessageProps) {
  return (
    <div className="py-3 border-b border-[#404040]/20 last:border-b-0">
      <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
        <div className={`${isUser ? 'max-w-[80%]' : 'max-w-full'}`}>
          <div className={`text-[#ececec] leading-relaxed whitespace-pre-wrap ${
            isUser
              ? 'bg-[#2f2f2f]/50 backdrop-blur-sm border border-[#404040]/40 rounded-xl px-4 py-3'
              : ''
          }`}>
            {text}
          </div>
        </div>
      </div>
    </div>
  );
}
