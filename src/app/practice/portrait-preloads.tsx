// Start reading local assets while the learner describes the problem on /plan.
export function PortraitPreloads({ available }: { available: boolean }) {
  if (!available) return null
  const media = '(prefers-reduced-motion: no-preference)'
  const base = '/gostan/live/'
  return (
    <>
      {['pixi.js', 'core.js', 'display.js'].map((name) => (
        <link key={name} rel="preload" as="script" href={base + name} media={media} />
      ))}
      {['model/TaigaReiya.model3.json', 'model/TaigaReiya.moc3'].map((name) => (
        <link key={name} rel="preload" as="fetch" href={base + name} crossOrigin="anonymous" media={media} />
      ))}
    </>
  )
}
