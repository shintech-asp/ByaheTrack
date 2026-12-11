import { App as CapApp } from '@capacitor/app'
import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import Layout from './components/Layout'
import Moderator from './pages/Moderator'
import Suggest from './pages/Suggest'
import BuilderHome from './pages/builder/BuilderHome'
import RouteBuilder from './pages/builder/RouteBuilder'
import Home from './pages/commuter/Home'
import Lrt from './pages/commuter/Lrt'
import Options from './pages/commuter/Options'
import ReportPage from './pages/commuter/Report'
import Reviews from './pages/commuter/Reviews'
import Ride from './pages/commuter/Ride'
import DriverHome from './pages/driver/DriverHome'
import Join from './pages/driver/Join'
import Drivers from './pages/operator/Drivers'
import Fleet from './pages/operator/Fleet'
import OperatorRoutes from './pages/operator/OperatorRoutes'
import Overview from './pages/operator/Overview'
import Activity from './pages/operator/Activity'
import Signup from './pages/operator/Signup'
import Staff from './pages/operator/Staff'
import Vehicles from './pages/operator/Vehicles'
import { ROLE_HOME, useSession } from './session'

/** The index route shows the commuter map; other roles start on their own home screen. */
function Start() {
  const { session } = useSession()
  return session.role === 'commuter' ? <Home /> : <Navigate to={ROLE_HOME[session.role]} replace />
}

/** Android back button: go back one screen, and only leave the app from the root screen. */
function useAndroidBack() {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const { session } = useSession()
  useEffect(() => {
    const atRoot = pathname === '/' || pathname === ROLE_HOME[session.role]
    const handle = CapApp.addListener('backButton', () => {
      if (atRoot) void CapApp.exitApp()
      else nav(-1)
    })
    return () => {
      void handle.then((h) => h.remove())
    }
  }, [pathname, session.role, nav])
}

export default function App() {
  useAndroidBack()
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Start />} />
        <Route path="options" element={<Options />} />
        <Route path="ride/:routeId" element={<Ride />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="report" element={<ReportPage />} />
        <Route path="lrt" element={<Lrt />} />
        <Route path="driver" element={<DriverHome />} />
        <Route path="driver/join" element={<Join />} />
        <Route path="operator" element={<Overview />} />
        <Route path="operator/signup" element={<Signup />} />
        <Route path="operator/drivers" element={<Drivers />} />
        <Route path="operator/vehicles" element={<Vehicles />} />
        <Route path="operator/routes" element={<OperatorRoutes />} />
        <Route path="operator/fleet" element={<Fleet />} />
        <Route path="operator/staff" element={<Staff />} />
        <Route path="operator/activity" element={<Activity />} />
        <Route path="builder" element={<BuilderHome />} />
        <Route path="builder/new" element={<RouteBuilder />} />
        <Route path="moderator" element={<Moderator />} />
        <Route path="suggest" element={<Suggest />} />
        <Route path="*" element={<Start />} />
      </Route>
    </Routes>
  )
}
