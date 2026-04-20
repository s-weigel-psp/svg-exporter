# Cross-Browser Rasterization Results

**Phase 1 validation gate** — per D-08. Fill in after manual testing.

## Test Protocol

For each fixture, load in the app, seek to the listed frame times, and export a canvas PNG from DevTools:
1. Open DevTools → Console
2. Run: `hashCanvas(document.querySelector('canvas'))` (helper available via app's debug export)
3. Record hash per browser per frame time

## Fixture Results

### simple-spin.svg (single animation, 3s indefinite)

| Frame time | Chrome hash | Firefox hash | Safari hash | PASS? |
|------------|-------------|--------------|-------------|-------|
| t = 0.0s   | _pending_   | _pending_    | _pending_   | ⬜ |
| t = 1.5s   | _pending_   | _pending_    | _pending_   | ⬜ |
| t = 2.9s   | _pending_   | _pending_    | _pending_   | ⬜ |

### compound-lcm.svg (3 animations, LCM = 12s)

| Frame time | Chrome hash | Firefox hash | Safari hash | PASS? |
|------------|-------------|--------------|-------------|-------|
| t = 0.0s   | _pending_   | _pending_    | _pending_   | ⬜ |
| t = 6.0s   | _pending_   | _pending_    | _pending_   | ⬜ |
| t = 11.9s  | _pending_   | _pending_    | _pending_   | ⬜ |

### Idempotency check (same t → same hash, same browser)

| Fixture | t | Hash 1 | Hash 2 | PASS? |
|---------|---|--------|--------|-------|
| simple-spin | 1.5s | _pending_ | _pending_ | ⬜ |
| compound-lcm | 6.0s | _pending_ | _pending_ | ⬜ |

## Summary

- [ ] Idempotency: two renders at same t → identical hash on Chrome
- [ ] Idempotency: two renders at same t → identical hash on Firefox
- [ ] Idempotency: two renders at same t → identical hash on Safari (or WebKitGTK)
- [ ] Cross-browser: same t → same hash across all three engines

**Tester:** _____  
**Date:** _____  
**Chrome version:** _____  
**Firefox version:** _____  
**Safari/WebKit version:** _____
