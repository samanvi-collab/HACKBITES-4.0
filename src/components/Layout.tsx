import {
  Activity,
  AlertTriangle,
  BarChart3,
  ClipboardList,
  Compass,
  Languages,
  Menu,
  Network,
  RotateCcw,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import {useState, type ReactNode} from 'react';
import {NavLink, useLocation} from 'react-router-dom';
import type {SupportedLanguage, UserRole} from '../../shared/types.ts';
import {useLanguage} from '../context/LanguageContext.tsx';
import {useSimulation} from '../context/SimulationContext.tsx';
import {LANGUAGES} from '../i18n/translations.ts';

interface NavItem {
  to: string;
  labelKey:
    | 'overview'
    | 'incidents'
    | 'operations'
    | 'network'
    | 'conflicts'
    | 'evaluation'
    | 'history';
  icon: typeof Compass;
}

const NAV_ITEMS: NavItem[] = [
  {to: '/', labelKey: 'overview', icon: Compass},
  {to: '/incidents', labelKey: 'incidents', icon: ClipboardList},
  {to: '/operations', labelKey: 'operations', icon: Users},
  {to: '/network', labelKey: 'network', icon: Network},
  {to: '/conflicts', labelKey: 'conflicts', icon: ShieldAlert},
  {to: '/evaluation', labelKey: 'evaluation', icon: BarChart3},
  {to: '/history', labelKey: 'history', icon: Activity},
];

const ROLES: UserRole[] = ['coordinator_a', 'coordinator_b', 'administrator'];

export function Layout({children}: {children: ReactNode}) {
  const {state, activeRole, setActiveRole, notice, clearNotice, resetSimulation, busy} =
    useSimulation();
  const {language, setLanguage, t, formatRole} = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
    ) ?? NAV_ITEMS[0];

  const activeConflicts = state?.evaluation.conflictedIncidents ?? 0;

  return (
    <div className="min-h-screen flex bg-[#F4F6F9] text-slate-900 overflow-x-hidden">
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 shrink-0 bg-[#0F1E36] text-slate-100 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="flex items-center justify-between px-5 h-16 border-b border-white/10">
            <span className="text-sm font-semibold tracking-tight text-white truncate">
              {t.app.title}
            </span>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10"
              aria-label={t.app.closeNav}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="px-3 py-4 space-y-1" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({isActive}) =>
                    `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-white/8'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t.nav[item.labelKey]}</span>
                  </span>
                  {item.to === '/conflicts' && activeConflicts > 0 && (
                    <span className="font-mono tabular-nums text-xs font-semibold text-red-300">
                      {activeConflicts}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 text-xs text-slate-400 space-y-2">
          <div className="font-medium text-slate-200">
            {t.app.actingAs} {formatRole(activeRole)}
          </div>
          <div>{t.app.footerSubtitle}</div>
        </div>
      </aside>

      {/* Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean White Top Header */}
        <header className="min-h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label={t.app.openNav}
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
              {t.nav[currentNav.labelKey]}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Clearly Visible Language Selector (English / Kannada / Hindi) */}
            <div className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-lg px-2 py-1">
              <Languages className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
              <div
                className="hidden sm:flex items-center gap-1"
                role="group"
                aria-label={t.app.languageLabel}
              >
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setLanguage(lang.code)}
                    aria-pressed={language === lang.code}
                    className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      language === lang.code
                        ? 'bg-white text-blue-700 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lang.nativeLabel}
                  </button>
                ))}
              </div>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                aria-label={t.app.languageLabel}
                className="sm:hidden text-xs font-medium bg-transparent text-slate-800 focus:outline-none py-0.5"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeLabel}
                  </option>
                ))}
              </select>
            </div>

            {/* Role Selector */}
            <div
              className="hidden xl:flex items-center bg-slate-100 p-1 rounded-lg"
              role="group"
              aria-label={t.app.switchRoleLabel}
            >
              {ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setActiveRole(role)}
                  aria-pressed={activeRole === role}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeRole === role
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {formatRole(role)}
                </button>
              ))}
            </div>

            <select
              value={activeRole}
              onChange={(e) => setActiveRole(e.target.value as UserRole)}
              aria-label={t.app.switchRoleLabel}
              className="xl:hidden text-xs font-medium bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-2 text-slate-800"
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {formatRole(role)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void resetSimulation()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.app.resetDemo}</span>
            </button>
          </div>
        </header>

        {/* Feedback Banner */}
        {notice && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4">
            <div
              role="status"
              aria-live="polite"
              className={`max-w-6xl mx-auto rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-sm ${
                notice.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : notice.type === 'warning'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : notice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{notice.text}</span>
              </div>
              <button
                type="button"
                onClick={clearNotice}
                className="text-xs font-medium underline underline-offset-2 shrink-0"
              >
                {t.app.dismiss}
              </button>
            </div>
          </div>
        )}

        {/* Main Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="max-w-6xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
