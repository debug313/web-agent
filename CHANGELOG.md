# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Instructions for Maintaining This Changelog

### Guiding Principles
- Changelogs are for humans, not machines
- There should be an entry for every single version
- The same types of changes should be grouped
- Versions and sections should be linkable
- The latest version comes first and is listed at the top of the file
- The release date of each version is displayed

### Types of Changes
- **Added** for new features
- **Changed** for changes in existing functionality
- **Deprecated** for soon-to-be removed features
- **Removed** for now removed features
- **Fixed** for any bug fixes
- **Security** in case of vulnerabilities

### What to Include
- User-facing changes (new features, breaking changes, bug fixes)
- Important internal changes that affect contributors
- Migration guides for breaking changes
- Links to relevant issues/PRs when applicable

### What NOT to Include
- Dependency updates (unless they fix bugs or add features)
- Typo fixes in documentation
- Internal refactoring that doesn't change behavior
- Changes to CI/CD configuration
- Code formatting changes

### VERY IMPORTANT: NEVER UPDATE PREVIOUS CHANGELOG ENTRIES
- **NEVER, EVER MODIFY OR UPDATE EXISTING CHANGELOG ENTRIES**
- **ALWAYS CREATE A NEW SECTION FOR NEW CHANGES** - even if modifying something previously documented
- **CHANGELOG IS A CHRONOLOGICAL HISTORY** - it records what happened when, not current state
- If you added a feature on Day 1, then modified it on Day 2, you document BOTH separately:
  - Day 1: "Added feature X"
  - Day 2: "Changed feature X to do Y"
- If something was added then removed, document both actions in their respective date sections
- **Document the reason** for removals or changes in the new entry

### Formatting Guidelines
- Keep entries **concise and user-focused** (see Keep a Changelog examples)
- Avoid technical debugging details (HTTP codes, stack traces, implementation specifics)
- Focus on **what changed** for users/contributors, not **why it broke**
- Use simple, descriptive language without excessive formatting or nested lists

### IMPORTANT: Never Assume a Change is a Fix
- **DO NOT STATE SOMETHING IS FIXED** until it has been tested and verified
- Simply list changes in a matter-of-fact way (e.g., "Changed X to Y" not "Fixed X")
- Only move changes to "Fixed" section after successful testing confirms the fix

---

## [2025-11-10]

### Added
- Temporary demo mode accessed via URL parameter for application review
- Demo mode bypasses authentication and provides 1M tokens for unlimited testing
- Accessible via ?demo=1 URL parameter without requiring login or payment
- Full app functionality available in demo mode including chat voice and phone calls
- TODO: Remove after application review period ends

### Fixed
- Fixed demo mode to bypass Supabase session checks that prevented connecting
- Demo users can now successfully create and save chat sessions without authentication
- Token usage tracking skips database operations for demo users
- All database bypass operations clearly marked for removal after review

## [2025-10-22]

### Added
- Google OAuth sign-in option in authentication modal as alternative to magic link email authentication
- Continue with Google button with official Google branding in sign-in flow
- Users can now choose between Google OAuth or email magic link for authentication
- Both authentication methods create identical user sessions and maintain same functionality

### Fixed
- Fixed chat resume functionality to properly inject previous messages into new session for AI context
- Chat history now displays immediately when resuming a conversation instead of starting empty
- Previous messages are now injected into session right after connection succeeds rather than in reactive event handler
- Removed faulty history_updated event handler that prevented message injection due to timing issues
- Fixed chat history detail page to be scrollable when viewing long conversations
- Fixed resume chat to work multiple times in same session by resetting message loaded flag when initialMessages changes

## [2025-10-21]

### Changed
- Reorganized page.tsx code structure to declare connect function before auto-connect effect for proper dependency tracking and React best practices
- Wrapped connect function in useCallback to prevent recreation on every render
- Reset initialMessagesLoadedRef on component unmount to ensure resume feature can re-inject messages
- Added connect to auto-connect effect dependencies for proper dependency tracking
- Added comprehensive debug logging to resume flow for troubleshooting
- Added defensive disconnect in auto-connect flow to ensure old session fully closes before new connection
- Auto-connect now waits 200ms after disconnect to allow WebRTC cleanup to complete
- Added TODO comments in Stripe webhook handler to document needed error handling improvements
- Made location parameter optional in webSearch tool schema to allow omitting for global queries
- Made maxResults parameter optional in webSearch tool schema
- Updated webSearch agent instructions to clarify when to include vs omit location parameter
- Added guidance for AI to ask user for location when query needs it but user didn't provide
- Added extensive debug logging to forceFullDisconnect function with track state verification
- Added timing and state tracking to auto-connect defensive disconnect flow
- Added WebRTC connection state logging after successful connections
- Created comprehensive debugging report document (MULTIPLE_VOICES_DEBUGGING_REPORT.md)
- Added connection lock mechanism using isConnectingRef to prevent concurrent connection attempts
- Memoized connect function in useRealtimeSession with useCallback to ensure stable reference across renders
- Memoized all callback functions in useTokenTracking (saveTokenUsage, updateTokenUsage, checkTokenLimit) to prevent recreation
- Memoized all event logging functions in EventContext (logClientEvent, logServerEvent, logHistoryItem) to prevent recreation
- Added unique effect IDs to auto-connect debug logging to track concurrent executions
- Added function reference change tracking for originalConnect and connect wrapper functions
- Enhanced connection lock with blocking logic and warning messages for duplicate connection attempts
- Connect function now logs isConnectingRef state and acquisition/release of connection lock
- Changed session lifecycle to preserve session object across disconnect/reconnect cycles instead of nullifying on each disconnect
- Session object now only nullified on component unmount to allow reconnection after disconnect
- RealtimeSession.close() now keeps session object intact for potential reconnection per SDK pattern

### Fixed
- Fixed stale callback closures in useRealtimeSession by consolidating all mutable callbacks into single ref
- Fixed stale handler closures in useHandleSessionHistory by synchronizing ref with fresh handlers on every render
- Session event handlers now always use latest callback implementations from parent components
- Fixed unstable function references in page.tsx by memoizing createChatSession and saveChatSession helpers
- Connect function no longer recreates on every render due to helper function identity changes
- Eliminated performance overhead from unnecessary function recreation and dependency comparisons

### Security
- Added authentication to token usage update endpoint to prevent unauthorized token manipulation
- Added user ID ownership verification to ensure users can only update their own token counts
- Token save requests now require valid Supabase session token in Authorization header
- Added authentication to chat sessions POST endpoint to prevent unauthorized session creation and updates
- Added session ownership verification before allowing chat session updates
- Chat session create and save operations now require valid Supabase session token in Authorization header

## [Unreleased] - 2025-10-19

### Added
- Chat session history storage in database for persistent conversation records
- Database table chat_sessions with messages stored as JSONB
- Chat history list page showing all past sessions with timestamps
- Chat history detail page for viewing individual conversation messages
- Menu button in header with dropdown for Chat History and New Chat options
- Automatic chat session creation on connect and saving on disconnect
- Tab close/refresh protection using navigator.sendBeacon to prevent data loss
- Link between phone calls and chat sessions via chat_session_id foreign key
- API routes for creating, listing, viewing, and deleting chat sessions
- ChatSessionRegistry class following CallRegistry pattern for database operations
- Debug token system to hide console logs from production users while allowing admin access via URL parameter
- Debug utility module with debugLog function for controlled logging
- Resume Chat button on chat history detail page to continue previous conversations
- Phone call transcripts now visible in chat history alongside messages
- Automatic message injection when resuming sessions to restore conversation context

### Changed
- Moved Connect/Disconnect button from header to bottom input area for better UX
- Bottom input area now always visible with Connect button accessible when disconnected
- Example prompts display as horizontal scrollable row above input area when disconnected
- Main content area remains fixed when disconnected to prevent scrolling before connection
- Chat sessions now persist across page refreshes and disconnects
- Phone call records now linked to originating chat session for context tracking
- Improved type safety in chat history pages by using unknown types with type guards instead of any
- Added coding standard to CLAUDE.md requiring linting warnings to remain visible rather than being suppressed
- Replaced all debug console.log statements with debugLog to prevent exposing debug information to production users
- Chat history detail page now uses History component to display phone calls as collapsible tool cards
- Resume feature auto-connects with previous context injected into new session
- Refactored RealtimeSession lifecycle to follow OpenAI SDK pattern: session created once on mount with all event handlers registered once, then reused across connect/disconnect cycles instead of recreating session on each reconnect

### Fixed
- Wrapped main page component in Suspense boundary to fix Next.js build error with useSearchParams

## [2025-10-18]

### Added
- Authentication to phone call API to enable call recording for whitelisted users
- User email tracking in phone call context for recording feature

### Changed
- Restructured outbound call greeting behavior in Twilio bridge to prevent AI from acknowledging instructions or objectives when call connects
- Updated AI greeting patterns to adapt based on call context (business, person, on-behalf calls, or no contact name available)
- Changed initial call trigger message from "Begin the call now." to "[Phone connects - they answered]" to simulate event rather than instruction
- Moved call objective from prominent position to background context section in session instructions
- Added context-aware AI disclosure logic that differentiates between professional/business calls and casual/creative calls
- Require email authentication before connecting to voice agent (anonymous users no longer supported)
- Token display now shows "Not signed in" for unauthenticated users instead of anonymous token count
- New users start with 0 tokens upon signup instead of transferring from localStorage
- UsageLimitModal messaging changed to prompt signin immediately rather than after trial limit
- Agent instructions updated to speak English by default unless user explicitly requests another language

### Removed
- localStorage-based token tracking for anonymous users (legacy code commented for future cleanup)
- Token transfer from anonymous session to authenticated account on signup
- ANONYMOUS_TOKEN_LIMIT and EMAIL_BONUS_TOKENS environment variables (replaced with single FREE_TIER_TOKENS)

## Previous Changes

No changelog was maintained prior to 2025-10-18. See git commit history for earlier changes.
