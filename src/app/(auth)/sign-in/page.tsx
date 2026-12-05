import type { Metadata } from 'next'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export const metadata: Metadata = { title: 'Sign in' }

export default function SignInPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Welcome to Gostan</CardTitle>
        <CardDescription>Practise without an account. Your attempts stay on this device.</CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild className="w-full">
          <Link href="/plan">Sign in as Guest</Link>
        </Button>
      </CardContent>
    </Card>
  )
}
