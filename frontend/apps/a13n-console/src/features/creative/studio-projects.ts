import { mediaKind } from "./asset-media";
import afterRain from "./project-posters/after-rain.webp";
import blueHour from "./project-posters/blue-hour.webp";
import nightFerry from "./project-posters/night-ferry.webp";
import roomTone from "./project-posters/room-tone.webp";
import saltLine from "./project-posters/salt-line.webp";
import solstice from "./project-posters/solstice.webp";

import type { CanvasDocument } from "./canvas-model";
import type { Asset } from "./asset-media";

export type StudioProject = {
  title: string;
  displayName?: string;
  signalColor: string;
  prompt: string;
  cover: string;
  brief: string;
  summary?: string;
  canvasId?: string;
  media?: Asset[];
};

export const projects: StudioProject[] = [
  {
    title: "Salt Line",
    signalColor: "#ef542e",
    prompt:
      "Track slowly across the salt flat and make the traveller smaller on the horizon…",
    cover: saltLine,
    brief:
      "A traveller crosses an empty salt flat. Frame the landscape in burnt orange and charcoal.",
  },
  {
    title: "Night Ferry",
    signalColor: "#efa446",
    prompt:
      "Follow the last ferry out of the harbour and hold on the warm cabin lights…",
    cover: nightFerry,
    brief:
      "Follow the last boat through the harbour, with warm cabin lights cutting across midnight blue.",
  },
  {
    title: "Room Tone",
    signalColor: "#369eb3",
    prompt:
      "Move closer to the headphones and let the room slowly fall silent…",
    cover: roomTone,
    brief:
      "A sound recordist listens off camera. Build a portrait from cyan shadows and silver grain.",
  },
  {
    title: "After Rain",
    signalColor: "#41b978",
    prompt:
      "Let the two strangers pass each other in the green reflections after the rain…",
    cover: afterRain,
    brief:
      "Two strangers miss each other on a rain-soaked street. Trace their paths through emerald light.",
  },
  {
    title: "Solstice",
    signalColor: "#e2ab12",
    prompt:
      "Let the afternoon sun drift across the face and linger on the last patch of light…",
    cover: solstice,
    brief:
      "Catch the longest day in a single close-up, with ochre sunlight and deep shadow.",
  },
  {
    title: "Blue Hour",
    signalColor: "#486fdf",
    prompt: "Hold the figure beneath the ridge as the last blue light fades…",
    cover: blueHour,
    brief:
      "Hold on a figure beneath a mountain ridge as the last daylight turns cobalt.",
  },
];

export function galleryProjects(
  boards: CanvasDocument[],
  requested?: string | null,
  includeAllPresets = false,
) {
  const groups = new Map<string, CanvasDocument[]>();
  for (const board of boards) {
    const key = board.project
      ? "project:" + board.project
      : "canvas:" + board.id;
    const group = groups.get(key) ?? [];
    group.push(board);
    groups.set(key, group);
  }
  const list: StudioProject[] = projects
    .filter(
      (p, i) =>
        includeAllPresets ||
        i < projects.length - 1 ||
        p.title === requested ||
        groups.has("project:" + p.title),
    )
    .map((p) => ({ ...p }));
  for (const docs of groups.values()) {
    const first = docs[0];
    const entries = docs.flatMap((board) =>
      board.nodes
        .filter(
          (n) =>
            n.data.kind === "media" &&
            n.data.asset &&
            mediaKind(n.data.asset) !== "audio",
        )
        .map((n) => ({ board, n })),
    );
    entries.sort(
      (a, b) =>
        (b.n.data.addedAt ?? 0) - (a.n.data.addedAt ?? 0) ||
        (a.n.data.batchIndex ?? 0) - (b.n.data.batchIndex ?? 0) ||
        a.n.id.localeCompare(b.n.id),
    );
    const owner = entries[0]?.board ?? first;
    let item = list.find((p) => p.title === first.project && !p.canvasId);
    if (!item) {
      item = {
        title: first.project || "Untitled canvas",
        signalColor: "#8098ad",
        cover: "",
        brief: "",
        prompt: "What would you like to create?",
      };
      list.push(item);
    }
    item.canvasId = owner.id;
    const brief = owner.nodes
      .find((node) => node.data.kind === "brief")
      ?.data.text.trim();
    if (brief && brief !== item.title) item.summary = brief;
    item.media = [
      ...new Map(
        entries.map(({ n }) => [n.data.asset!.id, n.data.asset!]),
      ).values(),
    ];
    if (!owner.nodes.some((n) => n.data.kind === "project")) item.cover = "";
  }
  return list;
}

export const createFolderSlot: StudioProject = {
  title: "Create project",
  signalColor: "#8098ad",
  cover: "",
  brief: "",
  prompt: "",
};
