import '../public/appearance.js'
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/theme.css'
import '../src/styles.css'
import '../src/dashboard.css'
import Guide from '../src/Guide'
createRoot(document.getElementById('root')).render(<Guide website />)
