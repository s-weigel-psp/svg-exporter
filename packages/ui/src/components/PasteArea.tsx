import { useState, useRef, useCallback } from 'react';

interface PasteAreaProps {
  onLoad: (markup: string) => void;
}

export function PasteArea({ onLoad }: PasteAreaProps) {
  const [value, setValue] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const text = e.clipboardData.getData('text');
      if (text) {
        onLoad(text);
      }
    },
    [onLoad],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const text = e.target.value;
      setValue(text);

      if (debounceRef.current !== null) {
        clearTimeout(debounceRef.current);
      }

      if (text.toLowerCase().startsWith('<svg')) {
        debounceRef.current = setTimeout(() => {
          onLoad(text);
        }, 300);
      }
    },
    [onLoad],
  );

  return (
    <textarea
      value={value}
      onChange={handleChange}
      onPaste={handlePaste}
      placeholder="Paste SVG markup here…"
      className="mt-6 w-full max-w-md bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 resize-y min-h-[80px]"
    />
  );
}
