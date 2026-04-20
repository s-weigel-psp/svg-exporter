import {
  useProjectStore,
  useSvgLoader,
  DropZone,
  Preview,
  Scrubber,
  ResourceWarningBanner,
  RightColumnStub,
  PasteArea,
  ErrorBoundary,
} from '@svg-exporter/ui';

export default function App() {
  const project = useProjectStore(s => s.project);
  const { load } = useSvgLoader();

  const isReady = project.status === 'ready';

  return (
    <div className="flex h-screen bg-gray-950 text-gray-100 min-w-[1024px]">
      {/* Left column: SVG preview area */}
      <main className="flex flex-1 flex-col p-6 min-w-0">
        <ErrorBoundary>
          {/* Resource warning banner — only shown when warnings exist */}
          {isReady && project.resourceWarnings.length > 0 && (
            <ResourceWarningBanner warnings={project.resourceWarnings} />
          )}

          {/* Preview (when ready) or DropZone (when empty/loading/error) */}
          {isReady ? (
            <div className="flex flex-col flex-1 min-h-0">
              <Preview
                svgEl={project.svgEl}
                duration={project.duration}
                resourceWarnings={project.resourceWarnings}
              />
              <Scrubber svgEl={project.svgEl} duration={project.duration} />
            </div>
          ) : (
            <DropZone onLoad={load}>
              {/* PasteArea is rendered inside DropZone's empty state */}
              <PasteArea onLoad={(markup) => load(markup)} />
            </DropZone>
          )}
        </ErrorBoundary>
      </main>

      {/* Right column: controls stub (Phase 3 populates) */}
      <aside className="w-80 border-l border-gray-800 p-6 flex flex-col bg-gray-900">
        <RightColumnStub />
      </aside>
    </div>
  );
}
