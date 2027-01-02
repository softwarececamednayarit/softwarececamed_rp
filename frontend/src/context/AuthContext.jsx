import React, { createContext, useContext, useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { changePasswordRequest, getSessionRequest, loginRequest, logoutRequest } from '../services/authService';
import { SESSION_REVALIDATE_EVENT } from '../services/axiosConfig';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    // Elimina las credenciales que dejó la versión anterior.
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch {
      // El navegador puede bloquear el acceso al almacenamiento.
    }

    getSessionRequest(controller.signal)
      .catch(() => null)
      .then(restoredUser => {
        if (controller.signal.aborted) return;
        setUser(restoredUser);
        setLoading(false);
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    let pending;
    const revalidateSession = async () => {
      if (pending) return;
      const controller = new AbortController();
      pending = controller;
      try {
        const updated = await getSessionRequest(controller.signal);
        if (!controller.signal.aborted) {
          setUser(current => current?.id === updated.id ? updated : current);
        }
      } catch (error) {
        if (!controller.signal.aborted && error.response?.status === 401) window.location.replace('/');
      } finally {
        pending = null;
      }
    };
    window.addEventListener(SESSION_REVALIDATE_EVENT, revalidateSession);
    return () => {
      window.removeEventListener(SESSION_REVALIDATE_EVENT, revalidateSession);
      pending?.abort();
    };
  }, []);

  const login = async (email, password) => {
    await loginRequest(email, password);
    try {
      setUser(await getSessionRequest());
    } catch {
      throw new Error('No se pudo confirmar la sesión. Verifica que el navegador permita la cookie.');
    }
  };

  const logout = async () => {
    try {
      await logoutRequest();
      setUser(null);
      return true;
    } catch {
      toast.error('No se pudo cerrar sesión. Intenta de nuevo.');
      return false;
    }
  };

  const changePassword = async (currentPassword, newPassword) => {
    const { user: updated } = await changePasswordRequest(user.email, currentPassword, newPassword);
    setUser(current => current?.id === updated.id ? updated : current);
  };

  // hasRole: chequeo simple de roles (acepta string o array)
  const hasRole = (allowedRoles) => {
    if (!user) return false;
    const rolesArray = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
    return rolesArray.includes(user.role);
  };

  // hasPermission: verifica permisos en el perfil de usuario.
  // Nota: la propiedad `permises` parece un typo común; confirmar el nombre real (`permisos`/`permissions`).
  const hasPermission = (permission) => {
    if (!user) return false;
    if (user.role === 'admin') return true; // admin tiene acceso global

    return user.permises?.includes(permission);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, changePassword, loading, hasRole, hasPermission }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
