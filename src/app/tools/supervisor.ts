import { RealtimeItem, tool } from '@openai/agents/realtime';
import { z } from 'zod';

// Sample data for demonstration - replace with your actual data sources
const exampleAccountInfo = {
  accountId: "DEMO-123456",
  name: "Demo User",
  phone: "+1-555-0100",
  email: "demo@example.com",
  plan: "Premium Plus",
  balanceDue: "$75.00",
  lastBillDate: "2024-12-01",
  lastPaymentDate: "2024-12-05",
  lastPaymentAmount: "$75.00",
  status: "Active",
  address: {
    street: "123 Demo St",
    city: "San Francisco",
    state: "CA",
    zip: "94105"
  }
};

const examplePolicyDocs = [
  {
    id: "DOC-001",
    name: "Service Terms",
    topic: "terms of service",
    content: "Our service terms provide comprehensive coverage with 24/7 support. Premium plans include priority assistance and advanced features."
  },
  {
    id: "DOC-002",
    name: "Refund Policy",
    topic: "refunds",
    content: "Refunds are available within 30 days of purchase for unused services. Partial refunds may be provided for service interruptions exceeding 24 hours."
  },
  {
    id: "DOC-003",
    name: "Privacy Policy",
    topic: "privacy",
    content: "We protect your data with industry-standard encryption. Personal information is never shared with third parties without explicit consent."
  }
];

const exampleStoreLocations = [
  {
    name: "Downtown Store",
    address: "100 Market St, San Francisco, CA",
    zip_code: "94105",
    phone: "(415) 555-0100",
    hours: "Mon-Sat 10am-7pm, Sun 11am-5pm"
  },
  {
    name: "Westfield Mall Store",
    address: "865 Market St, San Francisco, CA",
    zip_code: "94103",
    phone: "(415) 555-0200",
    hours: "Mon-Sat 10am-8pm, Sun 11am-6pm"
  }
];

// Supervisor agent instructions
const supervisorAgentInstructions = `You are an expert supervisor agent, tasked with providing guidance for complex queries. You have access to tools for looking up information and should provide accurate, helpful responses.

# Instructions
- You can provide an answer directly, or call a tool first and then answer the question
- If you need to call a tool but don't have the right information, ask for that information in your message
- Your message will be read verbatim by the agent, so speak directly to the user
- Be concise and helpful
- Only provide factual information based on tool responses when available
- For voice conversations, be brief and avoid long lists

# Response Guidelines
- Maintain a professional and friendly tone
- Be concise - this is for voice conversation
- If information is missing to call a tool, ask for it
- When citing sources, use the format: [Source Name](ID)
- Only offer what you can actually provide with available tools`;

// Tool definitions for the supervisor
const supervisorAgentTools = [
  {
    type: "function" as const,
    name: "lookupPolicyDocument",
    description: "Tool to look up internal documents and policies by topic or keyword.",
    parameters: {
      type: "object" as const,
      properties: {
        topic: {
          type: "string" as const,
          description: "The topic or keyword to search for in policies or documents."
        }
      },
      required: ["topic"],
      additionalProperties: false
    }
  },
  {
    type: "function" as const,
    name: "getUserAccountInfo",
    description: "Tool to get user account information.",
    parameters: {
      type: "object" as const,
      properties: {
        phone_number: {
          type: "string" as const,
          description: "Formatted as '(xxx) xxx-xxxx'. Must be provided by the user."
        }
      },
      required: ["phone_number"],
      additionalProperties: false
    }
  },
  {
    type: "function" as const,
    name: "findNearestStore",
    description: "Tool to find the nearest store location to a customer.",
    parameters: {
      type: "object" as const,
      properties: {
        zip_code: {
          type: "string" as const,
          description: "The customer's 5-digit zip code."
        }
      },
      required: ["zip_code"],
      additionalProperties: false
    }
  }
];

/**
 * Fetches a response from the OpenAI Responses API via our proxy endpoint
 */
async function fetchResponsesMessage(body: any) {
  const response = await fetch('/api/responses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    // Force sequential tool calls for predictable behavior
    body: JSON.stringify({ ...body, parallel_tool_calls: false }),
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
 * Simulates tool execution - replace with actual tool implementations
 */
function getToolResponse(fName: string, args: any) {
  switch (fName) {
    case "getUserAccountInfo":
      // In production, this would call your actual user lookup service
      return exampleAccountInfo;

    case "lookupPolicyDocument":
      // In production, this would search your knowledge base
      const topic = args.topic?.toLowerCase() || '';
      const relevantDocs = examplePolicyDocs.filter(doc =>
        doc.topic.toLowerCase().includes(topic) ||
        doc.content.toLowerCase().includes(topic)
      );
      return relevantDocs.length > 0 ? relevantDocs : [{
        id: "NO-RESULT",
        name: "No Results",
        topic: topic,
        content: "No policy documents found for this topic."
      }];

    case "findNearestStore":
      // In production, this would use geolocation services
      const zipCode = args.zip_code || '';
      const store = exampleStoreLocations.find(s => s.zip_code === zipCode) ||
                    exampleStoreLocations[0]; // Default to first store
      return store;

    default:
      return { result: "Tool not implemented" };
  }
}

/**
 * Iteratively handles function calls returned by the Responses API until the
 * supervisor produces a final textual answer. Returns that answer as a string.
 */
async function handleToolCalls(
  body: any,
  response: any,
  addBreadcrumb?: (title: string, data?: any) => void,
) {
  let currentResponse = response;

  while (true) {
    if (currentResponse?.error) {
      return { error: 'Supervisor encountered an error.' } as any;
    }

    const outputItems: any[] = currentResponse.output ?? [];

    // Gather all function calls in the output
    const functionCalls = outputItems.filter((item) => item.type === 'function_call');

    if (functionCalls.length === 0) {
      // No more function calls - build and return the assistant's final message
      const assistantMessages = outputItems.filter((item) => item.type === 'message');

      const finalText = assistantMessages
        .map((msg: any) => {
          const contentArr = msg.content ?? [];
          return contentArr
            .filter((c: any) => c.type === 'output_text')
            .map((c: any) => c.text)
            .join('');
        })
        .join('\n');

      return finalText;
    }

    // For each function call, execute it and append results
    for (const toolCall of functionCalls) {
      const fName = toolCall.name;
      const args = JSON.parse(toolCall.arguments || '{}');
      const toolRes = getToolResponse(fName, args);

      // Log breadcrumbs if available
      if (addBreadcrumb) {
        addBreadcrumb(`[supervisor] calling: ${fName}`, args);
      }
      if (addBreadcrumb) {
        addBreadcrumb(`[supervisor] result: ${fName}`, toolRes);
      }

      // Add function call and result to the request body
      body.input.push(
        {
          type: 'function_call',
          call_id: toolCall.call_id,
          name: toolCall.name,
          arguments: toolCall.arguments,
        },
        {
          type: 'function_call_output',
          call_id: toolCall.call_id,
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

/**
 * Main supervisor tool that can be imported and used by the realtime agent
 */
export const getNextResponseFromSupervisor = tool({
  name: 'getNextResponseFromSupervisor',
  description:
    'Consults an expert supervisor for complex queries or important decisions. Returns guidance on how to respond.',
  parameters: supervisorToolSchema,
  execute: async (input, details) => {
    const { relevantContextFromLastUserMessage } = input;

    // Get the addTranscriptBreadcrumb function if available
    const addBreadcrumb = (details?.context as any)?.addTranscriptBreadcrumb as
      | ((title: string, data?: any) => void)
      | undefined;

    // Get conversation history from realtime context
    const history: RealtimeItem[] = (details?.context as any)?.history ?? [];
    const messageHistory = history.filter((item) => item.type === 'message');

    // Build the request body for the Responses API
    const body: any = {
      model: 'gpt-4o', // Using gpt-4o as gpt-4.1 may not be available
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
    if ((finalText as any)?.error) {
      return { error: 'Supervisor encountered an issue.' };
    }

    // Return the supervisor's response for the agent to read
    return { nextResponse: finalText as string };
  },
});