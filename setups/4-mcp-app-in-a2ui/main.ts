import {configureMcpCatalog, mcpCatalog} from '@a2ui/catalog-mcp';
import {Client, StreamableHTTPClientTransport} from '@modelcontextprotocol/client';
import {gridCatalog} from '../../shared/grid-catalog.ts';
import {a2uiPage} from '../shared/a2ui-page.ts';

// The embedded grid calls get_day through this client, straight to the MCP server.
const mcp = new Client({name: 'booking-page', version: '1.0.0'});
await mcp.connect(new StreamableHTTPClientTransport(new URL('/mcp', location.href)));

const processor = a2uiPage([gridCatalog, mcpCatalog]);
configureMcpCatalog({processor, getMcpClientForTool: () => mcp as any});
