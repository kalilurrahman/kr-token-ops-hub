import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { BookOpen, Calculator, Cpu, Scale, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  GLOBAL_CALCULATORS,
  GLOBAL_LIBRARY_DOCS,
  GLOBAL_MODELS,
  GLOBAL_STUDIO_MODULES,
} from "@/lib/global-search-index";
import type { NavGroup, NavItem } from "@/components/SiteHeader";

/** ⌘K / Ctrl+K global launcher indexing routes, calculators, Studio modules, models, and docs. */
export function GlobalSearchCommand({
  navGroups,
  navByGroup,
  totalRoutes,
}: {
  navGroups: readonly NavGroup[];
  navByGroup: (group: NavGroup) => readonly NavItem[];
  totalRoutes: number;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hasQuery = query.trim().length > 0;
  const totalIndexed =
    totalRoutes +
    GLOBAL_CALCULATORS.length +
    GLOBAL_STUDIO_MODULES.length +
    GLOBAL_MODELS.length +
    GLOBAL_LIBRARY_DOCS.length;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="to-search-trigger"
          aria-haspopup="dialog"
          aria-label="Search Atlas"
          title="Search sections, calculators, models, Studio, and library (⌘K)"
          aria-keyshortcuts="Meta+K Control+K"
        >
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <span className="to-search-label" aria-hidden="true">
            Search Atlas
          </span>
          <kbd className="to-kbd" aria-hidden="true">
            ⌘K
          </kbd>
        </button>
      </DialogTrigger>
      <DialogContent className="to-command overflow-hidden p-0">
        <DialogTitle className="sr-only">Search TokenOps Atlas</DialogTitle>
        <DialogDescription className="sr-only">
          Search across {totalIndexed} routes, calculators, Ops Studio modules, models, and library
          guides.
        </DialogDescription>
        <Command>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Search routes, calculators, models, 40 Studio modules, docs..."
          />
          <CommandList>
            <CommandEmpty>No matching route, calculator, model, or guide.</CommandEmpty>

            <CommandGroup heading="Calculators & Simulators">
              {GLOBAL_CALCULATORS.map((calc) => (
                <CommandItem
                  key={calc.id}
                  value={`${calc.label} ${calc.keywords} calculator`}
                  onSelect={() => {
                    setOpen(false);
                    void navigate({ to: "/calculator", hash: calc.hash });
                  }}
                >
                  <Calculator strokeWidth={1.75} aria-hidden="true" />
                  <span>{calc.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>

            {navGroups.map((group) => (
              <CommandGroup key={group} heading={`Sections · ${group}`}>
                {navByGroup(group).map((item) => (
                  <CommandItem
                    key={item.to}
                    value={`${item.label} ${group}`}
                    onSelect={() => {
                      setOpen(false);
                      void navigate({ to: item.to });
                    }}
                  >
                    <item.icon strokeWidth={1.75} aria-hidden="true" />
                    <span>{item.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}

            <CommandGroup heading="Ops Studio Modules (40)">
              {(hasQuery ? GLOBAL_STUDIO_MODULES : GLOBAL_STUDIO_MODULES.slice(0, 6)).map((mod) => (
                <CommandItem
                  key={mod.section}
                  value={`${mod.label} ${mod.category} studio ops`}
                  onSelect={() => {
                    setOpen(false);
                    void navigate({ to: "/studio", search: { section: mod.section } });
                  }}
                >
                  <Cpu strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {mod.label} <span className="text-muted-foreground">· {mod.category}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>

            {hasQuery && (
              <CommandGroup heading="Models & Multimodal Catalog">
                {GLOBAL_MODELS.map((model) => (
                  <CommandItem
                    key={model.id}
                    value={`${model.label} ${model.subtitle} model pricing`}
                    onSelect={() => {
                      setOpen(false);
                      void navigate({ to: "/models" });
                    }}
                  >
                    <Scale strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {model.label}{" "}
                      <span className="text-muted-foreground">· {model.subtitle}</span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {hasQuery && (
              <CommandGroup heading="Library Guides & Templates">
                {GLOBAL_LIBRARY_DOCS.map((doc) => (
                  <CommandItem
                    key={doc.readPath}
                    value={`${doc.title} ${doc.category} ${doc.desc}`}
                    onSelect={() => {
                      setOpen(false);
                      void navigate({ to: "/read/$", params: { _splat: doc.readPath } });
                    }}
                  >
                    <BookOpen strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {doc.title} <span className="text-muted-foreground">· {doc.category}</span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
