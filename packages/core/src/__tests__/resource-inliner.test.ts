// @vitest-environment node
import { describe, it, expect } from 'vitest';

// Stubs — RED until Plan 02 implements resource-inliner
// import { inlineResources } from '../resource-inliner.js';

describe('inlineResources', () => {
  it.todo('RAST-02: returns empty warnings array for SVG with only data: URIs in <image>');
  it.todo('RAST-02: emits warning for cross-origin <image href> and removes the href');
  it.todo('RAST-02: emits warning for external <use xlink:href> with path component');
  it.todo('RAST-02: emits warning for @font-face with external src URL');
  it.todo('mutates svgEl in-place and returns the same element reference');
});
