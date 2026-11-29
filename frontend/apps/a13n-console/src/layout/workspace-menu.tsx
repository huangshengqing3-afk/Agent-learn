import { useQueryClient } from "@tanstack/react-query";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { CaretUpDownIcon, CheckIcon, PlusIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import portrait from "./portraits/workspace.svg";
import { UserAvatar } from "./avatar";
import { workspacePath } from "../shared/paths";
import { useWorkspace } from "./workspace";
import styles from "./layout.module.css";

export function WorkspaceMenu({
  onNavigate,
  compact = false,
}: {
  onNavigate: () => void;
  compact?: boolean;
}) {
  const { t } = useTranslation(),
    context = useWorkspace(),
    navigate = useNavigate(),
    cache = useQueryClient();
  const open = (path: string) => {
    onNavigate();
    navigate(path);
  };
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        aria-label={t("Workspace menu")}
        className={compact ? styles.railButton : styles.spaceTrigger}
      >
        <UserAvatar
          fallbackImage={portrait}
          id={context.workspace.id}
          name={context.workspace.name}
          url={context.workspace.image_url}
          className="size-6 rounded-md"
        />
        {compact ? (
          <span className="sr-only">{context.workspace.name}</span>
        ) : (
          <>
            <span className="min-w-0 flex-1 truncate text-left">
              {context.workspace.name === "Default workspace"
                ? t("Personal space")
                : context.workspace.name}
            </span>
            <CaretUpDownIcon aria-hidden="true" />
          </>
        )}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          sideOffset={6}
          data-sidebar="menu-popup"
          align="start"
          side={compact ? "right" : "bottom"}
          className={styles.popup}
        >
          <Menu.Group>
            <Menu.Label>{context.organization.name}</Menu.Label>
            {context.workspaces.map((item) => {
              const current = item.id === context.workspace.id;
              return (
                <Menu.Item
                  key={item.id}
                  aria-current={current ? "true" : undefined}
                  onSelect={() => {
                    if (!current) {
                      void cache.cancelQueries();
                      cache.removeQueries({
                        predicate: (query) =>
                          query.queryKey.includes(context.workspace.id),
                      });
                      navigate(workspacePath(item));
                    }
                    onNavigate();
                  }}
                >
                  <span aria-hidden="true">
                    <UserAvatar
                      fallbackImage={portrait}
                      id={item.id}
                      name={item.name}
                      url={item.image_url}
                      className="size-6 rounded-md"
                    />
                  </span>
                  <span className={styles.menuName}>{item.name}</span>
                  {current && <CheckIcon aria-hidden="true" />}
                </Menu.Item>
              );
            })}
          </Menu.Group>
          {context.organizationCan("admin") && (
            <>
              <Menu.Separator />
              <Menu.Group>
                <Menu.Item
                  onSelect={() => open("/organization/settings/workspaces")}
                >
                  <PlusIcon aria-hidden="true" />
                  {t("Create workspace")}
                </Menu.Item>
              </Menu.Group>
            </>
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
