import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  BookOpen,
  Boxes,
  ChevronRight,
  ClipboardList,
  FileText,
  Flag,
  House,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  Menu,
  Pin,
  Plus,
  ReceiptText,
  Search,
  Settings2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  canPin,
  defaults,
  findTools,
  primary,
  readPins,
  toolFor,
  type ModuleKey,
} from "@/lib/admin-sections";

const icons: Partial<Record<ModuleKey, LucideIcon>> = {
  overview: House,
  students: Users,
  tickets: LifeBuoy,
  revenue: ReceiptText,
  ncertManage: BookOpen,
  ncert: BookOpen,
  testCore: ClipboardList,
  questions: FileText,
  bundleManage: Boxes,
  blogs: FileText,
  reports: Flag,
  dangerZone: Settings2,
};
const creation: ModuleKey[] = ["bundles", "testCore", "questions", "ncert", "ncertChapter"];
type Props = {
  active: ModuleKey;
  uid: string;
  name?: string;
  email?: string;
  signOut: () => void;
  select: (key: ModuleKey) => void;
  warm: (key: ModuleKey) => void;
  children: ReactNode;
};
type Panel = "search" | "tools" | "create";

function Directory({
  panel,
  close,
  select,
  pins,
  toggle,
  warm,
  temporary,
}: Pick<Props, "select" | "warm"> & {
  panel: Panel;
  close: () => void;
  pins: ModuleKey[];
  toggle: (key: ModuleKey) => void;
  temporary: boolean;
}) {
  const creating = panel === "create";
  const [query, setQuery] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const groups = creating ? [{ name: "Create", tools: creation.map(toolFor) }] : findTools(query);
  const open = (key: ModuleKey) => {
    close();
    select(key);
  };
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className={"ed-directory bg-white p-0 " + (creating ? "sm:max-w-md" : "sm:max-w-3xl")}
        onOpenAutoFocus={(e) => {
          if (panel === "tools") {
            e.preventDefault();
            list.current?.focus();
          }
        }}
      >
        <div>
          <DialogTitle className="px-6 pb-4 pt-6 text-xl font-bold tracking-tight">
            {creating ? "Create or import" : "All tools"}
          </DialogTitle>
          {!creating && (
            <div className="px-5 pb-3">
              <label className="flex items-center gap-3 rounded-xl bg-slate-100 px-4">
                <Search size={18} />
                <input
                  type="search"
                  className="h-12 w-full min-w-0 bg-transparent text-base sm:text-sm"
                  aria-label="Search tools"
                  placeholder="Search tools and actions"
                  ref={input}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    list.current?.scrollTo(0, 0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      list.current?.querySelector<HTMLButtonElement>("[data-tool]")?.focus();
                    }
                    if (e.key === "Enter" && groups.length && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      open(groups[0].tools[0].key);
                    }
                  }}
                />
              </label>
              <p className="mt-2 text-xs text-slate-600" role="status">
                {temporary
                  ? "Storage unavailable. Pins will last for this session."
                  : "Pin tools to keep them in your navigation on this device."}
              </p>
            </div>
          )}
          <div
            ref={list}
            tabIndex={-1}
            className="ed-scroll"
            onKeyDown={(e) => {
              if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
              e.preventDefault();
              const items = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>("[data-tool]"),
              );
              const i = items.indexOf(e.target as HTMLButtonElement);
              if (i <= 0 && e.key === "ArrowUp" && input.current) {
                input.current.focus();
                return;
              }
              items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
            }}
          >
            {!groups.length && (
              <p className="py-8 text-center text-sm text-slate-600">
                No match. Try “NCERT” or “sales”.
              </p>
            )}
            <div className="ed-groups">
              {groups.map((group) => (
                <section key={group.name}>
                  {!creating && <h3>{group.name}</h3>}
                  {group.tools.map(({ key, label }) => (
                    <div key={key}>
                      <button
                        data-tool
                        onPointerEnter={() => warm(key)}
                        onFocus={() => warm(key)}
                        onClick={() => open(key)}
                      >
                        {creating && key === "testCore" ? "Create mock test" : label}
                        {creating && <ArrowUpRight size={16} />}
                      </button>
                      {!creating && canPin(key) && (
                        <button
                          aria-label={(pins.includes(key) ? "Unpin " : "Pin ") + label}
                          aria-pressed={pins.includes(key)}
                          onClick={() => toggle(key)}
                        >
                          <Pin size={16} fill={pins.includes(key) ? "currentColor" : "none"} />
                        </button>
                      )}
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AdminWorkspace({
  active,
  uid,
  name,
  email,
  signOut,
  select,
  warm,
  children,
}: Props) {
  const [drawer, setDrawer] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const storage = "edurack.admin.pins.v2." + uid;
  const [pins, setPins] = useState(() => {
    try {
      return readPins(localStorage.getItem(storage));
    } catch {
      return defaults;
    }
  });
  const [temporary, setTemporary] = useState(false);
  const previous = useRef(active);
  const main = useRef<HTMLElement>(null);
  const current = toolFor(active);
  function toggle(key: ModuleKey) {
    if (!canPin(key)) return;
    const next = pins.includes(key) ? pins.filter((k) => k !== key) : [...pins, key];
    setPins(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  }
  function show(next: Panel) {
    setDrawer(false);
    setPanel(next);
  }
  useEffect(() => {
    if (previous.current === active) return;
    previous.current = active;
    setPanel(null);
    setDrawer(false);
    window.scrollTo({ top: 0, behavior: "instant" });
    main.current?.focus({ preventScroll: true });
  }, [active]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "k" || e.isComposing) return;
      if (
        !panel &&
        (document.querySelector('[role="dialog"],[role="alertdialog"]') ||
          (e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable=true]"))
      )
        return;
      e.preventDefault();
      setPanel(panel ? null : "search");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [panel]);
  function item(key: ModuleKey, label = toolFor(key).label) {
    const Icon = icons[key] ?? LayoutGrid;
    return (
      <Link
        key={key}
        to="/admin/dashboard"
        search={{ tab: key }}
        onClick={() => setDrawer(false)}
        aria-current={active === key ? "page" : undefined}
        onPointerEnter={() => warm(key)}
        onFocus={() => warm(key)}
        className="ed-item"
      >
        <Icon size={18} />
        <span>{label}</span>
      </Link>
    );
  }
  const nav = (
    <div className="ed-rail">
      <Link
        className="ed-logo"
        to="/admin/dashboard"
        search={{ tab: "overview" }}
        onClick={() => setDrawer(false)}
      >
        <img src="/edurack-logo.webp" width="35" height="35" alt="" />
        edurack <small>Admin</small>
      </Link>
      <nav aria-label="Admin navigation">
        {primary.map((k) => item(k))}
        <button className="ed-item" onClick={() => show("tools")}>
          <LayoutGrid size={18} />
          All tools
          <ChevronRight size={15} className="ml-auto" />
        </button>
        <div className="ed-pinned">
          Pinned<button onClick={() => show("tools")}>Edit</button>
        </div>
        {pins.map((k) => item(k))}
        {!pins.length && (
          <button className="ed-item" onClick={() => show("tools")}>
            <Plus size={16} />
            Pin a tool
          </button>
        )}
        {temporary && (
          <p role="status" className="px-3 text-xs">
            Pins saved for this session only.
          </p>
        )}
        <div className="mt-auto pt-5">{item("dangerZone")}</div>
      </nav>
      <div className="admin-account">
        <span>{(name || email || "A")[0].toUpperCase()}</span>
        <div className="min-w-0">
          <strong className="block truncate">{name || "Administrator"}</strong>
          <p className="truncate text-xs text-slate-500">{email}</p>
        </div>
        <button onClick={signOut} aria-label="Sign out" title="Sign out">
          <LogOut size={17} />
        </button>
      </div>
    </div>
  );
  return (
    <div className="admin-space">
      <aside className="ed-aside">{nav}</aside>
      <div className="min-w-0 flex-1">
        <header className="ed-top">
          <Sheet open={drawer} onOpenChange={setDrawer}>
            <SheetTrigger asChild>
              <button aria-label="Open admin navigation" className="ed-menu">
                <Menu size={21} />
              </button>
            </SheetTrigger>
            <SheetContent
              side="left"
              aria-describedby={undefined}
              className="w-[min(90vw,306px)] p-0 data-[state=closed]:animate-none data-[state=open]:duration-150"
            >
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              {nav}
            </SheetContent>
          </Sheet>
          <div className="admin-trail">
            {active === "overview" ? (
              <>
                <span className="lg:hidden">Edurack Admin</span>
                <span className="hidden lg:inline">Workspace</span>
              </>
            ) : (
              <>
                <Link to="/admin/dashboard" search={{ tab: "overview" }}>
                  Home
                </Link>
                <ChevronRight size={14} />
                <span className="truncate">{current.label}</span>
              </>
            )}
          </div>
          {canPin(active) && (
            <button
              aria-pressed={pins.includes(active)}
              onClick={() => toggle(active)}
              className="ed-round"
              title={pins.includes(active) ? "Unpin tool" : "Pin tool"}
              aria-label={pins.includes(active) ? "Unpin tool" : "Pin tool"}
            >
              <Pin size={17} fill={pins.includes(active) ? "currentColor" : "none"} />
            </button>
          )}
          <button
            className="ed-search"
            onClick={() => show("search")}
            aria-label="Find an admin tool"
            aria-keyshortcuts="Control+k Meta+k"
          >
            <Search size={17} />
            <span>Search tools</span>
            <kbd>Ctrl K</kbd>
          </button>
          <button className="ed-new" onClick={() => show("create")}>
            <Plus size={18} />
            Create
          </button>
        </header>
        <main ref={main} tabIndex={-1} aria-label={current.label} className="ed-main">
          <div className="admin-body">{children}</div>
        </main>
        <nav className="ed-dock" aria-label="Quick navigation">
          {item("overview")}
          {item("students")}
          <button onClick={() => show("create")}>
            <Plus size={22} />
            Create
          </button>
          {item("tickets", "Tickets")}
          <button onClick={() => show("tools")}>
            <LayoutGrid size={19} />
            All tools
          </button>
        </nav>
        {panel && (
          <Directory
            key={panel}
            panel={panel}
            close={() => setPanel(null)}
            select={select}
            pins={pins}
            toggle={toggle}
            warm={warm}
            temporary={temporary}
          />
        )}
      </div>
    </div>
  );
}
