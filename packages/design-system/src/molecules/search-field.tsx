import * as React from 'react';
import { cx } from '../cx.js';
import { TextField, type TextFieldProps } from '../atoms/text-field.js';
import { Button } from '../atoms/button.js';
import { Kbd } from '../atoms/kbd.js';

export interface SearchFieldProps extends Omit<TextFieldProps, 'icon' | 'trailing' | 'value' | 'defaultValue' | 'type'> {
  value?: string;
  defaultValue?: string;
  /** Called with the new text on every change, on clear and on Escape. */
  onValueChange?: (value: string) => void;
  /** Keycaps shown while the field is empty, e.g. ['⌘', 'K']. The consumer binds the shortcut. */
  shortcut?: string[];
}

type MarkedTextInput<T> = T & { pnTextInput?: boolean };

/** Molecule. TextField + search Icon + a clear Button (or a Kbd hint while empty). */
export const SearchField: MarkedTextInput<React.ForwardRefExoticComponent<SearchFieldProps & React.RefAttributes<HTMLInputElement>>> = React.forwardRef<
  HTMLInputElement,
  SearchFieldProps
>(function SearchField(
  { value, defaultValue, onValueChange, onChange, onKeyDown, shortcut, placeholder = 'Search', className, size = 'md', ...rest },
  forwarded,
) {
  const inner = React.useRef<HTMLInputElement>(null);
  React.useImperativeHandle(forwarded, () => inner.current as HTMLInputElement);
  const [own, setOwn] = React.useState(defaultValue ?? '');
  const controlled = value !== undefined;
  const text = controlled ? value : own;
  const set = (next: string) => {
    if (!controlled) setOwn(next);
    onValueChange?.(next);
  };
  const trailing = text ? (
    <Button
      variant="plain"
      size="sm"
      icon="close"
      iconOnly
      className="size-4.5! rounded-full! text-label-secondary! [&_svg]:size-3! [&_svg]:stroke-[2]"
      onClick={() => {
        set('');
        inner.current?.focus();
      }}
    >
      Clear search
    </Button>
  ) : shortcut ? (
    <Kbd keys={shortcut} />
  ) : null;
  return (
    <TextField
      ref={inner}
      type="search"
      size={size}
      icon="search"
      placeholder={placeholder}
      shape="pill"
      slot="search-field"
      className={cx('pl-2 pr-1.25 [&>input]:pl-0.5', className)}
      value={text}
      onChange={(e) => {
        set(e.target.value);
        onChange?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && text) {
          e.preventDefault();
          set('');
        }
        onKeyDown?.(e);
      }}
      trailing={trailing}
      {...rest}
    />
  );
});

SearchField.pnTextInput = true;
