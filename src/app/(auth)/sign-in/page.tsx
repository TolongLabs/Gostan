import type { Metadata } from 'next'
import Link from 'next/link'
import { Brand } from '@/components/gostan/brand'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'

export const metadata: Metadata = { title: 'Sign in' }

export default function SignInPage() {
  return (
    <div className="flex flex-col gap-6">
      <Brand />
      <Card>
        <CardHeader>
          <h1 data-slot="card-title" className="type-heading-20">
            Welcome to Gostan
          </h1>
          <CardDescription>Practise without an account. Your attempts stay on this device.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <Link href="/plan">Sign in as Guest</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
