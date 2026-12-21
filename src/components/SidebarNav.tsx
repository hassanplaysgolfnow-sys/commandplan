import {
  AlarmClock,
  BarChart3,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  FileText,
  GraduationCap,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  X,
} from "lucide-react";
import React from "react";
import { NavSection } from "../types";

interface SidebarNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onToggleAiPanel: () => void;
  accentColor: string;
  textAccentColor: string;
  badges: {
    tasksOpen: number;
    examsCount: number;
    activeAlarms: number;
    shieldBlockedCount: number;
    shieldActive: boolean;
    yearEventsCount: number;
    goalsOpen: number;
  };
  roleLabel?: string;
  emphasizedSections?: NavSection[];
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onToggleAiPanel,
  accentColor,
  textAccentColor,
  badges,
  roleLabel,
  emphasizedSections = [],
}) => {
  const navItems: Array<{
    id: NavSection;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
    count?: number;
  }> = [
    { id: "dashboard", label: "Dashboard", mobileLabel: "Home", icon: LayoutDashboard },
    {
      id: "checklist",
      label: "Checklist",
      mobileLabel: "Tasks",
      icon: CheckSquare,
      count: badges.tasksOpen,
    },
    { id: "notes", label: "Brain Dump", mobileLabel: "Notes", icon: FileText },
    { id: "schedule", label: "Schedule", mobileLabel: "Plan", icon: CalendarRange },
    {
      id: "calendar",
      label: "Year Calendar",
      mobileLabel: "Year",
      icon: CalendarDays,
      count: badges.yearEventsCount,
    },
    {
      id: "goals",
      label: "Goals",
      mobileLabel: "Goals",
      icon: Target,
      count: badges.goalsOpen,
    },
    {
      id: "school",
      label: "School & Exams",
      mobileLabel: "School",
      icon: GraduationCap,
      count: badges.examsCount,
    },
    {
      id: "alarms",
      label: "Alarms",
      mobileLabel: "Alarms",
      icon: AlarmClock,
      count: badges.activeAlarms,
    },
    { id: "focus", label: "Focus Sprint", mobileLabel: "Focus", icon: Timer },
    {
      id: "shield",
      label: "Focus Shield",
      mobileLabel: "Shield",
      icon: ShieldCheck,
      count: badges.shieldBlockedCount,
    },
    { id: "analytics", label: "Analytics", mobileLabel: "Stats", icon: BarChart3 },
  ];

  const renderLinks = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex flex-col h-full justify-between py-3">
      <div className="space-y-0.5 px-2.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                if (isMobile) onCloseMobile();
              }}
              title={isCollapsed ? item.label : undefined}
              className={`w-full flex items-center ${
                isCollapsed ? "justify-center px-2" : "justify-between px-3"
              } py-2 rounded-lg text-[13px] transition-colors duration-150 whitespace-nowrap shrink-0 ${
                active
                  ? "bg-slate-100 dark:bg-white/[0.06] text-slate-900 dark:text-white font-medium"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-white/[0.03] hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className="w-4 h-4 shrink-0"
                  style={active ? { color: textAccentColor } : undefined}
                />
                {!isCollapsed && (
                  <span className="truncate flex items-center gap-1.5">
                    <span>{item.label}</span>
                    {!active && emphasizedSections.includes(item.id) && (
                      <span
                        className="w-1 h-1 rounded-full opacity-75 shrink-0"
                        style={{ backgroundColor: accentColor }}
                        aria-hidden="true"
                      />
                    )}
                  </span>
                )}
              </span>
              {!isCollapsed && typeof item.count === "number" && item.count > 0 && (
                <span className="font-mono-tabular text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}

        <div className="my-3 border-t border-slate-200/70 dark:border-white/[0.06]" />

        <button
          type="button"
          onClick={() => {
            onToggleAiPanel();
            if (isMobile) onCloseMobile();
          }}
          title={isCollapsed ? "AI Assistant" : undefined}
          className={`w-full flex items-center ${
            isCollapsed ? "justify-center px-2" : "gap-2.5 px-3"
          } py-2 rounded-lg text-[13px] text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-white/[0.03] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0`}
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          {!isCollapsed && <span>AI Assistant</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        aria-label="Primary sidebar navigation"
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200/80 dark:border-white/[0.06] bg-white/60 dark:bg-[#090d16]/70 sticky top-14 h-[calc(100vh-3.5rem)] z-20 transition-[width] duration-200 ease-out no-print ${
          collapsed ? "w-[60px]" : "w-[216px]"
        }`}
      >
        <div
          className={`h-10 px-3 flex items-center ${
            collapsed ? "justify-center" : "justify-between"
          } shrink-0`}
        >
          {!collapsed && (
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 px-1.5 truncate">
              {roleLabel || "Workspace"}
            </span>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto">{renderLinks(collapsed, false)}</nav>
      </aside>

      {/* Mobile / Tablet Slide-Over Navigation Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className="lg:hidden fixed inset-0 z-50 flex no-print"
        >
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0c121e] border-r border-slate-200 dark:border-white/[0.08] h-full flex flex-col shadow-2xl">
            <div className="h-14 px-4 border-b border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-5 h-5 rounded-md flex items-center justify-center bg-slate-900 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1]"
                  aria-hidden="true"
                >
                  <span
                    className="w-2 h-2 rounded-xs"
                    style={{ backgroundColor: accentColor }}
                  />
                </span>
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  CommandPlan
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto">{renderLinks(false, true)}</nav>
          </aside>
        </div>
      )}

      {/* Compact Mobile Bottom Nav */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 dark:bg-[#090d16]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-white/[0.06] grid grid-cols-5 no-print"
      >
        {[navItems[0], navItems[1], navItems[3], navItems[5], navItems[8]].map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium min-h-[44px] transition-colors ${
                active
                  ? "text-slate-900 dark:text-white"
                  : "text-slate-500 dark:text-slate-400"
              }`}
              style={active ? { color: textAccentColor } : undefined}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-0.5">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
