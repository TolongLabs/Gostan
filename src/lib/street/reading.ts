import { z } from 'zod'
import type { Trigger } from './simulation'
export const readingSchema = z.object({
  trigger: z.enum(['traffic', 'marker', 'pedestrian', 'unsupported']),
  fine: z.string(),
  cause: z.string()
})
export type Reading = z.infer<typeof readingSchema>
export type Example = { note: string; reading: Reading }
export const examples: Record<Trigger, Example> = {
  traffic: {
    note: 'On a quiet street I can parallel park. When the car behind creeps closer, I rush the turn and clip the kerb.',
    reading: {
      trigger: 'traffic',
      fine: 'On a quiet street I can parallel park',
      cause: 'the car behind creeps closer'
    }
  },
  marker: {
    note: 'A car waiting behind me is fine. Without a turn-in marker I start turning too late.',
    reading: { trigger: 'marker', fine: 'A car waiting behind me is fine', cause: 'Without a turn-in marker' }
  },
  pedestrian: {
    note: 'An empty street is fine. When people walk behind the car while I reverse, I panic and keep going.',
    reading: {
      trigger: 'pedestrian',
      fine: 'An empty street is fine',
      cause: 'people walk behind the car while I reverse'
    }
  }
}
export function validatedReading(note: string, raw: unknown) {
  const r = readingSchema.parse(raw)
  if (!r.cause.trim() || !note.includes(r.cause) || !note.includes(r.fine)) throw Error('Unmatched source quote')
  return r
}

// Human-authored fixtures remain playable offline. Match the entire note so a
// change in meaning cannot silently reuse an earlier reading.
export const library: Example[] = [
  ...Object.values(examples),
  {
    note: 'Quiet roads are easy. I hurry when someone sounds their horn.',
    reading: { fine: 'Quiet roads are easy', cause: 'someone sounds their horn', trigger: 'traffic' }
  },
  {
    note: 'Waiting cars are fine. I struggle with basement pillars.',
    reading: { fine: 'Waiting cars are fine', cause: 'basement pillars', trigger: 'unsupported' }
  },
  {
    note: 'Boleh parkir seorang tanpa tegur, tapi bila kereta belakang rapat terus gelabah.',
    reading: { fine: 'Boleh parkir seorang tanpa tegur', cause: 'kereta belakang rapat', trigger: 'traffic' }
  },
  {
    note: 'Saya boleh parkir di jalan sunyi. Bila orang hon saya terus tergesa-gesa.',
    reading: { fine: 'Saya boleh parkir di jalan sunyi', cause: 'orang hon', trigger: 'traffic' }
  },
  {
    note: 'Kereta menunggu tak mengganggu saya. Saya lambat membelok tanpa tanda.',
    reading: { fine: 'Kereta menunggu tak mengganggu saya', cause: 'tanpa tanda', trigger: 'marker' }
  },
  {
    note: 'Jalan rata boleh. Saya perlukan latihan di cerun.',
    reading: { fine: 'Jalan rata boleh', cause: 'di cerun', trigger: 'unsupported' }
  },
  {
    note: 'Quiet road okay lah. Bila kereta belakang rapat I rush.',
    reading: { fine: 'Quiet road okay lah', cause: 'kereta belakang rapat', trigger: 'traffic' }
  },
  {
    note: 'Car waiting okay je. Kalau tak ada marker I turn too late.',
    reading: { fine: 'Car waiting okay je', cause: 'tak ada marker', trigger: 'marker' }
  },
  {
    note: 'With a cue boleh. Bila cue hilang I miss the turn.',
    reading: { fine: 'With a cue boleh', cause: 'cue hilang', trigger: 'marker' }
  },
  {
    note: 'Jalan kosong boleh. Bila orang lintas belakang kereta masa saya undur, saya gelabah.',
    reading: {
      fine: 'Jalan kosong boleh',
      cause: 'orang lintas belakang kereta masa saya undur',
      trigger: 'pedestrian'
    }
  },
  {
    note: 'Flat street okay. Nak practise slope parking.',
    reading: { fine: 'Flat street okay', cause: 'slope parking', trigger: 'unsupported' }
  }
]
