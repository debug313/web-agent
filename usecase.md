Restaurant Research Flow:
  User: "Find restaurants near me"
  Assistant: [webSearch] → Returns 10 restaurants
  User: "Call these 3 and ask about gluten-free"
  Assistant: [makePhoneCall x3] → Each spawns separate session
            [aggregateResults] → Synthesizes findings
  Assistant: "Here's what I found: Restaurant A has..."

  Business Inquiry Flow:
  User: "Check if Best Buy has PS5 in stock"
  Assistant: [webSearch] → Finds store locations/numbers
            [makePhoneCall] → Dynamic script: "Check PS5 stock"
            [reportBack] → "They have 3 in stock at $499"

  Personal/Entertainment Flow:
  User: "Prank call John, be a pirate"
  Assistant: [makePhoneCall] → Injects persona instructions
            Voice changes, personality shifts for that call