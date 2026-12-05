import { generateText, Output } from 'ai'
import { z } from 'zod'
import { aiProvider, getModel } from '@/lib/ai'
import { checkReview, reviewPrompt, reviewSchema, summarySchema } from '@/lib/coach/review'

const input = z.object({ language: z.enum(['en', 'ms', 'mix']), summary: summarySchema }).strict()
const headers = { 'Cache-Control': 'no-store' }
const offline = () => Response.json({ offline: true }, { headers })

// A gentle per-client limit: a learner ends at most a few attempts a minute.
const WINDOW = 60_000,
  LIMIT = 12
const hits = new Map<string, number[]>()
function limited(key: string, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW)
  recent.push(now)
  hits.set(key, recent)
  if (hits.size > 500) hits.delete(hits.keys().next().value!)
  return recent.length > LIMIT
}

export async function POST(req: Request) {
  const parsed = input.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Send measured values only.' }, { status: 400, headers })
  const { language, summary } = parsed.data
  if (limited(req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local')) return offline()
  if (aiProvider() === 'fake') return offline()
  try {
    const { instructions, prompt } = reviewPrompt(summary, language)
    const result = await generateText({
      model: getModel(),
      output: Output.object({ schema: reviewSchema }),
      maxRetries: 0,
      // The offline review is already on screen, so a slow model simply loses.
      abortSignal: AbortSignal.any([req.signal, AbortSignal.timeout(6000)]),
      instructions,
      prompt
    })
    const lines = {
      well: result.output.well.trim(),
      wrong: result.output.wrong.trim(),
      next: result.output.next.trim()
    }
    if (checkReview(lines, summary)) return offline()
    return Response.json({ ...lines, source: 'GostanAI review' }, { headers })
  } catch {
    return offline()
  }
}
