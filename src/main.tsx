import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { recoverNotes } from './data/notes'
import { requestPersistentStorage } from './data/persistence'
import { startSync } from './sync/controller'
import './styles/index.css'

void requestPersistentStorage()
recoverNotes().catch(console.error).then(startSync).catch(console.error)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
