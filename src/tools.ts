import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { systemMonitoringTools } from './system-monitor.js';
import { systemUtilitiesTools } from './system-utilities.js';

export const tools: Tool[] = [
  ...systemUtilitiesTools,
  ...systemMonitoringTools,
];
