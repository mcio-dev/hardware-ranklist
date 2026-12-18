import { createApp } from 'vue'
import App from './App.vue'
import './styles/base.css'

const root = document.getElementById('app')
createApp(App, { kind: root.dataset.kind, routePrefix: root.dataset.routePrefix }).mount(root)
