"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  CalendarCheck2,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  PhoneCall,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, hint: "Live DB Overview" },
  { href: "/jobs", label: "Job Postings", icon: Briefcase, hint: "Task 1 • Indeed ≥3" },
  { href: "/candidates", label: "Candidates", icon: Users, hint: "Tasks 2 & 3 • Score" },
  { href: "/calling", label: "Auto Calling", icon: PhoneCall, hint: "Task 4 • India Gate" },
  { href: "/interviews", label: "Interviews", icon: CalendarCheck2, hint: "Task 5 • Schedule" },
  { href: "/reports", label: "Reports & Export", icon: FileSpreadsheet, hint: "Final Deliverables" },
];

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const navContent = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-200">
      <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-800/80">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white tracking-tight truncate">
            TalentFlow AI
          </div>
          <div className="text-[11px] text-slate-400 truncate">
            HR Automation • Zero Dummy Data
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-medium leading-tight">{item.label}</div>
                <div
                  className={`text-[10px] leading-tight mt-0.5 ${
                    active ? "text-blue-100" : "text-slate-500 group-hover:text-slate-400"
                  }`}
                >
                  {item.hint}
                </div>
              </div>
            </Link>
          );
        })}
      </nav>

      <div className="px-4 py-4 border-t border-slate-800/80 text-[11px] text-slate-400 space-y-1">
        <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Compliance Gates Active
        </div>
        <p className="text-[10px] text-slate-500 leading-relaxed">
          DPDP & TRAI safeguards enforced. Third-party AI & live calling stay locked until approved.
        </p>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="no-print lg:hidden fixed top-3 left-3 z-50 rounded-lg bg-slate-950 p-2 text-white shadow-md"
        aria-label="Toggle navigation"
      >
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>

      {open && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform transition-transform duration-200 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {navContent}
      </aside>
    </>
  );
}
