/** The Lattice mark: four cells of one diamond lattice. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M16 1.5 22.5 8 16 14.5 9.5 8Z" fill="var(--secondary-accent)" />
      <path d="M8 9.5 14.500 16 8 22.5 1.5 16Z" fill="var(--primary)" />
      <path d="M24 9.5 30.500 16 24 22.5 17.500 16Z" fill="var(--orange)" />
      <path d="M16 17.500 22.500 24 16 30.500 9.500 24Z" fill="var(--foreground)" />
    </svg>
  );
}
