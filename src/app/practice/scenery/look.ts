// Two looks for the same street. 'real' adds the analytic sky, photo textures and detailed
// shophouse fronts; 'classic' is the original flat-shaded street, kept as the fallback for
// software rendering. `?look=classic` or `?look=real` in the URL forces either one.
export type Look = 'real' | 'classic'

export function sceneryLook(software: boolean): Look {
  const forced = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('look')
  if (forced === 'classic' || forced === 'real') return forced
  return software ? 'classic' : 'real'
}
