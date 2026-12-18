import { describe, expect, it } from 'vitest';
import globalsCss from '@/styles/globals.css?raw';
import tokensCss from '@/styles/tokens.css?raw';

const SOURCE_MODULES = import.meta.glob<string>('/src/**/*.{ts,tsx,css}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('Design token CSS custom property integrity', () => {
  it('ensures every var(--...) token referenced in src/ is defined in tokens.css or globals.css', () => {
    const defined = new Set<string>();
    for (const cssText of [tokensCss, globalsCss]) {
      for (const match of cssText.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) {
        if (match[1]) {
          defined.add(match[1]);
        }
      }
    }

    const undefinedRefs: string[] = [];
    for (const [filePath, text] of Object.entries(SOURCE_MODULES)) {
      if (filePath.includes('.test.')) {
        continue;
      }
      for (const match of text.matchAll(/var\((--[a-zA-Z0-9_-]+)\)/g)) {
        const token = match[1];
        if (token && !defined.has(token)) {
          undefinedRefs.push(`${filePath}: ${token}`);
        }
      }
    }

    expect(undefinedRefs).toEqual([]);
  });
});
