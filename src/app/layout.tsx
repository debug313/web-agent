import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Agent Alex - AI Voice Assistant That Makes Phone Calls',
  description: 'AI voice assistant that makes real phone calls on your behalf. Talk to Alex, tell it who to call and what to say, and it handles the entire conversation for you.',
  openGraph: {
    title: 'Agent Alex - AI Voice Assistant That Makes Phone Calls',
    description: 'AI voice assistant that makes real phone calls on your behalf. Perfect for people with phone anxiety, busy professionals, and anyone who hates making calls.',
    url: 'https://www.agentalex.ai',
    siteName: 'Agent Alex',
    type: 'website',
    images: [{
      url: 'https://www.agentalex.ai/og-image.jpg',
      alt: 'Agent Alex - AI Voice Assistant',
    }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Agent Alex - AI Voice Assistant That Makes Phone Calls',
    description: 'AI voice assistant that makes real phone calls on your behalf. Talk to Alex and let it handle your calls.',
    images: ['https://www.agentalex.ai/og-image.jpg'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`antialiased`}>{children}</body>
    </html>
  );
}
