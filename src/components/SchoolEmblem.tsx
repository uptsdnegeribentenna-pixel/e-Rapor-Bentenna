export function SchoolEmblem({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M32 5L54 13V30C54 44.5 44.5 54.8 32 59C19.5 54.8 10 44.5 10 30V13L32 5Z"
        stroke="currentColor"
        strokeWidth="2.5"
        fill="currentColor"
        fillOpacity="0.06"
      />
      <path
        d="M19 24.5C23 23.2 28 24 32 26.5C36 24 41 23.2 45 24.5V41.5C41 40.2 36 41 32 43.5C28 41 23 40.2 19 41.5V24.5Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M32 26.5V43.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M32 13L33.9 17.1L38.4 17.7L35.1 20.8L35.9 25.2L32 23.1L28.1 25.2L28.9 20.8L25.6 17.7L30.1 17.1L32 13Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}
