import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import Layout, { groupsFor } from './Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Students from './pages/Students';
import Classes from './pages/Classes';
import Subjects from './pages/Subjects';
import Rooms from './pages/Rooms';
import Timetable from './pages/Timetable';
import Grades from './pages/Grades';
import Attendance from './pages/Attendance';
import Payments from './pages/Payments';
import Fees from './pages/Fees';
import Messages from './pages/Messages';
import Announcements from './pages/Announcements';
import Notifications from './pages/Notifications';
import Homework from './pages/Homework';
import Calendar from './pages/Calendar';
import Users from './pages/Users';
import Settings from './pages/Settings';
import Receipt from './pages/Receipt';
import Profile from './pages/Profile';
import Schools from './pages/Schools';

const PAGES: Record<string, JSX.Element> = {
  '/dashboard': <Dashboard />, '/students': <Students />, '/classes': <Classes />, '/subjects': <Subjects />,
  '/rooms': <Rooms />, '/timetable': <Timetable />, '/grades': <Grades />, '/attendance': <Attendance />,
  '/payments': <Payments />, '/fees': <Fees />, '/messages': <Messages />, '/announcements': <Announcements />, '/homework': <Homework />, '/calendar': <Calendar />,
  '/users': <Users />, '/settings': <Settings />, '/schools': <Schools />,
};

function ToLogin() {
  const { pathname } = useLocation();
  useEffect(() => { if (pathname !== '/login') { try { sessionStorage.setItem('redirect', pathname); } catch { /* ignore */ } } }, [pathname]);
  return <Navigate to="/login" replace />;
}

export default function App() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="grid min-h-screen place-items-center text-muted">Chargement...</div>;
  if (!user) return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<ToLogin />} />
    </Routes>
  );
  const allowed = groupsFor(user.role).flatMap((g) => g.items.map((i) => i.to));
  const school = user.role !== 'SUPER_ADMIN';
  return (
    <Layout>
      <Routes>
        {allowed.map((p) => <Route key={p} path={p} element={PAGES[p]} />)}
        <Route path="/profile" element={<Profile />} />
        {school && <Route path="/notifications" element={<Notifications />} />}
        {school && <Route path="/receipts/:id" element={<Receipt />} />}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Layout>
  );
}
