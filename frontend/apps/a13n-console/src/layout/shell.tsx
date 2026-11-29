import {
  Button,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarProvider,
  useSidebar,
} from "a13n-ui";
import { ListIcon, SidebarSimpleIcon, XIcon } from "@phosphor-icons/react";
import { AssetDockProvider } from "./asset-dock";
import { WorkspaceLibrary } from "./workspace-library";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation } from "react-router";
import { Loading } from "../shared/feedback";
import { SessionRouteLoading } from "../features/conversations/session-feedback";
import { WorkspaceManagementLayout } from "../features/settings/layout";
import { routeSkeleton, workspaceManagementPath } from "./navigation";
import { AccountMenu } from "./account-menu";
import { usePageTitle } from "./page-title";
import { useAccess, useWorkspace } from "./workspace";
import { WorkspaceMenu } from "./workspace-menu";
import styles from "./layout.module.css";
const SIDEBAR_STATE_KEY = "a13n-studio-sidebar";
function PageOutlet() {
  const { pathname } = useLocation();
  // Route transitions to a known destination keep its layout while it loads.
  const skeleton = routeSkeleton(pathname);
  const session = /\/sessions\/(?!new(?:\/|$))[^/]+/.test(pathname);
  return (
    <main id="main-content" className="min-h-0 min-w-0 flex-1">
      <Suspense
        fallback={
          session ? (
            <SessionRouteLoading />
          ) : skeleton ? (
            <Loading
              page
              variant={skeleton.variant}
              columns={skeleton.columns}
            />
          ) : (
            <Loading page />
          )
        }
      >
        <Outlet />
      </Suspense>
    </main>
  );
}
export function Shell() {
  const location = useLocation();
  const { workspace } = useAccess();
  usePageTitle(workspace?.name);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_STATE_KEY) === "collapsed";
    } catch {
      return false;
    }
  });
  const updateCollapsed = useCallback((value: boolean) => {
    setCollapsed(value);
    try {
      localStorage.setItem(SIDEBAR_STATE_KEY, value ? "collapsed" : "expanded");
    } catch {
      /* Keep the preference for this visit when storage is unavailable. */
    }
  }, []);
  const contextual =
    /^\/[^/]+\/[^/]+\/settings(\/|$)/.test(location.pathname) ||
    /^\/settings(\/|$)/.test(location.pathname) ||
    /^\/organization\/settings(\/|$)/.test(location.pathname);
  if (contextual)
    return (
      <div className="min-h-svh bg-background">
        <PageOutlet />
      </div>
    );
  const managementPath = workspaceManagementPath(location.pathname);
  if (managementPath)
    return (
      <WorkspaceManagementLayout path={managementPath}>
        <PageOutlet />
      </WorkspaceManagementLayout>
    );
  return (
    <SidebarProvider
      mobileBreakpoint="md"
      className={styles.frame}
      data-collapsed={collapsed}
    >
      <WorkspaceNavigation
        collapsed={collapsed}
        onCollapsedChange={updateCollapsed}
      />
    </SidebarProvider>
  );
}
function WorkspaceNavigation({
  collapsed,
  onCollapsedChange,
}: {
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
}) {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const { setOpenMobile, isMobile } = useSidebar();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [instant, setInstant] = useState(false);
  const close = () => setOpenMobile(false);
  useEffect(() => {
    if (isMobile) return;
    function onKey(event: KeyboardEvent) {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.shiftKey ||
        event.altKey ||
        event.key.toLowerCase() !== "b" ||
        event.defaultPrevented ||
        event.repeat
      )
        return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [role=dialog], [role=menu]"))
      )
        return;
      event.preventDefault();
      if (target instanceof HTMLElement && target.closest("#studio-navigation"))
        toggleRef.current?.focus();
      setInstant(true);
      onCollapsedChange(!collapsed);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [collapsed, isMobile, onCollapsedChange]);
  const toggleLabel = t(
    collapsed ? "Expand navigation" : "Collapse navigation",
  );
  return (
    <AssetDockProvider docked={!collapsed}>
      {!isMobile && (
        <div className={styles.chromeBar} data-instant={instant}>
          <button
            type="button"
            ref={toggleRef}
            className={styles.smallAction}
            aria-controls="studio-navigation"
            aria-expanded={!collapsed}
            aria-keyshortcuts="Meta+B Control+B"
            aria-label={toggleLabel}
            title={toggleLabel + " (⌘/Ctrl+B)"}
            onClick={() => {
              setInstant(false);
              onCollapsedChange(!collapsed);
            }}
          >
            <SidebarSimpleIcon />
          </button>
          <WorkspaceMenu onNavigate={close} />
        </div>
      )}
      <Sidebar
        {...(!isMobile && {
          id: "studio-navigation",
          inert: collapsed,
          "aria-hidden": collapsed,
        })}
        role="complementary"
        aria-label={t("Main navigation")}
        title={t("Main navigation")}
        description={t("Workspace navigation")}
      >
        {isMobile && (
          <SidebarHeader className={styles.spaceHeader}>
            <WorkspaceMenu onNavigate={close} />
          </SidebarHeader>
        )}
        <SidebarContent className={styles.libraryBody}>
          <WorkspaceLibrary key={workspace.id} compact={false} close={close} />
        </SidebarContent>
        <SidebarFooter className={styles.spaceFooter}>
          <AccountMenu onNavigate={close} compact={false} />
          {isMobile && (
            <button
              type="button"
              className={styles.smallAction}
              onClick={close}
              aria-label={t("Close navigation")}
            >
              <XIcon />
            </button>
          )}
        </SidebarFooter>
      </Sidebar>
      <div className={styles.pagePane}>
        <div className="flex shrink-0 px-(--console-page-gutter) pt-4 md:hidden">
          <Button
            variant="ghost"
            size="icon-sm"
            className="-ml-2 size-8 sm:size-8"
            data-mobile-nav-trigger
            aria-label={t("Open navigation")}
            onClick={() => setOpenMobile(true)}
          >
            <ListIcon className="size-4" />
          </Button>
        </div>
        <PageOutlet />
      </div>
    </AssetDockProvider>
  );
}
