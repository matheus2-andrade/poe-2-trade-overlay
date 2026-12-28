import { createRoot } from 'react-dom/client'
import { Adjust } from './Adjust'
import { App } from './App'
import { Popup } from './Popup'
import { Ring } from './Ring'
import { ScreenLabels } from './ScreenLabels'
import './styles.css'

const route = location.hash
document.body.classList.toggle('popup-body', ['#popup', '#screen', '#ring'].includes(route))
createRoot(document.getElementById('root')!).render(
  route === '#popup' ? <Popup /> : route === '#screen' ? <ScreenLabels /> : route === '#ring' ? <Ring /> : route === '#adjust' ? <Adjust /> : <App />
)
