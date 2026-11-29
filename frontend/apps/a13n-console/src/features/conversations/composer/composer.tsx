import { Button, Textarea } from "a13n-ui";
import { useMutation } from "@tanstack/react-query";
import {
  ArrowRightIcon,
  ArrowUpIcon,
  SquareIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useClient } from "../../../auth/context";
import { useWorkspace } from "../../../layout/workspace";
import { uploadAsset, type Schema } from "../../../shared/api";
import { ErrorNotice } from "../../../shared/feedback";
import { AttachmentChip } from "../transcript/attachment";
import { AttachDialog } from "./attach-dialog";
import styles from "./composer.module.css";

/** What the composer attaches beside the text, and how its chip names it. */
interface Attachment {
  part: Schema["AssetPart"] | Schema["UrlPart"];
  label: string;
}

/**
 * The composer floats over the end of the transcript: a borderless text area,
 * the attachment and option affordances at the left, and one round send button
 * whose label always names the action it performs.
 */
export function Composer({
  initial,
  initialAttachmentNames,
  draftText,
  hasDraftAttachments = false,
  presentation = "conversation",
  submit,
  label,
  placeholder,
  disabled = false,
  submitDisabled = false,
  agentName,
  options,
  stop,
  stopping = false,
}: {
  /** A message to start from, such as one being submitted again. */
  initial?: Schema["MessagePayload"];
  initialAttachmentNames?: Readonly<Record<string, string>>;
  draftText?: { value: string; onChange: (value: string) => void };
  /** The draft caller adds its own selected files before forwarding the payload. */
  hasDraftAttachments?: boolean;
  presentation?: "conversation" | "draft";
  submit: (payload: Schema["MessagePayload"], key: string) => Promise<unknown>;
  /** Names the action: Send, Add guidance, Send message. */
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  /** Block sending while keeping configuration controls available for correction. */
  submitDisabled?: boolean;
  agentName?: string;
  /** Option chips shown beside the attachment control. */
  options?: ReactNode;
  /** Interrupts the active run; the empty-draft send button becomes Stop. */
  stop?: () => void;
  stopping?: boolean;
}) {
  const { t } = useTranslation(),
    client = useClient(),
    { workspace } = useWorkspace();
  const [localText, setLocalText] = useState(
    initial?.content
      .flatMap((part) => (part.type === "text" ? [part.text] : []))
      .join("\n\n") ?? "",
  );
  const text = draftText?.value ?? localText;
  const setText = draftText?.onChange ?? setLocalText;
  const isDraft = presentation === "draft";
  const messageInput = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    const input = messageInput.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 240)}px`;
    // A message that still fits has nothing to scroll, whatever the rounding.
    input.style.overflowY = input.scrollHeight > 240 ? "auto" : "hidden";
  }, [text]);
  const [attachments, setAttachments] = useState<Attachment[]>(
    initial?.content.flatMap((part): Attachment[] =>
      part.type === "asset"
        ? [
            {
              part,
              label: initialAttachmentNames?.[part.asset_id] ?? part.asset_id,
            },
          ]
        : part.type === "url"
          ? [{ part, label: part.url }]
          : [],
    ) ?? [],
  );
  const [structured, setStructured] = useState(() => {
    const json = initial?.content.find(
      (part): part is Schema["JsonPart"] => part.type === "json",
    );
    return json ? JSON.stringify(json.value, null, 2) : "";
  });
  const [key, setKey] = useState(crypto.randomUUID()),
    [uploadFile, setUploadFile] = useState<{ file: File; key: string }>();
  const changed = () => setKey(crypto.randomUUID());
  const upload = useMutation({
    mutationFn: ({ file, key }: { file: File; key: string }) =>
      uploadAsset(client, workspace.id, file, key),
    onSuccess: (asset) => {
      attach({
        part: { type: "asset", asset_id: asset.id },
        label: asset.name,
      });
      setUploadFile(undefined);
    },
  });
  const mutation = useMutation({
    mutationFn: async () => {
      let structuredContent: Schema["JsonValue"] | undefined;
      if (structured.trim()) {
        try {
          structuredContent = JSON.parse(structured);
        } catch {
          throw new Error(t("Structured input must be valid JSON."));
        }
      }
      if (
        !text.trim() &&
        !attachments.length &&
        !hasDraftAttachments &&
        structuredContent === undefined
      )
        throw new Error(t("Write a message or attach content first."));
      await submit(
        {
          content: [
            ...(text.trim() ? [{ type: "text" as const, text }] : []),
            ...attachments.map((attachment) => attachment.part),
            ...(structuredContent === undefined
              ? []
              : [{ type: "json" as const, value: structuredContent }]),
          ],
        },
        key,
      );
    },
    onSuccess: () => {
      setText("");
      setAttachments([]);
      setStructured("");
      changed();
    },
  });
  function attach(attachment: Attachment) {
    setAttachments((previous) => [...previous, attachment]);
    changed();
  }
  const busy = mutation.isPending || upload.isPending;
  const action = label ?? t("Send");
  const empty =
    !text.trim() &&
    !attachments.length &&
    !hasDraftAttachments &&
    !structured.trim();
  // A run in flight and nothing to say: the one round button stops it instead.
  const stopMode = !!stop && empty;
  return (
    <form
      ref={form}
      className={styles.composer}
      data-presentation={presentation}
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled && !submitDisabled && !busy) mutation.mutate();
      }}
    >
      <fieldset disabled={disabled || busy} className={styles.fields}>
        <Textarea
          ref={messageInput}
          rows={1}
          unstyled
          className={styles.messageInput}
          aria-label={t("Message")}
          aria-keyshortcuts="Meta+Enter Control+Enter"
          placeholder={
            placeholder ??
            (agentName
              ? t("Message {{agent}}…", { agent: agentName })
              : t("Message your agent…"))
          }
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            changed();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && stopMode) {
              event.preventDefault();
              stop?.();
              return;
            }
            if (
              event.key !== "Enter" ||
              !(event.metaKey || event.ctrlKey) ||
              event.shiftKey ||
              event.altKey ||
              event.nativeEvent.isComposing
            )
              return;
            event.preventDefault();
            if (!busy && !disabled) event.currentTarget.form?.requestSubmit();
          }}
        />
        {!!attachments.length && (
          <div className={styles.attachments}>
            {attachments.map((attachment, index) => (
              <AttachmentChip
                key={index}
                label={attachment.label}
                actions={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t("Remove attachment")}
                    title={t("Remove attachment")}
                    onClick={() => {
                      setAttachments((previous) =>
                        previous.filter((_, position) => position !== index),
                      );
                      changed();
                    }}
                  >
                    <XIcon size={12} />
                  </Button>
                }
              />
            ))}
          </div>
        )}
        <div className={styles.tools}>
          <AttachDialog
            disabled={disabled || busy}
            structured={structured}
            onStructuredChange={(value) => {
              setStructured(value);
              changed();
            }}
            onAttach={attach}
            onUpload={(file) => {
              if (!file) {
                setUploadFile(undefined);
                return;
              }
              const selection = { file, key: crypto.randomUUID() };
              setUploadFile(selection);
              upload.mutate(selection);
            }}
            uploading={upload.isPending}
            uploadedFile={uploadFile?.file}
          />
          {options}
        </div>
      </fieldset>
      <div className={styles.send}>
        <span className={styles.hint}>
          {stopMode
            ? t("Esc stops")
            : isDraft
              ? t("⌘ / Ctrl + Enter to continue")
              : t("⌘ / Ctrl + Enter to send")}
        </span>
        {stopMode ? (
          <Button
            type="button"
            size="icon-sm"
            variant="default"
            className={styles.sendButton}
            aria-label={t("Stop")}
            title={t("Stop")}
            loading={stopping}
            onClick={stop}
          >
            <SquareIcon size={12} weight="fill" />
          </Button>
        ) : (
          <Button
            type="submit"
            size={isDraft ? "sm" : "icon-sm"}
            variant="default"
            className={isDraft ? styles.continueButton : styles.sendButton}
            aria-label={action}
            title={action}
            disabled={empty || disabled || submitDisabled || busy}
            loading={mutation.isPending}
          >
            {isDraft ? (
              <>
                {action} <ArrowRightIcon size={15} aria-hidden="true" />
              </>
            ) : (
              <ArrowUpIcon size={15} />
            )}
          </Button>
        )}
      </div>
      <ErrorNotice error={mutation.error} />
      <ErrorNotice
        error={upload.error}
        retry={uploadFile ? () => upload.mutate(uploadFile) : undefined}
      />
    </form>
  );
}
