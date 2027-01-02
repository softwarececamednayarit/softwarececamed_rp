const express = require('express');
const router = express.Router();
const { verifySession, requireUpdatedPassword, requirePermission } = require('../middleware/authMiddleware');
const authController = require('../controllers/authController');

// Rutas públicas
router.post('/login', authController.login);
router.post('/logout', authController.logout);

// A partir de aquí todas las rutas requieren token válido
router.use(verifySession);

// Rutas de usuario (cualquier usuario autenticado)
router.get('/me', authController.me);
router.post('/change-password', authController.changePassword);

router.use(requireUpdatedPassword);

// Rutas de administración
router.get('/directory', authController.getUserDirectory);

const manageUsers = requirePermission('usuarios');
router.post('/register', manageUsers, authController.authorizeUserChange, authController.register);
router.get('/users', manageUsers, authController.getAllUsers);
router.patch('/users/:id/status', manageUsers, authController.authorizeUserChange,authController.toggleUserStatus);
router.patch('/users/:id/reset-password', manageUsers, authController.authorizeUserChange,authController.adminResetPassword);
router.put('/users/:id', manageUsers, authController.authorizeUserChange,authController.updateUser);

module.exports = router;
