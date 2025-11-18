import { tools } from '../src/tools';
import { systemMonitoringTools } from '../src/system-monitor';
import { systemUtilitiesTools } from '../src/system-utilities';

describe('tools', () => {
  describe('tools array', () => {
    it('should be defined and be an array', () => {
      expect(tools).toBeDefined();
      expect(Array.isArray(tools)).toBe(true);
    });

    it('should include all system utilities tools', () => {
      systemUtilitiesTools.forEach(tool => {
        expect(tools).toContainEqual(tool);
      });
    });

    it('should include all system monitoring tools', () => {
      systemMonitoringTools.forEach(tool => {
        expect(tools).toContainEqual(tool);
      });
    });

    it('should have the correct total number of tools', () => {
      const expectedLength = systemUtilitiesTools.length + systemMonitoringTools.length;
      expect(tools.length).toBe(expectedLength);
    });

    it('should contain tools with required properties', () => {
      tools.forEach(tool => {
        expect(tool).toHaveProperty('name');
        expect(tool).toHaveProperty('description');
        expect(tool).toHaveProperty('inputSchema');
        expect(typeof tool.name).toBe('string');
        expect(typeof tool.description).toBe('string');
        expect(typeof tool.inputSchema).toBe('object');
      });
    });

    it('should have unique tool names', () => {
      const toolNames = tools.map(tool => tool.name);
      const uniqueNames = new Set(toolNames);
      expect(uniqueNames.size).toBe(toolNames.length);
    });

    it('should contain expected tool names', () => {
      const toolNames = tools.map(tool => tool.name);
      
      // System utilities tools
      expect(toolNames).toContain('run_command');
      expect(toolNames).toContain('list_downloads');
      expect(toolNames).toContain('list_desktop');
      expect(toolNames).toContain('list_documents');
      
      // System monitoring tools
      expect(toolNames).toContain('system_info');
      expect(toolNames).toContain('process_monitor');
      expect(toolNames).toContain('port_scanner');
      expect(toolNames).toContain('disk_usage');
      expect(toolNames).toContain('network_diagnostics');
    });

    it('should maintain order of tools (utilities first, then monitoring)', () => {
      const toolNames = tools.map(tool => tool.name);
      const utilitiesToolNames = systemUtilitiesTools.map(tool => tool.name);
      const monitoringToolNames = systemMonitoringTools.map(tool => tool.name);
      
      // Check that utilities tools come first
      utilitiesToolNames.forEach((name, index) => {
        expect(toolNames[index]).toBe(name);
      });
      
      // Check that monitoring tools come after utilities tools
      monitoringToolNames.forEach((name, index) => {
        const expectedIndex = utilitiesToolNames.length + index;
        expect(toolNames[expectedIndex]).toBe(name);
      });
    });
  });
});
