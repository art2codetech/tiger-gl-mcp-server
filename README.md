# Airweave MCP Server

A Model Context Protocol (MCP) server that enables AI agents to interact with Airweave's context retrieval platform. Search across 30+ integrated data sources (Notion, Slack, GitHub, Salesforce, etc.) using semantic and hybrid search capabilities via the [Model Context Protocol](https://modelcontextprotocol.io/introduction).

## Features

This MCP server provides three core tools:

- **search_collections** - Search across Airweave collections using semantic, hybrid, or keyword search
- **list_collections** - List all available collections for discovery
- **get_collection** - Get detailed information about a specific collection

## Prerequisites

- Node.js (v18 or higher)
- An Airweave instance (local or cloud)
- Airweave API key

## Development

### Setup

Clone and install the server locally:

```bash
git clone <repository-url>
cd tiger-gl-mcp-server
npm install
```

### Configuration

You'll need an Airweave API key to use this server.

Create a `.env` file based on the `.env.sample` file:

```bash
cp .env.sample .env
```

Then update the environment variables in `.env`:

```bash
# Required: Your Airweave API key
AIRWEAVE_API_KEY=your_api_key_here

# Optional: Base URL (default: http://localhost:8001)
# Use https://app.airweave.ai for Airweave Cloud
AIRWEAVE_BASE_URL=http://localhost:8001

# Optional: Request retry count (default: 2)
AIRWEAVE_REQUEST_RETRIES=2

# Optional: Request timeout in seconds (default: 30)
AIRWEAVE_TIMEOUT_SECONDS=30
```

#### Getting an API Key

**For Local Airweave:**
1. Start Airweave locally: `./start.sh`
2. Access the dashboard at `http://localhost:8080`
3. Generate an API key from the settings

**For Airweave Cloud:**
1. Sign up at https://app.airweave.ai/
2. Generate an API key from your account settings

### Building

Run `npm run build` to build the project. Use `npm run watch` to rebuild on changes.

```bash
npm run build
```

### VS Code Debugging

The project includes a VS Code debug profile called "Debug Github MCP" that:
1. Installs dependencies (`npm i`)
2. Builds the project (`npm run build`)
3. Launches the server in HTTP mode with full debugging support

To use it:
- Open the project in VS Code
- Go to the Debug panel (Ctrl/Cmd + Shift + D)
- Select "Debug Github MCP" from the dropdown
- Press F5 or click the play button

Breakpoints will work properly in TypeScript source files thanks to source map support.

### Testing

The MCP Inspector is very handy for exercising the MCP server from a web-based UI:

```bash
npm run inspector
```

| Field          | Value           |
| -------------- | --------------- |
| Transport Type | `STDIO`         |
| Command        | `node`          |
| Arguments      | `dist/index.js` |

Make sure to set your environment variables before running the inspector.

#### Testing in Claude Desktop

Create/edit the file `~/Library/Application Support/Claude/claude_desktop_config.json` (Mac) or `%APPDATA%/Claude/claude_desktop_config.json` (Windows) to add an entry like the following:

```json
{
  "mcpServers": {
    "airweave": {
      "command": "node",
      "args": ["/absolute/path/to/tiger-gl-mcp-server/dist/index.js", "stdio"],
      "env": {
        "AIRWEAVE_API_KEY": "your_api_key_here",
        "AIRWEAVE_BASE_URL": "http://localhost:8001"
      }
    }
  }
}
```

Make sure to:
- Use the absolute path to your local project's `dist/index.js`
- Replace `your_api_key_here` with your actual Airweave API key
- Update `AIRWEAVE_BASE_URL` if using Airweave Cloud or a different URL

After updating the config, restart Claude Desktop. The Airweave MCP server will be available for use with AI agents.

## Usage Examples

Once configured, AI agents can use the server to:

1. **Discover available collections:**
   ```
   Agent: What collections are available?
   → Uses list_collections tool
   ```

2. **Search across data sources:**
   ```
   Agent: Search the "customer-support" collection for recent customer complaints about billing
   → Uses search_collections tool with semantic search
   ```

3. **Get collection details:**
   ```
   Agent: Tell me about the "engineering-docs" collection
   → Uses get_collection tool
   ```

## Available MCP Tools

### search_collections

Search across one or more Airweave collections using semantic, hybrid, or keyword search.

**Parameters:**
- `collection_id` (required) - The readable ID of the collection to search
- `query` (required) - The search query text
- `search_type` (optional) - Type of search: "semantic", "hybrid", or "keyword" (default: semantic)
- `limit` (optional) - Maximum results to return (default: 10, max: 50)
- `enable_query_expansion` (optional) - Expand query for broader results
- `enable_reranking` (optional) - Rerank results for better relevance
- `recency_bias` (optional) - Bias towards recent results (0.0-1.0)
- `response_type` (optional) - "results" or "completion" for AI-generated answer

### list_collections

List all available Airweave collections.

**Parameters:**
- `limit` (optional) - Maximum collections to return (default: 50)
- `offset` (optional) - Pagination offset (default: 0)

### get_collection

Get detailed information about a specific collection.

**Parameters:**
- `collection_id` (required) - The readable ID of the collection

## Troubleshooting

**Build errors:**
- Make sure you're using Node.js v18 or higher
- Run `npm install` to ensure all dependencies are installed
- Delete `node_modules` and `dist` folders, then run `npm install` again

**Connection errors:**
- Verify your `AIRWEAVE_BASE_URL` is correct and accessible
- Check that your Airweave instance is running (for local deployments)
- Ensure your API key is valid and has the necessary permissions

**No results from search:**
- Verify the collection ID is correct using `list_collections`
- Check that the collection has data sources configured and synced
- Try a broader query or different search type

## License

UNLICENSED

## Contributing

This project is maintained by TigerData. For issues or questions, please contact the development team.
