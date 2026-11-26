import * as React from 'react';
import { Field } from '@base-ui/react/field';
import { cx } from '../cx.js';
import { Icon } from '../atoms/icon.js';
import { TextField, type TextFieldProps } from '../atoms/text-field.js';

export interface FormFieldProps extends TextFieldProps {
  /** The field's name, always visible. */
  label: React.ReactNode;
  /** One line of guidance under the control. */
  help?: React.ReactNode;
  /** Replaces the help line and marks the control invalid. Say what to do, not what went wrong. */
  error?: React.ReactNode;
  /** stacked: label above (default) · inline: label in a right-aligned column to the left, as in a settings form. */
  layout?: 'stacked' | 'inline';
  /** A control to wrap instead of the default TextField (a SearchField, a SegmentedControl…). */
  children?: React.ReactElement<Record<string, unknown>>;
}

function isPnTextInput(type: unknown): boolean {
  return (typeof type === 'object' || typeof type === 'function') && type !== null && 'pnTextInput' in type && Boolean((type as { pnTextInput?: boolean }).pnTextInput);
}

/** Molecule. Label + control (a TextField unless given one) + help or error, built on Base UI Field. */
export function FormField({ label, help, error, layout = 'stacked', children, className, disabled, ...fieldProps }: FormFieldProps) {
  const id = 'pn' + React.useId().replace(/:/g, '');
  const invalid = error != null;
  const noteId = id + '-note';
  let control: React.ReactElement;
  if (children) {
    // Pane's text inputs register with the Field themselves; anything else is labelled by reference.
    const native = isPnTextInput(children.type);
    control = native
      ? React.cloneElement(children, { invalid: invalid || undefined, disabled: children.props.disabled ?? disabled })
      : React.cloneElement(children, { 'aria-labelledby': id + '-label', 'aria-describedby': help != null || invalid ? noteId : undefined });
  } else {
    control = <TextField invalid={invalid} disabled={disabled} {...fieldProps} />;
  }
  return (
    <Field.Root invalid={invalid} disabled={disabled} className={cx('pn-formfield', 'pn-formfield--' + layout, className)}>
      <Field.Label id={id + '-label'} className="pn-formfield__label">
        {label}
      </Field.Label>
      <div className="pn-formfield__control">
        {control}
        {invalid ? (
          <Field.Error id={noteId} match className="pn-formfield__error">
            <Icon name="warning" size="sm" />
            <span>{error}</span>
          </Field.Error>
        ) : (
          help != null && (
            <Field.Description id={noteId} className="pn-formfield__help">
              {help}
            </Field.Description>
          )
        )}
      </div>
    </Field.Root>
  );
}
