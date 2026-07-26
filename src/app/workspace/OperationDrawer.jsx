import { useEffect, useMemo, useState } from 'react';
import { Drawer, Switch, TypeBadge } from '../../components/ui.jsx';
import { AGG_FNS, opSchema, previewCall } from '../../api/operations.js';

/* ============================================================================
   The Operation drawer.

   Every form in here is generated from the operation's parameter schema — no
   operation gets a bespoke form. Add an op to operations.js with the right
   field kinds and it becomes fully usable without touching this file.
   ========================================================================= */

export default function OperationDrawer({ op, column, columns, onCancel, onRun, busy }) {
  const schema = useMemo(() => (op ? opSchema(op, column, columns) : null), [op, column, columns]);
  const [values, setValues] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (!schema) return;
    const v = {};
    schema.fields.forEach((f) => {
      v[f.name] = f.value;
    });
    setValues(v);
    setError('');
  }, [schema]);

  if (!schema) return null;

  const set = (name, value) => setValues((v) => ({ ...v, [name]: value }));

  const missing = schema.fields.filter(
    (f) => f.required && (values[f.name] === '' || values[f.name] === undefined || (Array.isArray(values[f.name]) && !values[f.name].length))
  );

  const submit = async () => {
    if (missing.length) {
      setError(`${missing[0].label} is required.`);
      return;
    }
    try {
      await onRun(op, values);
    } catch (e) {
      setError(e.message || 'That operation could not run.');
    }
  };

  return (
    <Drawer open onClose={onCancel} labelledBy="opdrawer-title">
      <div className="opdrawer__head">
        <span id="opdrawer-title" style={{ fontSize: 13, fontWeight: 600 }}>Operation</span>
        <button type="button" className="icon-btn icon-btn--sm focusable" onClick={onCancel} aria-label="Close">✕</button>
      </div>

      <div className="opdrawer__intro">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <span className="mono" style={{ fontSize: 14, fontWeight: 600 }}>{op}</span>
          <span className={`pill ${schema.terminal ? 'pill--terminal' : 'pill--chainable'}`}>
            {schema.terminal ? 'TERMINAL' : 'CHAINABLE'}
          </span>
        </div>
        <p style={{ fontSize: 12, color: 'var(--fg-2)', lineHeight: 1.45, margin: 0 }}>{schema.desc}</p>
      </div>

      <div className="opdrawer__fields">
        <div className="mono" style={{ fontSize: 10, color: 'var(--fg-3)', letterSpacing: '0.04em' }}>
          FORM GENERATED FROM OPERATION SCHEMA
        </div>

        {schema.fields.map((f) => (
          <Field key={f.name} field={f} value={values[f.name]} values={values} columns={columns} onChange={(v) => set(f.name, v)} />
        ))}

        {!schema.fields.length && (
          <p style={{ fontSize: 12, color: 'var(--fg-2)' }}>This operation takes no parameters.</p>
        )}

        <div aria-live="polite">
          {error && (
            <div
              className="shake"
              style={{
                padding: '9px 11px',
                borderRadius: 7,
                border: '1px solid var(--q-mismatch)',
                background: 'color-mix(in oklab, var(--q-mismatch) 9%, transparent)',
                color: 'var(--q-mismatch)',
                fontSize: 12,
              }}
            >
              {error}
            </div>
          )}
        </div>
      </div>

      <div className="opdrawer__foot">
        <div className="opfield__preview selectable">{previewCall(op, values)}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn--secondary btn--md focusable" style={{ flex: 1, justifyContent: 'center' }} onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary btn--md focusable"
            style={{ flex: 2, justifyContent: 'center' }}
            onClick={submit}
            disabled={busy}
          >
            {busy && <span className="spinner" />}
            Run {op}
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center', marginTop: 8, fontSize: 11, color: 'var(--fg-3)' }}>
          {schema.terminal ? '○ Produces a read-only result — not recorded' : '✓ Records as a step in the recipe'}
        </div>
      </div>
    </Drawer>
  );
}

/* ---------------------------------------------------------------------------
   Field kinds
   ------------------------------------------------------------------------ */

function Field({ field: f, value, values, columns, onChange }) {
  const disabled = typeof f.disabledWhen === 'function' && f.disabledWhen(values);

  return (
    <div>
      <div className="opfield__label">
        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--fg-0)' }}>{f.label}</span>
        {f.required && <span style={{ color: 'var(--accent)', fontSize: 11 }} aria-hidden="true">*</span>}
        <span style={{ flex: 1 }} />
        <span
          className="mono"
          style={{ fontSize: 9, color: 'var(--fg-3)', background: 'var(--bg-3)', padding: '1px 5px', borderRadius: 3 }}
        >
          {f.kindLabel}
        </span>
      </div>

      {f.kind === 'single' && <ColumnSelect columns={columns} value={value} onChange={onChange} />}

      {f.kind === 'multi' && <ColumnChips columns={columns} value={value || []} onChange={onChange} />}

      {f.kind === 'enum' && (
        <select
          className="opfield__control focusable mono"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{ height: 30, cursor: 'pointer' }}
        >
          {f.options.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
      )}

      {(f.kind === 'number' || f.kind === 'text') && (
        <div className="opfield__control" style={disabled ? { background: 'var(--bg-1)', opacity: 0.6 } : undefined}>
          <input
            className="opfield__input focusable"
            type={f.kind === 'number' ? 'number' : 'text'}
            value={value ?? ''}
            disabled={disabled}
            placeholder={disabled ? '—' : ''}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      )}

      {f.kind === 'expr' && (
        <div className="opfield__control" style={{ background: 'var(--bg-0)' }}>
          <span className="mono" style={{ fontSize: 11, color: 'var(--t-float)', fontWeight: 600 }}>ƒx</span>
          <input className="opfield__input focusable" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
        </div>
      )}

      {f.kind === 'bool' && <Switch checked={!!value} onChange={onChange} label={value ? 'On' : 'Off'} />}

      {f.kind === 'agg' && <AggList columns={columns} value={value || []} onChange={onChange} />}

      {f.help && !disabled && (
        <div style={{ fontSize: 11, color: 'var(--fg-2)', marginTop: 6, lineHeight: 1.45 }}>{f.help}</div>
      )}
      {f.help && disabled && (
        <div style={{ fontSize: 11, color: 'var(--fg-3)', marginTop: 6, lineHeight: 1.45 }}>{f.help}</div>
      )}
    </div>
  );
}

function ColumnSelect({ columns, value, onChange }) {
  const col = columns.find((c) => c.key === value);
  return (
    <label className="opfield__control" style={{ position: 'relative' }}>
      {col && <TypeBadge type={col.type} />}
      <select
        className="focusable mono"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        style={{
          flex: 1,
          height: 28,
          background: 'transparent',
          border: 'none',
          outline: 'none',
          color: 'var(--fg-0)',
          fontSize: 12,
          cursor: 'pointer',
          minWidth: 0,
        }}
      >
        {columns.map((c) => (
          <option key={c.key} value={c.key}>{c.key}</option>
        ))}
      </select>
    </label>
  );
}

function ColumnChips({ columns, value, onChange }) {
  const [adding, setAdding] = useState(false);
  const remaining = columns.filter((c) => !value.includes(c.key));
  return (
    <div
      className="opfield__control"
      style={{ flexWrap: 'wrap', padding: '5px 6px', cursor: 'default', alignItems: 'center', gap: 6 }}
    >
      {value.map((k) => {
        const c = columns.find((x) => x.key === k);
        return (
          <span key={k} className="opfield__chip">
            {c && <TypeBadge type={c.type} />}
            <span className="mono" style={{ fontSize: 11 }}>{k}</span>
            <button
              type="button"
              className="focusable"
              aria-label={`Remove ${k}`}
              onClick={() => onChange(value.filter((x) => x !== k))}
              style={{ color: 'var(--fg-3)', fontSize: 12, padding: '0 2px', cursor: 'pointer' }}
            >
              ×
            </button>
          </span>
        );
      })}

      {adding && remaining.length > 0 ? (
        <select
          autoFocus
          className="focusable mono"
          style={{ height: 22, background: 'var(--bg-3)', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: 11, color: 'var(--fg-0)' }}
          onChange={(e) => {
            if (e.target.value) onChange([...value, e.target.value]);
            setAdding(false);
          }}
          onBlur={() => setAdding(false)}
          defaultValue=""
        >
          <option value="" disabled>choose…</option>
          {remaining.map((c) => (
            <option key={c.key} value={c.key}>{c.key}</option>
          ))}
        </select>
      ) : (
        remaining.length > 0 && (
          <button
            type="button"
            className="focusable"
            style={{ fontSize: 11, color: 'var(--fg-3)', padding: '0 4px', cursor: 'pointer' }}
            onClick={() => setAdding(true)}
          >
            ＋ add column
          </button>
        )
      )}
    </div>
  );
}

function AggList({ columns, value, onChange }) {
  const numeric = columns.filter((c) => c.type === 'int' || c.type === 'float');
  const pool = numeric.length ? numeric : columns;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {value.map((a, i) => {
        const c = columns.find((x) => x.key === a.column);
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <label className="opfield__control" style={{ flex: 1, height: 28 }}>
              {c && <TypeBadge type={c.type} />}
              <select
                className="focusable mono"
                value={a.column}
                onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, column: e.target.value } : x)))}
                style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--fg-0)', fontSize: 11, minWidth: 0 }}
              >
                {columns.map((x) => (
                  <option key={x.key} value={x.key}>{x.key}</option>
                ))}
              </select>
            </label>
            <select
              className="opfield__control focusable mono"
              value={a.fn}
              onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, fn: e.target.value } : x)))}
              style={{ width: 96, height: 28, color: 'var(--accent)', fontSize: 11 }}
            >
              {AGG_FNS.map((fn) => (
                <option key={fn} value={fn}>{fn}</option>
              ))}
            </select>
            <button
              type="button"
              className="focusable"
              aria-label="Remove aggregation"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
              style={{ color: 'var(--fg-3)', fontSize: 13, cursor: 'pointer' }}
            >
              ×
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="focusable"
        style={{ fontSize: 11, color: 'var(--fg-3)', cursor: 'pointer', textAlign: 'left' }}
        onClick={() => onChange([...value, { column: pool[0]?.key, fn: 'mean' }])}
      >
        ＋ add aggregation
      </button>
    </div>
  );
}
