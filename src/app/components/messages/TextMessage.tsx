import clsx from 'clsx';
import React from 'react';
import { TransportEvent } from '@openai/agents/realtime';
import { OrbIndicator } from '../OrbIndicator';

type CustomLinkProps = {
  href?: string;
  children?: React.ReactNode;
};

const CustomLink = ({ href, children, ...props }: CustomLinkProps) => (
  <a
    href={href}
    {...props}
    className="bg-gray-200 rounded-full py-1 px-2 text-sm font-medium hover:text-white hover:bg-black"
  >
    {children}
  </a>
);

type TextMessageProps = {
  text: string;
  isUser: boolean;
  showOrb?: boolean;
  events?: TransportEvent[];
};

export function TextMessage({ text, isUser, showOrb = false, events = [] }: TextMessageProps) {
  return (
    <div className="py-3 border-b border-[#404040]/30 last:border-b-0">
      <div className="flex gap-3">
        <div className="flex-shrink-0 w-8 h-8 flex items-center justify-center">
          {showOrb && !isUser ? (
            <OrbIndicator events={events} inline />
          ) : (
            <div className="w-6 h-6 rounded-full bg-[#2f2f2f] flex items-center justify-center text-xs font-medium">
              {isUser ? 'U' : 'A'}
            </div>
          )}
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
