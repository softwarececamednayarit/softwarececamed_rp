import { useEffect, useState, useMemo } from 'react';
import { AtendidosService } from '../services/atendidosService'; 
import { StatCard } from '../components/StatCard';
import { DataTable } from '../components/DataTable';
import DocumentosModal from '../components/DocumentosModal';
import MenuQuejasModal from '../components/MenuQuejasModal';
import { SearchFilters } from '../components/SearchFilters';
import { DetailModal } from '../components/DetailModal';
import DocumentosQuejaModal from '../components/DocumentosQuejaModal';
import DocumentosAudienciaModal from '../components/DocumentosAudienciaModal';
import DocumentoRecepcionContestacionModal from '../components/DocumentoRecepcionContestacionModal';
import DocumentoNoSujecionModal from '../components/DocumentoNoSujecionModal';
import DocumentoDeclaracionVoluntadModal from '../components/DocumentoDeclaracionVoluntadModal';
import DocumentoAudienciaConciliacionModal from '../components/DocumentoAudienciaConciliacionModal';
import DocumentoAcuerdoSenalamientoModal from '../components/DocumentoAcuerdoSenalamientoModal';
import DocumentoAudienciaNoConciliadaModal from '../components/DocumentoAudienciaNoConciliadaModal';
import DocumentoDiferimientoAudienciaModal from '../components/DocumentoDiferimientoAudienciaModal';
import { normalizeText } from '../utils/formatters';
import { Users, MessageSquare, AlertCircle, Compass, RefreshCw, Briefcase, Zap, FileText, Scale } from 'lucide-react';
import { toast } from 'react-hot-toast';

const PAGE_SIZE = 25;

const Atendidos = () => {
  const [page, setPage] = useState(1);
  const [atendidos, setAtendidos] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [documentItem, setDocumentItem] = useState(null);
  const [documentQuejaItem, setDocumentQuejaItem] = useState(null);
  const [documentAudienciaItem, setDocumentAudienciaItem] = useState(null);
  const [documentRecepcionContestacionItem, setDocumentRecepcionContestacionItem] = useState(null);
  const [documentNoSujecionItem, setDocumentNoSujecionItem] = useState(null);
  const [documentDeclaracionVoluntadItem, setDocumentDeclaracionVoluntadItem] = useState(null);
  const [documentAudienciaConciliacionItem, setDocumentAudienciaConciliacionItem] = useState(null);
  const [documentAcuerdoSenalamientoItem, setDocumentAcuerdoSenalamientoItem] = useState(null);
  const [documentAudienciaNoConciliadaItem, setDocumentAudienciaNoConciliadaItem] = useState(null);
  const [documentDiferimientoAudienciaItem, setDocumentDiferimientoAudienciaItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [menuQuejaItem, setMenuQuejaItem] = useState(null);
  
  const [filters, setFilters] = useState({ 
    nombre: '', 
    tipo: '', 
    orden: 'desc', 
    fechaInicio: '',
    fechaFin: ''
  });

  const handleFilterChange = (nextFilters) => {
    setFilters(nextFilters);
    setPage(1);
  };

  const resetFilters = () => handleFilterChange({
    nombre: '', 
    tipo: '', 
    orden: 'desc', 
    fechaInicio: '', 
    fechaFin: '' 
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const res = await AtendidosService.getAll();
      setAtendidos(res.data || []);
      setPage(1);
    } catch (err) {
      console.error("Error al obtener datos:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleDocumentClick = async (item) => {
    const toastId = toast.loading("Cargando expediente completo...");
    
    try {
      // 1. Obtenemos los datos y los guardamos en 'dataCompleta'
      const dataCompleta = await AtendidosService.getCompleto(item.id);
      
      // 2. Extraemos los datos correctamente:
      // Si dataCompleta tiene una propiedad .data (como en Axios), usamos eso.
      // Si no, usamos el objeto tal cual.
      const finalData = dataCompleta.data || dataCompleta;
      
      // 3. Ahora sí, seteamos el estado con los datos limpios
      setDocumentItem(finalData);
      
      toast.dismiss(toastId);
    } catch (err) {
      console.error("Error al cargar datos completos:", err);
      toast.error("No se pudo cargar la información del expediente", { id: toastId });
    }
  };

  const handleDocumentQuejaClick = async (item) => {
    const toastId = toast.loading("Cargando expediente para Queja...");
    
    try {
      const dataCompleta = await AtendidosService.getCompleto(item.id);
      const finalData = dataCompleta.data || dataCompleta;
      
      setDocumentQuejaItem(finalData); // Seteamos el estado del nuevo modal
      toast.dismiss(toastId);
    } catch (err) {
      console.error("Error al cargar datos completos:", err);
      toast.error("No se pudo cargar la información del expediente", { id: toastId });
    }
  };

  const handleDocumentAudienciaClick = async (item) => {
    const toastId = toast.loading("Cargando expediente para Audiencia...");
    try {
      const dataCompleta = await AtendidosService.getCompleto(item.id);
      const finalData = dataCompleta.data || dataCompleta;
      setDocumentAudienciaItem(finalData);
      toast.dismiss(toastId);
    } catch (err) {
      console.error("Error al cargar datos completos:", err);
      toast.error("No se pudo cargar la información del expediente", { id: toastId });
    }
  };

  const handleDocumentRecepcionClick = async (item) => {
    const toastId = toast.loading("Cargando expediente para Auto de Recepción...");
    try {
      const dataCompleta = await AtendidosService.getCompleto(item.id);
      const finalData = dataCompleta.data || dataCompleta;
      setDocumentRecepcionContestacionItem(finalData);
      toast.dismiss(toastId);
    } catch (err) {
      console.error("Error al cargar datos completos:", err);
      toast.error("No se pudo cargar la información del expediente", { id: toastId });
    }
  };

  const handleDocumentNoSujecionClick = async (item) => {
    const toastId = toast.loading("Cargando expediente para No Sujeción...");
    try {
      const dataCompleta = await AtendidosService.getCompleto(item.id);
      const finalData = dataCompleta.data || dataCompleta;
      setDocumentNoSujecionItem(finalData);
      toast.dismiss(toastId);
    } catch (err) {
      console.error("Error al cargar datos:", err);
      toast.error("No se pudo cargar la información", { id: toastId });
    }
  };

  const handleDocumentDeclaracionVoluntadClick = async (item) => {
    const toastId = toast.loading("Cargando expediente para Declaración de Voluntad...");
    try {
      const dataCompleta = await AtendidosService.getCompleto(item.id);
      const finalData = dataCompleta.data || dataCompleta;
      setDocumentDeclaracionVoluntadItem(finalData);
      toast.dismiss(toastId);
    } catch (err) {
      console.error("Error al cargar datos:", err);
      toast.error("No se pudo cargar la información", { id: toastId });
    }
  };

  const handleDocumentAudienciaConciliacionClick = async (item) => {
    const toastId = toast.loading("Cargando expediente para Audiencia Conciliación...");
    try {
      const dataCompleta = await AtendidosService.getCompleto(item.id);
      const finalData = dataCompleta.data || dataCompleta;
      setDocumentAudienciaConciliacionItem(finalData);
      toast.dismiss(toastId);
    } catch (err) {
      console.error("Error al cargar datos:", err);
      toast.error("No se pudo cargar la información", { id: toastId });
    }
  };

  const handleDocumentAcuerdoSenalamientoClick = async (item) => {
    const toastId = toast.loading("Cargando expediente para Acuerdo y Señalamiento...");
    try {
      const dataCompleta = await AtendidosService.getCompleto(item.id);
      const finalData = dataCompleta.data || dataCompleta;
      setDocumentAcuerdoSenalamientoItem(finalData);
      toast.dismiss(toastId);
    } catch (err) {
      console.error("Error al cargar datos:", err);
      toast.error("No se pudo cargar la información", { id: toastId });
    }
  };

  const handleDocumentAudienciaNoConciliadaClick = async (item) => {
    const toastId = toast.loading("Cargando expediente para Audiencia No Conciliada...");
    try {
      const dataCompleta = await AtendidosService.getCompleto(item.id);
      const finalData = dataCompleta.data || dataCompleta;
      setDocumentAudienciaNoConciliadaItem(finalData);
      toast.dismiss(toastId);
    } catch (err) {
      console.error("Error al cargar datos:", err);
      toast.error("No se pudo cargar la información", { id: toastId });
    }
  };

  const handleDocumentDiferimientoAudienciaClick = async (item) => {
    const toastId = toast.loading("Cargando expediente para Diferimiento de Audiencia...");
    try {
      const dataCompleta = await AtendidosService.getCompleto(item.id);
      const finalData = dataCompleta.data || dataCompleta;
      setDocumentDiferimientoAudienciaItem(finalData);
      toast.dismiss(toastId);
    } catch (err) {
      console.error("Error al cargar datos:", err);
      toast.error("No se pudo cargar la información", { id: toastId });
    }
  };

  const dataFiltrada = useMemo(() => {
    let filtered = atendidos.filter(item => {
      const busqueda = normalizeText(filters.nombre);
      const textoCompleto = normalizeText(`${item.nombre} ${item.apellido_paterno} ${item.apellido_materno} ${item.institucion || ''} ${item.autoridad_responsable || ''}`);
      const coincideTexto = textoCompleto.includes(busqueda);
      
      const filtroTipo = normalizeText(filters.tipo);
      const itemTipo = normalizeText(item.tipo);
      let coincideTipo = true;
      
      if (filters.tipo !== "") {
          if (filtroTipo === "asesoria") {
             coincideTipo = itemTipo.includes("asesoria");
          } else {
             coincideTipo = itemTipo === filtroTipo;
          }
      }

      let coincideFecha = true;
      if (item.fecha_recepcion) {
          const fechaItem = new Date(item.fecha_recepcion); 
          
          if (filters.fechaInicio) {
              const inicio = new Date(filters.fechaInicio);
              inicio.setHours(0, 0, 0, 0); 
              if (fechaItem < inicio) coincideFecha = false;
          }
          
          if (filters.fechaFin && coincideFecha) {
              const fin = new Date(filters.fechaFin);
              fin.setHours(23, 59, 59, 999); 
              if (fechaItem > fin) coincideFecha = false;
          }
      }

      return coincideTexto && coincideTipo && coincideFecha;
    });

    return filtered.sort((a, b) => {
        const fechaA = new Date(a.fecha_recepcion || 0).getTime();
        const fechaB = new Date(b.fecha_recepcion || 0).getTime();
        
        if (filters.orden === 'asc') {
            return fechaA - fechaB; 
        } else {
            return fechaB - fechaA; 
        }
    });

  }, [atendidos, filters]);

  const totalPages = Math.ceil(dataFiltrada.length / PAGE_SIZE);
  const pageStart = (page - 1) * PAGE_SIZE;
  const pageRows = dataFiltrada.slice(pageStart, pageStart + PAGE_SIZE);

  const stats = useMemo(() => {
    const countByKeyword = (keyword) => 
      atendidos.filter(a => normalizeText(a.tipo).includes(normalizeText(keyword))).length;

    const totalAsesorias = countByKeyword('ASESORIA');
    const asesoriaInmediata = countByKeyword('INMEDIATA');
    
    return {
      total: atendidos.length,
      quejas: countByKeyword('QUEJA'),
      gestiones: countByKeyword('GESTION'),
      dictamenes: countByKeyword('DICTAMEN'),
      orientaciones: countByKeyword('ORIENTACION'),
      totalAsesorias,
      asesoriaInmediata,
      asesoriaGeneral: totalAsesorias - asesoriaInmediata
    };
  }, [atendidos]);

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50">
      <div className="max-w-screen-2xl mx-auto px-6 md:px-12 py-10 md:py-16 space-y-12">
        
        {/* HEADER */}
        <header className="bg-white p-6 md:p-8 rounded-[2rem] shadow-xl shadow-slate-200/60 border border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-indigo-50 to-transparent rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 opacity-50 pointer-events-none" />
          
          <div className="flex items-center gap-5 relative z-10">
            <div className="p-4 bg-slate-900 rounded-2xl text-white shadow-lg shadow-slate-900/20 hidden sm:block">
              <Users size={32} /> 
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">
                Panel de Atendidos
              </h1>
              <div className="flex items-center gap-2 mt-1">
                <span className={`flex h-2 w-2 rounded-full ${loading ? 'bg-amber-400 animate-pulse' : 'bg-emerald-500'}`}></span>
                <p className="text-slate-500 font-medium text-sm">
                  Mostrando <span className="text-slate-900 font-bold">{dataFiltrada.length}</span> resultados de su búsqueda.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-6 sm:gap-10 border-t md:border-t-0 md:border-l border-slate-100 pt-6 md:pt-0 md:pl-10 relative z-10">
            <div className="flex flex-col items-start md:items-center">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Total Histórico</span>
                <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-black text-slate-900 leading-none">{stats.total}</span>
                    <span className="text-sm font-bold text-slate-400">Reg.</span>
                </div>
            </div>

            <button 
              onClick={fetchData} 
              disabled={loading} 
              className="group flex items-center justify-center gap-2 bg-indigo-50 border border-indigo-100 px-5 py-3 rounded-xl font-bold text-indigo-700 hover:bg-indigo-600 hover:text-white transition-all shadow-sm active:scale-95 disabled:opacity-50"
            >
              <RefreshCw size={16} className={`transition-transform ${loading ? 'animate-spin' : 'group-hover:rotate-180'}`} />
              <span className="hidden sm:inline">{loading ? 'Actualizar' : 'Sincronizar'}</span>
            </button>
          </div>
        </header>

        {/* ESTADÍSTICAS - 5 TARJETAS EN UNA SOLA FILA */}
        <section className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-6">
          
          <StatCard title="Quejas" count={stats.quejas} icon={<AlertCircle size={24} />} colorClass="bg-rose-600 shadow-xl shadow-rose-100" />
          <StatCard title="Gestiones" count={stats.gestiones} icon={<Briefcase size={24} />} colorClass="bg-emerald-600 shadow-xl shadow-emerald-100" />
          <StatCard title="Dictámenes" count={stats.dictamenes} icon={<Scale size={24} />} colorClass="bg-purple-600 shadow-xl shadow-purple-100" />

          {/* Tarjeta Asesorías Original (Con su Hover) */}
          <div className="group relative bg-white p-6 rounded-[2rem] shadow-xl shadow-slate-200 border border-slate-100 overflow-hidden transition-all duration-300 hover:shadow-blue-200 hover:border-blue-100 cursor-default">
            <div className="flex items-center gap-4 transition-all duration-300 group-hover:opacity-0 group-hover:scale-95">
                <div className="p-4 bg-blue-600 rounded-2xl text-white shadow-lg shadow-blue-100 shrink-0">
                    <MessageSquare size={24} />
                </div>
                <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Asesorías</p>
                    <h3 className="text-3xl font-black text-slate-900 leading-none">{stats.totalAsesorias}</h3>
                </div>
            </div>
            <div className="absolute inset-0 bg-blue-600 z-10 opacity-0 group-hover:opacity-100 transition-all duration-300 flex flex-col justify-center">
               <div className="flex h-full divide-x divide-white/20 relative z-20">
                  <div className="flex-1 flex flex-col items-center justify-center p-2 text-center group/item">
                      <div className="mb-1 text-blue-200 group-hover/item:text-white transition-colors"><Zap size={20} /></div>
                      <span className="text-2xl font-black text-white">{stats.asesoriaInmediata}</span>
                      <span className="text-[9px] font-bold text-blue-200 uppercase tracking-widest mt-1">Inmediata</span>
                  </div>
                  <div className="flex-1 flex flex-col items-center justify-center p-2 text-center group/item">
                      <div className="mb-1 text-blue-200 group-hover/item:text-white transition-colors"><FileText size={20} /></div>
                      <span className="text-2xl font-black text-white">{stats.asesoriaGeneral}</span>
                      <span className="text-[9px] font-bold text-blue-200 uppercase tracking-widest mt-1">General</span>
                  </div>
               </div>
            </div>
          </div>

          <StatCard title="Orientaciones" count={stats.orientaciones} icon={<Compass size={24} />} colorClass="bg-amber-500 shadow-xl shadow-amber-100" />
          
        </section>

        {/* TABLA Y FILTROS */}
        <section className="bg-white rounded-[2.5rem] border border-slate-200 shadow-xl shadow-slate-200/50 overflow-hidden">
          <div className="p-8 md:p-10 space-y-8">
            <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-6 border-b border-slate-100 pb-8">
              <div className="mb-4 xl:mb-0">
                  <h3 className="text-xl font-bold text-slate-800">Listado de Seguimiento</h3>
                  <p className="text-xs text-slate-400 mt-1">Gestione y filtre los expedientes</p>
              </div>
              
              <div className="flex-1 max-w-4xl">
                  <SearchFilters 
                    filters={filters} 
                    onFilterChange={handleFilterChange}
                    onReset={resetFilters}
                  />
              </div>
            </div>

            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center bg-slate-50/30 rounded-3xl border-2 border-dashed border-slate-100">
                <RefreshCw size={48} className="animate-spin text-indigo-500 mb-4" />
                <span className="text-slate-500 font-bold text-lg">Sincronizando...</span>
              </div>
            ) : (
              <>
                <DataTable
                  data={pageRows}
                  onDetailClick={setSelectedItem}
                  onDocumentClick={handleDocumentClick}
                  onOpenMenuQueja={setMenuQuejaItem}
                />

                {totalPages > 1 && (
                  <nav aria-label="Paginación de Atendidos" className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
                    <p aria-live="polite" className="text-sm text-slate-600">
                      Página {page} de {totalPages}. Registros {pageStart + 1}–{pageStart + pageRows.length} de {dataFiltrada.length}.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPage(page - 1)}
                        disabled={page === 1}
                        className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-2 text-sm font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                      >
                        Anterior
                      </button>
                      <button
                        type="button"
                        onClick={() => setPage(page + 1)}
                        disabled={page === totalPages}
                        className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-2 text-sm font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                      >
                        Siguiente
                      </button>
                    </div>
                  </nav>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {selectedItem && (
        <DetailModal item={selectedItem} onClose={() => setSelectedItem(null)} />
      )}
      {documentItem && (
        <DocumentosModal 
          isOpen={!!documentItem} 
          onClose={() => setDocumentItem(null)} 
          item={documentItem} 
        />
      )}

      <MenuQuejasModal
        isOpen={!!menuQuejaItem}
        onClose={() => setMenuQuejaItem(null)}
        item={menuQuejaItem}
        onOpenDocumentos={handleDocumentQuejaClick}
        onOpenAudiencia={handleDocumentAudienciaClick}
        onOpenRecepcion={handleDocumentRecepcionClick}
        onOpenNoSujecion={handleDocumentNoSujecionClick}
        onOpenDeclaracionVoluntad={handleDocumentDeclaracionVoluntadClick}
        onOpenAudienciaConciliacion={handleDocumentAudienciaConciliacionClick}
        onOpenAcuerdoSenalamiento={handleDocumentAcuerdoSenalamientoClick}
        onOpenAudienciaNoConciliada={handleDocumentAudienciaNoConciliadaClick}
        onOpenDiferimientoAudiencia={handleDocumentDiferimientoAudienciaClick}
      />

      {documentQuejaItem && (
        <DocumentosQuejaModal 
          isOpen={!!documentQuejaItem} 
          onClose={() => setDocumentQuejaItem(null)} 
          item={documentQuejaItem} 
        />
      )}

      {documentAudienciaItem && (
        <DocumentosAudienciaModal 
          isOpen={!!documentAudienciaItem} 
          onClose={() => setDocumentAudienciaItem(null)} 
          item={documentAudienciaItem} 
        />
      )}

      {documentRecepcionContestacionItem && (
        <DocumentoRecepcionContestacionModal 
          isOpen={!!documentRecepcionContestacionItem}
          onClose={() => setDocumentRecepcionContestacionItem(null)}
          item={documentRecepcionContestacionItem}
        />
      )}

      {documentNoSujecionItem && (
        <DocumentoNoSujecionModal 
          isOpen={!!documentNoSujecionItem}
          onClose={() => setDocumentNoSujecionItem(null)}
          item={documentNoSujecionItem}
        />
      )}

      {documentDeclaracionVoluntadItem && (
        <DocumentoDeclaracionVoluntadModal 
          isOpen={!!documentDeclaracionVoluntadItem}
          onClose={() => setDocumentDeclaracionVoluntadItem(null)}
          item={documentDeclaracionVoluntadItem}
        />
      )}

      {documentAudienciaConciliacionItem && (
        <DocumentoAudienciaConciliacionModal 
          isOpen={!!documentAudienciaConciliacionItem}
          onClose={() => setDocumentAudienciaConciliacionItem(null)}
          item={documentAudienciaConciliacionItem}
        />
      )}

      {documentAcuerdoSenalamientoItem && (
        <DocumentoAcuerdoSenalamientoModal 
          isOpen={!!documentAcuerdoSenalamientoItem}
          onClose={() => setDocumentAcuerdoSenalamientoItem(null)}
          item={documentAcuerdoSenalamientoItem}
        />
      )}

      {documentAudienciaNoConciliadaItem && (
        <DocumentoAudienciaNoConciliadaModal 
          isOpen={!!documentAudienciaNoConciliadaItem}
          onClose={() => setDocumentAudienciaNoConciliadaItem(null)}
          item={documentAudienciaNoConciliadaItem}
        />
      )}

      {documentDiferimientoAudienciaItem && (
        <DocumentoDiferimientoAudienciaModal 
          isOpen={!!documentDiferimientoAudienciaItem}
          onClose={() => setDocumentDiferimientoAudienciaItem(null)}
          item={documentDiferimientoAudienciaItem}
        />
      )}
    </div>
  );
};

export default Atendidos;