import { AlertTriangle } from 'lucide-react';
import type { ResourceWarning } from '@svg-exporter/core';

interface ResourceWarningBannerProps {
  warnings: ResourceWarning[];
}

export function ResourceWarningBanner({ warnings }: ResourceWarningBannerProps) {
  if (warnings.length === 0) return null;

  return (
    <div
      role="alert"
      aria-live="polite"
      className="rounded-md px-4 py-3 bg-amber-950/40 border border-amber-800/60 text-amber-400 text-sm flex items-start gap-2"
    >
      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      <span>
        Some external resources were removed to prevent canvas errors. Export may look different.
      </span>
    </div>
  );
}
