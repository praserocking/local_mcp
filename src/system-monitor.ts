import { Tool, CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as os from 'os';

const execAsync = promisify(exec);

// System monitoring tool definitions
export const systemMonitoringTools: Tool[] = [
  {
    name: 'system_info',
    description: 'Get comprehensive system information useful for development',
    inputSchema: {
      type: 'object',
      properties: {
        detailed: {
          type: 'boolean',
          description: 'Include detailed information (default: false)',
          default: false,
        },
      },
    },
  },
  {
    name: 'process_monitor',
    description: 'Monitor running processes and resource usage',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'Filter processes by name (optional)',
        },
        sort_by: {
          type: 'string',
          description: 'Sort by: cpu, memory, pid, name (default: cpu)',
          enum: ['cpu', 'memory', 'pid', 'name'],
          default: 'cpu',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of processes to return (default: 10)',
          default: 10,
        },
      },
    },
  },
  {
    name: 'port_scanner',
    description: 'Scan for open ports and identify processes using them',
    inputSchema: {
      type: 'object',
      properties: {
        port_range: {
          type: 'string',
          description: 'Port range to scan (e.g., "3000-3010" or "3000" for single port)',
        },
        protocol: {
          type: 'string',
          description: 'Protocol to scan (tcp, udp, or both)',
          enum: ['tcp', 'udp', 'both'],
          default: 'tcp',
        },
      },
    },
  },
  {
    name: 'disk_usage',
    description: 'Get disk usage information for development directories',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Path to analyze (default: current directory)',
        },
        include_hidden: {
          type: 'boolean',
          description: 'Include hidden files and directories',
          default: false,
        },
      },
    },
  },
  {
    name: 'network_diagnostics',
    description: 'Perform network diagnostics useful for development',
    inputSchema: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          description: 'Target host or IP to test (default: google.com)',
          default: 'google.com',
        },
        test_type: {
          type: 'string',
          description: 'Type of network test to perform',
          enum: ['ping', 'traceroute', 'dns', 'all'],
          default: 'ping',
        },
      },
    },
  },
];

// System monitoring handler class
export class SystemMonitoringHandlers {
  async systemInfo(detailed: boolean = false): Promise<CallToolResult> {
    try {
      const info: any = {
        platform: os.platform(),
        arch: os.arch(),
        hostname: os.hostname(),
        uptime: `${Math.floor(os.uptime() / 3600)}h ${Math.floor((os.uptime() % 3600) / 60)}m`,
        cpus: os.cpus().length,
        totalMemory: `${Math.round(os.totalmem() / 1024 / 1024 / 1024 * 100) / 100} GB`,
        freeMemory: `${Math.round(os.freemem() / 1024 / 1024 / 1024 * 100) / 100} GB`,
        memoryUsage: `${Math.round((1 - os.freemem() / os.totalmem()) * 100)}%`,
        loadAverage: os.loadavg(),
        nodeVersion: process.version,
      };

      if (detailed) {
        info.cpuModel = os.cpus()[0]?.model || 'Unknown';
        info.networkInterfaces = os.networkInterfaces();
        info.tmpdir = os.tmpdir();
        info.homedir = os.homedir();
      }

      return {
        content: [
          {
            type: 'text',
            text: `System Information:\n${JSON.stringify(info, null, 2)}`,
          },
        ],
      };
    } catch (error) {
      throw new Error(`Failed to get system info: ${error}`);
    }
  }

  async processMonitor(filter?: string, sortBy: string = 'cpu', limit: number = 10): Promise<CallToolResult> {
    try {
      // Use macOS-compatible ps command options
      let command = 'ps -eo pid,ppid,pcpu,pmem,comm,args | sort -k3 -nr';
      
      if (filter) {
        command += ` | grep -i "${filter}"`;
      }
      
      command += ` | head -${limit + 1}`;

      const { stdout } = await execAsync(command);
      const lines = stdout.trim().split('\n');
      const header = lines[0];
      const processes = lines.slice(1);

      let result = `Top ${processes.length} processes`;
      if (filter) result += ` (filtered by: ${filter})`;
      result += `:\n\n${header}\n`;
      result += processes.join('\n');

      return {
        content: [
          {
            type: 'text',
            text: result,
          },
        ],
      };
    } catch (error) {
      throw new Error(`Failed to monitor processes: ${error}`);
    }
  }

  async portScanner(portRange?: string, protocol: string = 'tcp'): Promise<CallToolResult> {
    // Input validation - do this BEFORE the try-catch block
    if (portRange) {
      if (portRange.includes('-')) {
        // Validate and parse port range
        const parts = portRange.split('-');
        if (parts.length !== 2) {
          return {
            content: [
              {
                type: 'text',
                text: `Error: Invalid port range format: ${portRange}. Use format like "3000-3010"`,
              },
            ],
            isError: true,
          };
        }
        
        const [start, end] = parts;
        const startNum = parseInt(start.trim(), 10);
        const endNum = parseInt(end.trim(), 10);
        
        // Validate port numbers
        if (isNaN(startNum) || isNaN(endNum)) {
          return {
            content: [
              {
                type: 'text',
                text: `Error: Invalid port range format: ${portRange}. Use format like "3000-3010"`,
              },
            ],
            isError: true,
          };
        }
        
        if (startNum < 1 || startNum > 65535 || endNum < 1 || endNum > 65535) {
          return {
            content: [
              {
                type: 'text',
                text: `Error: Port numbers must be between 1 and 65535. Got: ${startNum}-${endNum}`,
              },
            ],
            isError: true,
          };
        }
        
        if (startNum > endNum) {
          return {
            content: [
              {
                type: 'text',
                text: `Error: Start port (${startNum}) must be less than or equal to end port (${endNum})`,
              },
            ],
            isError: true,
          };
        }
        
        // For large ranges, use a more efficient approach
        if (endNum - startNum > 100) {
          return {
            content: [
              {
                type: 'text',
                text: `Error: Port range too large (${endNum - startNum + 1} ports). Please use a smaller range (max 100 ports).`,
              },
            ],
            isError: true,
          };
        }
      } else {
        // Single port - validate it's a number
        const portNum = parseInt(portRange.trim(), 10);
        if (isNaN(portNum)) {
          return {
            content: [
              {
                type: 'text',
                text: `Error: Invalid port number: ${portRange}. Port must be a number between 1 and 65535`,
              },
            ],
            isError: true,
          };
        }
        
        if (portNum < 1 || portNum > 65535) {
          return {
            content: [
              {
                type: 'text',
                text: `Error: Port number must be between 1 and 65535. Got: ${portNum}`,
              },
            ],
            isError: true,
          };
        }
      }
    }

    try {
      let command = '';
      
      if (portRange) {
        if (portRange.includes('-')) {
          // Parse the already validated port range
          const [start, end] = portRange.split('-');
          const startNum = parseInt(start.trim(), 10);
          const endNum = parseInt(end.trim(), 10);
          
          // Create a more efficient pattern for port matching
          const portPattern = [];
          for (let port = startNum; port <= endNum; port++) {
            portPattern.push(`:${port}\\s`);
          }
          
          command = `lsof -i -P | grep LISTEN | grep -E '${portPattern.join('|')}' | head -20`;
        } else {
          // Single port - already validated
          const portNum = parseInt(portRange.trim(), 10);
          command = `lsof -i :${portNum} -P | grep LISTEN`;
        }
      } else {
        // Show all listening ports using lsof
        command = 'lsof -i -P | grep LISTEN | head -20';
      }

      const { stdout, stderr } = await execAsync(command);
      
      // Handle case where command succeeds but no output (no matching ports)
      if (!stdout.trim()) {
        return {
          content: [
            {
              type: 'text',
              text: portRange ? `No open ports found${portRange.includes('-') ? ' in range' : ' on port'}: ${portRange}` : 'No listening ports found',
            },
          ],
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: `Open ports${portRange ? ` ${portRange.includes('-') ? 'in range' : 'on port'} ${portRange}` : ''}:\n\n${stdout}`,
          },
        ],
      };
    } catch (error) {
      // More detailed error handling for command execution failures
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (errorMessage.includes('command not found')) {
        return {
          content: [
            {
              type: 'text',
              text: 'Error: lsof command not available on this system. Port scanning requires lsof to be installed.',
            },
          ],
          isError: true,
        };
      }
      
      return {
        content: [
          {
            type: 'text',
            text: `Error: Port scan failed: ${errorMessage}`,
          },
        ],
        isError: true,
      };
    }
  }

  async diskUsage(targetPath?: string, includeHidden: boolean = false): Promise<CallToolResult> {
    try {
      const analyzePath = targetPath || process.cwd();
      
      let command = `du -sh ${includeHidden ? '-a' : ''} "${analyzePath}"/*`;
      if (includeHidden) {
        command = `du -sh "${analyzePath}"/.* "${analyzePath}"/* 2>/dev/null`;
      }
      
      command += ' | sort -hr | head -20';

      const { stdout } = await execAsync(command);
      
      // Also get overall directory size
      const { stdout: totalSize } = await execAsync(`du -sh "${analyzePath}"`);
      
      return {
        content: [
          {
            type: 'text',
            text: `Disk usage for: ${analyzePath}\n\nTotal: ${totalSize.trim()}\n\nTop directories/files:\n${stdout}`,
          },
        ],
      };
    } catch (error) {
      throw new Error(`Failed to analyze disk usage: ${error}`);
    }
  }

  async networkDiagnostics(target: string = 'google.com', testType: string = 'ping'): Promise<CallToolResult> {
    try {
      let results = '';

      if (testType === 'ping' || testType === 'all') {
        try {
          const { stdout } = await execAsync(`ping -c 4 ${target}`);
          results += `Ping Results for ${target}:\n${stdout}\n\n`;
        } catch (error) {
          results += `Ping failed for ${target}: ${error}\n\n`;
        }
      }

      if (testType === 'traceroute' || testType === 'all') {
        try {
          // macOS traceroute uses -m for max hops, but let's also try with timeout
          const { stdout } = await execAsync(`traceroute -m 10 -w 3 ${target} 2>/dev/null || traceroute -m 10 ${target}`);
          results += `Traceroute Results for ${target}:\n${stdout}\n\n`;
        } catch (error) {
          results += `Traceroute failed for ${target}: ${error}\n\n`;
        }
      }

      if (testType === 'dns' || testType === 'all') {
        try {
          const { stdout } = await execAsync(`nslookup ${target}`);
          results += `DNS Lookup Results for ${target}:\n${stdout}\n\n`;
        } catch (error) {
          results += `DNS lookup failed for ${target}: ${error}\n\n`;
        }
      }

      return {
        content: [
          {
            type: 'text',
            text: results.trim(),
          },
        ],
      };
    } catch (error) {
      throw new Error(`Network diagnostics failed: ${error}`);
    }
  }
}
