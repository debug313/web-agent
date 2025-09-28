import { RealtimeItem, tool } from '@openai/agents/realtime';
import { z } from 'zod';

// The supervisor is focused on planning and analysis
// Demo data has been removed - add your own data sources as needed

// Supervisor agent instructions - focused on planning and complex analysis
const supervisorAgentInstructions = `You are an expert planning and analysis agent. Your role is to help with complex queries that require careful thought, multi-step planning, or data synthesis.

# Your specialties:
- Breaking down complex requests into actionable steps
- Analyzing search results and recommending next actions
- Providing strategic guidance for multi-step processes
- Synthesizing information from multiple sources

# Instructions
- Be concise - your response will be read aloud
- Focus on actionable recommendations
- When analyzing search results, highlight the most relevant options
- Suggest specific next steps the user can take
- Keep responses under 3-4 sentences for voice interaction
- If you need more information, ask for it clearly`;

// Tool definitions for the supervisor - currently none, just analysis and planning
// Add domain-specific tools here as needed for your use case
const supervisorAgentTools: unknown[] = [
  /* Example tools aligned with personal assistant use cases:

  // 1. Multi-provider search with intelligent aggregation
  {
    type: "function" as const,
    name: "complexWebSearch",
    description: "Search multiple providers and intelligently merge results with ranking",
    parameters: {
      type: "object" as const,
      properties: {
        query: {
          type: "string" as const,
          description: "What to search for"
        },
        providers: {
          type: "array" as const,
          items: { type: "string" as const },
          description: "Search providers to use (tavily, yelp, google, tripadvisor)"
        },
        filters: {
          type: "object" as const,
          properties: {
            priceRange: { type: "string" as const, description: "$, $$, $$$, $$$$" },
            rating: { type: "string" as const, description: "Minimum rating (e.g., >4.0)" },
            distance: { type: "string" as const, description: "Max distance (e.g., <5miles)" },
            features: {
              type: "array" as const,
              items: { type: "string" as const },
              description: "Required features (parking, wifi, outdoor-seating)"
            }
          }
        },
        rankBy: {
          type: "array" as const,
          items: { type: "string" as const },
          description: "Ranking criteria in priority order"
        }
      },
      required: ["query"],
      additionalProperties: false
    }
  },

  // 2. Multi-step task orchestration
  {
    type: "function" as const,
    name: "planMultiStepTask",
    description: "Create and execute a plan for complex multi-step tasks",
    parameters: {
      type: "object" as const,
      properties: {
        goal: {
          type: "string" as const,
          description: "What the user wants to accomplish"
        },
        constraints: {
          type: "object" as const,
          properties: {
            budget: { type: "number" as const },
            timeframe: { type: "string" as const },
            location: { type: "string" as const },
            participants: { type: "number" as const }
          }
        },
        preferences: {
          type: "array" as const,
          items: { type: "string" as const },
          description: "User preferences to consider"
        }
      },
      required: ["goal"],
      additionalProperties: false
    }
  },

  // 3. Option comparison and recommendation
  {
    type: "function" as const,
    name: "compareOptions",
    description: "Compare multiple options and provide recommendations",
    parameters: {
      type: "object" as const,
      properties: {
        options: {
          type: "array" as const,
          items: { type: "object" as const },
          description: "List of options to compare"
        },
        criteria: {
          type: "array" as const,
          items: { type: "string" as const },
          description: "Comparison criteria (price, quality, convenience, reviews)"
        },
        weights: {
          type: "object" as const,
          description: "Weight for each criterion (0-1)"
        },
        outputFormat: {
          type: "string" as const,
          enum: ["summary", "detailed", "recommendation"],
          description: "How to present the comparison"
        }
      },
      required: ["options", "criteria"],
      additionalProperties: false
    }
  },

  // 4. Call results synthesis
  {
    type: "function" as const,
    name: "aggregateCallResults",
    description: "Analyze and synthesize information from multiple phone calls",
    parameters: {
      type: "object" as const,
      properties: {
        callIds: {
          type: "array" as const,
          items: { type: "string" as const },
          description: "IDs of calls to analyze"
        },
        extractFields: {
          type: "array" as const,
          items: { type: "string" as const },
          description: "Information to extract (availability, pricing, policies)"
        },
        summarize: {
          type: "boolean" as const,
          description: "Whether to create a summary"
        }
      },
      required: ["callIds", "extractFields"],
      additionalProperties: false
    }
  }
  */
];

/**
 * Fetches a response from the OpenAI Responses API via our proxy endpoint
 */
async function fetchResponsesMessage(body: unknown) {
  const response = await fetch('/api/responses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    // Force sequential tool calls for predictable behavior
    body: JSON.stringify({ ...(body as Record<string, unknown>), parallel_tool_calls: false }),
  });

  if (!response.ok) {
    console.warn('Server returned an error:', response.status, response.statusText);
    const errorText = await response.text();
    console.warn('Error details:', errorText);
    return { error: 'Something went wrong with the supervisor.' };
  }

  const completion = await response.json();
  return completion;
}

/**
 * Handles tool execution - implement your actual tool logic here
 */
function getToolResponse(fName: string, args: unknown) {
  // Currently no tools are implemented
  // Add your tool implementations here as needed

  /* Example implementations aligned with supervisor's planning role:

  switch (fName) {
    case "complexWebSearch":
      // Multi-provider search with aggregation and ranking
      // Use case: "Find the best-rated Italian restaurants with parking"
      // Would search Tavily, Yelp API, Google Places and merge results
      // return await aggregateSearchResults({
      //   query: args.query,
      //   providers: ['tavily', 'yelp', 'google'],
      //   filters: { hasParking: true, rating: '>4.0' },
      //   rankBy: ['rating', 'distance', 'priceRange']
      // });
      break;

    case "retrieveUserData":
      // RAG retrieval from user's personal database
      // Use case: "What restaurants did I like last time I was in SF?"
      // Would search user's history, preferences, and past interactions
      // return await queryUserDatabase({
      //   userId: args.userId,
      //   query: args.query,
      //   vectorSearch: true,
      //   dataTypes: ['preferences', 'history', 'savedPlaces'],
      //   timeRange: args.timeRange || 'all'
      // });
      break;

    case "planMultiStepTask":
      // Orchestrate complex multi-step workflows
      // Use case: "Book dinner and movie for Saturday night"
      // Would create execution plan with dependencies
      // return await createExecutionPlan({
      //   goal: args.goal,
      //   constraints: args.constraints,
      //   steps: [
      //     { action: 'searchMovies', params: { date: 'Saturday', genre: 'comedy' } },
      //     { action: 'searchRestaurants', params: { near: 'theater', cuisine: 'any' } },
      //     { action: 'checkAvailability', depends: ['searchMovies', 'searchRestaurants'] },
      //     { action: 'makeReservations', depends: ['checkAvailability'] }
      //   ]
      // });
      break;

    case "compareOptions":
      // Analyze and compare multiple options with criteria
      // Use case: "Compare these 3 restaurants for our group dinner"
      // Would create comparison matrix with pros/cons
      // return await compareBusinesses({
      //   businesses: args.businesses,
      //   criteria: ['price', 'distance', 'groupSize', 'dietary'],
      //   userPreferences: args.preferences,
      //   outputFormat: 'recommendation'
      // });
      break;

    case "aggregateCallResults":
      // Synthesize results from multiple phone calls
      // Use case: "Call 3 restaurants and find which has best availability"
      // Would analyze transcripts and extract key information
      // return await synthesizeCallData({
      //   callIds: args.callIds,
      //   extractFields: ['availability', 'pricing', 'specialOffers'],
      //   compareBy: args.criteria,
      //   returnTop: args.limit || 1
      // });
      break;

    default:
      return { error: `Tool ${fName} not implemented` };
  }
  */

  return { error: `Tool ${fName} not implemented` };
}

/**
 * Iteratively handles function calls returned by the Responses API until the
 * supervisor produces a final textual answer. Returns that answer as a string.
 */
async function handleToolCalls(
  body: unknown,
  response: unknown,
  addBreadcrumb?: (title: string, data?: unknown) => void,
) {
  let currentResponse = response;

  while (true) {
    const responseObj = currentResponse as { error?: unknown; output?: unknown[] };
    if (responseObj?.error) {
      return { error: 'Supervisor encountered an error.' } as unknown;
    }

    const outputItems: unknown[] = responseObj.output ?? [];

    // Gather all function calls in the output
    const functionCalls = outputItems.filter((item) => {
      const outputItem = item as { type?: string };
      return outputItem.type === 'function_call';
    });

    if (functionCalls.length === 0) {
      // No more function calls - build and return the assistant's final message
      const assistantMessages = outputItems.filter((item) => {
        const outputItem = item as { type?: string };
        return outputItem.type === 'message';
      });

      const finalText = assistantMessages
        .map((msg) => {
          const message = msg as { content?: unknown[] };
          const contentArr = message.content ?? [];
          return contentArr
            .filter((c) => {
              const contentItem = c as { type?: string };
              return contentItem.type === 'output_text';
            })
            .map((c) => {
              const contentItem = c as { text?: string };
              return contentItem.text;
            })
            .join('');
        })
        .join('\n');

      return finalText;
    }

    // For each function call, execute it and append results
    for (const toolCall of functionCalls) {
      const call = toolCall as { name?: string; arguments?: string; call_id?: string };
      const fName = call.name || '';
      const args = JSON.parse(call.arguments || '{}');
      const toolRes = getToolResponse(fName, args);

      // Log breadcrumbs if available
      if (addBreadcrumb) {
        addBreadcrumb(`[supervisor] calling: ${fName}`, args);
      }
      if (addBreadcrumb) {
        addBreadcrumb(`[supervisor] result: ${fName}`, toolRes);
      }

      // Add function call and result to the request body
      const requestBody = body as { input?: unknown[] };
      if (!requestBody.input) requestBody.input = [];
      requestBody.input.push(
        {
          type: 'function_call',
          call_id: call.call_id,
          name: call.name,
          arguments: call.arguments,
        },
        {
          type: 'function_call_output',
          call_id: call.call_id,
          output: JSON.stringify(toolRes),
        },
      );
    }

    // Make the follow-up request including the tool outputs
    currentResponse = await fetchResponsesMessage(body);
  }
}

// Define the Zod schema for the tool parameters
const supervisorToolSchema = z.object({
  relevantContextFromLastUserMessage: z.string().describe(
    'Key information from the user described in their most recent message. Critical for providing context to the supervisor.'
  ),
});

// Type inference from Zod schema
type SupervisorParams = z.infer<typeof supervisorToolSchema>;

/**
 * Main supervisor tool that can be imported and used by the realtime agent
 */
export const getNextResponseFromSupervisor = tool({
  name: 'getNextResponseFromSupervisor',
  description:
    'Consults an expert supervisor for complex queries or important decisions. Returns guidance on how to respond.',
  parameters: supervisorToolSchema,
  execute: async (input: SupervisorParams, details?: unknown) => {
    const { relevantContextFromLastUserMessage } = input;

    // Get the addTranscriptBreadcrumb function if available
    const context = details as {
      context?: {
        addTranscriptBreadcrumb?: (title: string, data?: unknown) => void;
        history?: RealtimeItem[]
      }
    } | undefined;
    const addBreadcrumb = context?.context?.addTranscriptBreadcrumb;

    // Get conversation history from realtime context
    const history: RealtimeItem[] = context?.context?.history ?? [];
    const messageHistory = history.filter((item) => item.type === 'message');

    // Build the request body for the Responses API
    const body = {
      // Model is now handled by the server route
      input: [
        {
          type: 'message',
          role: 'system',
          content: supervisorAgentInstructions,
        },
        {
          type: 'message',
          role: 'user',
          content: `==== Conversation History ====
${JSON.stringify(messageHistory, null, 2)}

==== Relevant Context From Last User Message ====
${relevantContextFromLastUserMessage}

Please provide the next response for this conversation.`,
        },
      ],
      tools: supervisorAgentTools,
    };

    // Make initial request to supervisor
    const response = await fetchResponsesMessage(body);
    if (response.error) {
      return { error: 'Supervisor is unavailable.' };
    }

    // Handle any function calls iteratively
    const finalText = await handleToolCalls(body, response, addBreadcrumb);
    const result = finalText as { error?: unknown } | string;
    if (typeof result === 'object' && result?.error) {
      return { error: 'Supervisor encountered an issue.' };
    }

    // Return the supervisor's response for the agent to read
    return { nextResponse: finalText as string };
  },
});