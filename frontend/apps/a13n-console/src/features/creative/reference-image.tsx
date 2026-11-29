import {
  PackageIcon,
  PlusIcon,
  UserFocusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { validateImageFile } from "../../shared/forms/image";
import styles from "./home.module.css";

export type ReferenceImageKind = "product" | "model";

export type ReferenceImageSelection = {
  file: File;
  key: string;
};

export function ReferenceImage({
  kind,
  selection,
  onSelect,
  disabled,
}: {
  kind: ReferenceImageKind;
  selection?: ReferenceImageSelection;
  onSelect: (selection: ReferenceImageSelection | undefined) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<string>();
  const [preview, setPreview] = useState<string>();
  const file = selection?.file;
  const product = kind === "product";
  const Icon = product ? PackageIcon : UserFocusIcon;
  const role = product ? t("Product reference") : t("Model reference");
  const add = product ? t("Add product image") : t("Add model image");
  const replace = product
    ? t("Replace product image")
    : t("Replace model image");
  const remove = product ? t("Remove product image") : t("Remove model image");

  useEffect(() => {
    if (!file) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className={styles.referenceSlot}>
      <div className={styles.referenceFrame} data-filled={!!file}>
        <button
          ref={trigger}
          type="button"
          className={styles.referenceButton}
          aria-label={file ? replace : add}
          disabled={disabled}
          onClick={() => input.current?.click()}
        >
          <span className={styles.referenceImage}>
            {file && preview ? (
              <img src={preview} alt="" />
            ) : (
              <Icon size={26} weight="light" aria-hidden="true" />
            )}
            {!file && (
              <PlusIcon
                className={styles.referencePlus}
                size={14}
                aria-hidden="true"
              />
            )}
          </span>
          <span className={styles.referenceCaption}>
            <span>{role}</span>
            <span className={styles.referenceHint} title={file?.name}>
              {file?.name ?? t("Upload image")}
            </span>
          </span>
        </button>
        {file && (
          <button
            type="button"
            className={styles.referenceRemove}
            aria-label={remove}
            title={remove}
            disabled={disabled}
            onClick={() => {
              setError(undefined);
              onSelect(undefined);
              trigger.current?.focus();
            }}
          >
            <XIcon size={13} aria-hidden="true" />
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        disabled={disabled}
        aria-label={add}
        onChange={(event) => {
          const next = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!next) return;
          try {
            validateImageFile(next);
            setError(undefined);
            onSelect({ file: next, key: crypto.randomUUID() });
          } catch (failure) {
            setError(t((failure as Error).message));
          }
        }}
      />
      {error && (
        <p className={styles.referenceError} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
