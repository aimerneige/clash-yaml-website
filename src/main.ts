import { createApp } from 'vue'
import App from './App.vue'
import { initTheme } from './theme/theme'
import { initI18n } from './i18n'
import './styles/base.css'

initTheme()
initI18n()
createApp(App).mount('#app')
