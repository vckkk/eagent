import { MultiServerMCPClient } from '@langchain/mcp-adapters';

const client = new MultiServerMCPClient({
  mcpServers: {
    'ampa-maps-streamableHTTP': {
      url: `https://mcp.amap.com/mcp?key=${process.env.AMAP_API_KEY}`,
    },
  },
});

export default client.getTools();
