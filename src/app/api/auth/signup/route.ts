import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { USAGE_CONFIG } from '@/lib/config';

// Create admin Supabase client (has service role permissions to create auth users)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

export const runtime = 'nodejs';

// Rate limiting: Simple in-memory store (production should use Redis)
const signupAttempts = new Map<string, number[]>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const attempts = signupAttempts.get(ip) || [];

  // Remove attempts older than 5 minutes
  const recentAttempts = attempts.filter(time => now - time < 5 * 60 * 1000);
  signupAttempts.set(ip, recentAttempts);

  // Allow max 5 signup attempts per 5 minutes
  if (recentAttempts.length >= 5) {
    return false;
  }

  recentAttempts.push(now);
  signupAttempts.set(ip, recentAttempts);
  return true;
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown';

  // Rate limiting
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: 'Too many signup attempts. Please try again in 5 minutes.' },
      { status: 429 }
    );
  }

  try {
    const { email } = await req.json();

    // Validate email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      return NextResponse.json(
        { error: 'Invalid email address' },
        { status: 400 }
      );
    }

    const normalizedEmail = email.toLowerCase().trim();

    console.log(`[Auth Signup] Processing signup request for: ${normalizedEmail}`);

    // Step 1: Check if auth user already exists
    const { data: existingAuthUsers, error: listError } = await supabaseAdmin.auth.admin.listUsers();

    if (listError) {
      console.error('[Auth Signup] Error listing users:', listError);
      return NextResponse.json(
        { error: 'Failed to check existing users' },
        { status: 500 }
      );
    }

    const existingAuthUser = existingAuthUsers.users.find(
      u => u.email?.toLowerCase() === normalizedEmail
    );

    let userId: string;
    let created = false;

    if (existingAuthUser) {
      // User already has an auth account
      userId = existingAuthUser.id;
      console.log(`[Auth Signup] Found existing auth user: ${userId}`);
    } else {
      // Create new auth user (email-only, will verify via OTP or OAuth later)
      const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        email_confirm: false,  // Will confirm when they sign in with OTP/OAuth
        user_metadata: {
          source: 'token_purchase_signup',
          created_at: new Date().toISOString()
        }
      });

      if (createError || !newUser) {
        console.error('[Auth Signup] Error creating auth user:', createError);
        return NextResponse.json(
          { error: 'Failed to create user account' },
          { status: 500 }
        );
      }

      userId = newUser.user.id;
      created = true;
      console.log(`[Auth Signup] Created new auth user: ${userId}`);
    }

    // Step 2: Check if user_usage record exists
    const { data: existingUsage } = await supabaseAdmin
      .from('user_usage')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (!existingUsage) {
      // Create placeholder user_usage record (0 tokens, will be updated after payment)
      const { error: insertError } = await supabaseAdmin
        .from('user_usage')
        .insert({
          user_id: userId,
          email: normalizedEmail,
          subscription_status: 'free',
          total_tokens_granted: 0,  // Will be updated to 50k after payment
          purchased_tokens: 0,
          text_input_tokens: 0,
          text_input_cached_tokens: 0,
          text_output_tokens: 0,
          audio_input_tokens: 0,
          audio_input_cached_tokens: 0,
          audio_output_tokens: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });

      if (insertError) {
        console.error('[Auth Signup] Error creating user_usage record:', insertError);
        // Don't fail - user can still proceed to payment
        // Payment webhook will create the record
      } else {
        console.log(`[Auth Signup] Created placeholder user_usage record for: ${userId}`);
      }
    } else {
      console.log(`[Auth Signup] User_usage record already exists for: ${userId}`);
    }

    // Return user ID for token purchase
    return NextResponse.json({
      userId,
      email: normalizedEmail,
      created
    });

  } catch (err) {
    console.error('[Auth Signup] Unexpected error:', err);
    return NextResponse.json(
      { error: 'An unexpected error occurred' },
      { status: 500 }
    );
  }
}
