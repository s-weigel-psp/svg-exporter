# Phase 1: Foundation + Rasterize-Seek Spike - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-20
**Phase:** 01-foundation-rasterize-seek-spike
**Mode:** --auto (all gray areas auto-resolved with recommended defaults)
**Areas discussed:** Monorepo package scope, Preview UI shell, Cross-browser testing strategy, RAST-02 external resource scope, Worker boundary scope

---

## Monorepo package scope

| Option | Description | Selected |
|--------|-------------|----------|
| Minimal scaffold (apps/web + packages/core + packages/ui) | Start with only Phase 1 needs; stub adapter/pipeline | ✓ |
| Full scaffold (all 5 packages with code) | Initialize everything upfront | |

**Auto-selected:** Minimal scaffold — Tauri deferred to Phase 5, pipeline deferred to Phase 2.

---

## Preview UI shell

| Option | Description | Selected |
|--------|-------------|----------|
| Debug page only | No real structure; throw-away HTML | |
| Real two-column layout (no polish) | Production-shaped component tree; styling added in Phase 4 | ✓ |

**Auto-selected:** Real layout shell — avoids restructuring in Phase 3/4.

---

## Cross-browser testing strategy

| Option | Description | Selected |
|--------|-------------|----------|
| Vitest (core units) + manual cross-browser verification | Fast unit tests for pure logic; manual fixtures for browser accuracy | ✓ |
| Playwright automated cross-browser | Full automation but high setup overhead for a spike | |
| Unit tests only | Skip browser testing in Phase 1 | |

**Auto-selected:** Vitest + manual fixtures — proportionate for a spike; Playwright deferred.

---

## RAST-02 external resource scope

| Option | Description | Selected |
|--------|-------------|----------|
| Warn-only | Surface warnings for all external resources; no inlining | |
| Warn-first + inline-where-easy | Inline same-origin fetch-able images; warn for cross-origin, fonts, external use | ✓ |
| Full inliner | Inline all external resources in Phase 1 | |

**Auto-selected:** Warn-first with easy inline — meets the requirement without over-engineering.

---

## Worker boundary scope

| Option | Description | Selected |
|--------|-------------|----------|
| Define message contract only (defer wire-up to Phase 2) | Type the RasterWorkerMessage interface; no actual worker yet | ✓ |
| Full worker with ImageBitmap transfer | Implement everything in Phase 1 | |

**Auto-selected:** Contract-first — encoder worker doesn't exist until Phase 2; wire-up there.

---

## Claude's Discretion

- Tailwind version: stable at scaffold time
- Vitest vs Jest: Vitest (ESM-native)
- Node version: >=20 LTS
- React error boundary topology
- Zustand setup deferred to Phase 3

## Deferred Ideas

- Playwright automation — Phase 4+
- Full resource inliner — Phase 3+
- Zero-copy ImageBitmap transfer — Phase 2
