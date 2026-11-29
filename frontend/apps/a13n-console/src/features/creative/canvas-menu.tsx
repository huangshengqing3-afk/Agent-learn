import { useTranslation } from "react-i18next";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { createPortal } from "react-dom";
import { CaretRightIcon } from "@phosphor-icons/react";
import type { CardAction } from "./canvas-card-actions";
import styles from "./canvas.module.css";
import {
  ChatCircleIcon,
  UploadSimpleIcon,
  PlusIcon,
  ArrowArcLeftIcon,
  ArrowArcRightIcon,
  ClipboardTextIcon,
  TextTIcon,
  ImageIcon,
  VideoCameraIcon,
  WaveformIcon,
} from "@phosphor-icons/react";

export const nodeChoices = [
  { id: "text", label: "Text", Icon: TextTIcon, key: "T" },
  { id: "image", label: "Image", Icon: ImageIcon, key: "I" },
  { id: "video", label: "Video", Icon: VideoCameraIcon, key: "V" },
  { id: "audio", label: "Audio", Icon: WaveformIcon, key: "" },
] as const;
export type NodeChoice = (typeof nodeChoices)[number]["id"];
export type CanvasCommand =
  NodeChoice | "comment" | "upload" | "undo" | "redo" | "paste";
export type MenuLocation = {
  cardId?: string;
  photoId?: string;
  x: number;
  y: number;
  addOnly: boolean;
  fromToolbar?: boolean;
  wire?: {
    source: string;
    handle: string | null;
    point: { x: number; y: number };
  };
};
export function CanvasMenu({
  at,
  close,
  run,
  cardActions,
  canUndo,
  canRedo,
}: {
  at: MenuLocation;
  close: () => void;
  run: (command: CanvasCommand) => void;
  cardActions?: {
    run: (action: CardAction) => void;
    openConversation?: () => void;
    canSave: boolean;
    canEdit: boolean;
    canShare: boolean;
  };
  canUndo: boolean;
  canRedo: boolean;
}) {
  const { t } = useTranslation();
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const menuLabel = t(
    cardActions ? "Card actions" : at.addOnly ? "Add node" : "Canvas actions",
  );
  function item(
    id: CanvasCommand,
    label: string,
    Icon: typeof TextTIcon,
    key?: string,
    disabled = false,
  ) {
    return (
      <Menu.Item
        key={id}
        className={styles.menuItem}
        disabled={disabled}
        onSelect={() => run(id)}
      >
        <Icon size={16} />
        <span>
          {t(label)}
          {id === "image" && <small>{t("Posters and covers")}</small>}
        </span>
        {key && <kbd>{key}</kbd>}
      </Menu.Item>
    );
  }
  const options = nodeChoices.map(({ id, label, Icon, key }) =>
    item(id, label, Icon, key),
  );
  const addChoices = (
    <>
      <Menu.Label className={styles.menuLabel}>{t("Add")}</Menu.Label>
      {options}
    </>
  );
  return (
    <Menu.Root
      open
      modal={false}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      {createPortal(
        <Menu.Trigger
          aria-label={menuLabel}
          tabIndex={-1}
          style={{
            position: "fixed",
            left: at.x,
            top: at.y,
            width: 1,
            height: 1,
            padding: 0,
            opacity: 0,
            pointerEvents: "none",
          }}
        />,
        document.body,
      )}
      <Menu.Portal>
        <Menu.Content
          className={styles.canvasMenu}
          aria-label={menuLabel}
          align="start"
          sideOffset={2}
          collisionPadding={8}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          {cardActions ? (
            <>
              {cardActions.openConversation && (
                <Menu.Item
                  className={styles.menuItem}
                  onSelect={cardActions.openConversation}
                >
                  {t("Card conversation")}
                </Menu.Item>
              )}
              {(
                [
                  ["comment", "Comment", "C"],
                  [
                    "save-card",
                    "Save to media library",
                    "",
                    !cardActions.canSave,
                  ],
                  ["edit-card", "Edit", "", !cardActions.canEdit],
                  ["share-card", "Share…", "", !cardActions.canShare],
                  ["copy-card", "Copy", mod + "C"],
                  ["paste", "Paste", mod + "V"],
                  ["duplicate-card", "Duplicate card", ""],
                  ["delete-card", "Delete", "⌫"],
                  ["report-card", "Report a problem", ""],
                ] as const
              ).map(([id, label, shortcut, disabled]) => (
                <div key={id}>
                  {[
                    "save-card",
                    "edit-card",
                    "share-card",
                    "copy-card",
                    "delete-card",
                    "report-card",
                  ].includes(id) && (
                    <Menu.Separator className={styles.menuRule} />
                  )}
                  <Menu.Item
                    className={styles.menuItem}
                    disabled={!!disabled}
                    onSelect={() => cardActions.run(id)}
                  >
                    {t(label)}
                    {shortcut && <kbd>{shortcut}</kbd>}
                  </Menu.Item>
                </div>
              ))}
            </>
          ) : at.addOnly ? (
            addChoices
          ) : (
            <>
              {item("comment", "Comment", ChatCircleIcon, "C")}
              <Menu.Separator className={styles.menuRule} />
              {item("upload", "Upload", UploadSimpleIcon, "U")}
              <Menu.Sub>
                <Menu.SubTrigger className={styles.menuItem}>
                  <PlusIcon size={16} />
                  {t("Add node")}
                  <CaretRightIcon size={12} className={styles.menuArrow} />
                </Menu.SubTrigger>
                <Menu.Portal>
                  <Menu.SubContent
                    className={styles.canvasMenu}
                    aria-label={t("Add node")}
                    sideOffset={3}
                    collisionPadding={8}
                  >
                    {addChoices}
                  </Menu.SubContent>
                </Menu.Portal>
              </Menu.Sub>
              <Menu.Separator className={styles.menuRule} />
              {item("undo", "Undo", ArrowArcLeftIcon, mod + "Z", !canUndo)}
              {item(
                "redo",
                "Redo",
                ArrowArcRightIcon,
                mod === "⌘" ? "⇧⌘Z" : "Ctrl+Shift+Z",
                !canRedo,
              )}
              <Menu.Separator className={styles.menuRule} />
              {item("paste", "Paste", ClipboardTextIcon, mod + "V")}
            </>
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
