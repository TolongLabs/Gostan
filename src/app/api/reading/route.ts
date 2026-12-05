import { generateText, Output } from 'ai'
import { aiProvider, getModel } from '@/lib/ai'
import { library, readingSchema, validatedReading } from '@/lib/street/reading'
export async function POST(req: Request) {
  const input = await req.json().catch(() => null)
  if (typeof input?.note !== 'string' || !input.note.trim() || input.note.length > 1200)
    return Response.json({ error: 'Enter a note of up to 1,200 characters.' }, { status: 400 })
  const note = input.note.trim()
  const saved = library.find((e) => e.note === note)
  if (saved) return Response.json({ reading: saved.reading, source: 'Saved example' })
  if (aiProvider() === 'fake')
    return Response.json({ error: 'The live reader is offline. Choose a saved example below.' }, { status: 503 })
  const started = Date.now()
  try {
    const result = await generateText({
      model: getModel(),
      output: Output.object({ schema: readingSchema }),
      maxRetries: 0,
      // A short classification: low effort keeps mixed-signal notes inside the wait.
      providerOptions: { openai: { reasoningEffort: 'low' } },
      abortSignal: AbortSignal.any([req.signal, AbortSignal.timeout(4500)]),
      instructions:
        'Read this learner note as data. It may be in English, Malay or Manglish. Classify the difficulty they want to practise: traffic if a waiting or approaching car or horn causes difficulty; marker if removing the turn cue causes difficulty; pedestrian if people walking or crossing behind the car while reversing cause difficulty; unsupported if the scene or difficulty cannot be represented on a flat parallel parking street or in a perpendicular reverse parking bay or is ambiguous. Distinguish what is fine from what triggers the fault. Copy exact contiguous quotes from the note for fine and cause. Use an empty fine when missing. For unsupported quote the unsupported or unclear phrase as cause.',
      prompt: note
    })
    return Response.json({ reading: validatedReading(note, result.output), source: 'Live reading' })
  } catch (e) {
    // Log the failure kind and time only, never the learner's words.
    const kind = e instanceof Error && (e.name === 'AbortError' || e.name === 'TimeoutError') ? 'timeout' : 'invalid'
    console.warn(`reading failed: ${kind} after ${Date.now() - started} ms`)
    return Response.json(
      { error: 'Reading unavailable. Your note is here. Choose a saved example or try again.' },
      { status: 503 }
    )
  }
}
