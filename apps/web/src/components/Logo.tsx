/** Torre geométrica propia; usa `currentColor` para adaptarse a cada tema. Decorativa: el nombre va en texto al lado. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M8 27v-3h2.5V14H8V6h4v3h2.5V6h3v3H20V6h4v8h-2.5v10H24v3zM13 14v2h6v-2z"
      />
    </svg>
  );
}
