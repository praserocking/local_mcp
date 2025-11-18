import { SystemUtilitiesHandlers } from '../src/system-utilities';

describe('SystemUtilitiesHandlers', () => {
  let handler: SystemUtilitiesHandlers;

  beforeEach(() => {
    handler = new SystemUtilitiesHandlers();
  });

  describe('runCommand safety checks', () => {
    it('should block dangerous rm commands', async () => {
      const result = await handler.runCommand('rm -rf /');
      
      expect(result.isError).toBe(true);
      expect(result.content[0]).toHaveProperty('type', 'text');
      if (result.content[0].type === 'text') {
        expect(result.content[0].text).toContain('🚨 COMMAND BLOCKED FOR SAFETY 🚨');
        expect(result.content[0].text).toContain('potentially catastrophic');
      }
    });

    it('should block dd commands', async () => {
      const result = await handler.runCommand('dd if=/dev/zero of=/dev/sda');
      
      expect(result.isError).toBe(true);
      expect(result.content[0]).toHaveProperty('type', 'text');
      if (result.content[0].type === 'text') {
        expect(result.content[0].text).toContain('🚨 COMMAND BLOCKED FOR SAFETY 🚨');
      }
    });

    it('should block shutdown commands', async () => {
      const result = await handler.runCommand('shutdown -h now');
      
      expect(result.isError).toBe(true);
      expect(result.content[0]).toHaveProperty('type', 'text');
      if (result.content[0].type === 'text') {
        expect(result.content[0].text).toContain('🚨 COMMAND BLOCKED FOR SAFETY 🚨');
      }
    });

    it('should warn about sudo commands but execute them', async () => {
      const result = await handler.runCommand('sudo echo "test"');
      
      expect(result.content[0]).toHaveProperty('type', 'text');
      if (result.content[0].type === 'text') {
        expect(result.content[0].text).toContain('⚠️  CAUTION:');
        expect(result.content[0].text).toContain('elevated privileges');
      }
    });

    it('should warn about rm commands but execute them', async () => {
      const result = await handler.runCommand('rm test.txt');
      
      expect(result.content[0]).toHaveProperty('type', 'text');
      if (result.content[0].type === 'text') {
        expect(result.content[0].text).toContain('⚠️  CAUTION:');
      }
    });

    it('should execute safe commands normally', async () => {
      const result = await handler.runCommand('echo "hello world"');
      
      expect(result.content[0]).toHaveProperty('type', 'text');
      if (result.content[0].type === 'text') {
        expect(result.content[0].text).toContain('Output:');
        expect(result.content[0].text).toContain('hello world');
        expect(result.content[0].text).not.toContain('⚠️  CAUTION:');
      }
    });

    it('should handle command execution errors', async () => {
      try {
        await handler.runCommand('nonexistentcommand12345');
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toContain('Command failed');
      }
    });

    it('should block fork bomb patterns', async () => {
      const result = await handler.runCommand(':(){ :|:& };:');
      
      expect(result.isError).toBe(true);
      expect(result.content[0]).toHaveProperty('type', 'text');
      if (result.content[0].type === 'text') {
        expect(result.content[0].text).toContain('🚨 COMMAND BLOCKED FOR SAFETY 🚨');
      }
    });

    it('should block dangerous redirections to system files', async () => {
      const result = await handler.runCommand('echo "malicious" > /etc/passwd');
      
      expect(result.isError).toBe(true);
      expect(result.content[0]).toHaveProperty('type', 'text');
      if (result.content[0].type === 'text') {
        expect(result.content[0].text).toContain('🚨 COMMAND BLOCKED FOR SAFETY 🚨');
      }
    });
  });

  describe('directory listing methods', () => {
    describe('basic listing (non-recursive, no filters)', () => {
      it('should list downloads directory', async () => {
        const result = await handler.listDownloads();
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Downloads');
          expect(result.content[0].text).toContain('Path | Last Modified | Size');
          expect(result.content[0].text).not.toContain('(recursive)');
        }
      });

      it('should list desktop directory', async () => {
        const result = await handler.listDesktop();
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Desktop');
          expect(result.content[0].text).toContain('Path | Last Modified | Size');
          expect(result.content[0].text).not.toContain('(recursive)');
        }
      });

      it('should list documents directory', async () => {
        const result = await handler.listDocuments();
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Documents');
          expect(result.content[0].text).toContain('Path | Last Modified | Size');
          expect(result.content[0].text).not.toContain('(recursive)');
        }
      });
    });

    describe('recursive listing functionality', () => {
      it('should list downloads directory recursively', async () => {
        const result = await handler.listDownloads({ recursive: true });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Downloads');
          expect(result.content[0].text).toContain('(recursive)');
          expect(result.content[0].text).toContain('Total files found:');
        }
      });

      it('should list desktop directory recursively', async () => {
        const result = await handler.listDesktop({ recursive: true });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Desktop');
          expect(result.content[0].text).toContain('(recursive)');
          expect(result.content[0].text).toContain('Total files found:');
        }
      });

      it('should list documents directory recursively', async () => {
        const result = await handler.listDocuments({ recursive: true });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Documents');
          expect(result.content[0].text).toContain('(recursive)');
          expect(result.content[0].text).toContain('Total files found:');
        }
      });
    });

    describe('age filtering functionality', () => {
      it('should filter files older than specified days in downloads', async () => {
        const result = await handler.listDownloads({ ageMoreThanDays: 30 });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Downloads');
          expect(result.content[0].text).toContain('Filters: age > 30 days');
        }
      });

      it('should filter files older than specified days in desktop', async () => {
        const result = await handler.listDesktop({ ageMoreThanDays: 7 });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Desktop');
          expect(result.content[0].text).toContain('Filters: age > 7 days');
        }
      });

      it('should filter files older than specified days in documents', async () => {
        const result = await handler.listDocuments({ ageMoreThanDays: 90 });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Documents');
          expect(result.content[0].text).toContain('Filters: age > 90 days');
        }
      });
    });

    describe('size filtering functionality', () => {
      it('should filter files larger than specified bytes in downloads', async () => {
        const result = await handler.listDownloads({ sizeLargerThanBytes: 1048576 }); // 1MB
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Downloads');
          expect(result.content[0].text).toContain('Filters: size > 1 MB');
        }
      });

      it('should filter files larger than specified bytes in desktop', async () => {
        const result = await handler.listDesktop({ sizeLargerThanBytes: 1024 }); // 1KB
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Desktop');
          expect(result.content[0].text).toContain('Filters: size > 1 KB');
        }
      });

      it('should filter files larger than specified bytes in documents', async () => {
        const result = await handler.listDocuments({ sizeLargerThanBytes: 10485760 }); // 10MB
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Documents');
          expect(result.content[0].text).toContain('Filters: size > 10 MB');
        }
      });
    });

    describe('combined filters functionality', () => {
      it('should apply both age and size filters in downloads', async () => {
        const result = await handler.listDownloads({ 
          ageMoreThanDays: 30, 
          sizeLargerThanBytes: 1048576 
        });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Downloads');
          expect(result.content[0].text).toContain('Filters: age > 30 days, size > 1 MB');
        }
      });

      it('should apply recursive with age filter in desktop', async () => {
        const result = await handler.listDesktop({ 
          recursive: true,
          ageMoreThanDays: 7
        });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Desktop');
          expect(result.content[0].text).toContain('(recursive)');
          expect(result.content[0].text).toContain('Filters: age > 7 days');
        }
      });

      it('should apply recursive with size filter in documents', async () => {
        const result = await handler.listDocuments({ 
          recursive: true,
          sizeLargerThanBytes: 1024
        });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Documents');
          expect(result.content[0].text).toContain('(recursive)');
          expect(result.content[0].text).toContain('Filters: size > 1 KB');
        }
      });

      it('should apply all filters (recursive + age + size) in downloads', async () => {
        const result = await handler.listDownloads({ 
          recursive: true,
          ageMoreThanDays: 30, 
          sizeLargerThanBytes: 1048576 
        });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).toContain('Downloads');
          expect(result.content[0].text).toContain('(recursive)');
          expect(result.content[0].text).toContain('Filters: age > 30 days, size > 1 MB');
        }
      });
    });

    describe('edge cases and error handling', () => {
      it('should handle zero age filter', async () => {
        const result = await handler.listDownloads({ ageMoreThanDays: 0 });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Filters: age > 0 days');
        }
      });

      it('should handle zero size filter', async () => {
        const result = await handler.listDownloads({ sizeLargerThanBytes: 0 });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Filters: size > 0 B');
        }
      });

      it('should handle very large size filter', async () => {
        const result = await handler.listDownloads({ sizeLargerThanBytes: 1073741824000 }); // 1TB
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Filters: size > 1000 GB');
        }
      });

      it('should handle empty options object', async () => {
        const result = await handler.listDownloads({});
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).not.toContain('Filters:');
          expect(result.content[0].text).not.toContain('(recursive)');
        }
      });

      it('should handle undefined options', async () => {
        const result = await handler.listDownloads();
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Files in');
          expect(result.content[0].text).not.toContain('Filters:');
          expect(result.content[0].text).not.toContain('(recursive)');
        }
      });

      it('should show "No files found" message when filters exclude all files', async () => {
        const result = await handler.listDownloads({ 
          ageMoreThanDays: 36500, // 100 years
          sizeLargerThanBytes: 1000000000000 // 1TB
        });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('No files found in');
          expect(result.content[0].text).toContain('with filters:');
          expect(result.content[0].text).toContain('age > 36500 days');
          expect(result.content[0].text).toContain('size > 931.32 GB');
        }
      });
    });

    describe('size formatting', () => {
      it('should format bytes correctly', async () => {
        const result = await handler.listDownloads({ sizeLargerThanBytes: 1 });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Filters: size > 1 B');
        }
      });

      it('should format kilobytes correctly', async () => {
        const result = await handler.listDownloads({ sizeLargerThanBytes: 2048 });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Filters: size > 2 KB');
        }
      });

      it('should format megabytes correctly', async () => {
        const result = await handler.listDownloads({ sizeLargerThanBytes: 5242880 });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Filters: size > 5 MB');
        }
      });

      it('should format gigabytes correctly', async () => {
        const result = await handler.listDownloads({ sizeLargerThanBytes: 3221225472 });
        
        expect(result.content[0]).toHaveProperty('type', 'text');
        if (result.content[0].type === 'text') {
          expect(result.content[0].text).toContain('Filters: size > 3 GB');
        }
      });
    });
  });
});
