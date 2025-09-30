import { tool, backgroundResult } from '@openai/agents/realtime';
import { z } from 'zod';
import type { SearchResponse } from '@/lib/search/types';

/**
 * Web Search tool for the Realtime agent
 * Enables searching for businesses with structured results
 */

// Schema for webSearch tool parameters
const webSearchSchema = z.object({
  query: z.string().describe('What to search for (e.g., "pizza restaurants", "auto repair shops")'),
  location: z.string().nullable().describe('Location context (e.g., "San Francisco", "downtown")'),
  maxResults: z.number().min(1).max(10).nullable().describe('Maximum number of results to return (1-10, default 5)')
});

// Type inference from Zod schema
type WebSearchParams = z.infer<typeof webSearchSchema>;

/**
 * Tool to search for businesses and return structured information
 * Returns name, address, phone, and URL when available
 */
export const webSearch = tool({
  name: 'webSearch',
  description: 'Search for businesses and return name, address, phone, and URL. Use this when the user asks to find businesses or services.',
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

      // Format results for voice output
      let message = '';

      if (searchResult.results.length === 0) {
        message = `I couldn't find any results for "${params.query}"`;
        if (params.location) {
          message += ` near ${params.location}`;
        }
        message += '. Try a different search term or location.';
      } else {
        message = `I found ${searchResult.results.length} result${searchResult.results.length > 1 ? 's' : ''}`;
        if (params.location) {
          message += ` near ${params.location}`;
        }
        message += ':\n\n';

        searchResult.results.forEach((result, index) => {
          message += `${index + 1}. ${result.title}\n`;
          if (result.address) {
            message += `   Address: ${result.address}\n`;
          }
          if (result.phone) {
            message += `   Phone: ${result.phone}\n`;
          }
          if (result.snippet) {
            // Truncate snippet for voice output
            const shortSnippet = result.snippet.length > 100
              ? result.snippet.substring(0, 97) + '...'
              : result.snippet;
            message += `   ${shortSnippet}\n`;
          }
          message += '\n';
        });

        message += 'Which one would you like to know more about or call?';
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