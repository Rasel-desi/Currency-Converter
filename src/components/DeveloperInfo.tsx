import { BadgeCheck, Globe, Mail, Phone, Tag, User } from 'lucide-react';

export const APP_VERSION = '2.6.0';

const DEV_INFO = {
  name: 'মো মনিরুজ্জামান রাসেল',
  role: 'অ্যাপ ডেভেলপার ও ডিজাইনার',
  email: 'info@baghatravels.com',
  phone: '+8801740610375',
  website: 'www.baghatravels.com',
  version: APP_VERSION,
} as const;

export default function DeveloperInfo() {
  return (
    <footer
      aria-labelledby="dev-h"
      className="mt-6 overflow-hidden rounded-3xl border border-emerald-950/10 bg-white/75 shadow-[0_12px_36px_rgba(15,23,42,0.06)] backdrop-blur-xl dark:border-white/12 dark:bg-[#101c17]/75 dark:shadow-[0_14px_38px_rgba(0,0,0,0.4)]"
    >
      <div className="relative flex flex-wrap items-center justify-between gap-2 overflow-hidden border-b border-slate-200/75 bg-gradient-to-r from-[#064e3b] via-[#0f766e] to-[#0c4a6e] px-4 py-3 text-white sm:px-6 dark:border-cyan-400/30 dark:from-[#071a24] dark:via-[#0d3b46] dark:to-[#132a52] dark:shadow-[inset_0_1px_0_rgba(125,211,252,0.22),0_8px_24px_rgba(0,0,0,0.45)]">
        {/* Dark-mode layered aurora & micro-grid graphics */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 dark:opacity-100 dark:bg-[radial-gradient(ellipse_at_12%_45%,rgba(20,184,166,0.34),transparent_52%),radial-gradient(ellipse_at_88%_35%,rgba(56,189,248,0.30),transparent_50%),radial-gradient(ellipse_at_52%_115%,rgba(16,185,129,0.18),transparent_55%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 dark:opacity-100 dark:bg-[radial-gradient(rgba(186,230,253,0.22)_1px,transparent_1px)] dark:[background-size:12px_12px] dark:[mask-image:linear-gradient(to_right,transparent_5%,black_30%,black_75%,transparent_98%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 right-1/4 h-28 w-56 rotate-12 bg-gradient-to-r from-transparent via-cyan-200/12 to-transparent opacity-0 blur-md dark:opacity-100"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent dark:via-cyan-300/65"
        />

        <div className="relative z-10 flex min-w-0 items-center gap-2.5">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-[#99f6e4] shadow-2xs dark:border-cyan-300/35 dark:bg-cyan-400/15 dark:text-[#67e8f9] dark:shadow-[0_0_12px_rgba(34,211,238,0.22)]"
            aria-hidden="true"
          >
            <BadgeCheck className="h-4 w-4" />
          </span>
          <h2 id="dev-h" className="truncate text-sm font-extrabold tracking-tight text-white sm:text-base">
            ডেভেলপার পরিচিতি ও ভার্সন
          </h2>
        </div>

        <span className="relative z-10 inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/15 px-2.5 py-1 text-[11px] font-bold text-[#a7f3d0] backdrop-blur-md tabular-nums dark:border-cyan-300/40 dark:bg-[#051a24]/80 dark:text-[#67e8f9] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_2px_12px_rgba(34,211,238,0.2)]">
          <Tag className="h-3 w-3" aria-hidden="true" />
          ভার্সন {DEV_INFO.version}
        </span>
      </div>

      <div className="p-4 sm:px-6 sm:py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-emerald-200/80 bg-emerald-50/85 text-[#059669] dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-[#34d399]"
              aria-hidden="true"
            >
              <User className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#0f172a] sm:text-base dark:text-[#ecf3ef]">
                {DEV_INFO.name}
              </div>
              <div className="text-xs font-medium text-[#059669] dark:text-[#34d399]">
                {DEV_INFO.role}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#46564d] sm:text-sm dark:text-[#a6b8ae]">
            <a
              href={`mailto:${DEV_INFO.email}`}
              className="inline-flex items-center gap-1.5 transition-colors hover:text-[#059669] dark:hover:text-[#34d399]"
            >
              <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{DEV_INFO.email}</span>
            </a>
            <a
              href={`tel:${DEV_INFO.phone}`}
              className="inline-flex items-center gap-1.5 transition-colors hover:text-[#059669] tabular-nums dark:hover:text-[#34d399]"
            >
              <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>WhatsApp: {DEV_INFO.phone}</span>
            </a>
            <a
              href={`https://${DEV_INFO.website}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 transition-colors hover:text-[#059669] dark:hover:text-[#34d399]"
            >
              <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{DEV_INFO.website}</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
