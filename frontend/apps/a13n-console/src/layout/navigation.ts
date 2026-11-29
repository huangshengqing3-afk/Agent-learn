import {
  type Icon,
  BrainIcon,
  GlobeIcon,
  LightbulbIcon,
  ChartBarIcon,
  PulseIcon,
  HeadCircuitIcon,
  CubeIcon,
  ChatsIcon,
  ClockIcon,
  MonitorIcon,
  PlugIcon,
  KeyIcon,
  PuzzlePieceIcon,
  StackIcon,
} from "@phosphor-icons/react";
type NavigationEntry = readonly [path: string, label: string, icon: Icon];

export const managementNavigation: readonly {
  label: string;
  entries: readonly NavigationEntry[];
}[] = [
  {
    label: "Management",
    entries: [
      ["agents", "Agents", HeadCircuitIcon],
      ["sessions", "Sessions", ChatsIcon],
      ["schedules", "Schedules", ClockIcon],
      ["api-keys", "API keys", KeyIcon],
    ],
  },
  {
    label: "Capabilities",
    entries: [
      ["models", "Models", CubeIcon],
      ["skills", "Skills", PuzzlePieceIcon],
      ["memories", "Memories", BrainIcon],
      ["memory-spaces", "Memory Spaces", StackIcon],
      ["connections", "Connections", PlugIcon],
      ["credentials", "Credentials", KeyIcon],
      ["browsers", "Browsers", GlobeIcon],
      ["environments", "Environment templates", MonitorIcon],
      ["environments/instances", "Environment instances", CubeIcon],
      ["monitoring", "Metrics", PulseIcon],
    ],
  },
  {
    label: "Insights",
    entries: [
      ["usage", "Usage", ChartBarIcon],
      ["traces", "Traces", PulseIcon],
      ["findings", "Findings", LightbulbIcon],
    ],
  },
];

const managementPaths = managementNavigation
  .flatMap((group) => group.entries.map(([path]) => path))
  .sort((first, second) => second.length - first.length);

export function workspaceManagementPath(pathname: string): string | undefined {
  const found = /^\/workspace\/[^/]+\/(.+)$/.exec(pathname);
  if (!found) return;
  const path = found[1].replace(/\/$/, "");
  if (path.startsWith("apps/")) return path.split("/").slice(0, 3).join("/");
  if (path.startsWith("memory-organizations/")) return "memory-spaces";
  return managementPaths.find(
    (entry) => path === entry || path.startsWith(`${entry}/`),
  );
}

/**
 * Skeleton shape used while a route module loads. Only destinations whose
 * layout is predictable are listed; everything else falls back to a spinner.
 */
export function routeSkeleton(
  pathname: string,
): { variant: "page" | "detail"; columns: number } | undefined {
  const tail = pathname.replace(/^\/[^/]+\/[^/]+/, "");
  const lists: Record<string, number> = {
    "/api-keys": 4,
    "/agents": 4,
    "/assets": 4,
    "/sessions": 4,
    "/schedules": 4,
    "/models": 4,
    "/skills": 3,
    "/memories": 5,
    "/memory-spaces": 5,
    "/environments": 4,
    "/browsers": 4,
    "/connections": 3,
    "/credentials": 5,
    "/traces": 5,
    "/findings": 5,
  };
  if (tail in lists) return { variant: "page", columns: lists[tail] };
  if (
    /^\/(agents|schedules|traces|environments|memories|memory-spaces|findings|credentials)\/[^/]+$/.test(
      tail,
    )
  )
    return { variant: "detail", columns: 4 };
  return undefined;
}
