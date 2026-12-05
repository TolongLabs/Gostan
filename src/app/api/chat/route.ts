import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
  validateUIMessages
} from 'ai'
import { getModel } from '@/lib/ai'
import { getSession } from '@/lib/session'

export const maxDuration = 30

const INSTRUCTIONS = 'You are a concise, friendly assistant embedded in a hackathon project. Answer directly.'

/**
 * Streams a chat completion to the useChat() client in src/components/chat/chat.tsx.
 * The model comes from getModel() in src/lib/ai.ts: OpenAI, Gemini, or the fake model.
 */
export async function POST(req: Request) {
  const session = await getSession()
  if (!session) return new Response('Sign in to use chat.', { status: 401 })

  let messages: UIMessage[]
  try {
    const body = (await req.json()) as { messages?: unknown }
    messages = await validateUIMessages({ messages: body.messages })
  } catch {
    return new Response('Expected a JSON body with a `messages` array of UI messages.', { status: 400 })
  }

  const result = streamText({
    model: getModel(),
    instructions: INSTRUCTIONS,
    messages: await convertToModelMessages(messages)
  })

  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) })
}
