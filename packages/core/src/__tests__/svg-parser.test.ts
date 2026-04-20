// @vitest-environment node
import { describe, it, expect } from 'vitest';

// Import stubs — these fail until Plan 02 creates the module
// import { parseSvg } from '../svg-parser.js';

describe('parseSvg', () => {
  it.todo('returns svgEl, viewBox, and intrinsicSize for valid markup');
  it.todo('throws or returns error for markup with <parsererror>');
  it.todo('returns error for markup that has no <svg> root element');
  it.todo('strips <script> tags via DOMPurify before parsing (LOAD-05)');
});
