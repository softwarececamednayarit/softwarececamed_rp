import React, { useState, useEffect, useCallback, useMemo } from 'react';
import ArchivoFilters from '../components/ArchivoFilters'; 
import { 
  FolderOpen, RefreshCw, Plus, FileText, Loader2, FileSpreadsheet // <-- Añadido icono para Sheets
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-hot-toast';
import UploadModal from '../components/UploadModal'; 
import FileTable from '../components/FileTable';
import archivosService from '../services/archivosService';
import { useSearchParams } from 'react-router-dom';
import PdfPreview from '../components/PdfPreview';

const Archivos = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const idPdf = searchParams.get('pdf');
  const cerrarPdf = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('pdf');
    setSearchParams(params, { replace: true });
  };
  const [loading, setLoading] = useState(true);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false); // <-- Nuevo estado para el reporte
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [archivos, setArchivos] = useState([]);
  const [activeTab, setActiveTab] = useState('mis-archivos'); 
  const [selectedFile, setSelectedFile] = useState(null);

  const [filters, setFilters] = useState({
    search: '',
    tipo: '',
    orden: 'fechaDesc',
    origen: '',
    fechaInicio: '',
    fechaFin: ''
  });

  const fetchArchivos = useCallback(async () => {
    setLoading(true);
    try {
      let response;
      if (activeTab === 'mis-archivos') {
        response = await archivosService.getMisArchivos();
      } else if (activeTab === 'compartidos') {
        response = await archivosService.getCompartidos();
      } else if (activeTab === 'papelera') {
        response = await archivosService.getArchivosBorrados();
      }

      if (response?.success) {
        setArchivos(response.data);
      } else {
        setArchivos([]);
      }
    } catch (error) {
      console.error("Error al cargar archivos:", error);
      toast.error("No se pudieron cargar los expedientes");
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchArchivos();
  }, [fetchArchivos]);

  // --- NUEVA FUNCIÓN PARA GENERAR REPORTE ---
  const handleGenerarReporte = async () => {
    setIsGeneratingReport(true);
    const toastId = toast.loading("Generando reporte en Google Sheets...");
    
    try {
      const response = await archivosService.generarReporteSheets();
      if (response.success) {
        toast.success(`Reporte generado (${response.count} registros)`, { id: toastId });
        // Abrir el enlace de Google Sheets en una nueva pestaña
        if (response.url) {
          window.open(response.url, '_blank', 'noopener,noreferrer');
        }
      } else {
        toast.error("Ocurrió un problema al generar el reporte", { id: toastId });
      }
    } catch (error) {
      console.error("Error generando reporte:", error);
      toast.error(error.response?.data?.error || "Fallo al conectar con el servidor", { id: toastId });
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const archivosProcesados = useMemo(() => {
    return archivos
      .filter(file => {
        const matchesSearch = 
          file.nombreOriginal?.toLowerCase().includes(filters.search.toLowerCase()) ||
          file.noOficio?.toLowerCase().includes(filters.search.toLowerCase());
        
        const matchesTipo = !filters.tipo || file.tipoDocumento === filters.tipo;
        
        const matchesOrigen = !filters.origen || 
          file.origen?.toLowerCase().includes(filters.origen.toLowerCase());
        
        const docDate = file.fechaDocumento ? new Date(file.fechaDocumento) : null;
        const matchesDate = (!filters.fechaInicio || (docDate && docDate >= new Date(filters.fechaInicio))) &&
                            (!filters.fechaFin || (docDate && docDate <= new Date(filters.fechaFin)));

        return matchesSearch && matchesTipo && matchesOrigen && matchesDate;
      })
      .sort((a, b) => {
        switch (filters.orden) {
          case 'alfabeticoAsc': return a.nombreOriginal.localeCompare(b.nombreOriginal);
          case 'alfabeticoDesc': return b.nombreOriginal.localeCompare(a.nombreOriginal);
          case 'fechaAsc': return new Date(a.fechaDocumento) - new Date(b.fechaDocumento);
          case 'fechaDesc': return new Date(b.fechaDocumento) - new Date(a.fechaDocumento);
          case 'tamanioDesc': return (b.size || 0) - (a.size || 0);
          case 'tamanioAsc': return (a.size || 0) - (b.size || 0);
          default: return 0;
        }
      });
  }, [archivos, filters]);

  const handleOpenEdit = (file) => {
    setSelectedFile(file);
    setIsUploadModalOpen(true);
  };

  const handleOpenUpload = () => {
    setSelectedFile(null);
    setIsUploadModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsUploadModalOpen(false);
    setSelectedFile(null);
    fetchArchivos();
  };

  return (
    <div className="p-6 space-y-6">
      <header className="bg-white p-6 md:p-8 rounded-[2rem] shadow-xl shadow-slate-200/60 border border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-indigo-50 to-transparent rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 opacity-50 pointer-events-none" />
        <div className="flex items-center gap-5 relative z-10">
          <div className="p-4 bg-slate-900 rounded-2xl text-white shadow-lg shadow-slate-900/20 hidden sm:block">
            <FolderOpen size={32} /> 
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight text-left">Gestión de Expedientes</h1>
            <p className="text-slate-500 font-medium text-sm mt-1 text-left">
              Repositorio digital del <span className="text-indigo-600 font-bold">SACRE</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 relative z-10">
          <button onClick={fetchArchivos} disabled={loading} className="p-3 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all disabled:opacity-50" title="Sincronizar">
            <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
          </button>
          
          {/* --- NUEVO BOTÓN DE REPORTE --- */}
          <button 
            onClick={handleGenerarReporte} 
            disabled={isGeneratingReport || loading} 
            className="flex items-center gap-2 bg-emerald-50 text-emerald-600 px-5 py-3 rounded-2xl font-bold hover:bg-emerald-100 hover:text-emerald-700 transition-all disabled:opacity-50 active:scale-95 border border-emerald-100/50"
            title="Exportar Reporte a Google Sheets"
          >
            {isGeneratingReport ? <Loader2 size={20} className="animate-spin" /> : <FileSpreadsheet size={20} />}
            <span className="hidden lg:inline">Generar Reporte</span>
          </button>

          <button onClick={handleOpenUpload} className="flex items-center gap-2 bg-slate-900 text-white px-6 py-3 rounded-2xl font-bold hover:bg-indigo-600 transition-all shadow-lg shadow-slate-900/20 active:scale-95">
            <Plus size={20} />
            <span className="hidden sm:inline">Subir Archivo</span>
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex gap-8 border-b border-slate-100 px-4">
        {[{ id: 'mis-archivos', label: 'Mis Archivos' }, { id: 'compartidos', label: 'Compartidos' }, { id: 'papelera', label: 'Papelera' }].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`pb-4 text-xs font-black uppercase tracking-widest transition-all relative ${activeTab === tab.id ? 'text-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}
          >
            {tab.label}
            {activeTab === tab.id && <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-1 bg-indigo-600 rounded-t-full" />}
          </button>
        ))}
      </div>

      {/* Filtros dinámicos especializados */}
      <ArchivoFilters 
        filters={filters} 
        onFilterChange={setFilters}
        onReset={() => setFilters({ search: '', tipo: '', orden: 'fechaDesc', origen: '', fechaInicio: '', fechaFin: '' })}
      />

      <main className="min-h-[500px] bg-white rounded-[2.5rem] shadow-sm border border-slate-100 overflow-hidden relative">
        {loading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-white/60 backdrop-blur-[2px] z-20">
            <Loader2 className="animate-spin text-indigo-600" size={48} />
            <p className="text-slate-500 font-bold animate-pulse">Consultando...</p>
          </div>
        ) : archivosProcesados.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-10 text-center">
            <div className="bg-slate-50 p-8 rounded-[3rem] mb-6">
              <FileText size={64} className="text-slate-200" />
            </div>
            <h3 className="text-xl font-bold text-slate-800">No se encontraron archivos</h3>
            <p className="text-slate-400 mt-2 max-w-xs leading-relaxed">
              {filters.search ? `No hay resultados para "${filters.search}".` : "Aún no se han registrado documentos."}
            </p>
          </div>
        ) : (
          <FileTable 
            archivos={archivosProcesados} 
            onRefresh={fetchArchivos} 
            onEdit={handleOpenEdit}
          />
        )}
      </main>

      <footer className="flex justify-between items-center px-4 py-2">
        <div className="flex items-center gap-2">
          <span className={`flex h-2 w-2 rounded-full ${loading ? 'bg-amber-400' : 'bg-emerald-500'}`}></span>
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
            {loading ? 'Sincronizando...' : 'Conexión con Drive Activa'}
          </span>
        </div>
        <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">SACRE v1.0 • CECAMED NAYARIT</div>
      </footer>

      {idPdf && <PdfPreview key={idPdf} file={{ id: idPdf }} onClose={cerrarPdf} />}

      <AnimatePresence>
        {isUploadModalOpen && (
          <UploadModal 
            isOpen={isUploadModalOpen} 
            onClose={handleCloseModal}
            archivoParaEditar={selectedFile}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default Archivos;
