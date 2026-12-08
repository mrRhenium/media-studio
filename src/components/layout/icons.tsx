/** "More" icon: a circle with three dots. Draws in the text color, outlined or filled. */
export function MoreIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: "block" }}
    >
      <circle cx="12" cy="12" r="9.5" />
      {/* Dots cut out of the filled circle by drawing them in the nav background color. */}
      <g fill={filled ? "var(--nav-bg)" : "currentColor"} stroke="none">
        <circle cx="7.5" cy="12" r="1.5" />
        <circle cx="12" cy="12" r="1.5" />
        <circle cx="16.5" cy="12" r="1.5" />
      </g>
    </svg>
  );
}
