import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Droplets,
  Plus,
  Edit,
  RotateCcw,
  CheckCircle2,
  Calendar,
  Layers,
  HelpCircle,
  FlaskConical,
  Beaker,
  Calculator,
  ArrowRight,
  Filter,
} from 'lucide-react';
import { Cultivation, Watering, FertilizationSchedule, FertilizationWeek, WateringProductItem } from '../../types';
import { fertilizationService } from '../../services/fertilizationService';
import { AssociateFertilizationModal } from './AssociateFertilizationModal';
import { EditScheduleModal } from './EditScheduleModal';
import { LivingSoilCard } from './FeedTargetCard';
import { growMethodOf } from '../../utils/growMethod';
import { livingSoilGuide } from '../../utils/feedTargets';
import { dec } from '../../utils/formatNumber';
import { ecInMs } from '../../utils/readings';
import { DecimalInput } from '../common/DecimalInput';

interface FertilizationSectionViewProps {
  cultivation: Cultivation;
  userId: string;
  waterings: Watering[];
  onOpenWateringModalWithProducts?: (products: WateringProductItem[], defaultPh?: number, defaultEc?: number) => void;
  onWateringUpdated?: (updatedWatering: Watering) => void;
}

export const FertilizationSectionView: React.FC<FertilizationSectionViewProps> = ({
  cultivation,
  userId,
  waterings,
  onOpenWateringModalWithProducts,
  onWateringUpdated,
}) => {
  const [schedule, setSchedule] = useState<FertilizationSchedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeWeekTab, setActiveWeekTab] = useState<number>(1);
  const [solutionVolumeLiters, setSolutionVolumeLiters] = useState<number>(5);
  const [filterMode, setFilterMode] = useState<'all' | 'fertilized' | 'water_only'>('all');

  // Modals
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  /** Menú "Cambiar plan / preset": se abre tocando (antes solo con el mouse encima, y en el celular no andaba). */
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const presetMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!presetMenuOpen) return undefined;
    const onOutside = (e: PointerEvent) => {
      if (presetMenuRef.current && !presetMenuRef.current.contains(e.target as Node)) setPresetMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresetMenuOpen(false);
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [presetMenuOpen]);
  const [wateringToAssociate, setWateringToAssociate] = useState<Watering | null>(null);

  // Living soil: no hay tabla de fertilizantes (se alimenta la tierra); no se arma la de Biobizz
  const living = growMethodOf(cultivation) === 'living_soil';

  // Load schedule for this cultivation
  useEffect(() => {
    let mounted = true;
    if (living) {
      setLoading(false);
      return () => {
        mounted = false;
      };
    }
    const fetchSchedule = async () => {
      setLoading(true);
      try {
        const found = await fertilizationService.getScheduleByCultivation(cultivation.id, userId);
        if (mounted) {
          if (found) {
            setSchedule(found);
            const calculatedWeek = fertilizationService.calculateCurrentWeek(cultivation);
            setActiveWeekTab(Math.min(calculatedWeek, found.weeks.length || 1));
          } else {
            // Auto initialize with Biobizz or general preset if demo or none exists
            const defaultSched = fertilizationService.getPresetSchedule(
              'biobizz_organic',
              cultivation.id,
              userId
            );
            defaultSched.isDemo = cultivation.isDemo;
            setSchedule(defaultSched);
            const calculatedWeek = fertilizationService.calculateCurrentWeek(cultivation);
            setActiveWeekTab(Math.min(calculatedWeek, defaultSched.weeks.length || 1));
            fertilizationService.saveSchedule(defaultSched);
          }
        }
      } catch (err) {
        console.error('Error fetching fertilization schedule:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchSchedule();
    return () => {
      mounted = false;
    };
  }, [cultivation.id, userId, living]);

  const currentCropWeek = fertilizationService.calculateCurrentWeek(cultivation);
  const activeWeekData = schedule?.weeks.find((w) => w.weekNumber === activeWeekTab) || schedule?.weeks[0];
  const currentWeekData = schedule?.weeks.find((w) => w.weekNumber === currentCropWeek) || activeWeekData;

  const handleSelectPreset = async (presetId: string) => {
    setPresetMenuOpen(false);
    if (!schedule) return;
    const newSched = fertilizationService.getPresetSchedule(presetId, cultivation.id, userId);
    newSched.id = schedule.id;
    newSched.isDemo = cultivation.isDemo;
    setSchedule(newSched);
    await fertilizationService.saveSchedule(newSched);
  };

  const handleSaveUpdatedSchedule = async (updated: FertilizationSchedule) => {
    setSchedule(updated);
    await fertilizationService.saveSchedule(updated);
  };

  const handleApplyCurrentRecipeToNewWatering = () => {
    if (!currentWeekData || !onOpenWateringModalWithProducts) return;
    const mappedProducts: WateringProductItem[] = currentWeekData.products.map((p) => ({
      name: p.name,
      brand: p.brand || schedule?.brand,
      dosageMlPerL: p.dosageMlPerL,
      category: p.category,
      totalAmountMl: Number((p.dosageMlPerL * solutionVolumeLiters).toFixed(1)),
    }));
    onOpenWateringModalWithProducts(
      mappedProducts,
      currentWeekData.targetPh,
      currentWeekData.targetEc
    );
  };

  // Filter waterings for this cultivation
  const cropWaterings = waterings.filter((w) => w.cultivationId === cultivation.id);
  const filteredWaterings = cropWaterings.filter((w) => {
    const hasProducts = w.productsUsed && w.productsUsed.length > 0;
    if (filterMode === 'fertilized') return hasProducts;
    if (filterMode === 'water_only') return !hasProducts;
    return true;
  });

  const totalFertilizations = cropWaterings.filter((w) => w.productsUsed && w.productsUsed.length > 0).length;
  const totalWaterOnly = cropWaterings.length - totalFertilizations;

  if (living) {
    const guide = livingSoilGuide(cultivation);
    const amendments = cropWaterings.filter((w) => w.productsUsed && w.productsUsed.length > 0).sort((a, b) => b.date.localeCompare(a.date));
    return (
      <div id="living-soil-nutrition" className="space-y-4 animate-in fade-in">
        <section className="bg-white rounded-3xl p-6 border border-chip-line shadow-xs space-y-2">
          <h3 className="text-lg font-black text-ink">En living soil se alimenta la tierra</h3>
          <p className="text-sm text-ink-muted">No hay tabla de fertilizantes: la cobertura de compost o humus, las enmiendas y los tés alimentan la vida de la tierra, y ella a la planta. Anotá cada enmienda o té como un riego “con té o enmienda”.</p>
        </section>
        {guide && <LivingSoilCard guide={guide} />}
        <section className="bg-white rounded-3xl p-6 border border-chip-line shadow-xs space-y-2">
          <h3 className="text-sm font-bold text-ink">Enmiendas y tés anotados ({amendments.length})</h3>
          {amendments.length === 0 ? (
            <p className="text-xs text-ink-muted">Todavía no anotaste ninguna.</p>
          ) : (
            <ul className="divide-y divide-line">
              {amendments.map((w) => (
                <li key={w.id} className="py-2 text-xs text-ink flex justify-between gap-2">
                  <span className="font-semibold">{w.date}</span>
                  <span className="text-ink-muted text-right">{(w.productsUsed || []).map((p) => p.name).join(', ')}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in">
      {/* Top Banner & Active Schedule Header */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-chip-line shadow-xs space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-ok/15 text-ok-ink border border-ok/30 text-xs font-bold flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5" />
                Programa nutricional activo
              </span>
              {schedule?.brand && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-track text-ink">
                  {schedule.brand}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-black text-ink tracking-tight">
              {schedule?.name || 'Tabla de fertilización'}
            </h2>
            <p className="text-xs text-ink-muted max-w-xl">
              {schedule?.notes || 'Gestioná la dosificación semanal y asociá los nutrientes aplicados a cada riego.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative" ref={presetMenuRef}>
              <button
                type="button"
                onClick={() => setPresetMenuOpen((v) => !v)}
                aria-expanded={presetMenuOpen}
                aria-haspopup="true"
                className="px-3.5 py-2 rounded-2xl bg-surface hover:bg-track text-ink font-bold text-xs border border-chip-line transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-warn-line" />
                <span>Cambiar plan / preset</span>
              </button>
              {presetMenuOpen && (
              <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 bg-white rounded-2xl shadow-xl border border-chip-line p-2 z-20 w-64 max-w-[calc(100vw-2rem)] space-y-1">
                <button
                  type="button"
                  onClick={() => handleSelectPreset('biobizz_organic')}
                  className="w-full text-left p-2 rounded-xl text-xs font-semibold hover:bg-track hover:text-brand transition-colors block cursor-pointer"
                >
                  <strong className="block text-ink">Biobizz 100% Orgánico</strong>
                  <span className="text-[11px] text-ink-muted">All-Mix / Light-Mix (10 sem)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectPreset('top_crop_line')}
                  className="w-full text-left p-2 rounded-xl text-xs font-semibold hover:bg-track hover:text-brand transition-colors block cursor-pointer"
                >
                  <strong className="block text-ink">Top Crop Nutrición</strong>
                  <span className="text-[11px] text-ink-muted">Mineral + Bioestimulantes (9 sem)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectPreset('advanced_nutrients_ph_perfect')}
                  className="w-full text-left p-2 rounded-xl text-xs font-semibold hover:bg-track hover:text-brand transition-colors block cursor-pointer"
                >
                  <strong className="block text-ink">Advanced Nutrients pH Perfect</strong>
                  <span className="text-[11px] text-ink-muted">Sensi Series Autoestabilizante (9 sem)</span>
                </button>
              </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsEditModalOpen(true)}
              className="cultiveta-btn-primary text-xs"
            >
              <Edit className="w-3.5 h-3.5" />
              <span>Personalizar tabla</span>
            </button>
          </div>
        </div>

        {/* Current Active Week Recommendation Card */}
        {currentWeekData && (
          <div className="p-6 rounded-3xl bg-linear-to-br from-brand via-brand-deep to-ink text-white shadow-md space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white font-bold text-xs border border-white/30 uppercase tracking-wide">
                    Etapa Actual: Semana {currentWeekData.weekNumber}
                  </span>
                  <span className="text-xs text-white/80 font-medium">
                    · {currentWeekData.stage}
                  </span>
                </div>
                <h3 className="text-xl font-black text-white">
                  {currentWeekData.title}
                </h3>
              </div>

              <div className="flex items-center gap-4 bg-white/10 backdrop-blur-xs px-4 py-2 rounded-2xl border border-white/20">
                <div className="text-center">
                  <span className="text-[11px] uppercase font-bold text-white/80 block">Target pH</span>
                  <span className="text-base font-black text-white">{currentWeekData.targetPh ? dec(currentWeekData.targetPh) : '6,2–6,5'}</span>
                </div>
                <div className="h-6 w-px bg-white/20" />
                <div className="text-center">
                  <span className="text-[11px] uppercase font-bold text-white/80 block">Target EC</span>
                  <span className="text-base font-black text-warn-line">{currentWeekData.targetEc ? `${dec(ecInMs(currentWeekData.targetEc))} mS` : '1,4–1,8'}</span>
                </div>
              </div>
            </div>

            {/* Product Recipes List for Current Week */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
              {currentWeekData.products.length === 0 ? (
                <div className="col-span-full p-4 rounded-2xl bg-white/10 border border-white/20 text-center text-xs text-white/80 font-medium">
                  Esta semana corresponde a riego sin fertilizantes (Lavado de raíces o descanso hídrico).
                </div>
              ) : (
                currentWeekData.products.map((p, pIdx) => {
                  const calculatedMl = dec(p.dosageMlPerL * solutionVolumeLiters, 1);
                  return (
                    <div
                      key={pIdx}
                      className="p-3.5 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-xs flex items-center justify-between"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-sm text-white">{p.name}</span>
                          {p.brand && (
                            <span className="text-[11px] text-warn-line font-bold">
                              {p.brand}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-white/90 font-bold block">
                          Dosis: {p.dosageMlPerL} ml / Litro
                        </span>
                        {p.notes && (
                          <span className="text-[11px] text-white/70 line-clamp-1">{p.notes}</span>
                        )}
                      </div>

                      <div className="text-right pl-3 border-l border-white/20">
                        <span className="text-[11px] font-bold text-white/80 block uppercase tracking-wider">
                          Para {solutionVolumeLiters}L
                        </span>
                        <div className="text-lg font-black text-warn-line">
                          {calculatedMl} <span className="text-xs font-bold text-white">ml</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Interactive Volume Calculator & Action Button */}
            <div className="pt-3 border-t border-white/20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-white/90 flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-warn-line" />
                  Calcular para tanque de:
                </span>
                <div className="flex items-center gap-1.5 bg-black/25 px-3 py-1.5 rounded-2xl border border-white/20">
                  <DecimalInput
                    min={0}
                    value={solutionVolumeLiters}
                    onValue={(v) => setSolutionVolumeLiters(v || 1)}
                    className="w-14 bg-transparent text-white font-black text-sm text-center focus:outline-hidden"
                  />
                  <span className="text-xs font-bold text-warn-line">Litros</span>
                </div>
                <div className="hidden sm:flex gap-1">
                  {[2, 5, 10, 20].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSolutionVolumeLiters(v)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        solutionVolumeLiters === v
                          ? 'bg-warn-line text-ink shadow-xs'
                          : 'bg-white/10 hover:bg-white/20 text-white'
                      }`}
                    >
                      {v}L
                    </button>
                  ))}
                </div>
              </div>

              {onOpenWateringModalWithProducts && (
                <button
                  type="button"
                  onClick={handleApplyCurrentRecipeToNewWatering}
                  className="px-5 py-2.5 rounded-2xl bg-warn-line hover:brightness-95 text-ink font-black text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer group active:scale-95"
                >
                  <Droplets className="w-4 h-4 text-ink group-hover:scale-110 transition-transform" />
                  <span>Registrar riego con esta receta</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Week-by-Week Program Matrix */}
      {schedule && schedule.weeks.length > 0 && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-chip-line shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-ink">Tabla nutricional semana a semana</h3>
              <p className="text-xs text-ink/70">
                Visualiza los objetivos agronómicos y productos prescritos para cada etapa del cultivo
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsEditModalOpen(true)}
              className="text-xs font-bold text-brand hover:text-brand-deep flex items-center gap-1.5 cursor-pointer"
            >
              <Edit className="w-3.5 h-3.5" />
              <span>Editar dosis de la tabla</span>
            </button>
          </div>

          {/* Week Selector Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            {schedule.weeks.map((w) => {
              const isCurrent = w.weekNumber === currentCropWeek;
              const isSelected = w.weekNumber === activeWeekTab;

              return (
                <button
                  key={w.weekNumber}
                  type="button"
                  onClick={() => setActiveWeekTab(w.weekNumber)}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1.5 border ${
                    isSelected
                      ? 'bg-brand text-white border-brand shadow-xs'
                      : isCurrent
                      ? 'bg-ok/15 text-ok-ink border-ok font-extrabold'
                      : 'bg-surface text-ink/70 hover:bg-surface border-chip-line'
                  }`}
                >
                  <span>Sem. {w.weekNumber}</span>
                  {isCurrent && (
                    <span className="w-2 h-2 rounded-full bg-ok animate-pulse" title="Semana Actual" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Selected Week Details Card */}
          {activeWeekData && (
            <div className="p-5 rounded-2xl bg-surface border border-chip-line space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-1 rounded-xl bg-white border border-chip-line text-xs font-black text-ink shadow-2xs">
                    Semana {activeWeekData.weekNumber}
                  </span>
                  <h4 className="font-extrabold text-ink text-base">
                    {activeWeekData.title}
                  </h4>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-ok/15 text-ok-ink border border-ok/30">
                    {activeWeekData.stage}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <span className="text-ink/70">
                    Target pH: <strong className="text-ink">{dec(activeWeekData.targetPh)}</strong>
                  </span>
                  <span>·</span>
                  <span className="text-ink/70">
                    Target EC: <strong className="text-ink">{activeWeekData.targetEc ? `${dec(ecInMs(activeWeekData.targetEc))} mS/cm` : '—'}</strong>
                  </span>
                </div>
              </div>

              {activeWeekData.observations && (
                <p className="text-xs text-ink/80 italic bg-white p-3 rounded-xl border border-chip-line">
                  "{activeWeekData.observations}"
                </p>
              )}

              {/* Products in selected week */}
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-ink/60 block">
                  Productos y dosis prescritas:
                </span>

                {activeWeekData.products.length === 0 ? (
                  <div className="p-4 rounded-xl bg-white border border-dashed border-chip-line text-center text-xs text-ink/60">
                    Solo agua desclorada (Flush o etapa sin fertilización).
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                    {activeWeekData.products.map((prod, pIdx) => (
                      <div
                        key={pIdx}
                        className="p-3 rounded-xl bg-white border border-chip-line flex items-center justify-between shadow-2xs"
                      >
                        <div>
                          <span className="font-bold text-xs text-ink block">{prod.name}</span>
                          <span className="text-[11px] text-ink/60 font-medium">
                            {prod.brand || schedule.brand || 'Nutriente'}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-xs font-extrabold text-ok-ink block">
                            {prod.dosageMlPerL} ml/L
                          </span>
                          <span className="text-[11px] text-ink/50">
                            {dec(prod.dosageMlPerL * solutionVolumeLiters, 1)} ml ({solutionVolumeLiters}L)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Riegos Realizados y Productos Asociados */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-chip-line shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-ink">Historial de riegos y nutrición aplicada</h3>
              <span className="px-2 py-0.5 rounded-full bg-surface text-ink text-xs font-semibold border border-chip-line">
                {cropWaterings.length} riegos
              </span>
            </div>
            <p className="text-xs text-ink/70 mt-0.5">
              Revisá los productos que usaste en cada fecha o asociá nutrientes a riegos pasados
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-surface border border-chip-line text-xs font-bold">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-white text-ink shadow-2xs font-black'
                  : 'text-ink/60 hover:text-ink'
              }`}
            >
              Todos ({cropWaterings.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('fertilized')}
              className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1 ${
                filterMode === 'fertilized'
                  ? 'bg-white text-ok-ink shadow-2xs font-black'
                  : 'text-ink/60 hover:text-ink'
              }`}
            >
              <FlaskConical className="w-3 h-3 text-ok-ink" />
              <span>Con Nutrición ({totalFertilizations})</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('water_only')}
              className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1 ${
                filterMode === 'water_only'
                  ? 'bg-white text-brand shadow-2xs font-black'
                  : 'text-ink/60 hover:text-ink'
              }`}
            >
              <Droplets className="w-3 h-3 text-brand" />
              <span>Solo Agua ({totalWaterOnly})</span>
            </button>
          </div>
        </div>

        {/* Waterings list */}
        {filteredWaterings.length === 0 ? (
          <div className="p-8 rounded-3xl bg-surface border border-dashed border-chip-line text-center space-y-2">
            <Droplets className="w-8 h-8 text-ink/30 mx-auto" />
            <p className="text-sm font-bold text-ink">No hay registros de riego en esta categoría.</p>
            <p className="text-xs text-ink/60">
              Anotá un riego o asociá productos a tus riegos anteriores.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredWaterings.map((watering) => {
              const hasProducts = watering.productsUsed && watering.productsUsed.length > 0;

              return (
                <div
                  key={watering.id}
                  className="p-4 sm:p-5 rounded-2xl bg-surface border border-chip-line shadow-2xs hover:border-brand/40 transition-all space-y-3"
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                          hasProducts
                            ? 'bg-ok/15 text-ok-ink'
                            : 'bg-brand/15 text-brand'
                        }`}
                      >
                        {hasProducts ? (
                          <FlaskConical className="w-5 h-5" />
                        ) : (
                          <Droplets className="w-5 h-5" />
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-sm text-ink">
                            {watering.date}
                          </span>
                          {watering.time && (
                            <span className="text-xs text-ink/50">· {watering.time}</span>
                          )}
                          {watering.fertilizationWeekNumber && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-ok/15 text-ok-ink border border-ok/30">
                              Semana {watering.fertilizationWeekNumber}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs text-ink/70 mt-0.5">
                          <span>
                            Volumen: <strong className="text-ink">{dec(watering.volumeLiters)} L</strong>
                          </span>
                          <span>·</span>
                          <span>
                            pH entrada: <strong className="text-ink">{dec(watering.phIn)}</strong>
                          </span>
                          <span>·</span>
                          <span>
                            EC entrada: <strong className="text-ink">{watering.ecIn ? `${dec(watering.ecIn)} mS` : '—'}</strong>
                          </span>
                          {watering.ecRunoff && (
                            <>
                              <span>·</span>
                              <span className="text-error">
                                EC drenaje: <strong>{dec(watering.ecRunoff)} mS</strong>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setWateringToAssociate(watering)}
                      className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-ok/15 hover:text-ok-ink text-ink font-bold text-xs border border-chip-line hover:border-ok/50 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs self-end sm:self-center"
                    >
                      <Plus className="w-3.5 h-3.5 text-ok-ink" />
                      <span>{hasProducts ? 'Editar nutrición' : 'Asociar productos'}</span>
                    </button>
                  </div>

                  {/* Products applied breakdown */}
                  <div className="pt-2 border-t border-chip-line/60 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-ink/60">
                      Nutrición aplicada:
                    </span>
                    {!hasProducts ? (
                      <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-white border border-chip-line text-ink/70">
                        Solo Agua (Sin fertilizantes)
                      </span>
                    ) : (
                      watering.productsUsed!.map((prod, pIdx) => (
                        <div
                          key={pIdx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-ok/30 text-xs text-ink font-semibold"
                        >
                          <span className="font-bold">{prod.name}</span>
                          {prod.dosageMlPerL && (
                            <span className="text-ok-ink text-[11px] font-black bg-ok/10 px-1.5 py-0.5 rounded">
                              {prod.dosageMlPerL} ml/L
                            </span>
                          )}
                          {prod.dosageMlPerL && (
                            <span className="text-ink/50 text-[11px]">
                              ({dec(prod.dosageMlPerL * watering.volumeLiters, 1)} ml)
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {watering.observations && (
                    <p className="text-xs text-ink/70 italic bg-white p-2 rounded-xl border border-chip-line/60">
                      Observación: {watering.observations}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Schedule Modal */}
      {isEditModalOpen && schedule && (
        <EditScheduleModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          schedule={schedule}
          onSaveSchedule={handleSaveUpdatedSchedule}
        />
      )}

      {/* Associate Products to Watering Modal */}
      {wateringToAssociate && (
        <AssociateFertilizationModal
          isOpen={!!wateringToAssociate}
          onClose={() => setWateringToAssociate(null)}
          watering={wateringToAssociate}
          schedule={schedule}
          userId={userId}
          onWateringUpdated={(updated) => {
            if (onWateringUpdated) {
              onWateringUpdated(updated);
            }
            setWateringToAssociate(null);
          }}
        />
      )}
    </div>
  );
};
