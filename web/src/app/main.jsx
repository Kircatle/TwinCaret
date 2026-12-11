import { h, render } from 'preact'
import './base.css'
import { HomePage } from '../pages/home/home-page.jsx'

const root = document.getElementById('app')
if (/^\/s\/[^/]+\/?$/.test(location.pathname)) {
  import('../pages/session/session-page.jsx').then(({ SessionPage }) => render(<SessionPage />, root))
} else {
  render(<HomePage />, root)
}
