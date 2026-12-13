import React, { useId, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { User, Mail, Phone, Calendar, Lock, Save, LogOut, ChevronLeft, Sun, Moon, Check, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/useTheme';
import { apiUrl } from '../lib/api';


export const Profile: React.FC = () => {
  const { user, token, updateUser, logout, showNotice } = useAuth();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();

  const [form, setForm] = useState({
    nombres: user?.nombres ?? '',
    apellidos: user?.apellidos ?? '',
    fecha_nacimiento: user?.fecha_nacimiento ?? '',
    telefono: user?.telefono ?? '',
  });

  const [pwForm, setPwForm] = useState({ current: '', nueva: '', confirmar: '' });
  const [saving, setSaving] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [msgPw, setMsgPw] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!user) return <Navigate to="/" replace />;

  // 401 = sesión caducada o inválida: se cierra y se avisa en vez de mostrar el error crudo.
  const expireSession = () => {
    logout();
    showNotice({
      kind: 'warning',
      text: 'Tu sesión caducó. Vuelve a iniciar sesión para guardar los cambios.',
    });
  };

  const set =
    (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));
  const setPw =
    (k: keyof typeof pwForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setPwForm((f) => ({ ...f, [k]: e.target.value }));

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(apiUrl('/api/auth/me'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(form),
      });
      if (res.status === 401) return expireSession();
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: 'err', text: data.detail ?? 'Error al guardar' });
        return;
      }
      updateUser(data);
      setMsg({ type: 'ok', text: 'Datos actualizados correctamente' });
    } catch {
      setMsg({ type: 'err', text: 'No se pudo conectar al servidor' });
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwForm.nueva !== pwForm.confirmar) {
      setMsgPw({ type: 'err', text: 'Las contraseñas no coinciden' });
      return;
    }
    setSavingPw(true);
    setMsgPw(null);
    try {
      const res = await fetch(apiUrl('/api/auth/me/password'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ current_password: pwForm.current, new_password: pwForm.nueva }),
      });
      if (res.status === 401) return expireSession();
      const data = await res.json();
      if (!res.ok) {
        setMsgPw({ type: 'err', text: data.detail ?? 'Error al cambiar contraseña' });
        return;
      }
      setMsgPw({ type: 'ok', text: 'Contraseña actualizada' });
      setPwForm({ current: '', nueva: '', confirmar: '' });
    } catch {
      setMsgPw({ type: 'err', text: 'No se pudo conectar al servidor' });
    } finally {
      setSavingPw(false);
    }
  };

  const initials = `${user.nombres[0] ?? ''}${user.apellidos[0] ?? ''}`.toUpperCase();

  return (
    <section className="w-full max-w-5xl mx-auto flex flex-col gap-4 fade-in">
      <div className="flex items-center gap-1 -ml-2">
        <button onClick={() => navigate(-1)} className="icon-btn" type="button" aria-label="Volver">
          <ChevronLeft size={20} aria-hidden />
        </button>
        <h1 className="text-page-title">Mi perfil</h1>
      </div>

      <div className="panel p-4 flex flex-wrap items-center gap-3">
        <div className="avatar" style={{ width: '3rem', height: '3rem', fontSize: '1rem' }} aria-hidden>
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight truncate" style={{ color: 'var(--text)', fontSize: 'var(--text-read-size)' }}>
            {user.nombres} {user.apellidos}
          </p>
          <p className="text-meta truncate">{user.correo}</p>
        </div>
        <button
          onClick={() => {
            logout();
            navigate('/');
          }}
          className="btn-secondary"
          style={{ color: 'var(--danger)' }}
          type="button"
        >
          <LogOut size={16} aria-hidden /> Cerrar sesión
        </button>
      </div>

      <div className="panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold" style={{ color: 'var(--text)', fontSize: 'var(--text-read-size)' }}>Apariencia</h2>
          <p className="text-meta mt-0.5">Se guarda en este navegador.</p>
        </div>
        <div className="segmented" role="group" aria-label="Tema de la página">
          {(
            [
              { id: 'light', label: 'Claro', icon: <Sun size={16} aria-hidden /> },
              { id: 'dark', label: 'Oscuro', icon: <Moon size={16} aria-hidden /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              className="segmented__btn inline-flex items-center gap-1.5"
              aria-pressed={theme === t.id}
              onClick={() => setTheme(t.id)}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="panel p-4">
          <h2 className="text-eyebrow mb-3">Datos personales</h2>
          <form onSubmit={saveProfile} className="stack-dense">
            <ProfileField
              icon={<User size={15} />}
              label="Nombres"
              type="text"
              value={form.nombres}
              onChange={set('nombres')}
              required
            />
            <ProfileField
              icon={<User size={15} />}
              label="Apellidos (opcional)"
              type="text"
              value={form.apellidos}
              onChange={set('apellidos')}
            />
            <ProfileField
              icon={<Mail size={15} />}
              label="Correo"
              type="email"
              value={user.correo}
              onChange={() => {}}
              disabled
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <ProfileField
                icon={<Phone size={15} />}
                label="Teléfono"
                type="tel"
                value={form.telefono}
                onChange={set('telefono')}
              />
              <ProfileField
                icon={<Calendar size={15} />}
                label="Nacimiento"
                type="date"
                value={form.fecha_nacimiento}
                onChange={set('fecha_nacimiento')}
              />
            </div>

            {msg && <FormMessage type={msg.type} text={msg.text} />}

            <button type="submit" disabled={saving} className="btn-primary w-full">
              <Save size={16} aria-hidden /> {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </form>
        </div>

        <div className="panel p-4">
          <h2 className="text-eyebrow mb-3">Cambiar contraseña</h2>
          <form onSubmit={savePassword} className="stack-dense">
            <ProfileField
              icon={<Lock size={15} />}
              label="Contraseña actual"
              type="password"
              value={pwForm.current}
              onChange={setPw('current')}
              required
            />
            <ProfileField
              icon={<Lock size={15} />}
              label="Nueva contraseña"
              type="password"
              value={pwForm.nueva}
              onChange={setPw('nueva')}
              required
            />
            <ProfileField
              icon={<Lock size={15} />}
              label="Confirmar nueva"
              type="password"
              value={pwForm.confirmar}
              onChange={setPw('confirmar')}
              required
            />

            {msgPw && <FormMessage type={msgPw.type} text={msgPw.text} />}

            <button type="submit" disabled={savingPw} className="btn-secondary w-full">
              <Lock size={16} aria-hidden /> {savingPw ? 'Actualizando…' : 'Actualizar contraseña'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
};

/** Resultado de guardar: neutro con icono si salió bien, rojo si falló. */
const FormMessage: React.FC<{ type: string; text: string }> = ({ type, text }) => {
  const ok = type === 'ok';
  return (
    <p
      role={ok ? 'status' : 'alert'}
      className="flex items-center justify-center gap-2 px-3 py-2 rounded-[var(--radius-md)]"
      style={{
        fontSize: 'var(--text-meta-size)',
        background: ok ? 'var(--surface-2)' : 'var(--danger-bg)',
        color: ok ? 'var(--text)' : 'var(--danger)',
        border: `1px solid ${ok ? 'var(--line)' : 'var(--danger-border)'}`,
      }}
    >
      {ok ? <Check size={15} aria-hidden /> : <AlertCircle size={15} aria-hidden />}
      {text}
    </p>
  );
};

const ProfileField: React.FC<{
  icon: React.ReactNode;
  label: string;
  type: string;
  value: string;
  onChange: React.ChangeEventHandler<HTMLInputElement>;
  required?: boolean;
  disabled?: boolean;
}> = ({ icon, label, type, value, onChange, required, disabled }) => {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block font-semibold mb-1" style={{ color: 'var(--text-muted)', fontSize: 'var(--text-meta-size)' }}>
        {label}
      </label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-dim)' }} aria-hidden>
          {icon}
        </span>
        <input
          id={id}
          type={type}
          value={value}
          onChange={onChange}
          required={required}
          disabled={disabled}
          className="field-input disabled:opacity-50 disabled:cursor-not-allowed"
        />
      </div>
    </div>
  );
};
