import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

const DISMISS_MS = 6000;

export function QuotaToast() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onQuota = () => {
      setVisible(true);
    };
    window.addEventListener('svg-exporter:quota-pruned', onQuota);
    return () => window.removeEventListener('svg-exporter:quota-pruned', onQuota);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const id = setTimeout(() => setVisible(false), DISMISS_MS);
    return () => clearTimeout(id);
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 right-4 z-50 max-w-sm bg-gray-900 border border-amber-900/50 rounded-md p-3 shadow-xl flex items-start gap-2"
    >
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-400" />
      <div className="flex-1">
        <p className="text-sm font-semibold text-amber-400">Storage full — oldest entries pruned</p>
        <p className="text-xs text-gray-400 mt-1">
          Your oldest 20 customization records were removed to make room. Current customizations are saved.
        </p>
      </div>
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label="Dismiss notification"
        className="text-gray-500 hover:text-gray-100 rounded focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
      >
        <X size={14} />
      </button>
    </div>
  );
}
