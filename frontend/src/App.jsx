import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LogOut, Loader2, Menu, X, AlertCircle } from 'lucide-react'; 
import { BrowserRouter, Link, matchRoutes, Navigate, useLocation, useNavigate, useRoutes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';

// Importar componentes
import Login from './pages/Login';
import { Sidebar } from './components/Sidebar';

// Importar páginas
import Home from './pages/Home'
import Atendidos from './pages/Atendidos';
import SitiosInteres from './pages/SitiosInteres';
import Recepcion from './pages/Recepcion';
import Perfil from './pages/Perfil';
import Padron from './pages/Padron'; 
import Gestion from './pages/Gestion';
import Archivos from './pages/Archivos';
import Estadisticas from './pages/Estadisticas';
import Usuarios from './pages/Usuarios';
import Bitacora from './pages/Bitacora'; // 1. IMPORTAR BITÁCORA
import { Buffer } from 'buffer';

if (typeof window !== 'undefined') {
  window.Buffer = window.Buffer || Buffer;
}

const sections = [
  { id: 'home', path: '/', element: <Home /> },
  { id: 'sitios', path: '/sitios', element: <SitiosInteres /> },
  { id: 'archivos', path: '/archivos', element: <Archivos /> },
  { id: 'perfil', path: '/perfil', element: <Perfil /> },
  { id: 'atendidos', path: '/atendidos', element: <Atendidos />, isPrivate: true },
  { id: 'recepcion', path: '/recepcion', element: <Recepcion />, isPrivate: true },
  { id: 'padron', path: '/padron', element: <Padron />, isPrivate: true },
  { id: 'gestion', path: '/gestion', element: <Gestion />, isPrivate: true },
  { id: 'estadisticas', path: '/estadisticas', element: <Estadisticas />, isPrivate: true },
  { id: 'usuarios', path: '/usuarios', element: <Usuarios />, isPrivate: true },
  { id: 'bitacora', path: '/bitacora', element: <Bitacora />, isPrivate: true },
];

const AccesoDenegado = () => (
  <div className="flex flex-col items-center justify-center h-full text-slate-400 animate-in fade-in zoom-in duration-300">
     <div className="bg-rose-50 p-6 rounded-full mb-4">
         <AlertCircle size={48} className="text-rose-500" />
     </div>
     <h2 className="text-2xl font-black text-slate-800">Acceso Denegado</h2>
     <p className="mt-2 font-medium">No tienes los permisos necesarios para ver esta sección.</p>
     <Link to="/"
         className="mt-6 px-6 py-2 bg-indigo-600 text-white rounded-xl font-bold text-sm hover:bg-indigo-700 transition-colors"
     >
         Volver al Inicio
     </Link>
  </div>
);

const AppContent = () => {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const currentView = matchRoutes(sections, location)?.[0].route.id;
  const view = useRoutes([
    ...sections.map(({ id, path, element, isPrivate }) => ({
      path,
      element: !isPrivate || user?.role === 'Desarrollador' || user?.permises?.includes(id)
        ? element
        : <AccesoDenegado />,
    })),
    { path: '*', element: <Navigate to="/" replace /> },
  ]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // --- PANTALLA DE CARGA ---
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-indigo-600 gap-3">
        <Loader2 size={48} className="animate-spin" />
        <p className="text-slate-400 font-bold text-sm tracking-widest uppercase">Cargando sistema...</p>
      </div>
    );
  }

  // --- LOGIN ---
  if (!user) return <Login />;
  if (user.mustChangePassword) return <Perfil obligatorio />;

  const handleNavigate = (sectionId) => {
    navigate(sections.find(section => section.id === sectionId).path);
    setIsMobileMenuOpen(false);
  };

  return (
    <div className="flex h-screen bg-slate-50 font-sans text-slate-900 overflow-hidden relative">
      
      {/* 1. SIDEBAR (Escritorio) */}
      <div className="hidden lg:flex w-72 shrink-0 h-full">
        <Sidebar currentView={currentView} onNavigate={handleNavigate} />
      </div>

      {/* 2. SIDEBAR (Móvil) */}
      {isMobileMenuOpen && (
        <div className="absolute inset-0 z-50 lg:hidden flex">
           <div 
             className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm transition-opacity"
             onClick={() => setIsMobileMenuOpen(false)}
           />
           <div className="relative w-72 h-full bg-slate-900 shadow-2xl flex flex-col">
              <button 
                onClick={() => setIsMobileMenuOpen(false)}
                className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white"
              >
                <X size={24} />
              </button>
              <Sidebar currentView={currentView} onNavigate={handleNavigate} />
           </div>
        </div>
      )}

      {/* 3. ÁREA PRINCIPAL */}
      <main className="flex-1 relative h-full flex flex-col overflow-hidden">
        {/* Header Móvil */}
        <div className="lg:hidden flex items-center justify-between p-4 bg-slate-900 text-white shadow-md z-40 shrink-0">
            <button 
                onClick={() => setIsMobileMenuOpen(true)}
                className="p-2 -ml-2 text-slate-300 hover:text-white active:scale-95 transition-transform"
            >
                <Menu size={24} />
            </button>
            <span className="font-black tracking-tight text-lg">CECAMED</span>
            <button onClick={logout} className="p-2 bg-white/10 rounded-lg active:bg-white/20 transition-colors">
                <LogOut size={20} />
            </button>
        </div>

        {/* Contenedor de Vistas */}
        <div className="flex-1 overflow-y-auto relative bg-slate-50/50">
            {view}
        </div>
      </main>
    </div>
  );
};

function App() {
  return (
    <AuthProvider>
      <Toaster 
        position="top-right"
        reverseOrder={false}
        toastOptions={{
          className: '',
          duration: 4000,
          style: {
            background: '#ffffff',
            color: '#1e293b',
            padding: '16px',
            borderRadius: '16px',
            border: '1px solid #e2e8f0', // Borde gris claro para que resalte
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)', // Sombra para profundidad
            fontSize: '14px',
            fontWeight: '600'
          },
          // Colores específicos para éxito y error
          success: {
            iconTheme: {
              primary: '#10b981',
              secondary: '#fff',
            },
          },
          error: {
            iconTheme: {
              primary: '#ef4444',
              secondary: '#fff',
            },
          },
        }}
      />
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
