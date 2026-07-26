import { PanelHead } from '../../components/ui.jsx';

/* ============================================================================
   The recipe rail.

   The cursor is non-destructive: clicking an earlier step keeps every later
   step, greyed rather than deleted. Only running a NEW operation from a parked
   cursor discards anything, and that path goes through a confirm.
   ========================================================================= */

export default function RecipeRail({ steps, cursor, datasetName, onSetCursor, onSaveWorkflow, dirty }) {
  const parked = cursor < steps.length - 1;
  const discarded = steps.slice(cursor + 1);

  return (
    <div className="pane">
      <PanelHead
        title={`Recipe · step ${cursor + 1} of ${steps.length}`}
        right={
          <button
            type="button"
            className="btn btn--primary btn--sm focusable"
            onClick={onSaveWorkflow}
            title="Save workflow: persist these steps only (no data) to replay later"
            disabled={!steps.length}
          >
            <span style={{ fontSize: 11 }}>⤓</span>Save workflow
          </button>
        }
      />

      <div style={{ flex: 1, overflowY: 'auto', padding: '6px 0' }}>
        <div
          className="mono"
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '2px 10px 6px', fontSize: 10, color: 'var(--fg-3)' }}
        >
          <span style={{ width: 11, textAlign: 'center' }}>◆</span>
          ORIGINAL · {datasetName}
        </div>

        {steps.length === 0 && (
          <div style={{ padding: '14px 12px', fontSize: 11, color: 'var(--fg-3)', lineHeight: 1.55, textAlign: 'center' }}>
            Operations you run — filter, cast, fillna, group_by — are recorded here as replayable steps.
          </div>
        )}

        {steps.map((s, i) => {
          const ahead = i > cursor;
          const atCursor = i === cursor;
          return (
            <button
              key={i}
              type="button"
              role="option"
              aria-selected={atCursor}
              className={`recipe__step focusable${atCursor ? ' is-cursor' : ''}`}
              title={ahead ? 'Move cursor forward to here (redo)' : atCursor ? 'Current position' : 'Move cursor back to here (non-destructive)'}
              onClick={() => onSetCursor(i)}
            >
              <span
                className="mono"
                style={{ fontSize: 10, width: 11, textAlign: 'center', color: atCursor ? 'var(--accent)' : ahead ? 'var(--fg-3)' : 'var(--fg-2)' }}
              >
                {atCursor ? '◉' : ahead ? '○' : '●'}
              </span>
              <span className="mono" style={{ fontSize: 10, color: 'var(--fg-3)', width: 12 }}>{i + 1}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 12, fontWeight: 500, color: ahead ? 'var(--fg-3)' : 'var(--fg-0)' }}>
                  {s.op}
                </span>
                <span
                  className="mono"
                  style={{
                    display: 'block',
                    fontSize: 11,
                    color: ahead ? 'var(--fg-3)' : 'var(--fg-2)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {s.detail}
                </span>
              </span>
            </button>
          );
        })}

        {parked && (
          <div className="recipe__parked">
            <div style={{ fontSize: 11, color: 'var(--q-mismatch)', fontWeight: 600, marginBottom: 2 }}>
              Cursor parked before end
            </div>
            <div style={{ fontSize: 11, color: 'var(--fg-1)', lineHeight: 1.4 }}>
              Running a new operation here will discard step{discarded.length > 1 ? 's' : ''}{' '}
              {cursor + 2}
              {discarded.length > 1 ? `–${steps.length}` : ''}.
            </div>
          </div>
        )}
      </div>

      <div className="pane-note">
        {dirty ? (
          <span style={{ color: 'var(--warn)' }}>Unsaved — {steps.length} step{steps.length === 1 ? '' : 's'} not yet in a workflow.</span>
        ) : (
          'Click any step to move the cursor — non-destructive; earlier steps stay.'
        )}
      </div>
    </div>
  );
}
