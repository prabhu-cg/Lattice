import { ArrowRight } from 'lucide-react';
import { href } from '../../lib/url';

interface Props {
  to: string;
  children: React.ReactNode;
  variant?: 'primary' | 'outline';
  small?: boolean;
  arrow?: boolean;
  className?: string;
}

export function ButtonLink({ to, children, variant = 'primary', small, arrow, className = '' }: Props) {
  return (
    <a className={`btn btn--${variant}${small ? ' btn--sm' : ''} ${className}`.trim()} href={href(to)}>
      {children}
      {arrow && <ArrowRight size={18} aria-hidden="true" />}
    </a>
  );
}
