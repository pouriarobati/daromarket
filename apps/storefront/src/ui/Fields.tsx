import type { ComponentProps, ReactNode } from 'react';

type FieldDescription = {
  /** Caller supplies a unique stable ID, including when rendering collections. */
  id: string;
  label: string;
  help?: string;
  error?: string;
};

function descriptionIds(field: FieldDescription, existing?: string) {
  return (
    [existing, field.help && `${field.id}-help`, field.error && `${field.id}-error`]
      .filter(Boolean)
      .join(' ') || undefined
  );
}

function Description({ id, help, error }: FieldDescription) {
  return (
    <>
      {help && (
        <p className="ui-field-help" id={`${id}-help`}>
          {help}
        </p>
      )}
      {error && (
        <p className="ui-field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </>
  );
}

function Label({ id, label, required }: FieldDescription & { required?: boolean | undefined }) {
  return (
    <label className="ui-type-label" htmlFor={id}>
      {label}
      {required && <span> (الزامی)</span>}
    </label>
  );
}

// Choice and hidden/file controls need different semantics; they cannot accidentally
// enter the text-field abstraction. Input grammar and validation belong to the caller.
type TextInputType =
  'text' | 'email' | 'password' | 'tel' | 'url' | 'number' | 'date' | 'time' | 'search';
export type InputProps = Omit<ComponentProps<'input'>, 'id' | 'type' | 'children'> &
  FieldDescription & { type?: TextInputType };

export function Input({ label, help, error, className = '', type = 'text', ...props }: InputProps) {
  const field = { id: props.id, label, ...(help ? { help } : {}), ...(error ? { error } : {}) };
  return (
    <div className="ui-field">
      <Label {...field} required={props.required} />
      <input
        {...props}
        type={type}
        className={`ui-input ${className}`}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={descriptionIds(field, props['aria-describedby'])}
      />
      <Description {...field} />
    </div>
  );
}

export type SelectProps = Omit<ComponentProps<'select'>, 'id'> & FieldDescription;

export function Select({ label, help, error, className = '', children, ...props }: SelectProps) {
  const field = { id: props.id, label, ...(help ? { help } : {}), ...(error ? { error } : {}) };
  return (
    <div className="ui-field">
      <Label {...field} required={props.required} />
      <select
        {...props}
        className={`ui-input ${className}`}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={descriptionIds(field, props['aria-describedby'])}
      >
        {children}
      </select>
      <Description {...field} />
    </div>
  );
}

type ChoiceProps = Omit<ComponentProps<'input'>, 'id' | 'type' | 'children'> & FieldDescription;

function Choice({
  label,
  help,
  error,
  className = '',
  type,
  ...props
}: ChoiceProps & { type: 'checkbox' | 'radio' }) {
  const field = { id: props.id, label, ...(help ? { help } : {}), ...(error ? { error } : {}) };
  return (
    <div className="ui-field">
      <label className={`ui-choice ${className}`} htmlFor={props.id}>
        <input
          {...props}
          type={type}
          aria-invalid={error ? true : props['aria-invalid']}
          aria-describedby={descriptionIds(field, props['aria-describedby'])}
        />
        <span>
          {label}
          {props.required && <span> (الزامی)</span>}
        </span>
      </label>
      <Description {...field} />
    </div>
  );
}

export function Checkbox(props: ChoiceProps) {
  return <Choice {...props} type="checkbox" />;
}

export function Radio(props: ChoiceProps & { name: string; value: string }) {
  return <Choice {...props} type="radio" />;
}

/** Native fieldset/legend preserve radio and checkbox group relationships. */
export function Fieldset({
  legend,
  children,
  ...props
}: ComponentProps<'fieldset'> & { legend: ReactNode }) {
  return (
    <fieldset {...props}>
      <legend>{legend}</legend>
      {children}
    </fieldset>
  );
}
