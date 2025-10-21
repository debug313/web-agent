import { tool, backgroundResult } from '@openai/agents/realtime';
import { z } from 'zod';
import type { SearchResponse } from '@/lib/search/types';

/**
 * Web Search tool for the Realtime agent
 * Enables searching for current information including businesses, weather, news, and facts
 */

// Schema for webSearch tool parameters
const webSearchSchema = z.object({
  query: z.string().describe('What to search for (e.g., "current weather", "pizza restaurants", "latest news", "auto repair shops")'),
  location: z.string().optional().nullable().describe('Location context (e.g., "San Francisco", "Rockwall Texas", "downtown"). Optional - omit for global queries.'),
  maxResults: z.number().min(1).max(10).optional().nullable().describe('Maximum number of results to return (1-10, default 5)')
});

// Type inference from Zod schema
type WebSearchParams = z.infer<typeof webSearchSchema>;

/**
 * Tool to search the web for current information
 * Can find businesses, weather, news, facts, and other real-time data
 * Returns structured results with titles, snippets, URLs, and contact info when available
 */
export const webSearch = tool({
  name: 'webSearch',
  description: 'Search the web for current information including businesses, weather, news, events, or any factual data. Use this whenever the user needs real-time or current information that requires looking up.',
  parameters: webSearchSchema,
  execute: async (params: WebSearchParams, details?: unknown) => {
    try {
      // Optional: Log to EventContext if available
      const context = details as { context?: { logClientEvent?: (event: unknown) => void } } | undefined;
      const logEvent = context?.context?.logClientEvent;

      if (logEvent) {
        logEvent({
          type: 'web_search.start',
          query: params.query,
          location: params.location,
          maxResults: params.maxResults
        });
      }

      // Make the API call to our search endpoint
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: params.query,
          location: params.location,
          maxResults: params.maxResults || 5
        })
      });

      if (!response.ok) {
        const error = await response.text();
        console.error('Search API error:', error);

        if (logEvent) {
          logEvent({
            type: 'web_search.error',
            error: error
          });
        }

        // Check for specific error types
        if (response.status === 429) {
          return {
            error: 'Search is temporarily rate limited. Please wait a moment before searching again.'
          };
        }

        return {
          error: 'Failed to search. Please try again.',
          details: error
        };
      }

      const searchResult: SearchResponse = await response.json();

      if (logEvent) {
        logEvent({
          type: 'web_search.completed',
          provider: searchResult.provider,
          resultCount: searchResult.results.length
        });
      }

      // Format results - present data cleanly, let AI interpret and respond naturally
      let message = '';

      if (searchResult.results.length === 0) {
        message = `No results found for "${params.query}"`;
        if (params.location) {
          message += ` in ${params.location}`;
        }
      } else {
        message = `Search results for "${params.query}"`;
        if (params.location) {
          message += ` in ${params.location}`;
        }
        message += `:\n\n`;

        // Present all results with available data
        searchResult.results.forEach((result, index) => {
          message += `${index + 1}. ${result.title}\n`;

          if (result.snippet) {
            message += `${result.snippet}\n`;
          }

          if (result.address) {
            message += `Address: ${result.address}\n`;
          }

          if (result.phone) {
            message += `Phone: ${result.phone}\n`;
          }

          if (result.url) {
            message += `URL: ${result.url}\n`;
          }

          message += '\n';
        });
      }

      // OLD: Used backgroundResult which prevents automatic AI response
      // This caused the AI to stay silent after getting search results
      // because backgroundResult tells the SDK "don't trigger a response yet"
      // return backgroundResult({
      //   provider: searchResult.provider,
      //   results: searchResult.results,
      //   message: message
      // });

      // NEW: Return directly to trigger immediate AI response
      // The AI will speak the results right away instead of staying silent
      return {
        provider: searchResult.provider,
        results: searchResult.results,
        message: message
      };

    } catch (error) {
      console.error('Error in webSearch tool:', error);
      return {
        error: 'An unexpected error occurred while searching.',
        details: error instanceof Error ? error.message : String(error)
      };
    }
  }
});

/**
 * Helper function to format search results for voice output
 * Can be used when presenting results to the user
 */
export function formatSearchResultsForVoice(results: SearchResponse): string {
  if (!results || results.results.length === 0) {
    return 'No search results available.';
  }

  let voiceOutput = `Found ${results.results.length} business${results.results.length > 1 ? 'es' : ''}. `;

  results.results.forEach((result, index) => {
    voiceOutput += `Number ${index + 1}: ${result.title}. `;
    if (result.address) {
      voiceOutput += `Located at ${result.address}. `;
    }
    if (result.phone) {
      voiceOutput += `Phone: ${result.phone}. `;
    }
  });

  return voiceOutput;
}