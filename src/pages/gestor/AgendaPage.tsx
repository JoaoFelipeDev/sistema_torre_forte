import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle, ChevronLeft, ChevronRight, Clock, Edit2, Loader2, MapPin, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Appointment, Client } from '../../types';
import Modal from '../../components/Modal';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast } from '../../lib/toast';
import { formatDate, formatDatetime } from '../../lib/utils';
import { resolveNotificationsForAppointment } from '../../lib/notifications';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const REMIND_OPTIONS = [
  { value: 15, label: '15 min antes' },
  { value: 30, label: '30 min antes' },
  { value: 60, label: '1 hora antes' },
  { value: 120, label: '2 horas antes' },
  { value: 1440, label: '1 dia antes' },
];

function toDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function startOfMonth(year: number, month: number): Date {
  return new Date(year, month, 1);
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

interface EmptyForm {
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  location: string;
  client_id: string;
  remind_minutes_before: number;
}

const EMPTY: EmptyForm = {
  title: '',
  description: '',
  starts_at: '',
  ends_at: '',
  all_day: false,
  location: '',
  client_id: '',
  remind_minutes_before: 60,
};

export default function AgendaPage() {
  const { confirm } = useConfirm();
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState(toDateKey(today));
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [form, setForm] = useState<EmptyForm>({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const monthStart = new Date(viewYear, viewMonth, 1);
    const monthEnd = new Date(viewYear, viewMonth + 1, 0, 23, 59, 59);
    const [apptRes, clientsRes] = await Promise.all([
      supabase
        .from('appointments')
        .select('*, clients(razao_social)')
        .gte('starts_at', monthStart.toISOString())
        .lte('starts_at', monthEnd.toISOString())
        .order('starts_at'),
      supabase.from('clients').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
    ]);
    setAppointments((apptRes.data as Appointment[]) ?? []);
    setClients((clientsRes.data as Client[]) ?? []);
    setLoading(false);
  }, [viewYear, viewMonth]);

  useEffect(() => { void load(); }, [load]);

  const apptsByDay = useMemo(() => {
    const map: Record<string, Appointment[]> = {};
    for (const a of appointments) {
      const key = a.starts_at.slice(0, 10);
      if (!map[key]) map[key] = [];
      map[key].push(a);
    }
    return map;
  }, [appointments]);

  const selectedDayAppts = apptsByDay[selectedDay] ?? [];

  const calendarCells = useMemo(() => {
    const first = startOfMonth(viewYear, viewMonth);
    const totalDays = daysInMonth(viewYear, viewMonth);
    const startPad = first.getDay();
    const cells: Array<{ key: string; day: number | null; inMonth: boolean }> = [];

    for (let i = 0; i < startPad; i++) {
      cells.push({ key: `pad-${i}`, day: null, inMonth: false });
    }
    for (let d = 1; d <= totalDays; d++) {
      const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ key, day: d, inMonth: true });
    }
    return cells;
  }, [viewYear, viewMonth]);

  function prevMonth() {
    if (viewMonth === 0) { setViewYear((y) => y - 1); setViewMonth(11); }
    else setViewMonth((m) => m - 1);
  }

  function nextMonth() {
    if (viewMonth === 11) { setViewYear((y) => y + 1); setViewMonth(0); }
    else setViewMonth((m) => m + 1);
  }

  function openCreate(dayKey?: string) {
    setEditing(null);
    const base = dayKey ?? selectedDay;
    setForm({
      ...EMPTY,
      starts_at: `${base}T09:00`,
      ends_at: `${base}T10:00`,
    });
    setError('');
    setModalOpen(true);
  }

  function openEdit(appt: Appointment) {
    setEditing(appt);
    setForm({
      title: appt.title,
      description: appt.description ?? '',
      starts_at: appt.starts_at.slice(0, 16),
      ends_at: appt.ends_at?.slice(0, 16) ?? '',
      all_day: appt.all_day,
      location: appt.location ?? '',
      client_id: appt.client_id ?? '',
      remind_minutes_before: appt.remind_minutes_before,
    });
    setError('');
    setModalOpen(true);
  }

  async function handleSave() {
    if (!form.title.trim()) { setError('Título é obrigatório.'); return; }
    if (!form.starts_at) { setError('Data/hora de início é obrigatória.'); return; }

    setSaving(true);
    setError('');

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      starts_at: new Date(form.starts_at).toISOString(),
      ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
      all_day: form.all_day,
      location: form.location.trim() || null,
      client_id: form.client_id || null,
      remind_minutes_before: form.remind_minutes_before,
      reminded_at: null,
      updated_at: new Date().toISOString(),
    };

    const { error: e } = editing
      ? await supabase.from('appointments').update(payload).eq('id', editing.id)
      : await supabase.from('appointments').insert(payload);

    setSaving(false);
    if (e) { setError('Erro ao salvar compromisso.'); return; }
    setModalOpen(false);
    toast.success(editing ? 'Compromisso atualizado.' : 'Compromisso criado.');
    load();
  }

  async function handleDelete(id: string) {
    const ok = await confirm({
      title: 'Excluir compromisso',
      description: 'Deseja excluir este compromisso?',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('appointments').delete().eq('id', id);
    if (error) { toast.error('Erro ao excluir.'); return; }
    await resolveNotificationsForAppointment(id);
    toast.success('Compromisso excluído.');
    load();
  }

  async function handleComplete(appt: Appointment) {
    if (appt.completed_at) return;
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('appointments')
      .update({ completed_at: now, updated_at: now })
      .eq('id', appt.id);
    if (error) { toast.error('Erro ao concluir compromisso.'); return; }
    await resolveNotificationsForAppointment(appt.id);
    toast.success('Compromisso concluído.');
    load();
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Agenda</h1>
          <p className="text-steel-400 text-sm mt-0.5">Compromissos e lembretes do seu negócio</p>
        </div>
        <button onClick={() => openCreate()} className="btn-primary"><Plus size={16} /> Novo Compromisso</button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 card p-4">
          <div className="flex items-center justify-between mb-4">
            <button onClick={prevMonth} className="btn-icon"><ChevronLeft size={18} /></button>
            <h2 className="text-lg font-semibold text-fog-100">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </h2>
            <button onClick={nextMonth} className="btn-icon"><ChevronRight size={18} /></button>
          </div>

          {loading ? (
            <div className="flex justify-center py-16"><Loader2 size={24} className="animate-spin text-brass-500" /></div>
          ) : (
            <>
              <div className="grid grid-cols-7 gap-1 mb-1">
                {WEEKDAYS.map((wd) => (
                  <div key={wd} className="text-center text-xs font-semibold text-steel-400 py-1">{wd}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((cell) => {
                  if (!cell.inMonth || cell.day === null) {
                    return <div key={cell.key} className="min-h-[72px] rounded-lg bg-navy-900/30" />;
                  }
                  const dayAppts = apptsByDay[cell.key] ?? [];
                  const isSelected = cell.key === selectedDay;
                  const isToday = cell.key === toDateKey(today);
                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onClick={() => setSelectedDay(cell.key)}
                      onDoubleClick={() => openCreate(cell.key)}
                      className={`min-h-[72px] rounded-lg p-1.5 text-left border transition-colors ${
                        isSelected
                          ? 'border-brass-500 bg-brass-500/10'
                          : 'border-steel-600/20 hover:border-steel-500/40 bg-navy-800/30'
                      }`}
                    >
                      <span className={`text-sm font-medium ${isToday ? 'text-brass-400' : 'text-fog-100'}`}>
                        {cell.day}
                      </span>
                      {dayAppts.length > 0 && (
                        <div className="mt-1 space-y-0.5">
                          {dayAppts.slice(0, 2).map((a) => (
                            <div
                              key={a.id}
                              className={`text-[10px] truncate px-1 py-0.5 rounded ${
                                a.completed_at
                                  ? 'bg-steel-600/15 text-steel-500 line-through'
                                  : 'bg-brass-500/15 text-brass-500'
                              }`}
                            >
                              {a.title}
                            </div>
                          ))}
                          {dayAppts.length > 2 && (
                            <div className="text-[10px] text-steel-500 px-1">+{dayAppts.length - 2}</div>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-2 mb-4">
            <Calendar size={18} className="text-brass-400" />
            <h2 className="font-semibold text-fog-100">
              {formatDate(selectedDay + 'T12:00:00')}
            </h2>
          </div>

          {selectedDayAppts.length === 0 ? (
            <p className="text-steel-500 text-sm">Nenhum compromisso neste dia.</p>
          ) : (
            <div className="space-y-3">
              {selectedDayAppts.map((a) => {
                const done = !!a.completed_at;
                return (
                <div
                  key={a.id}
                  className={`p-3 rounded-lg border ${
                    done
                      ? 'bg-navy-800/20 border-steel-600/10 opacity-70'
                      : 'bg-navy-800/40 border-steel-600/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className={`font-medium ${done ? 'text-steel-500 line-through' : 'text-fog-100'}`}>{a.title}</p>
                      <p className="text-xs text-steel-400 flex items-center gap-1 mt-1">
                        <Clock size={12} />
                        {a.all_day ? 'Dia inteiro' : formatDatetime(a.starts_at)}
                      </p>
                      {done && (
                        <p className="text-xs text-emerald-600 mt-1 flex items-center gap-1">
                          <CheckCircle size={12} /> Concluído em {formatDatetime(a.completed_at)}
                        </p>
                      )}
                      {a.location && (
                        <p className="text-xs text-steel-500 flex items-center gap-1 mt-0.5">
                          <MapPin size={12} /> {a.location}
                        </p>
                      )}
                      {a.clients?.razao_social && (
                        <p className="text-xs text-steel-500 mt-0.5">{a.clients.razao_social}</p>
                      )}
                    </div>
                    <div className="flex gap-1 flex-shrink-0">
                      {!done && (
                        <button
                          type="button"
                          onClick={() => void handleComplete(a)}
                          className="btn-icon text-emerald-600"
                          title="Concluir compromisso"
                        >
                          <CheckCircle size={14} />
                        </button>
                      )}
                      <button onClick={() => openEdit(a)} className="btn-icon"><Edit2 size={14} /></button>
                      <button onClick={() => handleDelete(a.id)} className="btn-icon text-red-400"><Trash2 size={14} /></button>
                    </div>
                  </div>
                </div>
              );})}
            </div>
          )}
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Compromisso' : 'Novo Compromisso'} size="md">
        <div className="space-y-4">
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <div>
            <label className="form-label">Título *</label>
            <input value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} className="form-input" />
          </div>
          <div>
            <label className="form-label">Descrição</label>
            <textarea value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} className="form-input min-h-[60px]" />
          </div>
          <label className="flex items-center gap-2 text-sm text-steel-400">
            <input type="checkbox" checked={form.all_day} onChange={(e) => setForm((p) => ({ ...p, all_day: e.target.checked }))} />
            Dia inteiro
          </label>
          {!form.all_day && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="form-label">Início *</label>
                <input type="datetime-local" value={form.starts_at} onChange={(e) => setForm((p) => ({ ...p, starts_at: e.target.value }))} className="form-input" />
              </div>
              <div>
                <label className="form-label">Fim</label>
                <input type="datetime-local" value={form.ends_at} onChange={(e) => setForm((p) => ({ ...p, ends_at: e.target.value }))} className="form-input" />
              </div>
            </div>
          )}
          {form.all_day && (
            <div>
              <label className="form-label">Data *</label>
              <input
                type="date"
                value={form.starts_at.slice(0, 10)}
                onChange={(e) => setForm((p) => ({ ...p, starts_at: `${e.target.value}T00:00` }))}
                className="form-input"
              />
            </div>
          )}
          <div>
            <label className="form-label">Local</label>
            <input value={form.location} onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))} className="form-input" />
          </div>
          <div>
            <label className="form-label">Cliente (opcional)</label>
            <select value={form.client_id} onChange={(e) => setForm((p) => ({ ...p, client_id: e.target.value }))} className="form-input">
              <option value="">Nenhum</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.razao_social}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label">Lembrete</label>
            <select
              value={form.remind_minutes_before}
              onChange={(e) => setForm((p) => ({ ...p, remind_minutes_before: Number(e.target.value) }))}
              className="form-input"
            >
              {REMIND_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? <Loader2 size={16} className="animate-spin" /> : 'Salvar'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
