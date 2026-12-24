import { createRoot } from 'react-dom/client'
import { Adjust } from './Adjust'
import { App } from './App'
import { Popup } from './Popup'
import { ScreenLabels } from './ScreenLabels'
import './styles.css'

const route = location.hash
document.body.classList.toggle('popup-body', route === '#popup' || route === '#screen')
createRoot(document.getElementById('root')!).render(
  route === '#popup' ? <Popup /> : route === '#screen' ? <ScreenLabels /> : route === '#adjust' ? <Adjust /> : <App />
)
