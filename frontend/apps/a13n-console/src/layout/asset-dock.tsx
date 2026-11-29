import {
  createContext,
  lazy,
  Suspense,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router";
import { useSidebar } from "a13n-ui";
import { useWorkspace } from "./workspace";

const Panel = lazy(() => import("../features/creative/asset-panel"));
const Dock = createContext<{
  open: boolean;
  toggle: (trigger: HTMLElement) => void;
  revealAsset: (name: string, trigger: HTMLElement) => void;
} | null>(null);
export const useAssetDock = () => useContext(Dock);

export function AssetDockProvider({
  children,
  docked,
}: {
  children: ReactNode;
  docked: boolean;
}) {
  const { workspace } = useWorkspace();
  const { isMobile, setOpenMobile } = useSidebar();
  const location = useLocation();
  const owner = workspace.id + ":" + location.key;
  const [panel, setPanel] = useState<string>();
  const [librarySearch, setLibrarySearch] = useState<{ name: string }>();
  const [loaded, setLoaded] = useState(false);
  const trigger = useRef<HTMLElement>(null);
  const open = panel === owner;
  function close() {
    setPanel(undefined);
    const target = trigger.current;
    if (target?.isConnected && !target.closest("[inert]"))
      target.focus({ preventScroll: true });
    else
      document
        .querySelector<HTMLElement>(
          '[data-mobile-nav-trigger], [aria-controls="studio-navigation"]',
        )
        ?.focus({ preventScroll: true });
  }
  function toggle(button: HTMLElement) {
    if (open) {
      close();
      return;
    }
    setLibrarySearch(undefined);
    trigger.current = button;
    setLoaded(true);
    setPanel(owner);
    if (isMobile) setOpenMobile(false);
  }
  return (
    <Dock.Provider
      value={{
        open,
        toggle,
        revealAsset: (name, button) => {
          trigger.current = button;
          setLibrarySearch({ name });
          setLoaded(true);
          setPanel(owner);
          if (isMobile) setOpenMobile(false);
        },
      }}
    >
      {children}
      {loaded &&
        createPortal(
          <Suspense fallback={null}>
            <Panel
              key={workspace.id}
              open={open}
              librarySearch={librarySearch}
              close={close}
              docked={docked && !isMobile}
            />
          </Suspense>,
          document.body,
        )}
    </Dock.Provider>
  );
}
