import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { api, setAuthToken } from '../../lib/api.ts';
import type { AuthUser, Institution } from '../../types/eduhr.ts';

interface LoginResponse {
  token: string;
  user: AuthUser;
  institution: Institution;
}

type AuthMode = 'login' | 'register' | 'claim';

export const LoginScreen: React.FC<{
  onAuthenticated: (user: AuthUser, institution: Institution) => void;
}> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [nipNuptk, setNipNuptk] = useState('');
  const [phone, setPhone] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [npsn, setNpsn] = useState('');
  const [schoolPhone, setSchoolPhone] = useState('');
  const [address, setAddress] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get<{ needsAdminSetup: boolean }>('/api/auth/setup-status')
      .then((res) => {
        if (!active) return;
        const open = Boolean(res.needsAdminSetup);
        setNeedsAdminSetup(open);
        if (!open) {
          setMode((curr) => (curr === 'claim' ? 'login' : curr));
        }
      })
      .catch(() => {
        // ignore if unreachable briefly
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint =
        mode === 'login'
          ? '/api/auth/login'
          : mode === 'claim'
            ? '/api/auth/claim-admin'
            : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : mode === 'claim'
            ? {
                fullName,
                email,
                password,
                schoolName,
                npsn,
                schoolPhone,
                address,
              }
            : { fullName, email, password, nipNuptk, phone };
      const res = await api.post<LoginResponse>(endpoint, payload);
      setAuthToken(res.token);
      onAuthenticated(res.user, res.institution);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses autentikasi.');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
  };

  const tabs: { id: AuthMode; label: string }[] = needsAdminSetup
    ? [
        { id: 'login', label: 'Masuk' },
        { id: 'register', label: 'Daftar Pegawai' },
        { id: 'claim', label: 'Aktivasi Admin' },
      ]
    : [
        { id: 'login', label: 'Masuk' },
        { id: 'register', label: 'Daftar Pegawai' },
      ];

  const title =
    mode === 'login'
      ? 'Masuk ke akun Anda'
      : mode === 'claim'
        ? 'Aktivasi Super Admin & sekolah'
        : 'Daftar akun pegawai';

  const subtitle =
    mode === 'login'
      ? 'Masukkan email dan kata sandi untuk melanjutkan.'
      : mode === 'claim'
        ? 'Khusus satu kali aktivasi oleh email administrator terdaftar beserta identitas sekolah.'
        : 'Akun yang didaftarkan di sini otomatis berperan sebagai Guru / Tendik.';

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg placeholder:text-slate-400 focus:outline-none focus:border-[#0F2744] focus:ring-2 focus:ring-[#0F2744]/10 transition-colors';

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex flex-col justify-between px-5 py-10">
      <div />

      <main
        className={`w-full mx-auto ${
          mode === 'claim' ? 'max-w-[520px]' : 'max-w-[420px]'
        }`}
      >
        {/* Brand Identity */}
        <div className="flex flex-col items-center text-center mb-7">
          <img
            src="/src/assets/images/eduhr_brand_emblem_1797667560725.jpg"
            alt="Logo EduHR"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-xl object-cover bg-white border border-slate-200/80 p-0.5 mb-3.5"
          />
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F2744]">
            EduHR
          </h1>
          <p className="text-[13px] text-slate-500 mt-1">
            Sistem Manajemen SDM Pendidikan
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_8px_30px_rgba(15,39,68,0.05)] p-6 sm:p-7">
          {/* Segmented Mode Tabs */}
          <div
            role="tablist"
            aria-label="Pilih mode autentikasi"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl mb-6"
          >
            {tabs.map((tab) => {
              const isActive = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => switchMode(tab.id)}
                  className={`flex-1 py-2 px-2.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#0F2744] shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <h2 className="font-display text-base font-semibold text-slate-900">
            {title}
          </h2>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {subtitle}
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'claim' ? (
              <>
                <div className="space-y-3.5">
                  <p className="text-xs font-semibold text-slate-700">
                    Akun administrator
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="adminFullName" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Nama lengkap
                      </label>
                      <input
                        id="adminFullName"
                        type="text"
                        required
                        minLength={3}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nama lengkap admin"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="adminEmail" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Email terdaftar
                      </label>
                      <input
                        id="adminEmail"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@sekolah.sch.id"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="adminPassword" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Buat kata sandi
                    </label>
                    <div className="relative">
                      <input
                        id="adminPassword"
                        type={showPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                        aria-label="Tampilkan atau sembunyikan kata sandi"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 space-y-3.5">
                  <p className="text-xs font-semibold text-slate-700">
                    Identitas sekolah / madrasah
                  </p>
                  <div>
                    <label htmlFor="schoolName" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Nama sekolah / madrasah
                    </label>
                    <input
                      id="schoolName"
                      type="text"
                      required
                      minLength={3}
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      placeholder="Contoh: SMAN 1 Nusantara"
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="npsn" className="block text-xs font-medium text-slate-700 mb-1.5">
                        NPSN
                      </label>
                      <input
                        id="npsn"
                        type="text"
                        inputMode="numeric"
                        required
                        pattern="\d{6,12}"
                        title="NPSN berupa 6–12 digit angka"
                        value={npsn}
                        onChange={(e) => setNpsn(e.target.value.replace(/[^\d]/g, '').slice(0, 12))}
                        placeholder="8 digit angka"
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label htmlFor="schoolPhone" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Telepon sekolah
                      </label>
                      <input
                        id="schoolPhone"
                        type="tel"
                        required
                        value={schoolPhone}
                        onChange={(e) => setSchoolPhone(e.target.value)}
                        placeholder="021-5550123"
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="schoolAddress" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Alamat sekolah
                    </label>
                    <textarea
                      id="schoolAddress"
                      rows={2}
                      required
                      minLength={5}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Jalan, kelurahan/kecamatan, kota/kabupaten"
                      className={`${inputClass} resize-none`}
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                {mode === 'register' && (
                  <>
                    <div>
                      <label htmlFor="fullName" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Nama lengkap
                      </label>
                      <input
                        id="fullName"
                        type="text"
                        required
                        minLength={3}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Drs. Ahmad Yusuf, M.Pd."
                        className={inputClass}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="nipNuptk" className="block text-xs font-medium text-slate-700 mb-1.5">
                          NIP / NUPTK
                        </label>
                        <input
                          id="nipNuptk"
                          type="text"
                          value={nipNuptk}
                          onChange={(e) => setNipNuptk(e.target.value)}
                          placeholder="Opsional"
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label htmlFor="phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                          No. telepon
                        </label>
                        <input
                          id="phone"
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="0812..."
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@sekolah.sch.id"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Kata sandi
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className={`${inputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                      aria-label="Tampilkan atau sembunyikan kata sandi"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-1 py-2.5 px-4 bg-[#0F2744] hover:bg-[#173A63] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading
                ? 'Memproses...'
                : mode === 'login'
                  ? 'Masuk'
                  : mode === 'claim'
                    ? 'Aktifkan Admin & Simpan Sekolah'
                    : 'Daftar Pegawai'}
            </button>
          </form>

          {mode === 'register' && (
            <p className="mt-5 pt-4 border-t border-slate-100 text-center text-[11px] text-slate-500">
              {needsAdminSetup
                ? 'Untuk mengaktifkan administrator pertama, gunakan tab Aktivasi Admin di atas.'
                : 'Penambahan peran admin selanjutnya dilakukan oleh Super Admin melalui Manajemen Pengguna.'}
            </p>
          )}
        </div>
      </main>

      <footer className="text-center text-[11px] text-slate-400 pt-6">
        © 2026 EduHR
      </footer>
    </div>
  );
};
