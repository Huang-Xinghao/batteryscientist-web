type NavigationName = 'projects' | 'paradigms' | 'resources' | 'laboratory' | 'settings';

/** A consistent set of thin-line research symbols for the workspace rail. */
export function NavigationIcon({ name }: { name: NavigationName }) {
  return (
    <svg
      className="navigation-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'projects' && (
        <>
          <rect x="3" y="3" width="6" height="6" rx="1.5" />
          <rect x="15" y="15" width="6" height="6" rx="1.5" />
          <path d="M9 6h6a3 3 0 0 1 3 3v6M6 9v6a3 3 0 0 0 3 3h6" />
          <circle cx="18" cy="6" r="2" />
          <circle cx="6" cy="18" r="2" />
        </>
      )}
      {name === 'paradigms' && (
        <>
          <path d="M12 5.5C9 3.5 5 3.5 2.5 4.5v14c3-1 6.5-.5 9.5 1.5 3-2 6.5-2.5 9.5-1.5v-14C19 3.5 15 3.5 12 5.5ZM12 5.5V20M6 8.5c1.2 0 2.2.3 3 .7M6 12c1.2 0 2.2.3 3 .7M15 9.2c.8-.4 1.8-.7 3-.7M15 12.7c.8-.4 1.8-.7 3-.7" />
        </>
      )}
      {name === 'resources' && (
        <>
          <path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5" />
        </>
      )}
      {name === 'laboratory' && (
        <>
          <path d="M9 3h6M10 3v6l-6 10a1.3 1.3 0 0 0 1.1 2h13.8a1.3 1.3 0 0 0 1.1-2L14 9V3M7 15h10" />
          <circle cx="11" cy="17.5" r=".6" fill="currentColor" stroke="none" />
        </>
      )}
      {name === 'settings' && (
        <>
          <path d="M4 7h16M4 17h16" />
          <rect x="8" y="4" width="4" height="6" rx="1.5" fill="var(--rail)" />
          <rect x="14" y="14" width="4" height="6" rx="1.5" fill="var(--rail)" />
        </>
      )}
    </svg>
  );
}
