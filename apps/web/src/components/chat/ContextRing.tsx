export function ContextRing({ fill }: { fill: number | null }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-3.5">
      <circle
        cx="8"
        cy="8"
        r="7"
        fill="none"
        stroke="currentColor"
        strokeDasharray={fill === null ? "2 2" : undefined}
      />
      {fill !== null && fill > 0 ? (
        <circle
          cx="8"
          cy="8"
          r="3"
          fill="none"
          stroke="currentColor"
          className="text-primary"
          strokeWidth="6"
          pathLength="100"
          strokeDasharray={`${fill} 100`}
          transform="rotate(-90 8 8)"
        />
      ) : null}
    </svg>
  );
}
