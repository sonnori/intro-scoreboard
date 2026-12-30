import './Field.css';

/**
 * A labelled control.
 *
 * The label is always rendered, even when it is only for a screen reader —
 * `hint` carries the sentence a person reads, `label` carries what the thing
 * is. The old app had placeholders doing both jobs, which meant the moment
 * somebody typed, the page forgot what the box was for.
 */
export function Field({ label, hint, id, children, class: cls = '', labelHidden = false }) {
  return (
    <div class={`field ${cls}`}>
      <label class={labelHidden ? 'sr' : 'field__label'} for={id}>
        {label}
      </label>
      {children}
      {hint ? <p class="field__hint">{hint}</p> : null}
    </div>
  );
}

export function Input({ class: cls = '', ...rest }) {
  return <input class={`input ${cls}`} {...rest} />;
}

export function Select({ class: cls = '', children, ...rest }) {
  return (
    <select class={`input input--select ${cls}`} {...rest}>
      {children}
    </select>
  );
}

/** A switch that says what it is for, not just that it is on. */
export function Toggle({ id, label, checked, onChange, hint }) {
  return (
    <div class="toggle">
      <input
        class="toggle__box"
        type="checkbox"
        id={id}
        checked={checked}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />
      <label class="toggle__label" for={id}>
        <span>{label}</span>
        {hint ? <span class="toggle__hint">{hint}</span> : null}
      </label>
    </div>
  );
}
