# Web Search Feature

## Overview

The web search feature enables the Realtime agent to search for businesses and services, returning structured information including names, addresses, phone numbers, and URLs. This integrates seamlessly with the phone calling feature to create a complete business discovery and contact workflow.

## Architecture

```
Browser (webSearch tool)
    ↓ POST /api/search
Next.js API Route
    ↓ Provider API call
Tavily/SerpAPI/Bing
    ↓ Normalized results
Browser (formatted display)
```

## Setup

### 1. Get a Tavily API Key

1. Visit [Tavily.com](https://tavily.com/)
2. Sign up for a free account
3. Copy your API key from the dashboard

### 2. Configure Environment

Add to your `.env.local`:

```env
# Search Provider Configuration
SEARCH_PROVIDER=tavily
TAVILY_API_KEY=tvly-your-actual-api-key-here
```

### 3. Test the Feature

Start the app and try these voice commands:
- "Find pizza restaurants near me"
- "Search for auto repair shops in San Francisco"
- "Look up dentists downtown"

## Usage Flow

1. **User Request**: "Find Italian restaurants"
2. **Agent Response**: "One moment while I look that up"
3. **Tool Execution**: `webSearch({ query: "Italian restaurants" })`
4. **API Processing**:
   - Rate limiting check
   - Query validation
   - Tavily API call
   - Result normalization
5. **Results Presentation**: Agent reads out 3-5 options
6. **Follow-up**: "Would you like me to call any of these?"
7. **Phone Integration**: Use `makePhoneCall` with selected business

## API Endpoint

### POST /api/search

**Request:**
```json
{
  "query": "pizza restaurants",
  "location": "downtown",  // optional
  "maxResults": 5          // 1-10, default 5
}
```

**Response:**
```json
{
  "provider": "tavily",
  "results": [
    {
      "title": "Mario's Pizza",
      "url": "https://mariospizza.com",
      "address": "123 Main St, San Francisco, CA 94105",
      "phone": "+14155551234",
      "snippet": "Authentic Italian pizza since 1985...",
      "source": "tavily"
    }
  ],
  "query": "pizza restaurants",
  "location": "downtown"
}
```

## Rate Limiting

- 5 searches per minute per IP address
- Returns 429 status when limit exceeded
- Automatic retry with backoff for provider rate limits

## Error Handling

- **Missing API Key**: 500 with "Search service not configured"
- **Rate Limited**: 429 with retry message
- **Invalid Query**: 400 with validation errors
- **Provider Timeout**: 10 second timeout with single retry
- **Provider Error**: 500 with generic message (details logged server-side)

## Adding New Providers

To add SerpAPI or Bing:

1. Add API key to `.env.local`:
```env
SEARCH_PROVIDER=serpapi
SERPAPI_KEY=your-key-here
```

2. Implement provider logic in `/api/search/route.ts`:
```typescript
case 'serpapi':
  const serpApiResponse = await searchWithSerpApi(query, apiKey, options);
  results = normalizeSerpApiResults(serpApiResponse);
  break;
```

3. Create normalization function for consistent output

## Integration with Phone Calls

The search results include phone numbers in E.164 format when available, making them directly usable with the phone call feature:

```javascript
// After search results are presented
const selectedBusiness = results[userSelection];

// Make the call with business context
await makePhoneCall({
  phoneNumber: selectedBusiness.phone,
  businessName: selectedBusiness.title,
  objective: "Ask about hours and availability",
  questions: ["What are your hours?", "Do you take walk-ins?"]
});
```

## Security Considerations

- API keys stored server-side only
- Query sanitization to prevent injection
- Provider errors masked from client
- Rate limiting prevents abuse
- No client-side secrets or provider calls

## Testing Checklist

- [ ] Tavily API key configured
- [ ] Basic search returns results
- [ ] Location-based search works
- [ ] Rate limiting triggers after 5 searches
- [ ] Error handling for missing API key
- [ ] Phone numbers formatted correctly
- [ ] Integration with makePhoneCall works
- [ ] Voice output is clear and natural

## Future Enhancements

- [ ] Result caching (1-5 minute TTL)
- [ ] Multi-provider aggregation
- [ ] Domain filtering for specific sites
- [ ] Geolocation-based search
- [ ] Business hours extraction
- [ ] Review scores integration