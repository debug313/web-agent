import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { searchRateLimiter } from '@/lib/rateLimit';
import type { BusinessSearchResult, SearchResponse } from '@/lib/search/types';

// Ensure Node.js runtime for Vercel deployment
export const runtime = 'nodejs';

// Request validation schema
const searchSchema = z.object({
  query: z.string().min(3, 'Query must be at least 3 characters').max(200).trim(),
  location: z.string().max(100).trim().optional(),
  maxResults: z.number().int().min(1).max(10).default(5).optional()
});

// Tavily API interfaces
interface TavilyResult {
  title?: string;
  url: string;
  content?: string;
  snippet?: string;
}

interface TavilyResponse {
  results?: TavilyResult[];
}

/**
 * Normalize Tavily results to our BusinessSearchResult format
 */
function normalizeTavilyResults(tavilyResults: TavilyResult[]): BusinessSearchResult[] {
  return tavilyResults.map(result => {
    // Extract phone number from content if present
    const phoneMatch = result.content?.match(/\+?1?\s*\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/);
    const phone = phoneMatch ? phoneMatch[0].replace(/\D/g, '').replace(/^1/, '') : undefined;

    // Try to extract address from snippet or content
    // This is a simple heuristic - Tavily doesn't always provide structured address
    const addressMatch = result.content?.match(/\d+[\w\s]+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Place|Pl|Square|Plaza|Park)[,.\s]+[\w\s]+,?\s*[A-Z]{2}?\s*\d{5}?/i);
    const address = addressMatch ? addressMatch[0].trim() : undefined;

    // Use content first (more complete), fallback to snippet
    // Limit to 800 chars to balance detail vs. token usage
    let snippetText = result.content || result.snippet || '';

    // Try to parse if it looks like JSON data (common for API results)
    if (snippetText.trim().startsWith('{') || snippetText.trim().startsWith('[')) {
      try {
        // Handle Python-style dicts (single quotes) by converting to JSON
        const jsonString = snippetText.replace(/'/g, '"');
        const parsed = JSON.parse(jsonString);
        // Pretty print with 2 space indent, limited depth
        snippetText = JSON.stringify(parsed, null, 2);
      } catch {
        // If parse fails, use original text
      }
    }

    // Truncate if needed
    if (snippetText.length > 800) {
      snippetText = snippetText.substring(0, 797) + '...';
    }

    // Clean up snippet: normalize whitespace but preserve newlines for JSON
    const cleanSnippet = snippetText.trim();

    return {
      title: result.title || 'Search Result',
      url: result.url,
      address: address,
      phone: phone ? `+1${phone}` : undefined,  // Format as E.164 if found
      snippet: cleanSnippet,
      source: 'tavily'
    };
  });
}

/**
 * Call Tavily API with retry logic
 */
async function searchWithTavily(
  query: string,
  apiKey: string,
  options: {
    location?: string;
    maxResults: number;
  }
): Promise<TavilyResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000); // 10 second timeout

  try {
    // Build search query with location if provided
    const searchQuery = options.location
      ? `${query} near ${options.location}`
      : query;

    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_key: apiKey,
        query: searchQuery,
        search_depth: 'basic',
        max_results: options.maxResults,
        include_domains: [],  // Could add business directories later
        exclude_domains: []   // Could exclude known non-business sites
      }),
      signal: controller.signal
    });

    clearTimeout(timeout);

    if (!response.ok) {
      // Check for rate limiting
      if (response.status === 429) {
        // Wait and retry once
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Single retry
        const retryResponse = await fetch('https://api.tavily.com/search', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            api_key: apiKey,
            query: searchQuery,
            search_depth: 'basic',
            max_results: options.maxResults
          })
        });

        if (!retryResponse.ok) {
          throw new Error(`Tavily API error: ${retryResponse.status}`);
        }

        return await retryResponse.json();
      }

      throw new Error(`Tavily API error: ${response.status}`);
    }

    return await response.json();

  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Search request timed out');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * POST /api/search
 * Search for businesses and return structured results
 */
export async function POST(req: NextRequest) {
  try {
    // 1. Rate limiting
    const ip = req.headers.get('x-forwarded-for') ||
                req.headers.get('x-real-ip') ||
                'unknown';

    if (!searchRateLimiter.check(ip, 5)) {  // 5 requests per minute
      return NextResponse.json(
        { error: 'Rate limited. Please wait before searching again.' },
        { status: 429 }
      );
    }

    // 2. Parse and validate request
    const body = await req.json();
    const parsed = searchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.errors },
        { status: 400 }
      );
    }

    const { query, location, maxResults = 5 } = parsed.data;

    // 3. Sanitize query (remove potential injection attempts)
    const sanitizedQuery = query.replace(/[<>]/g, '');

    // 4. Select provider based on environment
    const provider = process.env.SEARCH_PROVIDER || 'tavily';

    // 5. Check for API key
    let apiKey: string | undefined;

    switch (provider) {
      case 'tavily':
        apiKey = process.env.TAVILY_API_KEY;
        break;
      case 'serpapi':
        apiKey = process.env.SERPAPI_KEY;
        break;
      case 'bing':
        apiKey = process.env.BING_API_KEY;
        break;
      default:
        apiKey = process.env.TAVILY_API_KEY;
    }

    if (!apiKey) {
      console.error(`Missing API key for search provider: ${provider}`);
      return NextResponse.json(
        { error: 'Search service not configured' },
        { status: 500 }
      );
    }

    // 6. Perform search based on provider
    let results: BusinessSearchResult[] = [];

    try {
      switch (provider) {
        case 'tavily':
          const tavilyResponse = await searchWithTavily(
            sanitizedQuery,
            apiKey,
            { location, maxResults }
          );

          if (tavilyResponse.results && Array.isArray(tavilyResponse.results)) {
            results = normalizeTavilyResults(tavilyResponse.results);
          }
          break;

        case 'serpapi':
          // TODO: Implement SerpAPI integration
          return NextResponse.json(
            { error: 'SerpAPI provider not yet implemented' },
            { status: 501 }
          );

        case 'bing':
          // TODO: Implement Bing Search API integration
          return NextResponse.json(
            { error: 'Bing provider not yet implemented' },
            { status: 501 }
          );

        default:
          return NextResponse.json(
            { error: `Unknown search provider: ${provider}` },
            { status: 500 }
          );
      }
    } catch (searchError: unknown) {
      const errorMessage = searchError instanceof Error ? searchError.message : 'Unknown error';
      console.error('Search provider error:', errorMessage);
      // Don't expose internal errors to client
      return NextResponse.json(
        { error: 'Search failed. Please try again.' },
        { status: 500 }
      );
    }

    // 7. Return normalized results
    const response: SearchResponse = {
      provider,
      results,
      query: sanitizedQuery,
      location
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error('Error in /api/search:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}