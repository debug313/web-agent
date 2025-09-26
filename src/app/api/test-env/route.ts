import { NextResponse } from 'next/server';

export async function GET() {
  const hasOpenAI = !!process.env.OPENAI_API_KEY;
  const hasBridge = !!process.env.TWILIO_BRIDGE_URL;
  const hasSecret = !!process.env.BRIDGE_SECRET;
  const hasTavily = !!process.env.TAVILY_API_KEY;
  const hasSupabaseUrl = !!process.env.NEXT_PUBLIC_SUPABASE_URL;
  const hasSupabaseAnon = !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const hasSupabaseService = !!process.env.SUPABASE_SERVICE_ROLE_KEY;

  return NextResponse.json({
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'unknown',
    hasOpenAI,
    hasBridge,
    hasSecret,
    hasTavily,
    hasSupabaseUrl,
    hasSupabaseAnon,
    hasSupabaseService,
    // Show first 10 chars of API key to verify it's loaded (safely)
    openAIPrefix: process.env.OPENAI_API_KEY ? process.env.OPENAI_API_KEY.substring(0, 10) + '...' : 'NOT SET',
  });
}