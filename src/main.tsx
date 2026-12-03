import '@fontsource/noto-sans/400.css'
import '@fontsource/noto-sans/500.css'
import '@fontsource/noto-sans/600.css'
import '@fontsource/noto-sans/700.css'
import '@fontsource/noto-serif/600.css'
import '@fontsource/noto-serif/700.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import Presenter from './Presenter.tsx'
import './index.css'

const isPresenter = new URLSearchParams(location.search).has('presenter')

createRoot(document.getElementById('root')!).render(<StrictMode>{isPresenter ? <Presenter /> : <App />}</StrictMode>)
