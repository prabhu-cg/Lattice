import type { ReactNode } from 'react';

type Size = 'sm' | 'md';

/** A labelled text field. */
export interface TextFieldProps extends Base {
  /** Visible name. */
  label: string;
  /** @default 'md' */
  size?: Size;
  invalid?: boolean;
  maxLength?: number;
  hint?: ReactNode;
  onChange?(value: string): void;
  options?: { value: string }[];
}
