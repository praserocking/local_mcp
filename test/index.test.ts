import LocalMCPServer from '../src/index';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ToolHandlers } from '../src/handlers';
import { SystemMonitoringHandlers } from '../src/system-monitor';
import { SystemUtilitiesHandlers } from '../src/system-utilities';
import { tools } from '../src/tools';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  CallToolResult,
  ListToolsResult,
} from '@modelcontextprotocol/sdk/types.js';

// Mock all dependencies
jest.mock('@modelcontextprotocol/sdk/server/index.js');
jest.mock('@modelcontextprotocol/sdk/server/stdio.js');
jest.mock('../src/handlers');
jest.mock('../src/system-monitor');
jest.mock('../src/system-utilities');
jest.mock('../src/tools');

describe('LocalMCPServer', () => {
  let server: LocalMCPServer;
  let mockServer: jest.Mocked<Server>;
  let mockTransport: jest.Mocked<StdioServerTransport>;
  let mockToolHandlers: jest.Mocked<ToolHandlers>;
  let mockSystemMonitoringHandlers: jest.Mocked<SystemMonitoringHandlers>;
  let mockSystemUtilitiesHandlers: jest.Mocked<SystemUtilitiesHandlers>;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();

    // Mock Server
    mockServer = {
      setRequestHandler: jest.fn(),
      connect: jest.fn().mockResolvedValue(undefined),
    } as any;
    (Server as jest.MockedClass<typeof Server>).mockImplementation(() => mockServer);

    // Mock StdioServerTransport
    mockTransport = {} as jest.Mocked<StdioServerTransport>;
    (StdioServerTransport as jest.MockedClass<typeof StdioServerTransport>).mockImplementation(() => mockTransport);

    // Mock handlers
    mockToolHandlers = {} as jest.Mocked<ToolHandlers>;
    (ToolHandlers as jest.MockedClass<typeof ToolHandlers>).mockImplementation(() => mockToolHandlers);

    mockSystemMonitoringHandlers = {
      systemInfo: jest.fn(),
      processMonitor: jest.fn(),
      portScanner: jest.fn(),
      diskUsage: jest.fn(),
      networkDiagnostics: jest.fn(),
    } as any;
    (SystemMonitoringHandlers as jest.MockedClass<typeof SystemMonitoringHandlers>).mockImplementation(() => mockSystemMonitoringHandlers);

    mockSystemUtilitiesHandlers = {
      runCommand: jest.fn(),
      listDownloads: jest.fn(),
      listDesktop: jest.fn(),
      listDocuments: jest.fn(),
    } as any;
    (SystemUtilitiesHandlers as jest.MockedClass<typeof SystemUtilitiesHandlers>).mockImplementation(() => mockSystemUtilitiesHandlers);

    server = new LocalMCPServer();
  });

  describe('constructor', () => {
    it('should create server with correct configuration', () => {
      expect(Server).toHaveBeenCalledWith(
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
    });

    it('should initialize all handler classes', () => {
      expect(ToolHandlers).toHaveBeenCalled();
      expect(SystemMonitoringHandlers).toHaveBeenCalled();
      expect(SystemUtilitiesHandlers).toHaveBeenCalled();
    });

    it('should setup request handlers', () => {
      expect(mockServer.setRequestHandler).toHaveBeenCalledTimes(2);
      expect(mockServer.setRequestHandler).toHaveBeenCalledWith(ListToolsRequestSchema, expect.any(Function));
      expect(mockServer.setRequestHandler).toHaveBeenCalledWith(CallToolRequestSchema, expect.any(Function));
    });
  });

  describe('ListToolsRequest handler', () => {
    it('should return tools list', async () => {
      const mockTools = [{ name: 'test_tool', description: 'Test tool', inputSchema: {} }];
      (tools as any) = mockTools;

      // Get the handler function
      const handlerCalls = mockServer.setRequestHandler.mock.calls;
      const listToolsHandler = handlerCalls.find(call => call[0] === ListToolsRequestSchema)?.[1];
      
      expect(listToolsHandler).toBeDefined();
      
      const result = await listToolsHandler?.({} as any, {} as any);
      expect(result).toEqual({ tools: mockTools });
    });
  });

  describe('CallToolRequest handler', () => {
    let callToolHandler: Function;

    beforeEach(() => {
      const handlerCalls = mockServer.setRequestHandler.mock.calls;
      callToolHandler = handlerCalls.find(call => call[0] === CallToolRequestSchema)?.[1] as Function;
      expect(callToolHandler).toBeDefined();
    });

    describe('system utilities tools', () => {
      it('should handle run_command', async () => {
        const mockResult = { content: [{ type: 'text', text: 'Command executed' }] };
        mockSystemUtilitiesHandlers.runCommand.mockResolvedValue(mockResult as any);

        const result = await callToolHandler({
          params: { name: 'run_command', arguments: { command: 'ls -la' } }
        });

        expect(mockSystemUtilitiesHandlers.runCommand).toHaveBeenCalledWith('ls -la');
        expect(result).toBe(mockResult);
      });

      it('should handle list_downloads', async () => {
        const mockResult = { content: [{ type: 'text', text: 'Downloads listed' }] };
        mockSystemUtilitiesHandlers.listDownloads.mockResolvedValue(mockResult as any);

        const result = await callToolHandler({
          params: { 
            name: 'list_downloads', 
            arguments: { recursive: true, ageMoreThanDays: 30, sizeLargerThanBytes: 1024 } 
          }
        });

        expect(mockSystemUtilitiesHandlers.listDownloads).toHaveBeenCalledWith({
          recursive: true,
          ageMoreThanDays: 30,
          sizeLargerThanBytes: 1024
        });
        expect(result).toBe(mockResult);
      });

      it('should handle list_desktop', async () => {
        const mockResult = { content: [{ type: 'text', text: 'Desktop listed' }] };
        mockSystemUtilitiesHandlers.listDesktop.mockResolvedValue(mockResult as any);

        const result = await callToolHandler({
          params: { 
            name: 'list_desktop', 
            arguments: { recursive: false } 
          }
        });

        expect(mockSystemUtilitiesHandlers.listDesktop).toHaveBeenCalledWith({
          recursive: false,
          ageMoreThanDays: undefined,
          sizeLargerThanBytes: undefined
        });
        expect(result).toBe(mockResult);
      });

      it('should handle list_documents', async () => {
        const mockResult = { content: [{ type: 'text', text: 'Documents listed' }] };
        mockSystemUtilitiesHandlers.listDocuments.mockResolvedValue(mockResult as any);

        const result = await callToolHandler({
          params: { 
            name: 'list_documents', 
            arguments: {} 
          }
        });

        expect(mockSystemUtilitiesHandlers.listDocuments).toHaveBeenCalledWith({
          recursive: undefined,
          ageMoreThanDays: undefined,
          sizeLargerThanBytes: undefined
        });
        expect(result).toBe(mockResult);
      });
    });

    describe('system monitoring tools', () => {
      it('should handle system_info', async () => {
        const mockResult = { content: [{ type: 'text', text: 'System info' }] };
        mockSystemMonitoringHandlers.systemInfo.mockResolvedValue(mockResult as any);

        const result = await callToolHandler({
          params: { name: 'system_info', arguments: { detailed: true } }
        });

        expect(mockSystemMonitoringHandlers.systemInfo).toHaveBeenCalledWith(true);
        expect(result).toBe(mockResult);
      });

      it('should handle process_monitor', async () => {
        const mockResult = { content: [{ type: 'text', text: 'Process monitor' }] };
        mockSystemMonitoringHandlers.processMonitor.mockResolvedValue(mockResult as any);

        const result = await callToolHandler({
          params: { 
            name: 'process_monitor', 
            arguments: { filter: 'node', sort_by: 'cpu', limit: 10 } 
          }
        });

        expect(mockSystemMonitoringHandlers.processMonitor).toHaveBeenCalledWith('node', 'cpu', 10);
        expect(result).toBe(mockResult);
      });

      it('should handle port_scanner', async () => {
        const mockResult = { content: [{ type: 'text', text: 'Port scan results' }] };
        mockSystemMonitoringHandlers.portScanner.mockResolvedValue(mockResult as any);

        const result = await callToolHandler({
          params: { 
            name: 'port_scanner', 
            arguments: { port_range: '3000-3010', protocol: 'tcp' } 
          }
        });

        expect(mockSystemMonitoringHandlers.portScanner).toHaveBeenCalledWith('3000-3010', 'tcp');
        expect(result).toBe(mockResult);
      });

      it('should handle disk_usage', async () => {
        const mockResult = { content: [{ type: 'text', text: 'Disk usage' }] };
        mockSystemMonitoringHandlers.diskUsage.mockResolvedValue(mockResult as any);

        const result = await callToolHandler({
          params: { 
            name: 'disk_usage', 
            arguments: { path: '/home', include_hidden: true } 
          }
        });

        expect(mockSystemMonitoringHandlers.diskUsage).toHaveBeenCalledWith('/home', true);
        expect(result).toBe(mockResult);
      });

      it('should handle network_diagnostics', async () => {
        const mockResult = { content: [{ type: 'text', text: 'Network diagnostics' }] };
        mockSystemMonitoringHandlers.networkDiagnostics.mockResolvedValue(mockResult as any);

        const result = await callToolHandler({
          params: { 
            name: 'network_diagnostics', 
            arguments: { target: 'google.com', test_type: 'ping' } 
          }
        });

        expect(mockSystemMonitoringHandlers.networkDiagnostics).toHaveBeenCalledWith('google.com', 'ping');
        expect(result).toBe(mockResult);
      });
    });

    describe('error handling', () => {
      it('should handle unknown tool names', async () => {
        const result = await callToolHandler({
          params: { name: 'unknown_tool', arguments: {} }
        });

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Error: Unknown tool: unknown_tool',
            },
          ],
          isError: true,
        });
      });

      it('should handle handler errors', async () => {
        mockSystemUtilitiesHandlers.runCommand.mockRejectedValue(new Error('Command failed'));

        const result = await callToolHandler({
          params: { name: 'run_command', arguments: { command: 'invalid-command' } }
        });

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Error: Command failed',
            },
          ],
          isError: true,
        });
      });

      it('should handle non-Error exceptions', async () => {
        mockSystemUtilitiesHandlers.runCommand.mockRejectedValue('String error');

        const result = await callToolHandler({
          params: { name: 'run_command', arguments: { command: 'invalid-command' } }
        });

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Error: String error',
            },
          ],
          isError: true,
        });
      });
    });
  });

  describe('run method', () => {
    it('should create transport and connect server', async () => {
      await server.run();

      expect(StdioServerTransport).toHaveBeenCalled();
      expect(mockServer.connect).toHaveBeenCalledWith(mockTransport);
    });

    it('should handle connection errors', async () => {
      const error = new Error('Connection failed');
      mockServer.connect.mockRejectedValue(error);

      await expect(server.run()).rejects.toThrow('Connection failed');
    });
  });

  describe('module exports', () => {
    it('should export LocalMCPServer as default', () => {
      expect(LocalMCPServer).toBeDefined();
      expect(typeof LocalMCPServer).toBe('function');
    });
  });
});
