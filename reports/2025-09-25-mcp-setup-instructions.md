# Supabase MCP Setup Instructions
**Date**: January 25, 2025
**Status**: Configuration created, token needed

## Current Setup Status

### Completed
1. Created `.mcp.json` configuration file
2. Verified Node 18.12.1 compatibility (requires 16+)
3. Confirmed npx available in PATH
4. Set to read-only mode for safety
5. Project reference configured: `sscuixijsmjdarkpcxux`

### Required: Get Your Access Token

To complete setup, you need a Supabase personal access token:

1. **Go to Supabase Dashboard**
   - Visit: https://supabase.com/dashboard/account/tokens
   - Or: Dashboard -> Account Settings -> Access Tokens

2. **Create New Token**
   - Click "Generate new token"
   - Name it: "MCP Claude Code"
   - Copy the token immediately (shown only once!)

3. **Update .mcp.json**
   - Open `.mcp.json` in your project
   - Replace `YOUR_ACCESS_TOKEN_HERE` with your actual token
   - Save the file

4. **Restart Claude Code**
   - Close and reopen Claude Code
   - MCP server will automatically start

## How to Use MCP Tools

Once configured, you'll see new Supabase tools available:
- Query database tables
- View table schemas
- Insert/update data (if not read-only)
- Execute SQL queries

Example commands I can run:
- "Show all users in user_usage table"
- "Check if email exists in database"
- "Update user credits after payment"

## Current Configuration

**File**: `.mcp.json`
```json
{
  "mcpServers": {
    "supabase": {
      "command": "cmd",
      "args": [
        "/c",
        "npx",
        "-y",
        "@supabase/mcp-server-supabase",
        "--read-only",  // Safe mode - remove for write access
        "--project-ref=sscuixijsmjdarkpcxux"
      ],
      "env": {
        "SUPABASE_ACCESS_TOKEN": "YOUR_ACCESS_TOKEN_HERE"  // <-- ADD TOKEN HERE
      }
    }
  }
}
```

## Security Notes

1. **Token Security**
   - Never commit `.mcp.json` to Git (already in .gitignore)
   - Token gives full account access
   - Regenerate if ever exposed

2. **Read-Only Mode**
   - Currently configured as read-only for safety
   - Remove `"--read-only",` line to enable writes
   - Always review operations before approving

3. **Approval Required**
   - Claude Code will ask for approval before each database operation
   - Review carefully before clicking "Approve"

## Testing MCP Connection

After adding token and restarting Claude Code:
1. I should see "mcp__supabase" tools available
2. Try: "Show tables in database"
3. If working, you'll see approval prompt
4. Click approve to see your database tables

## Troubleshooting

If MCP doesn't appear after restart:
1. Check token is correctly added to .mcp.json
2. Ensure no JSON syntax errors (no trailing commas)
3. Try: `npx @supabase/mcp-server-supabase --version` in terminal
4. Check Claude Code logs for errors

## Benefits of MCP

With MCP configured, I can:
- Directly query your database without code
- Verify user records exist
- Check payment status
- Update usage tracking
- Debug authentication issues
- All without writing SQL queries or API calls!

## Next Steps

1. Get your access token from Supabase
2. Update .mcp.json with token
3. Restart Claude Code
4. Test with a simple query
5. Continue with magic link implementation