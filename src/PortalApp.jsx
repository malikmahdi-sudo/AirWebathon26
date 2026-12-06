import { AppProvider } from './context/AppContext'
import App from './App'

export default function PortalApp({ entryRole }) {
  return <AppProvider entryRole={entryRole}><App/></AppProvider>
}
