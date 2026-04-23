import { useEffect, useRef } from 'react';
import { HexColorPicker, HexColorInput } from 'react-colorful';
import { X } from 'lucide-react';

interface ColorPickerPopoverProps {
  tokenLabel: string;
  color: string;
  onChange: (hex: string) => void;
  onClose: () => void;
}

export function ColorPickerPopover({
  tokenLabel,
  color,
  onChange,
  onClose,
}: ColorPickerPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Focus the close button on mount so keyboard users have a predictable landing spot.
  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  // Escape closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Click-outside closes
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    // Defer one tick so the swatch click that opened us doesn't immediately close us
    const id = setTimeout(() => document.addEventListener('pointerdown', onPointerDown), 0);
    return () => {
      clearTimeout(id);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onClose]);

  // Focus trap — simple forward/backward Tab cycle between the focusables.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !popoverRef.current) return;
      const focusables = popoverRef.current.querySelectorAll<HTMLElement>(
        'button, input, [tabindex]:not([tabindex="-1"])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={`Edit color for ${tokenLabel}`}
      className="absolute top-full z-50 mt-2 right-0 bg-gray-900 border border-gray-800 rounded-md shadow-xl p-3"
    >
      <HexColorPicker color={color} onChange={onChange} />
      <div className="flex items-center gap-2 mt-3">
        <HexColorInput
          color={color}
          onChange={onChange}
          prefixed
          aria-label={`Hex value for ${tokenLabel}`}
          className="w-24 bg-gray-800 border border-gray-700 rounded-md text-xs text-gray-100 px-2 py-2 font-mono tabular-nums focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
        />
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="Close color picker"
          className="ml-auto inline-flex items-center justify-center w-7 h-7 rounded text-gray-400 hover:text-gray-100 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
