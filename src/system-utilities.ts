import { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js';
import { exec } from 'child_process';
import { promisify } from 'util';
import { readdir, stat } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';

interface FileItem {
  name: string;
  fullPath: string;
  lastModified: string;
  size: number;
  isDirectory: boolean;
  error?: string;
}

interface FilterOptions {
  recursive?: boolean;
  ageMoreThanDays?: number;
  sizeLargerThanBytes?: number;
}

const execAsync = promisify(exec);

// Dangerous command patterns that should be blocked
const DANGEROUS_PATTERNS = [
  // File system operations
  /\brm\s+(-[rf]*\s+)*(\/|\*|~)/i,  // rm -rf /, rm *, rm ~
  /\brmdir\s+(-[rf]*\s+)*(\/|\*|~)/i,
  /\bdd\s+/i,  // dd command (can wipe disks)
  /\bmkfs\./i,  // format filesystem (Linux)
  /\bnewfs\b/i,  // format filesystem (macOS)
  /\bfdisk\b/i,  // partition manipulation (Linux)
  /\bdiskutil\b.*erase/i,  // partition manipulation (macOS)
  /\bparted\b/i,  // partition editor (Linux)
  
  // System control
  /\bshutdown\b/i,
  /\breboot\b/i,
  /\bhalt\b/i,
  /\bpoweroff\b/i,
  /\binit\s+[016]/i,  // init runlevels for shutdown/reboot (Linux)
  /\blaunchctl\s+.*shutdown/i,  // macOS service management for shutdown
  
  // Process/service management (potentially dangerous)
  /\bkillall\s+-9/i,  // force kill all processes
  /\bpkill\s+-9/i,
  /\bkill\s+-9\s+1\b/i,  // kill init process
  
  // Network/security
  /\biptables\s+.*-F/i,  // flush firewall rules (Linux)
  /\bpfctl\s+.*-F/i,  // flush firewall rules (macOS)
  /\bufw\s+.*disable/i,  // disable firewall (Linux)
  /\bsudo\s+.*pfctl\s+.*-d/i,  // disable firewall (macOS)
  /\bchmod\s+777\s+\//i,  // chmod 777 on root
  /\bchown\s+.*\s+\//i,  // chown on root directory
  
  // Package management (potentially system-breaking)
  /\bapt\s+.*remove.*--purge.*essential/i,  // Debian/Ubuntu
  /\byum\s+.*remove.*glibc/i,  // RedHat/CentOS
  /\bpacman\s+-R.*glibc/i,  // Arch Linux
  /\bbrew\s+.*uninstall.*--ignore-dependencies/i,  // macOS Homebrew
  /\bbrew\s+.*remove.*--force/i,  // macOS Homebrew force remove
  
  // Disk operations
  />\s*\/dev\/(sd[a-z]|nvme)/i,  // writing to disk devices (Linux)
  />\s*\/dev\/disk[0-9]/i,  // writing to disk devices (macOS)  
  />\s*\/dev\/rdisk[0-9]/i,  // writing to raw disk devices (macOS)
  /\bcrypt\s+/i,  // disk encryption operations
  
  // Dangerous redirections
  />\s*\/etc\/(passwd|shadow|sudoers|fstab)/i,  // Unix/Linux system files
  />\s*\/private\/etc\/(passwd|sudoers|fstab)/i,  // macOS system files
  />\s*\/boot\//i,  // Linux boot directory
  />\s*\/System\//i,  // macOS system directory
  />\s*\/usr\/bin\//i,  // System binaries directory (both systems)
  />\s*\/Library\/LaunchDaemons\//i,  // macOS launch daemons
  
  // Fork bombs and resource exhaustion
  /:\(\)\{.*:\|:.*\}/,  // classic fork bomb pattern
  /while\s+true.*do/i,  // infinite loops
];

// Commands that require extra caution but might be legitimate
const CAUTION_PATTERNS = [
  /\bsudo\b/i,
  /\bsu\s+/i,
  /\bchmod\b/i,
  /\bchown\b/i,
  /\bmv\s+.*\s+\//i,  // moving to root
  /\brm\s+/i,  // any rm command
  /\bmkdir\s+.*\s+\//i,  // creating in root
];

export class SystemUtilitiesHandlers {
  private isDangerous(command: string): boolean {
    return DANGEROUS_PATTERNS.some(pattern => pattern.test(command));
  }

  private requiresCaution(command: string): boolean {
    return CAUTION_PATTERNS.some(pattern => pattern.test(command));
  }

  async runCommand(command: string): Promise<CallToolResult> {
    // Security check for dangerous commands
    if (this.isDangerous(command)) {
      return {
        content: [
          {
            type: 'text',
            text: `🚨 COMMAND BLOCKED FOR SAFETY 🚨\n\nThe command "${command}" has been identified as potentially catastrophic and has been blocked to protect your system.\n\nThis command could:\n- Delete important system files\n- Damage your filesystem\n- Shutdown/reboot the system\n- Compromise system security\n- Cause data loss\n\nIf you believe this command is safe and necessary, please run it manually in your terminal after careful consideration.`,
          },
        ],
        isError: true,
      };
    }

    // Warning for commands that require caution
    if (this.requiresCaution(command)) {
      const warningText = `⚠️  CAUTION: This command requires elevated privileges or could modify important system files.\nCommand: ${command}\n\nProceeding with execution...\n\n`;
      
      try {
        const { stdout, stderr } = await execAsync(command);
        return {
          content: [
            {
              type: 'text',
              text: `${warningText}Output:\n${stdout}${stderr ? `\nErrors:\n${stderr}` : ''}`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `${warningText}Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }

    // Execute safe commands normally
    try {
      const { stdout, stderr } = await execAsync(command);
      return {
        content: [
          {
            type: 'text',
            text: `Output:\n${stdout}${stderr ? `\nErrors:\n${stderr}` : ''}`,
          },
        ],
      };
    } catch (error) {
      throw new Error(`Command failed: ${error}`);
    }
  }

  private async collectFilesRecursively(
    directoryPath: string,
    options: FilterOptions = {}
  ): Promise<FileItem[]> {
    const files: FileItem[] = [];
    
    try {
      const entries = await readdir(directoryPath);
      
      for (const entry of entries) {
        const fullPath = join(directoryPath, entry);
        
        try {
          const stats = await stat(fullPath);
          const fileItem: FileItem = {
            name: entry,
            fullPath,
            lastModified: stats.mtime.toISOString(),
            size: stats.size,
            isDirectory: stats.isDirectory(),
          };

          // Apply age filter if specified
          if (options.ageMoreThanDays !== undefined) {
            const fileAge = Math.floor((Date.now() - stats.mtime.getTime()) / (1000 * 60 * 60 * 24));
            if (fileAge <= options.ageMoreThanDays) {
              continue; // Skip files that are not old enough
            }
          }

          // Apply size filter if specified (only for files, not directories)
          if (options.sizeLargerThanBytes !== undefined && !stats.isDirectory()) {
            if (stats.size <= options.sizeLargerThanBytes) {
              continue; // Skip files that are not large enough
            }
          }

          files.push(fileItem);

          // Recursively process subdirectories if recursive option is enabled
          if (options.recursive && stats.isDirectory()) {
            const subFiles = await this.collectFilesRecursively(fullPath, options);
            files.push(...subFiles);
          }
        } catch (error) {
          files.push({
            name: entry,
            fullPath,
            lastModified: 'Error reading stats',
            size: 0,
            isDirectory: false,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    } catch (error) {
      // If we can't read the directory, return an empty array
      // The calling function will handle the error reporting
    }

    return files;
  }

  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  }

  private async listDirectoryFiles(
    directoryPath: string,
    options: FilterOptions = {}
  ): Promise<CallToolResult> {
    try {
      const fileDetails = await this.collectFilesRecursively(directoryPath, options);

      if (fileDetails.length === 0) {
        const filtersDesc = this.getFiltersDescription(options);
        return {
          content: [
            {
              type: 'text',
              text: `No files found in ${directoryPath}${filtersDesc ? ` with filters: ${filtersDesc}` : ''}`,
            },
          ],
        };
      }

      // Sort by last modified time (newest first)
      fileDetails.sort((a, b) => {
        if (a.lastModified === 'Error reading stats') return 1;
        if (b.lastModified === 'Error reading stats') return -1;
        return new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime();
      });

      const fileList = fileDetails
        .map((file) => {
          const sizeStr = file.isDirectory ? '[DIR]' : this.formatBytes(file.size);
          const errorStr = file.error ? ` (Error: ${file.error})` : '';
          const modifiedDate = file.lastModified === 'Error reading stats' 
            ? file.lastModified 
            : new Date(file.lastModified).toLocaleString();
          return `${file.fullPath} | ${modifiedDate} | ${sizeStr}${errorStr}`;
        })
        .join('\n');

      const filtersDesc = this.getFiltersDescription(options);
      const headerText = `Files in ${directoryPath}${options.recursive ? ' (recursive)' : ''}${filtersDesc ? ` - Filters: ${filtersDesc}` : ''}`;
      
      return {
        content: [
          {
            type: 'text',
            text: `${headerText}\n\nTotal files found: ${fileDetails.length}\n\nPath | Last Modified | Size\n${'='.repeat(80)}\n${fileList}`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error accessing directory ${directoryPath}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }

  private getFiltersDescription(options: FilterOptions): string {
    const filters: string[] = [];
    if (options.ageMoreThanDays !== undefined) {
      filters.push(`age > ${options.ageMoreThanDays} days`);
    }
    if (options.sizeLargerThanBytes !== undefined) {
      filters.push(`size > ${this.formatBytes(options.sizeLargerThanBytes)}`);
    }
    return filters.join(', ');
  }

  async listDownloads(options: FilterOptions = {}): Promise<CallToolResult> {
    const downloadsPath = join(homedir(), 'Downloads');
    return this.listDirectoryFiles(downloadsPath, options);
  }

  async listDesktop(options: FilterOptions = {}): Promise<CallToolResult> {
    const desktopPath = join(homedir(), 'Desktop');
    return this.listDirectoryFiles(desktopPath, options);
  }

  async listDocuments(options: FilterOptions = {}): Promise<CallToolResult> {
    const documentsPath = join(homedir(), 'Documents');
    return this.listDirectoryFiles(documentsPath, options);
  }
}

export const systemUtilitiesTools: Tool[] = [
  {
    name: 'run_command',
    description: 'Execute a shell command with safety checks to prevent dangerous operations',
    inputSchema: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description: 'Shell command to execute (dangerous commands will be blocked)',
        },
      },
      required: ['command'],
    },
  },
  {
    name: 'list_downloads',
    description: 'List all files in the Downloads directory with full paths and timestamps. Supports recursive listing and filtering by age and size.',
    inputSchema: {
      type: 'object',
      properties: {
        recursive: {
          type: 'boolean',
          description: 'Whether to list files recursively in all subdirectories (default: false)',
          default: false,
        },
        ageMoreThanDays: {
          type: 'number',
          description: 'Filter files older than this many days (optional)',
          minimum: 0,
        },
        sizeLargerThanBytes: {
          type: 'number',
          description: 'Filter files larger than this size in bytes (optional)',
          minimum: 0,
        },
      },
    },
  },
  {
    name: 'list_desktop',
    description: 'List all files in the Desktop directory with full paths and timestamps. Supports recursive listing and filtering by age and size.',
    inputSchema: {
      type: 'object',
      properties: {
        recursive: {
          type: 'boolean',
          description: 'Whether to list files recursively in all subdirectories (default: false)',
          default: false,
        },
        ageMoreThanDays: {
          type: 'number',
          description: 'Filter files older than this many days (optional)',
          minimum: 0,
        },
        sizeLargerThanBytes: {
          type: 'number',
          description: 'Filter files larger than this size in bytes (optional)',
          minimum: 0,
        },
      },
    },
  },
  {
    name: 'list_documents',
    description: 'List all files in the Documents directory with full paths and timestamps. Supports recursive listing and filtering by age and size.',
    inputSchema: {
      type: 'object',
      properties: {
        recursive: {
          type: 'boolean',
          description: 'Whether to list files recursively in all subdirectories (default: false)',
          default: false,
        },
        ageMoreThanDays: {
          type: 'number',
          description: 'Filter files older than this many days (optional)',
          minimum: 0,
        },
        sizeLargerThanBytes: {
          type: 'number',
          description: 'Filter files larger than this size in bytes (optional)',
          minimum: 0,
        },
      },
    },
  },
];
