#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  CallToolResult,
  ListToolsResult,
} from '@modelcontextprotocol/sdk/types.js';
import { tools } from './tools.js';
import { ToolHandlers } from './handlers.js';
import { SystemMonitoringHandlers } from './system-monitor.js';
import { SystemUtilitiesHandlers } from './system-utilities.js';

class LocalMCPServer {
  private server: Server;
  private handlers: ToolHandlers;
  private systemMonitoringHandlers: SystemMonitoringHandlers;
  private systemUtilitiesHandlers: SystemUtilitiesHandlers;

  constructor() {
    this.server = new Server(
      {
        name: 'local-mcp-server',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.handlers = new ToolHandlers();
    this.systemMonitoringHandlers = new SystemMonitoringHandlers();
    this.systemUtilitiesHandlers = new SystemUtilitiesHandlers();
    this.setupHandlers();
  }

  private setupHandlers() {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools,
      } as ListToolsResult;
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'run_command':
            return await this.systemUtilitiesHandlers.runCommand(args?.command as string);

          case 'list_downloads':
            return await this.systemUtilitiesHandlers.listDownloads({
              recursive: args?.recursive as boolean,
              ageMoreThanDays: args?.ageMoreThanDays as number,
              sizeLargerThanBytes: args?.sizeLargerThanBytes as number,
            });

          case 'list_desktop':
            return await this.systemUtilitiesHandlers.listDesktop({
              recursive: args?.recursive as boolean,
              ageMoreThanDays: args?.ageMoreThanDays as number,
              sizeLargerThanBytes: args?.sizeLargerThanBytes as number,
            });

          case 'list_documents':
            return await this.systemUtilitiesHandlers.listDocuments({
              recursive: args?.recursive as boolean,
              ageMoreThanDays: args?.ageMoreThanDays as number,
              sizeLargerThanBytes: args?.sizeLargerThanBytes as number,
            });

          case 'system_info':
            return await this.systemMonitoringHandlers.systemInfo(args?.detailed as boolean);

          case 'process_monitor':
            return await this.systemMonitoringHandlers.processMonitor(
              args?.filter as string,
              args?.sort_by as string,
              args?.limit as number
            );

          case 'port_scanner':
            return await this.systemMonitoringHandlers.portScanner(
              args?.port_range as string,
              args?.protocol as string
            );

          case 'disk_usage':
            return await this.systemMonitoringHandlers.diskUsage(
              args?.path as string,
              args?.include_hidden as boolean
            );

          case 'network_diagnostics':
            return await this.systemMonitoringHandlers.networkDiagnostics(
              args?.target as string,
              args?.test_type as string
            );

          default:
            throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        } as CallToolResult;
      }
    });
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('Local MCP Server running on stdio');
  }
}

// Start the server
if (require.main === module) {
  const server = new LocalMCPServer();
  server.run().catch(console.error);
}

export default LocalMCPServer;
