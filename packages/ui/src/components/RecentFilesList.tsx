import { X } from 'lucide-react';
import { useRecentFiles } from '../hooks/useRecentFiles.js';

export function RecentFilesList() {
  const { entries, open, remove, clearAll } = useRecentFiles();

  const visible = entries.slice(0, 5);
  if (visible.length === 0) return null;

  return (
    <div className="flex flex-col gap-2 mt-8 w-full max-w-sm mx-auto">
      <div className="flex items-center justify-between text-xs text-gray-500 uppercase tracking-wider px-1">
        <span>Recent</span>
        {visible.length >= 2 && (
          <button
            type="button"
            onClick={() => void clearAll()}
            className="text-xs text-gray-500 hover:text-gray-300 rounded px-1 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950"
          >
            Clear all
          </button>
        )}
      </div>
      {visible.map(entry => {
        const shortHash = entry.hash.slice(0, 4);
        return (
          <div key={entry.hash} className="relative flex items-center">
            <button
              type="button"
              onClick={() => void open(entry.hash)}
              aria-label={`Open ${entry.filename}`}
              className="flex items-center gap-2 w-full text-left px-3 py-2 min-h-[44px] rounded-md bg-gray-800 hover:bg-gray-700 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950"
            >
              <span className="text-sm text-gray-100 hover:text-sky-400 flex-1 truncate font-medium">
                {entry.filename}
              </span>
              <span className="text-xs text-gray-500 font-mono tabular-nums">{shortHash}</span>
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); void remove(entry.hash); }}
              aria-label={`Remove ${entry.filename} from recent files`}
              className="absolute right-2 inline-flex items-center justify-center w-7 h-7 text-gray-500 hover:text-red-400 rounded-md focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
