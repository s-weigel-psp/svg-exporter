import { useProjectStore } from '../state/project-store.js';

export function RightColumnStub() {
  const status = useProjectStore(s => s.project.status);
  const isReady = status === 'ready';

  return (
    <div className="flex flex-col items-center justify-center h-full text-center">
      {isReady ? (
        <>
          <p className="text-gray-300 text-sm font-medium">SVG loaded</p>
          <p className="text-gray-600 text-xs mt-1">Customization coming in Phase 3</p>
        </>
      ) : (
        <>
          <p className="text-gray-400 text-sm">No SVG loaded</p>
          <p className="text-gray-600 text-xs mt-1">Load an SVG to get started</p>
        </>
      )}
    </div>
  );
}
