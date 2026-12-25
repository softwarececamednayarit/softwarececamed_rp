const Atendido = require('../models/atendidoModel');
const sheetsService = require('./googleSheetsService');

async function exportarExpedientes(filtros, generarReporte) {
  const expedientes = await Atendido.getFullList(filtros);
  if (expedientes.length === 0) return { sinRegistros: true };

  return { resultado: await generarReporte(expedientes) };
}

const exportarPadron = filtros => exportarExpedientes(
  filtros,
  expedientes => sheetsService.generarReporteCompleto(expedientes)
);

const exportarRegistroClasico = filtros => exportarExpedientes(
  filtros,
  expedientes => sheetsService.generarReporteClasico(expedientes)
);

module.exports = { exportarPadron, exportarRegistroClasico };
