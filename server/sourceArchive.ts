import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { STUDIO_VERSION } from '../src/utils/studioLogic';

const EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  'dist-electron',
  'release',
  '.git',
  '.playwright-cli',
  '.aistudio',
  '.vite',
  'data',
  'build-logs',
  'backups',
  'exports',
  'tmp',
]);

const EXCLUDED_FILES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  '.DS_Store',
  'Thumbs.db',
]);

const EXCLUDED_EXTS = new Set(['.log', '.tmp']);

export interface ArchiveEntry {
  relativePath: string;
  absolutePath: string;
}

export function collectProjectArchiveEntries(rootDir: string): ArchiveEntry[] {
  const entries: ArchiveEntry[] = [];
  const normalizedRoot = path.resolve(rootDir);

  function walk(currentDir: string) {
    const dirents = fs.readdirSync(currentDir, { withFileTypes: true });
    dirents.sort((a, b) => a.name.localeCompare(b.name));

    for (const dirent of dirents) {
      const absPath = path.join(currentDir, dirent.name);
      const relPath = path.relative(normalizedRoot, absPath).split(path.sep).join('/');

      if (dirent.isDirectory()) {
        if (EXCLUDED_DIRS.has(dirent.name)) continue;
        walk(absPath);
      } else if (dirent.isFile()) {
        if (EXCLUDED_FILES.has(dirent.name)) continue;
        if (dirent.name.startsWith('.env.') && dirent.name !== '.env.example') continue;
        const ext = path.extname(dirent.name).toLowerCase();
        if (EXCLUDED_EXTS.has(ext)) continue;
        // Skip temporary zip files inside root if any
        if (relPath.endsWith('.zip') && !relPath.includes('/')) continue;
        entries.push({ relativePath: relPath, absolutePath: absPath });
      }
    }
  }

  walk(normalizedRoot);
  return entries;
}

export async function buildSourceArchiveZipBuffer(rootDir: string): Promise<{
  buffer: Buffer;
  fileCount: number;
  entries: string[];
}> {
  const zip = new JSZip();
  const entries = collectProjectArchiveEntries(rootDir);
  const folderPrefix = `EduMotion-Studio-${STUDIO_VERSION}`;

  for (const item of entries) {
    const content = fs.readFileSync(item.absolutePath);
    zip.file(`${folderPrefix}/${item.relativePath}`, content);
  }

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return {
    buffer,
    fileCount: entries.length,
    entries: entries.map((e) => e.relativePath),
  };
}
