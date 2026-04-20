export interface DurationResult {
  duration: number; // seconds
  method: 'lcm' | 'fallback';
  warnings: string[];
}

/**
 * Parse a SMIL time value string into seconds.
 * Handles metric suffixes (s, ms, min), clock values (HH:MM:SS.fraction), and plain numbers.
 * Returns 0 for unrecognized or empty input.
 */
export function parseDuration(value: string): number {
  if (!value || value === 'indefinite' || value === 'media') return 0;

  // 1. Metric suffix: ms, s, min
  const metricMatch = /^(\d+(?:\.\d+)?)(ms|s|min)$/.exec(value);
  if (metricMatch) {
    const num = parseFloat(metricMatch[1]!);
    const unit = metricMatch[2]!;
    if (unit === 'ms') return num / 1000;
    if (unit === 's') return num;
    if (unit === 'min') return num * 60;
  }

  // 2. Clock value HH:MM:SS or HH:MM:SS.fraction
  const clockMatch = /^(\d+):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(value);
  if (clockMatch) {
    const h = parseInt(clockMatch[1]!, 10);
    const m = parseInt(clockMatch[2]!, 10);
    const s = parseFloat(clockMatch[3]!);
    return h * 3600 + m * 60 + s;
  }

  // 3. Plain number — treat as seconds
  const plainMatch = /^\d+(?:\.\d+)?$/.exec(value);
  if (plainMatch) {
    return parseFloat(value);
  }

  return 0;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function lcm(a: number, b: number): number {
  return (a / gcd(a, b)) * b;
}

/**
 * Detect the total animation duration of an SVG element.
 *
 * - LCM path: used when there are indefinite-repeat animations; time-boxed by timeoutMs and maxSeconds.
 * - Fallback path: longest (dur + begin) when no indefinite animations or LCM budget is exceeded.
 * - Final default: 5 seconds if no animations detected at all.
 */
export function detectDuration(
  svgEl: SVGSVGElement,
  opts: { timeoutMs?: number; maxSeconds?: number } = {},
): DurationResult {
  const { timeoutMs = 100, maxSeconds = 60 } = opts;
  const deadline = performance.now() + timeoutMs;

  const anims = svgEl.querySelectorAll('animate, animateTransform, animateMotion, set');

  const indefiniteDursMs: number[] = [];
  let longestFiniteMs = 0;

  for (const el of anims) {
    const dur = parseDuration(el.getAttribute('dur') ?? '');
    const begin = parseDuration(el.getAttribute('begin') ?? '0s');
    const repeatCount = el.getAttribute('repeatCount');
    if (dur <= 0) continue;

    if (repeatCount === 'indefinite') {
      // Apply 16ms floor — one frame at 60fps (pitfall 4)
      indefiniteDursMs.push(Math.max(Math.round(dur * 1000), 16));
    } else {
      const repeatDur = parseDuration(el.getAttribute('repeatDur') ?? '');
      const end =
        begin + (repeatDur > 0 ? repeatDur : dur * (Number(repeatCount) || 1));
      longestFiniteMs = Math.max(longestFiniteMs, Math.round(end * 1000));
    }
  }

  // Phase B: attempt LCM for indefinite animations
  if (indefiniteDursMs.length > 0) {
    let lcmMs = indefiniteDursMs[0]!;
    let overflow = false;

    for (let i = 1; i < indefiniteDursMs.length; i++) {
      if (performance.now() > deadline) {
        overflow = true;
        break;
      }
      lcmMs = lcm(lcmMs, indefiniteDursMs[i]!);
      if (lcmMs > maxSeconds * 1000) {
        overflow = true;
        break;
      }
    }

    if (!overflow) {
      return { duration: lcmMs / 1000, method: 'lcm', warnings: [] };
    }
  }

  // Phase C: fallback to longest dur+begin
  const allDursMs = [...indefiniteDursMs];
  const fallbackMs = Math.max(longestFiniteMs, ...allDursMs);
  const fallbackS = fallbackMs > 0 ? fallbackMs / 1000 : 5;

  const warnings =
    indefiniteDursMs.length > 0
      ? ['LCM computation exceeded budget or cap. Using longest animation duration as fallback.']
      : [];

  return {
    duration: Math.min(fallbackS, maxSeconds),
    method: 'fallback',
    warnings,
  };
}
