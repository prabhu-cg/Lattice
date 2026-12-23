export const roles = ['Product designer', 'Design-system engineer', 'Frontend developer', 'UX architect', 'Design-system lead', 'Product team', 'Other'];
export const interests = ['Creating a new design system', 'Importing an existing system', 'Component specifications', 'Validation', 'Documentation', 'AI and MCP integration'];

export const limits = { name: 100, email: 254, organisation: 120, message: 1000 };

export interface EarlyAccess {
  name: string;
  email: string;
  role: string;
  organisation: string;
  interest: string;
  message: string;
  consent: boolean;
}

export type Errors = Partial<Record<keyof EarlyAccess, string>>;

export function validate(data: EarlyAccess): Errors {
  const errors: Errors = {};
  if (!data.name.trim()) errors.name = 'Enter your name.';
  else if (data.name.length > limits.name) errors.name = `Keep your name under ${limits.name} characters.`;
  const email = data.email.trim();
  if (!email) errors.email = 'Enter your work email.';
  else if (email.length > limits.email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter an email address like name@company.com.';
  if (!roles.includes(data.role)) errors.role = 'Choose your role.';
  if (data.organisation.length > limits.organisation) errors.organisation = `Keep this under ${limits.organisation} characters.`;
  if (!interests.includes(data.interest)) errors.interest = 'Choose your primary interest.';
  if (data.message.length > limits.message) errors.message = `Keep your message under ${limits.message} characters.`;
  if (!data.consent) errors.consent = 'Tick the box so we may contact you about early access.';
  return errors;
}

export function mailtoHref(to: string, data: EarlyAccess): string {
  const body = [
    `Name: ${data.name.trim()}`,
    `Work email: ${data.email.trim()}`,
    `Role: ${data.role}`,
    `Organisation: ${data.organisation.trim() || '-'}`,
    `Primary interest: ${data.interest}`,
    `Message: ${data.message.trim() || '-'}`,
    '',
    'I agree to be contacted about Lattice early access.',
  ].join('\r\n');
  return `mailto:${to}?subject=${encodeURIComponent('Lattice early access')}&body=${encodeURIComponent(body)}`;
}
