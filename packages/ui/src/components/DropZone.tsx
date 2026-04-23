import { useState, useRef, useCallback, type ReactNode } from 'react';
import { Upload, Loader2 } from 'lucide-react';
import { RecentFilesList } from './RecentFilesList.js';
import { useProjectStore } from '../state/project-store.js';

interface DropZoneProps {
  onLoad: (markup: string, name?: string) => void;
  children?: ReactNode;
}

export function DropZone({ onLoad, children }: DropZoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const project = useProjectStore(s => s.project);

  const readFile = useCallback(
    (file: File) => {
      if (!file.name.endsWith('.svg') && file.type !== 'image/svg+xml') {
        setDropError('Please drop an SVG file (.svg)');
        return;
      }
      setDropError(null);
      const reader = new FileReader();
      reader.onload = () => {
        onLoad(reader.result as string, file.name);
      };
      reader.readAsText(file);
    },
    [onLoad],
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDragEnter = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    // Only clear if leaving the drop zone entirely (not entering a child)
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) readFile(file);
    },
    [readFile],
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) readFile(file);
      // Reset input so the same file can be re-selected
      e.target.value = '';
    },
    [readFile],
  );

  const handleOpenClick = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const isLoading = project.status === 'loading';
  const isError = project.status === 'error';

  return (
    <div
      role="region"
      aria-label="SVG drop zone"
      aria-dropeffect="copy"
      className={[
        'flex flex-1 flex-col items-center justify-center relative',
        isDragOver ? 'border-2 border-dashed border-sky-500 bg-sky-500/10' : '',
      ].join(' ')}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".svg"
        className="sr-only"
        onChange={handleFileChange}
        aria-hidden="true"
        tabIndex={-1}
      />

      {isLoading ? (
        <div className="flex items-center justify-center">
          <Loader2 className="animate-spin text-gray-600" size={32} />
        </div>
      ) : isError ? (
        <div
          role="alert"
          className="bg-gray-900 rounded-lg p-8 border border-red-900/50 max-w-md w-full"
        >
          <h2 className="text-red-400 text-base font-semibold">Could not load SVG</h2>
          <p className="text-gray-400 text-sm mt-2">
            {project.message || "The file doesn't appear to be a valid SVG. Check that it contains an <svg> root element and try again."}
          </p>
          <button
            onClick={handleOpenClick}
            className="mt-4 text-sm text-sky-400 hover:text-sky-300 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 rounded"
          >
            Try another file
          </button>
          {children}
        </div>
      ) : (
        <div className="flex flex-col items-center text-center">
          <Upload size={48} className="text-gray-600 mb-4" />
          <h2 className="text-base font-semibold text-gray-100">Drop an SVG here to start</h2>
          <p className="text-sm text-gray-400 mt-2">or click to open a file, or paste markup below</p>
          {dropError && (
            <p className="text-sm text-red-400 mt-2">{dropError}</p>
          )}
          <button
            onClick={handleOpenClick}
            className="mt-4 px-4 py-2 text-sm text-gray-100 bg-gray-800 hover:bg-gray-700 rounded-md focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950"
          >
            Open SVG…
          </button>
          <RecentFilesList />
          {children}
        </div>
      )}
    </div>
  );
}
