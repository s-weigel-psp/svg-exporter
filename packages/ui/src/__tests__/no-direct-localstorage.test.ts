import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walkFiles(root: string): string[] {
  const out: string[] = [];
  const entries = readdirSync(root);
  for (const e of entries) {
    if (e === 'node_modules' || e === 'dist' || e === '__tests__') continue;
    const full = join(root, e);
    const s = statSync(full);
    if (s.isDirectory()) out.push(...walkFiles(full));
    else if (/\.(ts|tsx)$/.test(e)) out.push(full);
  }
  return out;
}

describe('Adapter seam enforcement (D-17)', () => {
  it('no packages/ui source imports localStorage directly', () => {
    const roots = [
      join(__dirname, '..', '..', 'src'), // packages/ui/src
    ];
    const offenders: string[] = [];
    for (const root of roots) {
      for (const file of walkFiles(root)) {
        const content = readFileSync(file, 'utf-8');
        if (/\blocalStorage\b/.test(content)) offenders.push(file);
      }
    }
    expect(
      offenders,
      `Files touching localStorage directly (must go through @svg-exporter/adapter):\n${offenders.join('\n')}`,
    ).toEqual([]);
  });
});
