import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import AuditView from './pages/audit/AuditView';
import BookingsView from './pages/bookings/BookingsView';
import FleetView from './pages/fleet/FleetView';
import IncidentDetailView from './pages/incidents/IncidentDetailView';
import IncidentsView from './pages/incidents/IncidentsView';
import SimulatorView from './pages/simulator/SimulatorView';
import { ROUTES } from './routes/Routes';

const App = () => (
  <Routes>
    <Route element={<AppLayout />}>
      <Route path={ROUTES.FLEET} element={<FleetView />} />
      <Route path={ROUTES.BOOKINGS} element={<BookingsView />} />
      <Route path={ROUTES.INCIDENTS} element={<IncidentsView />} />
      <Route path={`${ROUTES.INCIDENTS}/:id`} element={<IncidentDetailView />} />
      <Route path={ROUTES.AUDIT} element={<AuditView />} />
      <Route path={ROUTES.SIMULATOR} element={<SimulatorView />} />
      <Route path="*" element={<Navigate to={ROUTES.FLEET} replace />} />
    </Route>
  </Routes>
);

export default App;
