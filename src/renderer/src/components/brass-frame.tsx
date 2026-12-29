const SCALLOPS = 5;
const EDGE = 28;
const RADIUS = (1000 - 2 * EDGE) / SCALLOPS / 2;

/** The picture frame around Harmony: brass, with a scalloped inner edge. */
const PATH = (() => {
  let path = `M0 0H1000V1000H0ZM${EDGE} ${EDGE}`;
  const sides = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const;
  for (const [x, y] of sides) {
    const turn = x === 0 ? 90 : 0;
    const arc = `a${RADIUS} ${RADIUS * 0.42} ${turn} 0 1 ${x * 2 * RADIUS} ${y * 2 * RADIUS}`;
    path += arc.repeat(SCALLOPS);
  }
  return `${path}Z`;
})();

const BRASS = [
  [0, '#f3dc97'],
  [0.2, '#a97f35'],
  [0.42, '#e3bf6b'],
  [0.6, '#8d6526'],
  [0.8, '#dcb45c'],
  [1, '#7c5520'],
] as const;

export function BrassFrame() {
  return (
    <svg viewBox="0 0 1000 1000" aria-hidden="true" className="absolute size-full">
      <linearGradient id="brass" x2="1" y2="1">
        {BRASS.map(([offset, color]) => (
          <stop key={offset} offset={offset} stopColor={color} />
        ))}
      </linearGradient>
      <path d={PATH} transform="translate(9 14)" fill="#0007" />
      <path d={PATH} fill="url(#brass)" stroke="#fbe9b4" strokeWidth="3" />
      <path
        d="M0 0L52 52M1000 0L948 52M0 1000L52 948M1000 1000L948 948"
        stroke="#5c3f14"
        strokeWidth="3"
      />
      <rect x="3" y="3" width="994" height="994" fill="none" stroke="#6d4b1a" strokeWidth="6" />
    </svg>
  );
}
