/** The diamond on a line that every cutting app uses for keyframes. */
export default function KeyframeIcon() {
  return (
    <span className="anticon" aria-hidden>
      <svg
        viewBox="0 0 24 24"
        width="1em"
        height="1em"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M2.5 12h4.2" />
        <path d="M17.3 12h4.2" />
        <path d="M12 6.5 17.5 12 12 17.5 6.5 12 12 6.5Z" />
      </svg>
    </span>
  );
}
