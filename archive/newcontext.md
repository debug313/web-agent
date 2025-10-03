🔍 Root Cause Identified

  The duplicate retrieval was NOT wasteful - it was necessary due to timing.

  Event Timeline Analysis

  BEFORE our Set change:
  1. conversation.item.input_audio_transcription.completed fires
     → Retrieves item (transcript may not be ready yet)
     → Returns item WITHOUT transcript or partial transcript

  2. conversation.item.done fires (for SAME item)
     → Retrieves item AGAIN
     → By now, transcript IS ready
     → Returns item WITH transcript ✅
     → USER TRANSCRIPT captured

  AFTER our Set change:
  1. conversation.item.input_audio_transcription.completed fires FIRST
     → Retrieves item, adds ID to Set
     → Returns item WITHOUT transcript
     → No [USER TRANSCRIPT] log

  2. conversation.item.done fires (for SAME item)
     → retrievedItems.has(itemId) returns TRUE
     → Skips retrieval ❌
     → Never gets the version with transcript

  Reference Implementation Evidence

  Looking at OpenAI's official SDK (reference-implementation/openai-agents-js/packages/agents-realtime/src/openaiRealtimeBase.ts):

  Lines 256-267 - What they retrieve on:
  if (
    parsed.type === 'conversation.item.input_audio_transcription.completed' ||
    parsed.type === 'conversation.item.truncated'
  ) {
    // Retrieve on these events
    this.sendEvent({
      type: 'conversation.item.retrieve',
      item_id: parsed.item_id,
    });
    return;
  }

  Lines 287-326 - What they process directly:
  if (
    parsed.type === 'conversation.item.added' ||
    parsed.type === 'conversation.item.done' ||
    parsed.type === 'conversation.item.retrieved'
  ) {
    // Process the item directly from these events
    // The event CONTAINS the full item
    const item = realtimeMessageItemSchema.parse({
      itemId: parsed.item.id,
      content: parsed.item.content,  // Transcript is here
      ...
    });
  }

  Key insight: SDK does NOT retrieve on conversation.item.done because that event already contains the full item with transcript!

  Our Code Issues

  Issue 1: We retrieve on item.done (line 520)
  - SDK doesn't do this
  - item.done already has the data

  Issue 2: We ONLY process item.retrieved events (line 543)
  - We ignore item.done events
  - But item.done contains the transcript!

  Issue 3: The Set blocks the second retrieval
  - First retrieval on transcription.completed is too early
  - Second retrieval on item.done is blocked by Set
  - Result: Never get the transcript

  Solution Options

  Option 1: Remove item.done from retrieve trigger (Simple - Match SDK)
  // Line 520-522: Remove item.done
  if (response.type === 'conversation.item.input_audio_transcription.completed' ||
      response.type === 'conversation.item.truncated') {
  - Matches official SDK pattern
  - Only retrieve when needed
  - Process item.done directly instead

  Option 2: Also process item.done events for transcripts (Comprehensive)
  // Add new block to handle item.done directly
  if (response.type === 'conversation.item.done' ||
      response.type === 'conversation.item.retrieved') {
    if (response.item?.role === 'user') {
      const inputAudio = response.item?.content?.find(c => c.type === 'input_audio');
      if (inputAudio?.transcript) {
        // Store transcript
      }
    }
  }
  - Processes transcripts from both sources
  - Redundant but safe
  - Keeps Set deduplication

  Option 3: Keep Set, but allow retry on item.done if no transcript
  if (isUser && itemId) {
    if (!retrievedItems.has(itemId)) {
      // First time - always retrieve
      retrievedItems.add(itemId);
      retrieve();
    } else if (response.type === 'conversation.item.done' && !hasTranscriptStored(itemId)) {
      // Second time - only if we missed the transcript
      retrieve();
    }
  }
  - Complex logic
  - Requires transcript tracking
  - Overengineering

  Option 4: Revert the Set (Not recommended)
  - Allows duplicates to work
  - Wastes API calls
  - Doesn't fix the underlying misunderstanding

  Recommendation

  Option 1 is best - Remove item.done from the retrieve trigger AND add processing for item.done events:

  1. Only retrieve on transcription.completed + truncated (match SDK)
  2. Process user transcripts from BOTH item.retrieved AND item.done
  3. Keep the Set deduplication for the events we DO retrieve on

  This matches the official SDK pattern and handles transcripts correctly.