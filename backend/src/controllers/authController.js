// Controlador `authController` — autenticación y gestión de usuarios.
// Comentarios breves en español; mantiene la lógica existente.
const bcrypt = require('bcryptjs');
const { randomUUID } = require('node:crypto');
const { setSession, clearSession } = require('../services/sessionService');
const { isDeveloper } = require('../middleware/authMiddleware');
const User = require('../models/userModel');
const LoggerService = require('../services/loggerService');

// Registro: valida entrada, hashea contraseña y crea usuario
exports.register = async (req, res) => {
  try {
    const { email, password, nombre, role, permises } = req.body;

    if (!email || !password || !nombre) {
      return res.status(400).json({ message: 'Faltan datos obligatorios.' });
    }

    // 1. Usar Modelo para verificar
    const existingUser = await User.findByEmail(email);
    if (existingUser) {
      return res.status(400).json({ message: 'El correo electrónico ya está registrado.' });
    }

    // 2. Encriptar (Esto sí es lógica de negocio, se queda aquí)
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // 3. Usar Modelo para crear
    const newUser = await User.create({
      email,
      password: hashedPassword,
      nombre,
      role,
      permises: permises || [] // Aseguramos que siempre tenga un array, aunque venga vacío
    });

    // LOG
    if (req.user) {
      LoggerService.log(req.user, 'CREAR', 'USUARIOS', `Registró nuevo usuario: ${email}`, { nuevo_id: newUser.id });
    }

    res.status(201).json({ 
      message: 'Usuario registrado exitosamente', 
      user: newUser.toSafeJSON() 
    });

  } catch (error) {
    console.error("Error en registro:", error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Login: valida credenciales, verifica estado y establece la cookie de sesión
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) return res.status(400).json({ message: 'Email y contraseña requeridos' });

    // 1. Buscar usuario
    const user = await User.findByEmail(email);
    const errorMsg = 'Credenciales inválidas'; 

    if (!user) return res.status(401).json({ message: errorMsg });

    // Validar Estatus
    if (!user.activo) {
      LoggerService.log(
        { id: user.id, nombre: user.nombre, role: user.role },
        'ACCESO_DENEGADO', 'SESION', `Login bloqueado (Usuario Inactivo): ${email}`
      );
      return res.status(403).json({ message: 'Acceso denegado. Cuenta inhabilitada.' });
    }

    // 2. Comparar contraseña
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: errorMsg });

    const sessionUser = user.toSafeJSON();
    setSession(res, user);
    LoggerService.log(
      { id: user.id, nombre: user.nombre, role: user.role },
      'LOGIN', 'SESION', `Inicio de sesión exitoso`
    );

    res.set('Cache-Control', 'no-store').json({
      message: 'Inicio de sesión exitoso',
      user: sessionUser,
    });

  } catch (error) {
    console.error("Error en login:", error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

exports.me = (req, res) => {
  const { id, email, nombre, role, permises, activo, mustChangePassword, createdAt } = req.user;
  res.set('Cache-Control', 'no-store').json({
    user: { id, email, nombre, role, permises, activo, mustChangePassword, createdAt },
  });
};

exports.logout = (req, res) => {
  clearSession(res);
  res.set('Cache-Control', 'no-store').status(204).end();
};

// Cambiar contraseña (usuario): valida actual y guarda nueva
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (typeof currentPassword !== 'string' || !currentPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ message: 'Introduce tu contraseña actual y una nueva de al menos 6 caracteres.' });
    }

    const user = res.locals.sessionAccount;

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) return res.status(401).json({ message: 'La contraseña actual es incorrecta' });
    if (await bcrypt.compare(newPassword, user.password)) {
      return res.status(400).json({ message: 'La nueva contraseña debe ser distinta de la actual.' });
    }

    const salt = await bcrypt.genSalt(10);
    const newHashedPassword = await bcrypt.hash(newPassword, salt);

    const updatedUser = await User.changeOwnPassword(user, newHashedPassword);
    if (!updatedUser) {
      clearSession(res);
      return res.status(401).json({ code: 'SESSION_REQUIRED', message: 'La cuenta cambió. Inicia sesión de nuevo.' });
    }
    setSession(res, updatedUser);

    const logUser = req.user || { id: user.id, nombre: user.nombre, role: user.role };
    LoggerService.log(logUser, 'ACTUALIZAR', 'SEGURIDAD', 'Cambió su propia contraseña');

    res.set('Cache-Control', 'no-store').json({
      message: 'Contraseña actualizada correctamente',
      user: updatedUser.toSafeJSON()
    });

  } catch (error) {
    console.error("Error password:", error);
    res.status(500).json({ message: 'Error al actualizar contraseña' });
  }
};

// --- Zona de administración ---
// Listar usuarios (devuelve JSON ya limpio por el modelo)
exports.getAllUsers = async (req, res) => {
  try {
    const users = await User.getAll(); // El modelo ya devuelve el JSON limpio
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Error al obtener usuarios' });
  }
};

// Activar/desactivar usuario (evita desactivarse a sí mismo)
exports.toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params; 
    const { activo } = req.body; 

    if (req.user && req.user.id === id) return res.status(400).json({ message: "No puedes desactivarte a ti mismo." });

    if (typeof activo !== 'boolean') return res.status(400).json({ message: 'Estatus no válido.' });
    await User.update(id, activo ? { activo } : { activo, sessionVersion: randomUUID() });

    LoggerService.log(
      req.user, 'ACTUALIZAR', 'USUARIOS', 
      `Cambió estatus usuario ${id} a: ${activo ? 'ACTIVO' : 'INACTIVO'}`, 
      { usuario_afectado: id }
    );

    res.json({ message: `Estatus actualizado a ${activo ? 'Activo' : 'Inactivo'}` });
  } catch (error) {
    res.status(500).json({ message: 'Error al actualizar estatus' });
  }
};

// Reset de contraseña por admin (genera hash y obliga cambio opcional)
exports.adminResetPassword = async (req, res) => {
  try {
    const { id } = req.params; 
    const { newPassword, requireChange } = req.body; 

    if (!newPassword) return res.status(400).json({ message: "Contraseña obligatoria" });

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(newPassword, salt);

    await User.update(id, { 
        password: hash, 
        mustChangePassword: requireChange === true,
        sessionVersion: randomUUID()
    });

    LoggerService.log(req.user, 'ACTUALIZAR', 'SEGURIDAD', `Admin reseteó contraseña usuario ${id}`, { usuario_afectado: id });

    res.json({ message: 'Contraseña restablecida.' });
  } catch (error) {
    res.status(500).json({ message: 'Error al resetear contraseña' });
  }
};

// Actualizar usuario (nombre, email, role, permisos)
exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, email, role, permises } = req.body;

    if (!nombre || !email || !role) return res.status(400).json({ message: 'Datos incompletos.' });

    await User.update(id, { nombre, email, role, permises: permises || [] });

    LoggerService.log(
        req.user, 'EDITAR', 'USUARIOS', 
        `Actualizó perfil usuario ${id}`, 
        { usuario_afectado: id, cambios: { nombre, email, role, permises } }
    );

    res.json({ message: 'Usuario actualizado.' });
  } catch (error) {
    res.status(500).json({ message: 'Error al actualizar usuario' });
  }
};
exports.getUserDirectory = async (req, res) => {
  try {
    const users = await User.getAll();
    res.json(users.map(({ id, nombre, email, role }) => ({ id, nombre, email, role })));
  } catch {
    res.status(500).json({ message: 'Error al obtener el directorio.' });
  }
};

exports.authorizeUserChange = async (req, res, next) => {
  const { role, permises } = req.body || {};
  if (permises !== undefined && (!Array.isArray(permises) || permises.some(p => typeof p !== 'string'))) {
    return res.status(400).json({ message: 'Permisos no validos.' });
  }
  if (isDeveloper(req.user)) return next();

  const canManage = user => (
    !isDeveloper(user) &&
    (!user.permises || (Array.isArray(user.permises) && user.permises.every(p => req.user.permises.includes(p))))
  );
  const denied = () => res.status(403).json({ message: 'Acceso denegado.' });
  if (!canManage({ role, permises }) || req.params.id === req.user.id) return denied();
  if (req.params.id) {
    try {
      const target = await User.findById(req.params.id);
      if (!target) return res.status(404).json({ message: 'Usuario no encontrado.' });
      if (!canManage(target)) return denied();
    } catch {
      return res.status(500).json({ message: 'Error al verificar permisos.' });
    }
  }
  return next();
};
