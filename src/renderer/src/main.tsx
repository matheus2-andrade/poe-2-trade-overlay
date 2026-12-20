import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Popup } from './Popup'
import './styles.css'

const isPopup = location.hash === '#popup'
document.body.classList.toggle('popup-body', isPopup)
createRoot(document.getElementById('root')!).render(isPopup ? <Popup /> : <App />)
