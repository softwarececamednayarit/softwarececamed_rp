import { useEffect, useState } from 'react';
import { AtendidosService } from '../services/atendidosService'; 
import { StatCard } from '../components/StatCard';
import { DataTable } from '../components/DataTable';
import { SearchFilters } from '../components/SearchFilters';
import { DetailModal } from '../components/DetailModal';
import { toast } from 'react-hot-toast';
import { YearFilter } from '../components/YearFilter';
import { currentReceptionYear } from '../utils/formatters';
import { Users, MessageSquare, AlertCircle, Compass, RefreshCw, Briefcase, Zap, FileText, Scale } from 'lucide-react';
import { useDocumentosAtendidos } from '../hooks/useDocumentosAtendidos';

const PAGE_SIZE = 25;

const Atendidos = () => {
  const [anio, setAnio] = useState(currentReceptionYear);
  const [cursors, setCursors] = useState([null]);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState({ data: [], count: 0, nextCursor: null });
  const [stats, setStats] = useState({});
  const [statsStatus, setStatsStatus] = useState('loading');
  const page = cursors.length;
  const cursor = cursors.at(-1);
  const [selectedItem, setSelectedItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const { openGeneralDocument, openComplaintMenu, dialogs } = useDocumentosAtendidos();
  
  const [filters, setFilters] = useState({ 
    nombre: '', 
    tipo: '', 
    orden: 'desc', 
    fechaInicio: '',
    fechaFin: ''
  });

  const handleFilterChange = (nextFilters) => {
    setFilters(nextFilters);
    setCursors([null]);
  };

  const resetFilters = () => handleFilterChange({
    nombre: '', 
    tipo: '', 
    orden: 'desc', 
    fechaInicio: '', 
    fechaFin: '' 
  });

  useEffect(() => {
    const controller = new AbortController();
    AtendidosService.getCounters(anio, controller.signal, refresh > 0)
      .then(data => {
        if (controller.signal.aborted) return;
        setStats(data ?? {});
        setStatsStatus('loaded');
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setStatsStatus('error');
      });
    return () => controller.abort();
  }, [anio, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await AtendidosService.getPage({ ...filters, anio, cursor }, controller.signal);
        if (!controller.signal.aborted) setResult(data);
      } catch {
        if (!controller.signal.aborted) {
          setResult({ data: [], count: 0, nextCursor: null });
          toast.error('No se pudo cargar el listado. Usa Sincronizar para volver a intentar.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, filters.nombre ? 300 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [anio, filters, cursor, refresh]);

  const resetPeriodStats = () => {
    setStats(previous => ({ total: previous.total, firstYear: previous.firstYear }));
    setStatsStatus('loading');
  };

  const handleYearChange = (year) => {
    resetPeriodStats();
    setAnio(year);
    setCursors([null]);
  };

  const fetchData = () => {
    resetPeriodStats();
    setCursors([null]);
    setRefresh(value => value + 1);
  };
  const { data: pageRows, count, nextCursor } = result;
  const totalPages = Math.ceil(count / PAGE_SIZE);
  const pageStart = (page - 1) * PAGE_SIZE;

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
                  Mostrando <span className="text-slate-900 font-bold">{count}</span> resultados de su búsqueda.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-6 sm:gap-10 border-t md:border-t-0 md:border-l border-slate-100 pt-6 md:pt-0 md:pl-10 relative z-10">
            <div className="flex flex-col items-start md:items-center">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Total Histórico</span>
                <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-black text-slate-900 leading-none">{stats.total ?? '—'}</span>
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

        <p className="text-sm font-semibold text-slate-600">Total del periodo: {stats.periodTotal ?? "—"}</p>
        <div role="status" className="text-sm text-slate-600">
          {statsStatus === 'loading' && 'Cargando contadores…'}
          {statsStatus === 'error' && 'No se pudieron cargar los contadores. Usa Sincronizar para reintentar.'}
        </div>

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
                    <h3 className="text-3xl font-black text-slate-900 leading-none">{stats.totalAsesorias ?? '—'}</h3>
                </div>
            </div>
            <div className="absolute inset-0 bg-blue-600 z-10 opacity-0 group-hover:opacity-100 transition-all duration-300 flex flex-col justify-center">
               <div className="flex h-full divide-x divide-white/20 relative z-20">
                  <div className="flex-1 flex flex-col items-center justify-center p-2 text-center group/item">
                      <div className="mb-1 text-blue-200 group-hover/item:text-white transition-colors"><Zap size={20} /></div>
                      <span className="text-2xl font-black text-white">{stats.asesoriaInmediata ?? '—'}</span>
                      <span className="text-[9px] font-bold text-blue-200 uppercase tracking-widest mt-1">Inmediata</span>
                  </div>
                  <div className="flex-1 flex flex-col items-center justify-center p-2 text-center group/item">
                      <div className="mb-1 text-blue-200 group-hover/item:text-white transition-colors"><FileText size={20} /></div>
                      <span className="text-2xl font-black text-white">{stats.asesoriaGeneral ?? '—'}</span>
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
                  <div className="mb-4">
                    <YearFilter value={anio} onChange={handleYearChange} firstYear={stats.firstYear} />
                  </div>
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
                  onDocumentClick={openGeneralDocument}
                  onOpenMenuQueja={openComplaintMenu}
                />

                {(page > 1 || nextCursor) && (
                  <nav aria-label="Paginación de Atendidos" className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
                    <p aria-live="polite" className="text-sm text-slate-600">
                      Página {page} de {totalPages}. Registros {pageStart + 1}–{pageStart + pageRows.length} de {count}.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setCursors(previous => previous.slice(0, -1))}
                        disabled={page === 1}
                        className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-2 text-sm font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                      >
                        Anterior
                      </button>
                      <button
                        type="button"
                        onClick={() => setCursors(previous => [...previous, nextCursor])}
                        disabled={!nextCursor}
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
        <DetailModal item={selectedItem} onClose={changed => {
          setSelectedItem(null);
          if (changed) fetchData();
        }} />
      )}
      {dialogs}
    </div>
  );
};

export default Atendidos;
