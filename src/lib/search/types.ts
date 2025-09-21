/**
 * Types for Web Search functionality
 */

/**
 * Structured business search result
 * Normalized format across all providers
 */
export interface BusinessSearchResult {
  title: string;           // Business name
  url?: string;            // Website URL if available
  address?: string;        // Physical address
  phone?: string;          // Phone number (prefer E.164 format)
  snippet: string;         // Description or excerpt
  source: string;          // Where the result came from
}

/**
 * Search API response format
 */
export interface SearchResponse {
  provider: string;                    // Which provider was used (tavily, serpapi, etc.)
  results: BusinessSearchResult[];     // Normalized results
  query: string;                       // Original query for debugging
  location?: string;                   // Location context if provided
}

/**
 * Search API request format
 */
export interface SearchRequest {
  query: string;                       // Search query (min 3 chars)
  location?: string;                   // Optional location context
  maxResults?: number;                 // Limit results (1-10, default 5)
}

/**
 * Provider-specific configurations
 */
export interface SearchProvider {
  name: string;
  apiKey: string;
  baseUrl: string;
  timeout?: number;                    // Milliseconds (default 10000)
}

/**
 * Error response format
 */
export interface SearchError {
  error: string;
  details?: string;
  provider?: string;
}