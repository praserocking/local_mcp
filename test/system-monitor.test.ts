import { SystemMonitoringHandlers } from '../src/system-monitor';
import { exec } from 'child_process';
import * as os from 'os';

// Mock child_process exec
jest.mock('child_process');
const mockedExec = exec as jest.MockedFunction<typeof exec>;

// Mock os module
jest.mock('os');
const mockedOs = os as jest.Mocked<typeof os>;

describe('SystemMonitoringHandlers', () => {
  let handlers: SystemMonitoringHandlers;

  beforeEach(() => {
    handlers = new SystemMonitoringHandlers();
    jest.clearAllMocks();
  });

  describe('systemInfo', () => {
    beforeEach(() => {
      // Setup os module mocks
      mockedOs.platform.mockReturnValue('darwin');
      mockedOs.arch.mockReturnValue('arm64');
      mockedOs.hostname.mockReturnValue('test-hostname');
      mockedOs.uptime.mockReturnValue(7200); // 2 hours
      mockedOs.cpus.mockReturnValue([{ model: 'Test CPU' } as any]);
      mockedOs.totalmem.mockReturnValue(34359738368); // 32GB
      mockedOs.freemem.mockReturnValue(8589934592); // 8GB
      mockedOs.loadavg.mockReturnValue([1.5, 2.0, 2.5]);
      mockedOs.networkInterfaces.mockReturnValue({});
      mockedOs.tmpdir.mockReturnValue('/tmp');
      mockedOs.homedir.mockReturnValue('/home/user');
    });

    it('should return basic system information', async () => {
      const result = await handlers.systemInfo(false);

      expect(result.content).toHaveLength(1);
      expect(result.content[0].type).toBe('text');
      
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('System Information:');
        expect(content.text).toContain('darwin');
        expect(content.text).toContain('arm64');
        expect(content.text).toContain('test-hostname');
      }
    });

    it('should return detailed system information when requested', async () => {
      const result = await handlers.systemInfo(true);

      expect(result.content).toHaveLength(1);
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('cpuModel');
        expect(content.text).toContain('networkInterfaces');
        expect(content.text).toContain('tmpdir');
        expect(content.text).toContain('homedir');
      }
    });

    it('should handle errors gracefully', async () => {
      mockedOs.platform.mockImplementation(() => {
        throw new Error('OS error');
      });

      await expect(handlers.systemInfo()).rejects.toThrow('Failed to get system info');
    });
  });

  describe('processMonitor', () => {
    const mockProcessOutput = `  PID  PPID %CPU %MEM COMMAND
  1234     1  5.0  2.1 node
  5678     1  3.2  1.5 chrome`;

    beforeEach(() => {
      mockedExec.mockImplementation((command: string, callback: any) => {
        callback(null, { stdout: mockProcessOutput, stderr: '' });
        return {} as any;
      });
    });

    it('should return process list without filter', async () => {
      const result = await handlers.processMonitor();

      expect(result.content).toHaveLength(1);
      expect(result.content[0].type).toBe('text');
      
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('Top 2 processes');
        expect(content.text).toContain('node');
        expect(content.text).toContain('chrome');
      }
    });

    it('should apply filter when provided', async () => {
      const result = await handlers.processMonitor('node');

      expect(result.content).toHaveLength(1);
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('filtered by: node');
      }
    });

    it('should respect limit parameter', async () => {
      const result = await handlers.processMonitor(undefined, 'cpu', 5);

      expect(result.content).toHaveLength(1);
      // The exec command should include head -6 (limit + 1 for header)
      expect(mockedExec).toHaveBeenCalledWith(
        expect.stringContaining('head -6'),
        expect.any(Function)
      );
    });

    it('should handle exec errors', async () => {
      mockedExec.mockImplementation((command: string, callback: any) => {
        callback(new Error('Command failed'), null);
        return {} as any;
      });

      await expect(handlers.processMonitor()).rejects.toThrow('Failed to monitor processes');
    });
  });

  describe('portScanner', () => {
    const mockNetstatOutput = `tcp 0 0 0.0.0.0:80 0.0.0.0:* LISTEN
tcp 0 0 0.0.0.0:443 0.0.0.0:* LISTEN`;

    beforeEach(() => {
      mockedExec.mockImplementation((command: string, callback: any) => {
        callback(null, { stdout: mockNetstatOutput, stderr: '' });
        return {} as any;
      });
    });

    it('should scan all listening ports when no range specified', async () => {
      const result = await handlers.portScanner();

      expect(result.content).toHaveLength(1);
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('Open ports');
        expect(content.text).toContain('80');
        expect(content.text).toContain('443');
      }
    });

    it('should scan specific port range', async () => {
      const result = await handlers.portScanner('3000-3010');

      expect(result.content).toHaveLength(1);
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('in range 3000-3010');
      }
    });

    it('should scan single port', async () => {
      const result = await handlers.portScanner('8080');

      expect(mockedExec).toHaveBeenCalledWith(
        expect.stringContaining(':8080 '),
        expect.any(Function)
      );
    });

    it('should handle no open ports', async () => {
      mockedExec.mockImplementation((command: string, callback: any) => {
        callback(null, { stdout: '', stderr: '' });
        return {} as any;
      });

      const result = await handlers.portScanner();
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('No listening ports found');
      }
    });
  });

  describe('diskUsage', () => {
    const mockDuOutput = `1.5G    ./node_modules
500M    ./dist
100M    ./src`;
    const mockTotalSize = `2.1G    .`;

    beforeEach(() => {
      mockedExec.mockImplementation((command: string, callback: any) => {
        if (command.includes('du -sh "')) {
          callback(null, { stdout: mockTotalSize, stderr: '' });
        } else {
          callback(null, { stdout: mockDuOutput, stderr: '' });
        }
        return {} as any;
      });
    });

    it('should analyze disk usage for current directory', async () => {
      const result = await handlers.diskUsage();

      expect(result.content).toHaveLength(1);
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('Disk usage for:');
        expect(content.text).toContain('Total: 2.1G');
        expect(content.text).toContain('node_modules');
      }
    });

    it('should analyze specific path', async () => {
      const testPath = '/custom/path';
      const result = await handlers.diskUsage(testPath);

      expect(result.content).toHaveLength(1);
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain(`Disk usage for: ${testPath}`);
      }
    });

    it('should include hidden files when requested', async () => {
      const result = await handlers.diskUsage(undefined, true);

      expect(mockedExec).toHaveBeenCalledWith(
        expect.stringContaining('du -sh'),
        expect.any(Function)
      );
    });
  });

  describe('networkDiagnostics', () => {
    const mockPingOutput = `PING google.com (142.250.191.14): 56 data bytes
64 bytes from 142.250.191.14: icmp_seq=0 ttl=117 time=12.345 ms
--- google.com ping statistics ---
4 packets transmitted, 4 received, 0% packet loss`;

    beforeEach(() => {
      mockedExec.mockImplementation((command: string, callback: any) => {
        if (command.startsWith('ping')) {
          callback(null, { stdout: mockPingOutput, stderr: '' });
        } else if (command.startsWith('nslookup')) {
          callback(null, { stdout: 'Name: google.com\nAddress: 142.250.191.14', stderr: '' });
        } else if (command.startsWith('traceroute')) {
          callback(null, { stdout: 'traceroute to google.com (142.250.191.14)', stderr: '' });
        }
        return {} as any;
      });
    });

    it('should perform ping test by default', async () => {
      const result = await handlers.networkDiagnostics();

      expect(result.content).toHaveLength(1);
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('Ping Results for google.com');
        expect(content.text).toContain('12.345 ms');
      }
    });

    it('should perform specific test type', async () => {
      const result = await handlers.networkDiagnostics('example.com', 'dns');

      expect(result.content).toHaveLength(1);
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('DNS Lookup Results for example.com');
      }
    });

    it('should perform all tests when requested', async () => {
      const result = await handlers.networkDiagnostics('test.com', 'all');

      expect(result.content).toHaveLength(1);
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('Ping Results');
        expect(content.text).toContain('DNS Lookup Results');
        expect(content.text).toContain('Traceroute Results');
      }
    });

    it('should handle network command failures gracefully', async () => {
      mockedExec.mockImplementation((command: string, callback: any) => {
        callback(new Error('Network unreachable'), null);
        return {} as any;
      });

      const result = await handlers.networkDiagnostics();
      const content = result.content[0];
      expect(content.type).toBe('text');
      if (content.type === 'text') {
        expect(content.text).toContain('Ping failed');
      }
    });
  });
});
