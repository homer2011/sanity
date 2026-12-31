import { Routes, Route } from 'react-router-dom'
import { EventProvider } from './context/EventContext.jsx'
import Layout from './components/Layout.jsx'
import Overview from './pages/Overview.jsx'
import DropLog from './pages/DropLog.jsx'
import Board from './pages/Board.jsx'
import Stats from './pages/Stats.jsx'
import EhbPoints from './pages/EhbPoints.jsx'
import Teams from './pages/Teams.jsx'
import Player from './pages/Player.jsx'
import Draft from './pages/Draft.jsx'
import Info from './pages/Info.jsx'
import Rules from './pages/Rules.jsx'
import Builder from './pages/Builder.jsx'

export default function App() {
  return (
    <EventProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Overview />} />
          <Route path="/drops" element={<DropLog />} />
          <Route path="/board" element={<Board />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/stats/ehbpoints" element={<EhbPoints />} />
          <Route path="/teams" element={<Teams />} />
          <Route path="/teams/:teamId" element={<Teams />} />
          <Route path="/player/:playerName" element={<Player />} />
          <Route path="/draft" element={<Draft />} />
          <Route path="/info" element={<Info />} />
          <Route path="/rules" element={<Rules />} />
          <Route path="/builder" element={<Builder />} />
        </Route>
      </Routes>
    </EventProvider>
  )
}
