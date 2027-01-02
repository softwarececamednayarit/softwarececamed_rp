const { readSession, clearSession } = require('../services/sessionService');
const User = require('../models/userModel');

const rejectSession = (res) => {
  clearSession(res);
  return res.status(401).json({ code: 'SESSION_REQUIRED', message: 'Inicia sesión para continuar.' });
};

const verifySession = async (req, res, next) => {
  if (res.locals.sessionAccount) return next();
  let session;
  try {
    session = readSession(req);
  } catch {
    return rejectSession(res);
  }
  if (typeof session?.id !== 'string' || !session.id || !Object.hasOwn(session, 'sessionVersion')) {
    return rejectSession(res);
  }
  try {
    const user = await User.findById(session.id);
    if (!user?.activo || user.sessionVersion !== session.sessionVersion) return rejectSession(res);
    res.locals.sessionAccount = user;
    req.user = user.toSafeJSON();
  } catch (error) {
    console.error('Error al verificar la cuenta:', error.code ?? error.message);
    return res.status(503).json({ message: 'No se pudo verificar la sesión. Intenta de nuevo.' });
  }
  return next();
};

const requireUpdatedPassword = (req, res, next) => {
  if (req.user.mustChangePassword) {
    return res.status(403).json({
      code: 'PASSWORD_CHANGE_REQUIRED',
      message: 'Cambia tu contraseña para continuar.'
    });
  }
  return next();
};

const verifyToken = (req, res, next) =>
  verifySession(req, res, () => requireUpdatedPassword(req, res, next));

const isDeveloper = user => user?.role === 'Desarrollador';

const requirePermission = (...permissions) => (req, res, next) => {
  const { user } = req;
  if (isDeveloper(user) || (Array.isArray(user?.permises) && permissions.some(p => user.permises.includes(p)))) {
    return next();
  }
  return res.status(403).json({ code: 'PERMISSION_REQUIRED', message: 'Acceso denegado.' });
};

module.exports = { verifyToken, verifySession, requireUpdatedPassword, requirePermission, isDeveloper };
