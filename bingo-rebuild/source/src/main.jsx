import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import './index.css'
import './new-look.css'

// Match the router basename to Vite's base: '' in dev (served at /),
// '/bingo' in production (served at /bingo/).
const base = import.meta.env.BASE_URL
const basename = base === '/' ? '' : base.replace(/\/$/, '')

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={basename}>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)
