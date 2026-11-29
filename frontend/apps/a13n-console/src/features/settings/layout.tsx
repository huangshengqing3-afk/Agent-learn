import { Button, FormField, Input } from "a13n-ui";

import {
  ArrowLeftIcon,
  CaretDownIcon,
  PuzzlePieceIcon,
  type Icon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { PageActionsTarget, PageEmptyAction } from "../../shared/page";
import { useAppPlugins } from "../../app-plugins/registry";
import { appText } from "../../app-plugins/types";
import { managementNavigation } from "../../layout/navigation";
import { useAccess } from "../../layout/workspace";
import { workspacePath } from "../../shared/paths";
import { Loading, ErrorPage, NotFoundPage } from "../../shared/feedback";

import { useTranslation } from "react-i18next";
import { useSettingsNavigation, type SettingsScope } from "./navigation";
import { providerCategory } from "../providers/categories";
import styles from "./settings.module.css";

/**
 * The contextual settings shell. Sections are addressable pages under the
 * scope's settings path; the navigation lists every scope the reader can
 * reach in a fixed order, so switching scopes never moves navigation targets.
 */
export function SettingsLayout({
  scope,
  section,
  heading = true,
  content,
}: {
  scope: SettingsScope;
  /** Overrides the URL segment for routes that nest below a section. */
  section?: string;
  /** Hidden when the content owns its own header, such as a detail pane. */
  heading?: boolean;
  content: Record<string, ReactNode>;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const params = useParams();
  const [actionsTarget, setActionsTarget] = useState<HTMLDivElement | null>(
    null,
  );
  // One offer of the primary action: an empty state that carries it quiets
  // the heading, the same way a list page does.
  const [offeredBelow, setOfferedBelow] = useState(false);
  const groups = useSettingsNavigation();
  const registry = useAppPlugins();
  const current = groups.find((group) => group.scope === scope)!;
  const search = new URLSearchParams(location.search);
  const requested = section ?? params.section;
  const selected =
    current.sections.find(
      (item) => item.value === requested && item.value in content,
    ) ??
    current.sections.find(
      (item) => item.value === "general" && item.value in content,
    ) ??
    current.sections.find((item) => item.value in content) ??
    current.sections[0];
  if (
    requested?.startsWith("app.") &&
    !current.sections.some((item) => item.value === requested)
  ) {
    if (registry.pending) return <Loading page />;
    const actions = (
      <Button render={<Link to="/" />}>{t("Back to workspace")}</Button>
    );
    return registry.error ? (
      <ErrorPage error={registry.error} actions={actions} />
    ) : (
      <NotFoundPage
        title={t("App settings not found")}
        description={t(
          "Enable the App in organization settings, or choose another page.",
        )}
        actions={actions}
      />
    );
  }
  return (
    <PageEmptyAction value={setOfferedBelow}>
      <PageActionsTarget value={actionsTarget}>
        <SettingsFrame
          activePath={`${current.path}/${selected.value}`}
          groups={groups}
        >
          <div className={styles.surface} data-settings-part="surface">
            <div
              className={styles.content}
              data-settings-part="content"
              key={`${scope}:${selected.value}`}
            >
              {heading && (
                <header className={styles.heading} data-settings-part="heading">
                  <div className="min-w-0">
                    <h1>{t(selected.title ?? selected.label)}</h1>
                    {(selected.value === "providers" ||
                      selected.description) && (
                      <p>
                        {t(
                          selected.value === "providers"
                            ? providerCategory(search.get("category"))
                                .description
                            : selected.description!,
                        )}
                      </p>
                    )}
                  </div>
                  <div
                    className={styles.headingActions}
                    ref={setActionsTarget}
                    data-quiet={offeredBelow || undefined}
                  />
                </header>
              )}
              {content[selected.value] ?? null}
            </div>
          </div>
        </SettingsFrame>
      </PageActionsTarget>
    </PageEmptyAction>
  );
}

type NavigationGroup = {
  id: string;
  scope?: SettingsScope;
  label: string;
  links: { href: string; label: string; icon: Icon }[];
};

export function WorkspaceManagementLayout({
  path,
  children,
}: {
  path: string;
  children: ReactNode;
}) {
  const groups = useSettingsNavigation();
  const { workspace } = useAccess();
  return (
    <SettingsFrame
      activePath={workspace ? `${workspacePath(workspace)}/${path}` : undefined}
      groups={groups}
      resource
    >
      <div className={`${styles.surface} ${styles.resourceSurface}`}>
        {children}
      </div>
    </SettingsFrame>
  );
}

function SettingsFrame({
  activePath,
  groups,
  resource,
  children,
}: {
  activePath?: string;
  groups: ReturnType<typeof useSettingsNavigation>;
  resource?: boolean;
  children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const { workspace, can } = useAccess();
  const { apps } = useAppPlugins();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const root = workspace ? workspacePath(workspace) : undefined;
  const navigation: NavigationGroup[] = groups.map((group) => ({
    id: group.scope,
    scope: group.scope,
    label: t(group.label),
    links: group.sections.map((item) => ({
      href: `${group.path}/${item.value}`,
      label: t(item.label),
      icon: item.icon,
    })),
  }));
  if (root) {
    const appLinks = apps.flatMap(({ app, contribution }) =>
      (contribution?.pages ?? [])
        .filter((page) => !page.permission || can(page.permission))
        .map((page) => ({
          href: `${root}/apps/${app.app_id}/${page.id}`,
          label: appText(page.label, i18n?.resolvedLanguage ?? "en"),
          icon: PuzzlePieceIcon,
        })),
    );
    navigation.unshift(
      ...managementNavigation.map((group) => ({
        id: group.label,
        label: t(group.label),
        links: group.entries.map(([path, label, icon]) => ({
          href: `${root}/${path}`,
          label: t(label),
          icon,
        })),
      })),
      ...(appLinks.length
        ? [{ id: "apps", label: t("Apps"), links: appLinks }]
        : []),
    );
  }
  const selected = navigation
    .flatMap((group) => group.links)
    .find((item) => item.href === activePath);
  const term = filter.trim().toLocaleLowerCase();
  const visible = navigation
    .map((group) => ({
      ...group,
      links: group.links.filter((item) =>
        `${group.label} ${item.label}`.toLocaleLowerCase().includes(term),
      ),
    }))
    .filter((group) => group.links.length);
  return (
    <div
      className={
        resource ? `${styles.layout} ${styles.resourceLayout}` : styles.layout
      }
    >
      <div className={styles.mobileNavigation}>
        <Button
          variant="ghost"
          aria-expanded={navigationOpen}
          aria-controls="settings-outline"
          onClick={() => setNavigationOpen(!navigationOpen)}
          type="button"
        >
          {t("Settings")}
          <CaretDownIcon size={14} />
        </Button>
        {selected && <span>{selected.label}</span>}
      </div>
      <aside
        id="settings-outline"
        className={`${styles.outline} a13n-scrollbar`}
        data-open={navigationOpen}
      >
        <Link className={styles.back} to={root ? `${root}/home` : "/"}>
          <ArrowLeftIcon size={14} />
          {t("Back to workspace")}
        </Link>
        <FormField
          className={`min-w-0 w-full ${styles.search}`}
          label={t("Search settings")}
          hideLabel
        >
          <Input
            placeholder={t("Search settings…")}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            type="search"
          />
        </FormField>
        <nav aria-label={t("Settings navigation")}>
          {visible.map((group) => (
            <section
              className={styles.scope}
              key={group.id}
              data-scope={group.scope}
            >
              <h2 className={styles.scopeLabel}>{group.label}</h2>
              {group.links.map((item) => (
                <Link
                  key={item.href}
                  onClick={() => setNavigationOpen(false)}
                  to={item.href}
                  aria-current={item.href === activePath ? "page" : undefined}
                >
                  <item.icon size={14} aria-hidden="true" />
                  {item.label}
                </Link>
              ))}
            </section>
          ))}
          {!visible.length && (
            <p className={styles.noResults}>{t("No matching settings")}</p>
          )}
        </nav>
      </aside>
      {children}
    </div>
  );
}
