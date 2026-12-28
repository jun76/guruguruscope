const clips = ['waltz', 'crank', 'pop', 'ding'] as const
export type Effect = Exclude<(typeof clips)[number], 'waltz'>
let enabled = false
type Tracks = Record<(typeof clips)[number], HTMLAudioElement>
let tracks: Tracks | undefined

function load() {
  if (tracks) return tracks
  const assets = Object.fromEntries(
    clips.map(name => {
      const sound = new Audio('/audio/' + name + '.mp3')
      sound.preload = 'auto'
      sound.loop = name === 'waltz'
      sound.volume = name === 'waltz' ? 0.28 : name === 'crank' ? 0.42 : 0.52
      return [name, sound]
    }),
  ) as Tracks
  tracks = assets
  return assets
}

export function soundOn(on: boolean) {
  enabled = on
  if (enabled)
    load()
      .waltz.play()
      .catch(() => {
        /* system audio may be unavailable */
      })
  else if (tracks) Object.values(tracks).forEach(t => t.pause())
}
export function effect(name: Effect) {
  if (!enabled) return
  const clip = load()[name]
  clip.currentTime = 0
  clip.play().catch(() => {})
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) tracks?.waltz.pause()
  else if (enabled) soundOn(true)
})
