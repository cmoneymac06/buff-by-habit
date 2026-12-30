/** Shields as little icons. `risk` marks the one this week is about to use. */
export function Shields({ left, total, risk }: { left: number; total: number; risk?: boolean }) {
  return (
    <span className={risk ? 'shields risk' : 'shields'} aria-label={`${left} of ${total} shields`}>
      {'🛡'.repeat(left)}<span className="gone">{'🛡'.repeat(total - left)}</span>
    </span>
  )
}
