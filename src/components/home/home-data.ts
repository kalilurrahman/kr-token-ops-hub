import {
  BookMarked,
  BookOpen,
  ClipboardCheck,
  Library as LibraryIcon,
  Map,
  Wrench,
} from "lucide-react";
import content from "@/tokenops/content.json";
import type { TokenOpsContent } from "@/tokenops/data";

const data = content as TokenOpsContent;
export const libCount = data.library.length;
const byCat = (c: string) => data.library.filter((i) => i.category === c).length;

export const LIB_HIGHLIGHTS = [
  {
    icon: BookOpen,
    label: "Guides",
    count: byCat("Guide"),
    desc: "Glossary, FAQ, RACI, maturity model, case studies.",
  },
  {
    icon: Map,
    label: "Playbooks",
    count: byCat("Playbook"),
    desc: "Multi-week programs: migration, RAG, billing, exec briefing.",
  },
  {
    icon: ClipboardCheck,
    label: "Checklists",
    count: byCat("Checklist"),
    desc: "Audit, launch, model swap, vendor negotiation.",
  },
  {
    icon: BookMarked,
    label: "References",
    count: byCat("Reference"),
    desc: "Metrics, KPIs, provider matrix, tool landscape.",
  },
  {
    icon: Wrench,
    label: "Operating",
    count: byCat("Operating"),
    desc: "Runbooks, QBR, ROI, SLA/SLO, vendor scorecard.",
  },
  {
    icon: LibraryIcon,
    label: "Advanced",
    count: byCat("Advanced"),
    desc: "Gateways, routing, anomaly detection, prompt versioning.",
  },
];
