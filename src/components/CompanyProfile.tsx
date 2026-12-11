import React, { useEffect, useRef, useState } from 'react';
import { Building2, Check, Clock, MapPin, Pencil, Phone, X } from 'lucide-react';

export interface CompanyInfo {
  name: string;
  tagline: string;
  address: string;
  phone: string;
  hours: string;
  about: string;
}

const COMPANY_STORAGE_KEY = 'currency_converter_company_v2';

const DEFAULT_COMPANY: CompanyInfo = {
  name: 'বাঘা ট্রাভেলস ও মানি এক্সচেঞ্জ',
  tagline: 'দ্রুত, নিরাপদ ও নির্ভরযোগ্য কারেন্সি বিনিময় সেবা',
  address: 'বাঘা, রাজশাহী, বাংলাদেশ।',
  phone: '০১৭৪০৬১০৩৭৫',
  hours: 'প্রতিদিন সকাল ৯:০০ – রাত ৯:০০',
  about:
    'আমরা প্রতিদিনের আপডেটেড রেটে বাংলাদেশি টাকা ও ভারতীয় রুপির সহজ ও স্বচ্ছ হিসাব এবং দ্রুত সেবা প্রদান করি।',
};

function loadCompanyInfo(): CompanyInfo {
  try {
    const raw = localStorage.getItem(COMPANY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.name === 'string') {
        return {
          name: parsed.name || DEFAULT_COMPANY.name,
          tagline: parsed.tagline ?? DEFAULT_COMPANY.tagline,
          address: parsed.address ?? DEFAULT_COMPANY.address,
          phone: parsed.phone ?? DEFAULT_COMPANY.phone,
          hours: parsed.hours ?? DEFAULT_COMPANY.hours,
          about: parsed.about ?? DEFAULT_COMPANY.about,
        };
      }
    }
  } catch {
    // ignore storage read errors
  }
  return DEFAULT_COMPANY;
}

function toDialHref(phoneStr: string): string {
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  const ascii = phoneStr
    .replace(/[০-৯]/g, (d) => String(bnDigits.indexOf(d)))
    .replace(/[^\d+]/g, '');
  return ascii ? `tel:${ascii}` : '';
}

export default function CompanyProfile() {
  const [company, setCompany] = useState<CompanyInfo>(loadCompanyInfo);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [draft, setDraft] = useState<CompanyInfo>(company);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const startEdit = () => {
    setDraft(company);
    setIsEditing(true);
    setSavedNotice(false);
  };

  const cancelEdit = () => {
    setDraft(company);
    setIsEditing(false);
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: CompanyInfo = {
      name: draft.name.trim() || DEFAULT_COMPANY.name,
      tagline: draft.tagline.trim(),
      address: draft.address.trim(),
      phone: draft.phone.trim(),
      hours: draft.hours.trim(),
      about: draft.about.trim(),
    };
    setCompany(cleaned);
    setIsEditing(false);
    try {
      localStorage.setItem(COMPANY_STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // ignore storage write errors
    }
    setSavedNotice(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setSavedNotice(false);
      savedTimerRef.current = null;
    }, 2800);
  };

  const dialHref = company.phone ? toDialHref(company.phone) : '';

  return (
    <section
      id="section-company"
      aria-labelledby="company-h"
      className="scroll-mt-20 rounded-3xl border border-emerald-950/10 bg-white/75 p-5 shadow-[0_12px_36px_rgba(6,78,59,0.07)] backdrop-blur-xl sm:scroll-mt-24 dark:border-white/12 dark:bg-[#101c17]/75 dark:shadow-[0_14px_38px_rgba(0,0,0,0.4)]"
    >
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-500/12 text-[#059669] dark:bg-emerald-400/15 dark:text-[#34d399]"
            aria-hidden="true"
          >
            <Building2 className="h-4 w-4" />
          </span>
          <h2 id="company-h" className="text-base font-bold text-[#0f172a] dark:text-[#f1f5f9]">
            কোম্পানির পরিচিতি
          </h2>
        </div>

        {!isEditing && (
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200/90 bg-emerald-50/80 px-3 py-1 text-xs font-semibold text-[#047857] whitespace-nowrap transition-colors hover:bg-emerald-100 dark:border-emerald-400/25 dark:bg-emerald-500/12 dark:text-[#34d399] dark:hover:bg-emerald-500/20"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>সম্পাদনা</span>
          </button>
        )}
      </div>

      {savedNotice && (
        <div
          role="status"
          className="mb-3 flex items-center gap-1.5 rounded-xl border border-emerald-300/80 bg-emerald-50/90 px-3 py-2 text-xs font-semibold text-[#047857] dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#6ee7b7]"
        >
          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>কোম্পানির তথ্য সংরক্ষিত হয়েছে</span>
        </div>
      )}

      {isEditing ? (
        <form onSubmit={saveEdit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#52635a] dark:text-[#94a89d]">
              প্রতিষ্ঠানের নাম
            </label>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="w-full rounded-xl border border-slate-300/85 bg-white/90 px-3 py-2 text-sm font-medium text-[#111c16] outline-none transition-colors focus:border-[#059669] dark:border-white/15 dark:bg-black/30 dark:text-[#ecf3ef] dark:focus:border-[#34d399]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#52635a] dark:text-[#94a89d]">
              স্লোগান / পরিচিতি শিরোনাম
            </label>
            <input
              type="text"
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
              className="w-full rounded-xl border border-slate-300/85 bg-white/90 px-3 py-2 text-sm text-[#111c16] outline-none transition-colors focus:border-[#059669] dark:border-white/15 dark:bg-black/30 dark:text-[#ecf3ef] dark:focus:border-[#34d399]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#52635a] dark:text-[#94a89d]">
              বিস্তারিত তথ্য
            </label>
            <textarea
              rows={2}
              value={draft.about}
              onChange={(e) => setDraft({ ...draft, about: e.target.value })}
              className="w-full rounded-xl border border-slate-300/85 bg-white/90 px-3 py-2 text-sm text-[#111c16] outline-none transition-colors focus:border-[#059669] dark:border-white/15 dark:bg-black/30 dark:text-[#ecf3ef] dark:focus:border-[#34d399]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#52635a] dark:text-[#94a89d]">
                ফোন নম্বর
              </label>
              <input
                type="text"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300/85 bg-white/90 px-3 py-2 text-sm text-[#111c16] outline-none transition-colors focus:border-[#059669] dark:border-white/15 dark:bg-black/30 dark:text-[#ecf3ef] dark:focus:border-[#34d399]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#52635a] dark:text-[#94a89d]">
                সেবার সময়সূচী
              </label>
              <input
                type="text"
                value={draft.hours}
                onChange={(e) => setDraft({ ...draft, hours: e.target.value })}
                className="w-full rounded-xl border border-slate-300/85 bg-white/90 px-3 py-2 text-sm text-[#111c16] outline-none transition-colors focus:border-[#059669] dark:border-white/15 dark:bg-black/30 dark:text-[#ecf3ef] dark:focus:border-[#34d399]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#52635a] dark:text-[#94a89d]">
              ঠিকানা
            </label>
            <input
              type="text"
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              className="w-full rounded-xl border border-slate-300/85 bg-white/90 px-3 py-2 text-sm text-[#111c16] outline-none transition-colors focus:border-[#059669] dark:border-white/15 dark:bg-black/30 dark:text-[#ecf3ef] dark:focus:border-[#34d399]"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#047857] dark:bg-[#34d399] dark:text-[#052014] dark:hover:bg-[#10b981]"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              সংরক্ষণ করুন
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300/80 bg-white/85 px-4 py-2 text-sm font-semibold text-[#475569] transition-colors hover:bg-slate-50 dark:border-white/15 dark:bg-white/10 dark:text-[#cbd5e1] dark:hover:bg-white/15"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              বাতিল
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <div>
            <h3 className="text-lg font-bold text-[#0f172a] dark:text-[#ecf3ef]">
              {company.name}
            </h3>
            {company.tagline && (
              <p className="text-sm font-medium text-[#059669] dark:text-[#34d399]">
                {company.tagline}
              </p>
            )}
          </div>

          {company.about && (
            <p className="text-sm leading-relaxed text-[#46564d] dark:text-[#a6b8ae]">
              {company.about}
            </p>
          )}

          <div className="space-y-2 border-t border-slate-200/75 pt-3 text-sm text-[#46564d] dark:border-white/10 dark:text-[#a6b8ae]">
            {company.address && (
              <div className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#059669] dark:text-[#34d399]"
                  aria-hidden="true"
                />
                <span>{company.address}</span>
              </div>
            )}
            {company.phone && (
              <div className="flex items-center gap-2.5 tabular-nums">
                <Phone
                  className="h-4 w-4 shrink-0 text-[#059669] dark:text-[#34d399]"
                  aria-hidden="true"
                />
                {dialHref ? (
                  <a
                    href={dialHref}
                    className="font-semibold text-[#0f172a] underline decoration-emerald-500/30 underline-offset-2 transition-colors hover:text-[#059669] dark:text-[#ecf3ef] dark:hover:text-[#34d399]"
                  >
                    {company.phone}
                  </a>
                ) : (
                  <span>{company.phone}</span>
                )}
              </div>
            )}
            {company.hours && (
              <div className="flex items-center gap-2.5">
                <Clock
                  className="h-4 w-4 shrink-0 text-[#059669] dark:text-[#34d399]"
                  aria-hidden="true"
                />
                <span>{company.hours}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
