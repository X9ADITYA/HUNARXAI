const HALF_W = 38;
const HALF_H = 25;

/** The point on the edge of a box, on the way to somewhere else. */
function edge(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const scale = Math.min(HALF_W / (Math.abs(dx) || 1e-6), HALF_H / (Math.abs(dy) || 1e-6));
  return { x: from.x + dx * scale, y: from.y + dy * scale };
}

function path(link, boxes) {
  const from = boxes.find((box) => box.id === link.from);
  const to = boxes.find((box) => box.id === link.to);
  if (link.curved) {
    const low = Math.max(from.y, to.y) + HALF_H;
    return `M ${from.x} ${low} C ${from.x} ${low + 80}, ${to.x} ${low + 80}, ${to.x} ${low + 4}`;
  }
  const a = edge(from, to);
  const b = edge(to, from);
  const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return `M ${a.x} ${a.y} L ${b.x - (4 * (b.x - a.x)) / long} ${b.y - (4 * (b.y - a.y)) / long}`;
}

/** The boxes and arrows a question is about. `on` are the boxes the voice is pointing at right now. */
export default function OralPicture({ picture, on = [], link = null }) {
  const numbers = picture.boxes.map((box) => box.text).join(', ');
  return (
    <svg viewBox={`0 0 ${picture.width} ${picture.height}`} role="img" aria-label={`Picture with ${numbers}`}
      className="mx-auto block w-full" style={{ maxHeight: '42vh' }}>
      <defs>
        {[['arrow', '#8EA6E8'], ['arrow-new', '#FF9A3D']].map(([id, color]) => (
          <marker key={id} id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
          </marker>
        ))}
      </defs>
      {picture.links.map((item) => (
        <path key={`${item.from}-${item.to}`} d={path(item, picture.boxes)} fill="none" stroke="#8EA6E8" strokeWidth="3" markerEnd="url(#arrow)" />
      ))}
      {link && <path d={path(link, picture.boxes)} fill="none" stroke="#FF9A3D" strokeWidth="4" strokeDasharray="8 6" markerEnd="url(#arrow-new)" />}
      {picture.boxes.map((box) => {
        const lit = on.includes(box.id);
        return (
          <g key={box.id}>
            {lit && <rect x={box.x - HALF_W - 7} y={box.y - HALF_H - 7} width={2 * HALF_W + 14} height={2 * HALF_H + 14} rx="17"
              fill="none" stroke="#FFD54A" strokeWidth="4" className="motion-safe:animate-pulse" />}
            <rect x={box.x - HALF_W} y={box.y - HALF_H} width={2 * HALF_W} height={2 * HALF_H} rx="12"
              fill={lit ? '#FFD54A' : '#22335F'} stroke={lit ? '#FFD54A' : '#8EA6E8'} strokeWidth="2" />
            <text x={box.x} y={box.y + 8} textAnchor="middle" fontSize="24" fontWeight="800" fill={lit ? '#0D1429' : '#FFFFFF'}>{box.text}</text>
          </g>
        );
      })}
    </svg>
  );
}
