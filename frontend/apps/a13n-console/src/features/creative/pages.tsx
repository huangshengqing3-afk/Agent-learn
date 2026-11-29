import { useState } from "react";
import {
  CodeIcon,
  CubeIcon,
  LayoutIcon,
  MagnifyingGlassIcon,
  PaintBrushIcon,
  PlayIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { useWorkspace } from "../../layout/workspace";
import { templateCatalog } from "./template-catalog";
import { useAuth } from "../../auth/context";
import { useCreateProject } from "../../layout/use-create-project";
import { readRecipes, recipeKey, workflowModes } from "./workflow-model";
import { Button } from "a13n-ui";
import styles from "./template-catalog.module.css";

const categories = [
  { id: "product", label: "Product analysis", Icon: CubeIcon },
  { id: "interaction", label: "Interaction design", Icon: LayoutIcon },
  { id: "visual", label: "Visual design", Icon: PaintBrushIcon },
  { id: "motion", label: "Motion design", Icon: PlayIcon },
  { id: "development", label: "Development", Icon: CodeIcon },
];

export function TemplatesPage() {
  const { t } = useTranslation();
  const { basePath, workspace, can } = useWorkspace();
  const user = useAuth().data?.user.value.id;
  const navigate = useNavigate();
  const { saveProject, createError } = useCreateProject();
  const [category, setCategory] = useState("product");
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase();
  const items = templateCatalog(t).filter((item) =>
    query
      ? [
          item.title,
          item.description,
          t(categories.find((c) => c.id === item.category)!.label),
        ]
          .join(" ")
          .toLocaleLowerCase()
          .includes(query)
      : item.category === category,
  );
  const recipes = user
    ? readRecipes(recipeKey(workspace.id, user)).filter((r) =>
        query
          ? [r.name, r.prompt, r.model]
              .join(" ")
              .toLocaleLowerCase()
              .includes(query)
          : category === "mine",
      )
    : [];
  const canUse = can("run");

  return (
    <section className={styles.catalog} aria-label={t("Apps and templates")}>
      <h1 className="sr-only">{t("Apps and templates")}</h1>
      <div className={styles.toolbar}>
        <div className={styles.filters} role="group" aria-label={t("Category")}>
          <button
            type="button"
            aria-pressed={!query && category === "mine"}
            onClick={() => {
              setCategory("mine");
              setSearch("");
            }}
          >
            {t("My templates")}
          </button>
          {categories.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={!query && id === category}
              onClick={() => {
                setCategory(id);
                setSearch("");
              }}
            >
              <Icon size={15} aria-hidden="true" />
              {t(label)}
            </button>
          ))}
        </div>
        <label className={styles.search}>
          <MagnifyingGlassIcon size={16} aria-hidden="true" />
          <input
            type="search"
            value={search}
            placeholder={t("Search apps and templates")}
            aria-label={t("Search apps and templates")}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {createError && <p role="alert">{createError}</p>}
      {items.length || recipes.length ? (
        <ul className={styles.grid}>
          {recipes.map((recipe) => (
            <li key={recipe.id} className={styles.card}>
              <div className={styles.details}>
                <h2>{recipe.name}</h2>
                <p>{recipe.prompt}</p>
                <small>
                  {t(workflowModes[recipe.mode])} ·{" "}
                  {recipe.ratio === "original"
                    ? t("Use source ratio")
                    : recipe.ratio}
                </small>
              </div>
              {canUse && (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    const board = saveProject(recipe);
                    if (board)
                      void navigate(
                        basePath + "/home?canvas=" + board.id + "&workflow=1",
                      );
                  }}
                >
                  {t("Use template")}
                </Button>
              )}
            </li>
          ))}
          {items.map(({ title, image, description, message }) => (
            <li key={title} className={styles.card}>
              <img
                className={styles.cover}
                src={image}
                alt=""
                width={96}
                height={96}
              />
              <div className={styles.details}>
                <h2>{title}</h2>
                <p title={description}>{description}</p>
                <small>{t("Built-in template")}</small>
              </div>
              {canUse && (
                <Link
                  className={styles.use}
                  aria-label={t("Use template") + " · " + title}
                  to={{
                    pathname: basePath + "/sessions/new",
                    search: new URLSearchParams({ message }).toString(),
                  }}
                >
                  <span>
                    <PlusIcon size={16} weight="bold" aria-hidden="true" />
                  </span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <p role="status">
            {t(
              category === "mine" && !query
                ? "Save a workflow from the canvas to see it here"
                : "No matching templates",
            )}
          </p>
          {query && (
            <button type="button" onClick={() => setSearch("")}>
              {t("Clear search")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
