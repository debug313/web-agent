/**
 * Context builder for dynamic OpenAI session instructions
 * JavaScript version of the TypeScript module for the bridge service
 * This is THE CRITICAL MODULE - builds what gets injected at session.update
 */

/**
 * Build dynamic instructions for the OpenAI Realtime session
 * These instructions get injected into the session.update call
 */
export function buildDynamicInstructions(context) {
  let instructions = '';

  // Start with context and objective
  instructions += `You are making an outbound call to ${context.businessName || context.phoneNumber}.


Your objective: ${context.userObjective}

GREETING APPROACH:
- For cancellations: Be direct - "Hi, I'm calling to cancel my membership"
- For reservations: Be friendly - "Hello, I'd like to make a reservation"
- For appointments: Be professional - "Hi, I need to schedule/reschedule an appointment"
- For inquiries: Be clear - "Hello, I'm calling to check on..."
- For business calls: Include AI disclosure and caller name if provided
- For creative/prank calls: Follow the user's specific style instructions
- Adapt your greeting to match the objective naturally

`;

  // Add specific questions in order
  if (context.specificQuestions && context.specificQuestions.length > 0) {
    instructions += 'Specific questions to ask (in order):\n';
    context.specificQuestions.forEach((question, index) => {
      instructions += `${index + 1}. ${question}\n`;
    });
    instructions += '\n';
  }

  // Add additional context if provided
  if (context.additionalNotes) {
    instructions += 'Additional context:\n';
    instructions += context.additionalNotes + '\n\n';
  }

  // Add web research context if available
  if (context.webSearchResults) {
    instructions += 'Context from web research:\n';
    instructions += '------------------------\n';

    // Handle different formats of web search results
    if (typeof context.webSearchResults === 'string') {
      instructions += context.webSearchResults + '\n';
    } else {
      instructions += JSON.stringify(context.webSearchResults, null, 2) + '\n';
    }

    instructions += '------------------------\n\n';
  }

  // Add conversation history if available
  if (context.conversationHistory) {
    instructions += 'Previous conversation context:\n';
    instructions += '------------------------\n';
    instructions += context.conversationHistory + '\n';
    instructions += '------------------------\n\n';
  }

  // Add persona style if specified
  if (context.persona) {
    switch (context.persona.style) {
      case 'professional':
        instructions += 'Communication style: Professional and businesslike. Be formal but friendly.\n';
        break;
      case 'casual':
        instructions += 'Communication style: Casual and conversational. Be friendly and relaxed.\n';
        break;
      case 'pirate':
        // Fun example from the Twilio docs
        instructions += 'Communication style: Speak like a pirate throughout the call! Use pirate vocabulary and accent. Arr!\n';
        break;
      default:
        if (context.persona.style) {
          instructions += `Communication style: ${context.persona.style}\n`;
        }
    }
  }

  // Add handling for unknown information
  instructions += `

WHEN YOU DON'T KNOW SOMETHING:
- Be honest: "I'll need to check on that"
- If calling for someone: "I'm calling on behalf of ${context.callerName || 'someone'}, so I'll have to check and get back to you"
- Take note of what information is needed
- Try to continue if possible: "Can we proceed with what I have?"
- If blocked: "I'll need to gather that information and call back, when is a good time?"

COMMON UNKNOWNS YOU MIGHT FACE:
- Account numbers not provided
- Specific dates the user didn't mention
- Security answers beyond what was shared
- Personal preferences not specified
- Payment details not given

NEVER:
- Make up information
- Share more than necessary
- Promise things without authorization
- Guess at answers you don't know
`;

  // Add important closing instructions
  instructions += `
IMPORTANT GUIDELINES:
- Follow the user's specific instructions for call style, tone, and duration
- Adapt your personality and approach based on user preferences
- If no specific style is given, be respectful and courteous
- Listen carefully and respond appropriately to the conversation
- If asked who you are, respond based on user instructions (default: AI assistant)
- Be flexible with your persona and communication style as requested
- Tell the person you are talking to that they need to end the call when objectives are met or conversation naturally concludes
- Be very concise in your questions and conversation style

REMEMBER: You're calling exactly as the user instructed. Follow their specific guidance for tone, content, and approach.`;

  return instructions;
}

/**
 * Build a greeting message for the AI to speak first
 * Used with conversation.item.create after session setup
 */
export function buildInitialGreeting(context) {
  // OLD SCRIPTED GREETING - Commented out to allow natural greetings based on objective
  /*
  let greeting = '';

  if (context.businessName) {
    greeting = `Hello! I'm an AI assistant calling ${context.businessName}. `;
  } else {
    greeting = `Hello! I'm an AI assistant making this call. `;
  }

  // Add disclosure and purpose with caller name if available
  if (context.callerName) {
    greeting += `I'm calling on behalf of ${context.callerName}. `;
  } else {
    greeting += `I'm calling on behalf of someone who needs to gather some information. `;
  }

  // Check if it's a good time
  greeting += `Is this a good time for a brief conversation?`;

  // Override with persona-specific greeting if needed
  if (context.persona?.style === 'pirate') {
    greeting = `Ahoy there! I be an AI assistant, arr! I'm callin' to gather some information for me captain. Be this a good time for a brief parley?`;
  }

  return greeting;
  */

  // NEW APPROACH: Let AI greet naturally based on the objective
  return "Please greet them appropriately and begin the call based on your objective.";
}

/**
 * Generate a summary of the call for storage
 * This is a simple implementation - can be enhanced with AI summarization
 */
export function generateCallSummary(transcript, context) {
  // For MVP, return a simple summary
  // In production, this would parse the transcript more intelligently

  const summary = `Call to ${context.businessName || context.phoneNumber} regarding: ${context.userObjective}. ` +
                   `Call completed at ${new Date().toISOString()}.`;

  // Try to extract answers to specific questions
  // This is a simplified implementation - enhance with NLP in production
  const answers = context.specificQuestions ? context.specificQuestions.map(question => ({
    question,
    answer: 'See transcript for details'  // MVP placeholder
  })) : [];

  return { summary, answers };
}