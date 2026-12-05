import {
  ask,
  askQuestion,
  command,
  sendCommand,
  listQuestions,
  readQuestions,
  unavailable,
  type QuestionResult
} from '@/lib/controller/questions'
import { getDb } from '@/lib/db'
import { env } from '@/lib/env'

const noStore = { 'Cache-Control': 'no-store' }
const reply = (r: Pick<QuestionResult, 'status' | 'body'>) =>
  Response.json(r.body, { status: r.status, headers: noStore })
const invalid = () =>
  Response.json({ error: 'Ask a question of 1 to 200 characters.' }, { status: 400, headers: noStore })

async function run(work: () => Promise<QuestionResult>) {
  if (env.NODE_ENV === 'production' && !env.DATABASE_URL) return reply(unavailable)
  try {
    return reply(await work())
  } catch {
    return reply(unavailable)
  }
}

/** The paired phone sends one question for GostanAI, or one allowlisted command such as Retry. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  if (body && typeof body === 'object' && 'command' in body) {
    const parsed = sendCommand.safeParse(body)
    if (!parsed.success) return Response.json({ error: 'Unknown phone command.' }, { status: 400, headers: noStore })
    return run(() => command(getDb(), parsed.data))
  }
  const parsed = askQuestion.safeParse(body)
  if (!parsed.success) return invalid()
  return run(() => ask(getDb(), parsed.data))
}

/** The desktop fetches the phone's questions after a sequence number. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const parsed = readQuestions.safeParse({
    code: params.get('code'),
    ticket: params.get('ticket'),
    after: params.get('after') ?? undefined
  })
  if (!parsed.success) return invalid()
  return run(() => listQuestions(getDb(), parsed.data))
}
