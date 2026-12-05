import type { Metadata } from 'next'
import { connection } from 'next/server'
import { Chat } from '@/components/chat/chat'
import { aiModelId, aiProvider } from '@/lib/ai'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Chat' }

export default async function ChatPage() {
  await requireUser()
  // The provider follows the running deployment's env, so read it per request.
  await connection()
  const provider = aiProvider()

  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="type-heading-32">Chat</h1>
        <p className="type-copy-16 text-muted-foreground">
          Streaming responses through the AI SDK. Model:{' '}
          <code translate="no" className="font-mono type-copy-14">
            {provider}/{aiModelId(provider)}
          </code>
        </p>
        {provider === 'fake' ? (
          <p className="type-copy-14 text-muted-foreground">
            No API key found, so a fake model answers. Add{' '}
            <code translate="no" className="font-mono">
              OPENAI_API_KEY
            </code>{' '}
            to <code className="font-mono">.env</code> and restart <code className="font-mono">bun run dev</code>.
          </p>
        ) : null}
      </div>
      <Chat />
    </div>
  )
}
