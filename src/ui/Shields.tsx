const PATH = 'M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z'

/** Plain shield shapes, one color. Spent ones are dimmed. `risk` makes them pulse. */
export function Shields({ left, total, risk, size = 16 }: { left: number; total: number; risk?: boolean; size?: number }) {
  return (
    <span className={risk ? 'shields risk' : 'shields'} role="img" aria-label={`${left} of ${total} shields`}>
      {Array.from({ length: total }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" width={size} height={size} className={i < left ? 'shield' : 'shield gone'} aria-hidden>
          <path d={PATH} />
        </svg>
      ))}
    </span>
  )
}
