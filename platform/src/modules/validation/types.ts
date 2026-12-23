export type Severity = 'error' | 'warning';
export type DocumentKind = 'Workspace' | 'DesignSystem' | 'TokenCollection' | 'Component' | 'Bundle';

export interface Issue {
  /** Stable rule identifier, safe to match on. */
  code: string;
  severity: Severity;
  message: string;
  /** JSON Pointer into the validated input. */
  path: string;
}

export interface ValidationReport {
  /** True when there are no errors. Warnings do not fail validation. */
  valid: boolean;
  issues: Issue[];
}
