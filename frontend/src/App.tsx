import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';
import { BookPage } from './pages/BookPage';
import { MyAppointmentsPage } from './pages/MyAppointmentsPage';
import { AdminPage } from './pages/AdminPage';
import './index.css';

function PublicApp() {
  return (
    <AuthProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<BookPage />} />
          <Route path="/my-appointments" element={<MyAppointmentsPage />} />
        </Routes>
      </Layout>
    </AuthProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/*" element={<PublicApp />} />
      </Routes>
    </BrowserRouter>
  );
}
