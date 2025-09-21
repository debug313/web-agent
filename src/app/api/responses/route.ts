import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

// Ensure Node.js runtime for Vercel deployment
export const runtime = 'nodejs';

// Proxy endpoint for the OpenAI Responses API
export async function POST(req: NextRequest) {
  const body = await req.json();

  // Add default model if not provided
  if (!body.model) {
    body.model = process.env.SUPERVISOR_MODEL || 'gpt-4.1';
  }

  // Simple allowlist check
  const ALLOWED_MODELS = ['gpt-4.1', 'gpt-4o', 'gpt-4o-mini'];
  if (!ALLOWED_MODELS.includes(body.model)) {
    return NextResponse.json({ error: `Invalid model: ${body.model}` }, { status: 400 });
  }

  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  if (body.text?.format?.type === 'json_schema') {
    return await structuredResponse(openai, body);
  } else {
    return await textResponse(openai, body);
  }
}

async function structuredResponse(openai: OpenAI, body: any) {
  try {
    const response = await openai.responses.parse({
      ...(body as any),
      stream: false,
    });

    return NextResponse.json(response);
  } catch (err: any) {
    console.error('responses proxy error', err);
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}

async function textResponse(openai: OpenAI, body: any) {
  try {
    const response = await openai.responses.create({
      ...(body as any),
      stream: false,
    });

    return NextResponse.json(response);
  } catch (err: any) {
    console.error('responses proxy error', err);
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}