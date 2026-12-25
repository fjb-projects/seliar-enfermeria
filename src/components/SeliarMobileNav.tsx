import { Link, useLocation } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ClipboardClock,
  ClipboardList,
  ClockPlus,
  Home,
  LogIn,
  LogOut,
  MapPin,
  Palmtree,
  Stethoscope,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EfaPanelSummary } from "@/components/EfaPanelHome";
import { getEfaPanelQuickActions, type EfaPanelQuickAction } from "@/lib/efa-panel-quick-actions";
import { useSeliarNavigation } from "@/components/SeliarNavigationProvider";
import {
  EfaQuickGuardEndConfirmation,
  EfaQuickGuardEndDesktop,
  EfaQuickGuardEndStrip,
} from "@/components/EfaQuickGuardEnd";
import { SipsalQuickAccess } from "@/components/SipsalQuickAccess";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isAdministrator, safePrivateReturnPath } from "@/lib/private-ui";

// /login requires `returnTo`; the login page falls back to this same destination when it is missing.
const LOGIN_SEARCH = { returnTo: safePrivateReturnPath(undefined) };

const NAV_REVEAL_EDGE_PX = 96;
const NAV_TOP_THRESHOLD_PX = 8;
const NAV_HIDE_SCROLL_PX = 6;
const NAV_REVEAL_SCROLL_PX = 4;
const NAV_HIDE_AFTER_SCROLL_PX = 24;

/** Bottom bar items, over its peach background. The shadows keep the white label legible on orange. */
const BAR_IDLE = "text-accent-foreground hover:bg-card/60";
const BAR_ACTIVE =
  "bg-[var(--brand-orange)] font-extrabold text-white shadow-[0_5px_12px_oklch(0.4_0.12_45/0.5)] [text-shadow:0_1px_2px_rgb(0_0_0/0.7),0_1px_3px_rgb(0_0_0/0.6)] [&_svg]:[filter:drop-shadow(0_1px_1.5px_rgb(0_0_0/0.7))]";

type NavigationPath =
  | "/"
  | "/panel"
  | "/login"
  | "/ingreso"
  | "/control-guardia"
  | "/horarios"
  | "/cambio-guardia"
  | "/compensatorio"
  | "/lao"
  | "/sipsal"
  | "/postas"
  | "/guardia-efa"
  | "/episodios-efa"
  | "/coordinacion-efa"
  | "/admin-usuarios"
  | "/noticias"
  | "/coordinacion";

type NavigationItem = { to: NavigationPath; label: string; icon: LucideIcon };

const navigationGroups: {
  id: "guardia" | "gestiones";
  label: string;
  icon: LucideIcon;
  items: NavigationItem[];
}[] = [
  {
    id: "guardia",
    label: "Tu guardia",
    icon: ClipboardClock,
    items: [
      { to: "/ingreso", label: "Registrar ingreso", icon: LogIn },
      { to: "/control-guardia", label: "Control de guardia", icon: ClipboardClock },
    ],
  },
  {
    id: "gestiones",
    label: "Gestiones",
    icon: CalendarDays,
    items: [
      { to: "/horarios", label: "Horarios", icon: CalendarDays },
      { to: "/cambio-guardia", label: "Cambio de guardia", icon: ArrowLeftRight },
      { to: "/compensatorio", label: "Compensatorio", icon: ClockPlus },
      { to: "/lao", label: "Solicitud de LAO", icon: Palmtree },
    ],
  },
];

const guideItems: NavigationItem[] = [
  { to: "/sipsal", label: "SIPSAL", icon: Stethoscope },
  { to: "/postas", label: "Postas sanitarias", icon: MapPin },
];

/**
 * Public destinations, offered with and without a session. "Ingreso y control" is not called
 * "Tu guardia" here because signed-in users also see "Mi guardia", which is the EFA guard.
 */
export const publicNavigationGroups: {
  id: "guardia" | "gestiones" | "guias";
  label: string;
  icon: LucideIcon;
  items: NavigationItem[];
}[] = [
  ...navigationGroups.map((group) =>
    group.id === "guardia" ? { ...group, label: "Ingreso y control" } : group,
  ),
  { id: "guias", label: "Guías", icon: BookOpen, items: guideItems },
];

type NavigationGroupId = "guardia" | "gestiones" | "private";

function NavigationLink({
  item,
  active,
  onNavigate,
}: {
  item: NavigationItem;
  active: boolean;
  onNavigate: () => void;
}) {
  const Icon = item.icon;

  return (
    <Link
      to={item.to}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className={`flex min-h-12 items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${
        active ? "bg-secondary text-secondary-foreground" : "text-foreground hover:bg-muted"
      }`}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">{item.label}</span>
      {active ? <span className="sr-only">Página actual</span> : null}
    </Link>
  );
}

function PublicNavigationMenu({
  group: { id, label, icon: Icon, items },
  pathname,
}: {
  group: (typeof publicNavigationGroups)[number];
  pathname: string;
}) {
  const activeItem = items.find(({ to }) => pathname === to);

  return (
    // Not modal, so one click moves from an open menu to another and the page can still scroll.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-public-menu={id}
          aria-label={activeItem ? `${label}, página actual: ${activeItem.label}` : undefined}
          className={`group/menu flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeItem ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground data-[state=open]:bg-muted data-[state=open]:text-foreground"}`}
        >
          <Icon className="size-4" aria-hidden="true" />
          {label}
          <ChevronDown
            className="size-3.5 transition-transform group-data-[state=open]/menu:rotate-180 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        {items.map((item) => (
          <DropdownMenuItem key={item.to} asChild className="min-h-11 cursor-pointer gap-3">
            <Link
              to={item.to}
              aria-current={pathname === item.to ? "page" : undefined}
              className={pathname === item.to ? "bg-secondary text-secondary-foreground" : ""}
            >
              <item.icon className="size-4" aria-hidden="true" />
              {item.label}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function quickActionItem(action: EfaPanelQuickAction): NavigationItem {
  return { to: action.to, label: action.navLabel, icon: action.icon };
}

function isNavigationItemActive(pathname: string, destination: NavigationPath) {
  if (destination === "/coordinacion") {
    return (
      pathname === destination ||
      pathname.startsWith("/coordinacion/") ||
      pathname === "/admin-usuarios" ||
      pathname.startsWith("/admin-usuarios/") ||
      pathname === "/coordinacion-efa"
    );
  }
  return pathname === destination;
}

export function SeliarMobileNav() {
  const { pathname } = useLocation();
  const navigation = useSeliarNavigation();
  const navRef = useRef<HTMLElement | null>(null);
  const desktopNavRef = useRef<HTMLElement | null>(null);
  const lastSummaryRef = useRef<{ userId: string; summary: EfaPanelSummary } | null>(null);
  const groupButtonRefs = useRef<Partial<Record<NavigationGroupId, HTMLButtonElement | null>>>({});
  const visibilityRef = useRef(true);
  const [isVisible, setIsVisible] = useState(true);
  const [openGroup, setOpenGroup] = useState<NavigationGroupId | null>(null);
  const isAuthenticated = navigation.sessionStatus === "authenticated";
  const authenticatedSession = isAuthenticated ? navigation.session : null;
  const isAdmin = !!authenticatedSession && isAdministrator(authenticatedSession.roles);
  const homeTo: NavigationPath = isAuthenticated ? "/panel" : "/";
  // The provider hides a stale summary while it revalidates. Keep the last good one for the same
  // user so the links do not swap to the fallback set when the user scrolls back up.
  const summaryUserId = authenticatedSession?.user.id ?? null;
  if (navigation.summary && summaryUserId) {
    lastSummaryRef.current = { userId: summaryUserId, summary: navigation.summary };
  }
  const navSummary =
    navigation.summary ??
    (!navigation.summaryError && lastSummaryRef.current?.userId === summaryUserId
      ? lastSummaryRef.current?.summary
      : undefined);
  const privateItems = useMemo(() => {
    if (!isAuthenticated) return [];
    const uniqueItems = new Map<NavigationPath, NavigationItem>();
    if (navSummary) {
      for (const action of getEfaPanelQuickActions(navSummary)) {
        if (action.id === "manage-accounts" || action.id === "coordinate-guards") continue;
        const item = quickActionItem(action);
        if (!uniqueItems.has(item.to)) uniqueItems.set(item.to, item);
      }
    } else {
      uniqueItems.set("/guardia-efa", {
        to: "/guardia-efa",
        label: "Mi guardia",
        icon: ClipboardClock,
      });
    }
    if (isAdmin) {
      uniqueItems.set("/coordinacion", {
        to: "/coordinacion",
        label: "Coordinación",
        icon: ClipboardList,
      });
    }
    return [...uniqueItems.values()];
  }, [isAuthenticated, isAdmin, navSummary]);

  const setVisibility = useCallback((visible: boolean) => {
    if (visibilityRef.current === visible) return;
    visibilityRef.current = visible;
    setIsVisible(visible);
  }, []);

  const reveal = useCallback(() => setVisibility(true), [setVisibility]);

  useEffect(() => {
    const lastScrollY = { current: window.scrollY };
    const navs = [navRef.current, desktopNavRef.current];
    const focusInNav = (node: Node | null) => navs.some((nav) => nav?.contains(node));
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const scrollDelta = currentScrollY - lastScrollY.current;
      lastScrollY.current = currentScrollY;
      if (currentScrollY <= NAV_TOP_THRESHOLD_PX) {
        reveal();
        return;
      }
      if (focusInNav(document.activeElement)) return;
      // An open menu renders outside the bar, so its trigger must stay in place under it.
      if (desktopNavRef.current?.querySelector('[aria-haspopup="menu"][data-state="open"]')) return;
      if (scrollDelta <= -NAV_REVEAL_SCROLL_PX) reveal();
      else if (scrollDelta >= NAV_HIDE_SCROLL_PX && currentScrollY > NAV_HIDE_AFTER_SCROLL_PX)
        setVisibility(false);
    };
    const revealNearBottomEdge = (clientY: number) => {
      if (clientY >= window.innerHeight - NAV_REVEAL_EDGE_PX) reveal();
    };
    const handlePointerMove = (event: PointerEvent) => revealNearBottomEdge(event.clientY);
    const handleTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch) revealNearBottomEdge(touch.clientY);
    };
    const handleFocusIn = (event: FocusEvent) => {
      if (focusInNav(event.target as Node)) reveal();
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("focusin", handleFocusIn);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("focusin", handleFocusIn);
    };
  }, [reveal, setVisibility]);

  useEffect(() => {
    // Sticky areas under the desktop bar (for example section tabs) read this offset so they never
    // slide beneath it; it is 0 while the bar is hidden or on phones, where this bar is not shown.
    const nav = desktopNavRef.current;
    if (!nav) return;
    const root = document.documentElement;
    const updateOffset = () => {
      const shown = isVisible && getComputedStyle(nav).display !== "none";
      root.style.setProperty(
        "--seliar-nav-offset",
        shown ? `${nav.getBoundingClientRect().height}px` : "0px",
      );
    };
    updateOffset();
    const observer = new ResizeObserver(updateOffset);
    observer.observe(nav);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--seliar-nav-offset");
    };
  }, [isVisible]);

  useEffect(() => {
    reveal();
    setOpenGroup(null);
  }, [pathname, navigation.sessionStatus, reveal]);

  useEffect(() => {
    if (!openGroup) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenGroup(null);
        groupButtonRefs.current[openGroup]?.focus();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setOpenGroup(null);
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [openGroup]);

  const groups = isAuthenticated
    ? [
        {
          id: "private" as const,
          label: "Área privada",
          icon: ClipboardClock,
          items: privateItems.filter(({ to }) => to !== "/coordinacion"),
        },
      ]
    : navigation.sessionStatus === "anonymous"
      ? navigationGroups
      : [];
  const activeHome = pathname === homeTo;
  const statusText =
    navigation.sessionStatus === "loading"
      ? "Verificando sesión…"
      : navigation.sessionStatus === "unavailable"
        ? "No se pudo verificar la sesión."
        : "";

  return (
    <>
      <nav
        ref={desktopNavRef}
        aria-label="Navegación principal"
        className={`sticky top-0 z-40 hidden border-b bg-card/95 shadow-sm backdrop-blur transition-transform duration-200 motion-reduce:transition-none md:block ${isVisible ? "translate-y-0" : "-translate-y-full"}`}
      >
        {/* Signed-in users have more entries, so their bar needs a second row below xl. */}
        <div
          className={`mx-auto grid max-w-7xl items-center gap-x-3 gap-y-1 px-4 py-1.5 xl:grid-cols-[auto_minmax(0,1fr)_auto] ${isAuthenticated ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-[auto_minmax(0,1fr)_auto]"}`}
        >
          <Link
            to={homeTo}
            aria-current={activeHome ? "page" : undefined}
            className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-2 font-display text-sm font-bold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <img src="/logoSIES.jpg" alt="Logo SIES" className="size-9 shrink-0 rounded-md" />
            <span className="whitespace-nowrap">Enfermería SeLIAR</span>
          </Link>
          <div
            className={`flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 ${isAuthenticated ? "col-span-2 row-start-2 xl:col-span-1 xl:col-start-2 xl:row-start-auto" : ""}`}
          >
            <Link
              to={homeTo}
              aria-current={activeHome ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-lg px-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeHome ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            >
              Inicio
            </Link>
            <Link
              to="/noticias"
              aria-current={pathname.startsWith("/noticias") ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-lg px-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${pathname.startsWith("/noticias") ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            >
              Noticias
            </Link>
            {isAuthenticated &&
              privateItems.map((item) => (
                <Link
                  key={item.to + item.label}
                  to={item.to}
                  aria-current={isNavigationItemActive(pathname, item.to) ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isNavigationItemActive(pathname, item.to) ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                >
                  <item.icon className="size-4" aria-hidden="true" />
                  {item.label}
                </Link>
              ))}
            {(isAuthenticated || navigation.sessionStatus === "anonymous") &&
              publicNavigationGroups.map((group) => (
                <PublicNavigationMenu key={group.id} group={group} pathname={pathname} />
              ))}
            {isAuthenticated && navigation.summaryError && (
              <div
                className="flex min-h-11 items-center gap-2 text-xs text-muted-foreground"
                role="status"
              >
                <span>No se cargaron las acciones EFA.</span>
                <button
                  className="min-h-11 px-1 font-semibold text-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={navigation.retrySummary}
                >
                  Reintentar
                </button>
              </div>
            )}
            {navigation.sessionStatus === "unavailable" && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
                {statusText}
                <button
                  className="min-h-11 px-2 font-semibold text-foreground underline"
                  onClick={navigation.retrySession}
                >
                  Reintentar
                </button>
              </div>
            )}
            {navigation.sessionStatus === "loading" && (
              <span role="status" className="text-xs text-muted-foreground">
                {statusText}
              </span>
            )}
          </div>
          {navigation.sessionStatus === "anonymous" && (
            <Link
              to="/login"
              search={LOGIN_SEARCH}
              aria-current={pathname === "/login" ? "page" : undefined}
              className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogIn className="size-4" aria-hidden="true" />
              Login
            </Link>
          )}
          {authenticatedSession && (
            <div className="col-start-2 row-start-1 flex min-w-0 items-center justify-end gap-2 xl:col-start-3 xl:row-start-auto">
              {navigation.logoutError && (
                <p role="alert" className="max-w-48 text-xs text-destructive">
                  {navigation.logoutError}
                </p>
              )}
              <EfaQuickGuardEndDesktop controller={navigation.quickGuardEnd} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex min-h-11 max-w-52 min-w-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="truncate">{authenticatedSession.user.name}</span>
                    <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
                  <DropdownMenuLabel className="break-all font-normal text-muted-foreground">
                    {authenticatedSession.user.email}
                  </DropdownMenuLabel>
                  <div className="flex flex-wrap gap-1 px-2 pb-2">
                    <Badge variant="secondary">Enfermería</Badge>
                    {authenticatedSession.roles.includes("efa") && <Badge>Acceso EFA</Badge>}
                    {isAdministrator(authenticatedSession.roles) && (
                      <Badge variant="outline">Administración</Badge>
                    )}
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={navigation.logoutPending}
                    onSelect={() => void navigation.requestLogout()}
                    className="min-h-11 text-destructive focus:text-destructive"
                  >
                    <LogOut aria-hidden="true" />
                    {navigation.logoutPending ? "Logging out…" : "Logout"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>
      </nav>

      <nav
        ref={navRef}
        aria-label="Navegación principal"
        className={`fixed inset-x-0 bottom-0 z-50 border-t border-[var(--brand-orange)]/40 bg-accent text-accent-foreground shadow-[0_-8px_24px_oklch(0.27_0.035_202/0.12)] transition-transform duration-200 motion-reduce:transition-none md:hidden ${isVisible ? "translate-y-0" : "translate-y-full"}`}
      >
        {openGroup ? (
          <div
            id={`${openGroup}-menu`}
            className="absolute inset-x-3 bottom-full mx-auto mb-2 max-h-[calc(100dvh-8rem)] max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-2 shadow-[0_-8px_24px_oklch(0.27_0.035_202/0.18)]"
            role="group"
            aria-label={`${groups.find(({ id }) => id === openGroup)?.label ?? "Área privada"} destinos`}
          >
            {openGroup === "gestiones" && (
              <div className="mb-2 border-b border-border pb-2">
                <SipsalQuickAccess variant="menu" onNavigate={() => setOpenGroup(null)} />
              </div>
            )}
            <div className="grid gap-1 sm:grid-cols-2">
              {groups
                .find(({ id }) => id === openGroup)
                ?.items.map((item) => (
                  <NavigationLink
                    key={item.to + item.label}
                    item={item}
                    active={pathname === item.to}
                    onNavigate={() => setOpenGroup(null)}
                  />
                ))}
            </div>
            {openGroup === "private" &&
              publicNavigationGroups.map((group) => (
                <div
                  key={group.id}
                  role="group"
                  aria-label={group.label}
                  className="mt-2 border-t border-border pt-2"
                >
                  <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground">
                    {group.label}
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {group.items.map((item) => (
                      <NavigationLink
                        key={item.to}
                        item={item}
                        active={pathname === item.to}
                        onNavigate={() => setOpenGroup(null)}
                      />
                    ))}
                  </div>
                </div>
              ))}
          </div>
        ) : null}
        {navigation.sessionStatus === "loading" || navigation.sessionStatus === "unavailable" ? (
          <div className="flex min-h-14 items-center justify-center gap-2 px-3 pb-[max(env(safe-area-inset-bottom),0.25rem)] pt-1 text-xs">
            <span role="status">{statusText}</span>
            {navigation.sessionStatus === "unavailable" && (
              <button
                className="min-h-11 px-2 font-semibold text-foreground underline"
                onClick={navigation.retrySession}
              >
                Reintentar
              </button>
            )}
          </div>
        ) : (
          <>
            {isAuthenticated && <EfaQuickGuardEndStrip controller={navigation.quickGuardEnd} />}
            <div
              className={`mx-auto grid max-w-lg ${isAuthenticated && !isAdmin ? "grid-cols-3" : "grid-cols-4"} gap-1 px-2 pb-[max(env(safe-area-inset-bottom),0.25rem)] pt-1`}
            >
              <Link
                to={homeTo}
                aria-current={activeHome ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${activeHome ? BAR_ACTIVE : BAR_IDLE}`}
              >
                <Home className="size-5" aria-hidden="true" />
                <span>Inicio</span>
              </Link>
              {isAdmin && (
                <Link
                  to="/coordinacion"
                  aria-current={
                    isNavigationItemActive(pathname, "/coordinacion") ? "page" : undefined
                  }
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${isNavigationItemActive(pathname, "/coordinacion") ? BAR_ACTIVE : BAR_IDLE}`}
                >
                  <ClipboardList className="size-5" aria-hidden="true" />
                  <span>Coordinación</span>
                </Link>
              )}
              {groups.map(({ id, label, icon: Icon, items }) => {
                const activeRoute =
                  items.find(({ to }) => pathname === to) ??
                  (id === "private"
                    ? publicNavigationGroups
                        .flatMap((group) => group.items)
                        .find(({ to }) => pathname === to)
                    : undefined) ??
                  (id === "gestiones" && pathname === "/sipsal" ? { label: "SIPSAL" } : undefined);
                const isOpen = openGroup === id;
                return (
                  <button
                    key={id}
                    ref={(element) => {
                      groupButtonRefs.current[id] = element;
                    }}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? `${id}-menu` : undefined}
                    aria-label={`${label}${activeRoute ? `, página actual: ${activeRoute.label}` : ""}`}
                    onClick={(event) => {
                      if (isOpen) {
                        setOpenGroup(null);
                        return;
                      }
                      setOpenGroup(id);
                      if (event.detail === 0) {
                        window.requestAnimationFrame(() => {
                          document
                            .querySelector<HTMLElement>(`#${id}-menu :is(a, button)`)
                            ?.focus();
                        });
                      }
                    }}
                    className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${activeRoute ? BAR_ACTIVE : isOpen ? "bg-card/70" : BAR_IDLE}`}
                  >
                    <span className="flex items-center gap-1">
                      <Icon className="size-5" aria-hidden="true" />
                      <ChevronUp
                        className={`size-3 transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
                        aria-hidden="true"
                      />
                    </span>
                    <span>{isAuthenticated ? "Accesos" : label}</span>
                    {activeRoute ? (
                      <span className="sr-only">Página actual en este grupo</span>
                    ) : null}
                  </button>
                );
              })}
              {navigation.sessionStatus === "anonymous" && (
                <Link
                  to="/login"
                  search={LOGIN_SEARCH}
                  aria-current={pathname === "/login" ? "page" : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${pathname === "/login" ? BAR_ACTIVE : BAR_IDLE}`}
                >
                  <LogIn className="size-5" aria-hidden="true" />
                  <span>Login</span>
                </Link>
              )}
              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => void navigation.requestLogout()}
                  disabled={navigation.logoutPending}
                  className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-xs font-bold hover:bg-card/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  <LogOut className="size-5" aria-hidden="true" />
                  <span>{navigation.logoutPending ? "Saliendo…" : "Logout"}</span>
                </button>
              )}
            </div>
          </>
        )}
        {isAuthenticated && navigation.logoutError && (
          <p role="alert" className="px-3 pb-1 text-center text-xs text-destructive">
            {navigation.logoutError}
          </p>
        )}
        {isAuthenticated && navigation.summaryError && (
          <div className="flex items-center justify-center gap-2 px-2 pb-1 text-xs" role="status">
            <span>No se cargaron las acciones EFA.</span>
            <button
              className="min-h-11 px-1 font-semibold text-foreground underline"
              onClick={navigation.retrySummary}
            >
              Reintentar
            </button>
          </div>
        )}
      </nav>
      {isAuthenticated && <EfaQuickGuardEndConfirmation controller={navigation.quickGuardEnd} />}
    </>
  );
}
