const express = require('express');
const router = express.Router();
const atendidoController = require('../controllers/atendidoController');
const { verifyToken, requirePermission } = require('../middleware/authMiddleware');

// Aplicar autenticación a todas las rutas de este router
router.use(verifyToken);
const atender = requirePermission('atendidos');
const editarExpediente = requirePermission('atendidos', 'padron', 'gestion');
const operacionTecnica = requirePermission();

// Rutas estáticas / específicas — siempre antes de las dinámicas
// Nota: si colocas rutas fijas debajo de `/:id` Express las capturará como id.

// Estadísticas
router.get('/resumen', requirePermission('estadisticas'), atendidoController.getResumenMensual);

// REPORTES / EXPORTACIÓN
// Padrón: genera Google Sheet (GET porque no modifica la BD)
router.get('/padron/exportar', requirePermission('padron'), atendidoController.exportarExpedientesAPadron);

// Registro clásico: formato alternativo con folios
router.get('/clasico/exportar', requirePermission('gestion'), atendidoController.exportarRegistroClasico);

// Vista previa completa para tablas
router.get('/padron/completo', requirePermission('padron', 'gestion', 'estadisticas'), atendidoController.getAllExpedientes);

// UTILIDADES (uso técnico/admin)
router.post('/migracion', operacionTecnica, atendidoController.migrarExpedientes);

// Lista básica (paginación/filtrado via query)
router.get('/', atender, atendidoController.getAtendidos);
router.get('/listado', atender, atendidoController.getAtendidosPage);
router.get('/contadores', atender, atendidoController.getAtendidosSummary);

// RUTAS DINÁMICAS (con :id) — colocar al final
// Obtener expediente completo (base + detalle)
router.get('/:id/completo', editarExpediente, atendidoController.getExpedienteCompleto);

// Guardar/actualizar datos del padrón para un expediente
router.put('/:id/padron', editarExpediente, atendidoController.updateExpedienteDetalle);

// Actualizar estatus SIREMED en el detalle
router.put('/:id/estatus-siremed', editarExpediente, atendidoController.updateEstatusSiremed);

// Obtener datos base por id
router.get('/:id', editarExpediente, atendidoController.getAtendidoById);

// Eliminar expediente (borrado físico; requiere precaución)
router.delete('/:id', operacionTecnica, atendidoController.deleteExpediente);

// Historial cronológico de seguimientos
router.get('/:id/seguimientos', atender, atendidoController.getSeguimientos);
router.post('/:id/seguimientos', atender, atendidoController.addSeguimiento);

// Rutas exclusivas para el Representante
router.get('/:id/representante', editarExpediente, atendidoController.getRepresentante);
router.post('/:id/representante', editarExpediente, atendidoController.addRepresentante);
router.put('/:id/representante', editarExpediente, atendidoController.updateRepresentante);

// Rutas para datos de documentos (datos_docs)
router.post('/:id/datos-docs', atender, atendidoController.addDatosDocs);
router.put('/:id/datos-docs', atender, atendidoController.updateDatosDocs);

module.exports = router;