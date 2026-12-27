// Stranica za probu osnovnih komponenti koje ekrani tek trebaju početi koristiti.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button } from '../src/ui/Button'
import { Checkmark } from '../src/ui/Checkmark'
import { Dialog } from '../src/ui/Dialog'
import { GlassCard } from '../src/ui/GlassCard'
import '../src/styles/index.css'

function Components() {
  const [checked, setChecked] = useState(false)
  const [open, setOpen] = useState(false)
  return (
    <GlassCard className="m-6 flex items-center gap-3 p-4">
      <Checkmark checked={checked} onChange={setChecked} label="Gotovo" />
      <Button className="px-4" onClick={() => setOpen(true)}>Otvori</Button>
      <Dialog open={open} title="Naslov dijaloga" onClose={() => setOpen(false)}>
        <div className="flex justify-end gap-2">
          <Button variant="plain" className="px-4" onClick={() => setOpen(false)}>Odustani</Button>
          <Button variant="primary" className="px-4" onClick={() => setOpen(false)}>Spremi</Button>
        </div>
      </Dialog>
    </GlassCard>
  )
}

createRoot(document.getElementById('root')!).render(<Components />)
