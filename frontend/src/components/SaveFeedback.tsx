// Keep failed saving visible in both the library and cooking views.
// Export preserves the current in-memory work before a session/conflict reload.
export default function SaveFeedback({
  error,
  requiresReload,
  saving,
  retry,
  onExport,
}: {
  error: string;
  requiresReload: boolean;
  saving: boolean;
  retry: () => Promise<boolean>;
  onExport: () => void;
}) {
  if (!error) return null;
  return (
    <section
      className="sync-error"
      role="alert"
      aria-label="Saving needs attention"
    >
      <p>{error}</p>
      {requiresReload && (
        <p>
          Export your unsaved changes, then reload to restore your account
          connection.
        </p>
      )}
      <div>
        <button
          className="btn secondary"
          disabled={requiresReload || saving}
          onClick={() => void retry()}
        >
          {saving ? "Trying to save…" : "Retry saving"}
        </button>
        <button className="btn secondary" onClick={onExport}>
          Export unsaved backup
        </button>
        <button
          className="btn text"
          onClick={() => {
            if (
              window.confirm(
                "Reload your account? Export a backup first. Unsaved changes will be lost.",
              )
            )
              window.location.reload();
          }}
        >
          Reload account
        </button>
      </div>
    </section>
  );
}
