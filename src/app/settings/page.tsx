import Link from 'next/link'
import { Workspace } from '@/components/gostan/shell'
import { SimulatorSettings } from '@/components/gostan/simulator-settings'
export default function Settings() {
  return (
    <Workspace title="Simulator Settings">
      <h1>Simulator Settings</h1>
      <SimulatorSettings />
      <Link className="ll-text-button" href="/practice">
        Open the simulator ↗
      </Link>
    </Workspace>
  )
}
