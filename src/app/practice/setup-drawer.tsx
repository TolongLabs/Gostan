import Link from 'next/link'
import { Glyph } from '@/components/gostan/brand'
import { PracticeSetupPicker, type PracticeSetup } from '@/components/gostan/practice-setup'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Trigger } from '@/lib/street/simulation'
import { vehicles } from '@/lib/street/courses'
import styles from './setup-drawer.module.css'

export function SetupDrawer({
  open,
  onOpenChange,
  onCloseAutoFocus,
  setup,
  onChange,
  onDrive,
  trigger,
  onExampleChange,
  reading,
  onPlan
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
  setup: PracticeSetup
  onChange: (setup: PracticeSetup) => void
  onDrive: () => void
  trigger: Trigger
  onExampleChange: (trigger: Trigger) => void
  reading?: { source: string; cause: string }
  onPlan?: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="secondary" className={styles.tab}>
          Setup
          <Glyph name="caret-down" size={16} />
        </Button>
      </DialogTrigger>
      <DialogContent
        variant="drawer"
        className={'ll-product ' + styles.drawer}
        showCloseButton={false}
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogClose asChild>
          <Button variant="secondary" className={styles.closeTab} aria-label="Close setup">
            Setup
            <Glyph name="x" size={16} />
          </Button>
        </DialogClose>
        <div className={styles.scroll}>
          <DialogTitle className={styles.title}>Practice Setup</DialogTitle>
          <PracticeSetupPicker setup={setup} onChange={onChange} onDrive={onDrive} />
          <small className={styles.vehicleNote}>{vehicles[setup.vehicle].name} · stylised model</small>
          {reading ? (
            <p>
              {reading.source} · “{reading.cause}”
            </p>
          ) : (
            <div className={styles.example}>
              <span id="saved-example-label">Saved example</span>
              <Select value={trigger} onValueChange={(value) => onExampleChange(value as Trigger)}>
                <SelectTrigger aria-labelledby="saved-example-label" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="ll-product" position="popper">
                  <SelectItem value="traffic">When a car waits behind me, I rush the turn.</SelectItem>
                  <SelectItem value="marker">Waiting cars are fine. I lose my turn-in marker.</SelectItem>
                  <SelectItem value="pedestrian">People walking behind the car make me panic.</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          <nav className={styles.navigation} aria-label="Practice navigation">
            {onPlan ? (
              <Button variant="outline" onClick={onPlan}>
                Return to my practice plan
              </Button>
            ) : (
              <Button variant="outline" asChild>
                <Link href="/plan">Create a practice plan</Link>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link href="/journal">Practice journal ↗</Link>
            </Button>
          </nav>
        </div>
      </DialogContent>
    </Dialog>
  )
}
