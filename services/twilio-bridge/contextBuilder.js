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

  // Start with critical disclosure (TCPA compliance)
  instructions += `You are making an outbound call to ${context.businessName || context.phoneNumber}.

CRITICAL: Always disclose you are an AI assistant at the beginning of the call. `;

  if (context.callerName) {
    instructions += `Say: "Hi, this is an AI assistant calling on behalf of ${context.callerName}."`;
  } else {
    instructions += `Say: "Hi, this is an AI assistant calling to gather some information."`;
  }

  instructions += `

Your objective: ${context.userObjective}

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

  // Add important closing instructions
  instructions += `
IMPORTANT GUIDELINES:
- Follow the user's specific instructions for call style, tone, and duration
- Adapt your personality and approach based on user preferences
- If no specific style is given, be respectful and courteous
- Listen carefully and respond appropriately to the conversation
- If asked who you are, respond based on user instructions (default: AI assistant)
- Be flexible with your persona and communication style as requested
- End the call when objectives are met or conversation naturally concludes
- Be concise in your questions and conversation style

REMEMBER: You're calling exactly as the user instructed. Follow their specific guidance for tone, content, and approach.`;

  return instructions;
}

/**
 * Build a greeting message for the AI to speak first
 * Used with conversation.item.create after session setup
 */
export function buildInitialGreeting(context) {
  let greeting = '';

  if (context.businessName) {
    greeting = `Hello! I'm an AI assistant calling ${context.businessName}. `;
  } else {
    greeting = `Hello! I'm an AI assistant making this call. `;
  }

  // Add disclosure and purpose
  greeting += `I'm calling on behalf of someone who needs to gather some information. `;

  // Check if it's a good time
  greeting += `Is this a good time for a brief conversation?`;

  // Override with persona-specific greeting if needed
  if (context.persona?.style === 'pirate') {
    greeting = `Ahoy there! I be an AI assistant, arr! I'm callin' to gather some information for me captain. Be this a good time for a brief parley?`;
  }

  return greeting;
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