import {
  useProjectStore,
  useSvgLoader,
  useCustomizationsPersistence,
  DropZone,
  Preview,
  Scrubber,
  ResourceWarningBanner,
  ExportPanel,
  CustomizationPanel,
  QuotaToast,
  PasteArea,
  ErrorBoundary,
} from '@svg-exporter/ui';

export default function App() {
  const project = useProjectStore(s => s.project);
  const { load } = useSvgLoader();
  useCustomizationsPersistence(); // mount once — owns the store<->adapter subscription

  const isReady = project.status === 'ready';

  return (
    <div className="flex h-screen bg-gray-950 text-gray-100 min-w-[1024px]">
      {/* Left column: SVG preview area */}
      <main className="flex flex-1 flex-col p-6 min-w-0">
        <ErrorBoundary>
          {isReady && project.resourceWarnings.length > 0 && (
            <ResourceWarningBanner warnings={project.resourceWarnings} />
          )}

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
              <PasteArea onLoad={(markup) => load(markup)} />
            </DropZone>
          )}
        </ErrorBoundary>
      </main>

      {/* Right column: customization + export controls (single scrollable column) */}
      <aside className="w-80 border-l border-gray-800 bg-gray-900 flex flex-col overflow-y-auto">
        <CustomizationPanel />
        <div className="flex-1">
          <ExportPanel />
        </div>
      </aside>

      {/* App-level quota notification */}
      <QuotaToast />
    </div>
  );
}
