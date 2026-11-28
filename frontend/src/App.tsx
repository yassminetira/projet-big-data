import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import Layout, { groupsFor } from './Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Students from './pages/Students';
import Classes from './pages/Classes';
import Grades from './pages/Grades';
import Payments from './pages/Payments';
import Messages from './pages/Messages';
import Schools from './pages/Schools';

const PAGES: Record<string, JSX.Element> = {
  '/dashboard': <Dashboard />, '/students': <Students />, '/classes': <Classes />,
  '/grades': <Grades />, '/payments': <Payments />, '/messages': <Messages />, '/schools': <Schools />,
};

export default function App() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="grid min-h-screen place-items-center text-muted">Chargement...</div>;
  if (!user) return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
  const allowed = groupsFor(user.role).flatMap((g) => g.items.map((i) => i.to));
  return (
    <Layout>
      <Routes>
        {allowed.map((p) => <Route key={p} path={p} element={PAGES[p]} />)}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Layout>
  );
}
