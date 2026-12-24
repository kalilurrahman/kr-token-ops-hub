import { Link } from "@tanstack/react-router";
import { LayoutGrid } from "lucide-react";
import { AllSectionsSheet, NAV_ACTIVE_OPTIONS, PRIMARY_LINKS } from "@/components/SiteHeader";

const MOBILE_SHORT_LABELS: Record<string, string> = {
  "/": "Home",
  "/models": "Models",
  "/calculator": "Calcs",
  "/governance": "Govern",
};

/**
 * Mobile (<768px) fixed bottom tab bar: 4 crisp thumb-zone routes + "All" bottom sheet
 * with full role-lens, scenario-compare, business-case, and 26-route navigation.
 */
export function MobileTabBar() {
  return (
    <nav className="to-tabbar" aria-label="Primary (mobile)">
      {PRIMARY_LINKS.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          activeOptions={NAV_ACTIVE_OPTIONS}
          className="transition-transform active:scale-95"
        >
          <item.icon size={20} strokeWidth={1.85} aria-hidden="true" />
          <span className="truncate">{MOBILE_SHORT_LABELS[item.to] ?? item.label}</span>
        </Link>
      ))}
      <AllSectionsSheet
        side="bottom"
        trigger={
          <button
            type="button"
            className="transition-transform active:scale-95"
            aria-label="Open all sections and mobile tools"
          >
            <LayoutGrid size={20} strokeWidth={1.85} aria-hidden="true" />
            <span>Menu</span>
          </button>
        }
      />
    </nav>
  );
}
