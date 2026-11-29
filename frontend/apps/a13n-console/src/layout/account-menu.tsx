import { useMutation } from "@tanstack/react-query";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { SignOutIcon, GearSixIcon, TranslateIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useAuth } from "../auth/context";
import { ErrorToast } from "../shared/feedback";
import portrait from "./portraits/account.svg";
import { UserAvatar } from "./avatar";
import { useAppearance } from "./appearance";
import { useAccess } from "./workspace";
import { workspacePath } from "../shared/paths";
import styles from "./layout.module.css";

export function AccountMenu({
  onNavigate,
  compact = false,
}: {
  onNavigate: () => void;
  compact?: boolean;
}) {
  const { t } = useTranslation(),
    auth = useAuth(),
    navigate = useNavigate();
  const { workspace } = useAccess();
  const { theme, setTheme } = useAppearance();
  const user = auth.data!.user.value;
  const logout = useMutation({
    mutationFn: auth.logout,
    onSuccess: () => navigate("/login", { replace: true }),
  });
  const open = (path: string) => {
    onNavigate();
    navigate(path);
  };
  return (
    <>
      <Menu.Root modal={false}>
        <Menu.Trigger
          className={compact ? styles.railButton : styles.accountTrigger}
        >
          <UserAvatar
            fallbackImage={portrait}
            name={user.name}
            url={user.image_url}
            className={compact ? "size-6" : "size-7"}
          />
          {compact ? (
            <span className="sr-only">{user.name}</span>
          ) : (
            <>
              <span className="min-w-0 flex-1 truncate text-left">
                {user.name}
              </span>
            </>
          )}
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            sideOffset={6}
            data-sidebar="menu-popup"
            align="start"
            side={compact ? "right" : "top"}
            className={styles.popup}
          >
            <div className={styles.account}>
              <UserAvatar
                fallbackImage={portrait}
                name={user.name}
                url={user.image_url}
              />
              <span className={styles.accountCopy}>
                <strong title={user.name}>{user.name}</strong>
                <small title={user.email ?? undefined}>{user.email}</small>
              </span>
            </div>
            <Menu.Separator />
            <Menu.Group>
              <Menu.Label>{t("Appearance")}</Menu.Label>
              <Menu.RadioGroup
                aria-label={t("Color theme")}
                className={styles.themeOptions}
                value={theme}
                onValueChange={(value) => {
                  if (
                    value === "light" ||
                    value === "dark" ||
                    value === "system"
                  )
                    setTheme(value);
                }}
              >
                {[
                  { value: "light", label: t("Light") },
                  { value: "dark", label: t("Dark") },
                  { value: "system", label: t("Follow system") },
                ].map(({ value, label }) => (
                  <Menu.RadioItem
                    key={value}
                    value={value}
                    onSelect={(event) => event.preventDefault()}
                    className={styles.themeOption}
                  >
                    {label}
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Group>
            <Menu.Separator />
            <Menu.Group>
              <Menu.Item
                onSelect={() =>
                  open(
                    workspace
                      ? `${workspacePath(workspace)}/settings`
                      : "/settings",
                  )
                }
              >
                <GearSixIcon aria-hidden="true" />
                {t("Settings")}
              </Menu.Item>
              <Menu.Item onSelect={() => open("/settings/language")}>
                <TranslateIcon aria-hidden="true" />
                {t("Language")}
              </Menu.Item>
              <Menu.Separator />
              <Menu.Item
                disabled={logout.isPending}
                onSelect={() => logout.mutate()}
              >
                <SignOutIcon aria-hidden="true" />
                {t("Sign out")}
              </Menu.Item>
            </Menu.Group>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      <ErrorToast error={logout.error} />
    </>
  );
}
