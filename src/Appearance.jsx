import React, { useEffect, useState } from 'react'
import { Desktop, Moon, Sun } from '@phosphor-icons/react'
import { Select } from './common'

const modes = { system: Desktop, light: Sun, dark: Moon }
const current = () => document.documentElement.dataset.appearance || 'system'

export default function Appearance() {
  const [mode, setMode] = useState(current)
  useEffect(() => {
    const sync = () => setMode(current())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  function change(value) {
    localStorage.setItem('foundry.appearance', value)
    window.dispatchEvent(new Event('foundry:appearance'))
    setMode(value)
  }
  return (
    <span className="appearance" title="Appearance">
      <Select value={mode} onChange={change} label="Appearance" icon={modes[mode]}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </Select>
    </span>
  )
}
