import {
  DownloadSimpleIcon,
  FileIcon,
  FolderSimpleIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "a13n-ui";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { useClient } from "../../auth/context";
import { useWorkspace } from "../../layout/workspace";
import { data, uploadFile, type Schema } from "../../shared/api";
import {
  Empty,
  Pagination,
  ResourceIdentity,
  ResourceTable,
  useCursor,
} from "../../shared/collection";
import { downloadBlob } from "../../shared/download";
import { ErrorNotice, Loading, Timestamp } from "../../shared/feedback";
import { Page } from "../../shared/page";

export function AssetsPage() {
  const { t, i18n } = useTranslation();
  const client = useClient();
  const { workspace, can } = useWorkspace();
  const cache = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const page = useCursor(workspace.id);
  const queryKey = ["workspace-assets", workspace.id];
  const assets = useQuery({
    queryKey: [...queryKey, page.cursor],
    queryFn: ({ signal }) =>
      client
        .workspace(workspace.id)
        .GET("/api/v1/assets", {
          params: { query: { cursor: page.cursor } },
          signal,
        })
        .then(data),
  });
  const upload = useMutation({
    mutationFn: async ({ file, key }: { file: File; key: string }) => {
      const uploaded = await uploadFile(client, workspace.id, file, key);
      return data(
        await client.workspace(workspace.id).POST("/api/v1/assets", {
          body: { upload_id: uploaded.upload_id, name: uploaded.filename },
        }),
      );
    },
    onSuccess: () => cache.invalidateQueries({ queryKey }),
  });
  const download = useMutation({
    mutationFn: async ({ id, name }: Schema["Asset"]) => {
      const blob = data(
        await client
          .workspace(workspace.id)
          .GET("/api/v1/assets/{asset_id}/content", {
            params: { path: { asset_id: id } },
            parseAs: "blob",
          }),
      );
      downloadBlob(blob, name);
    },
  });
  const add = can("write") && (
    <Button loading={upload.isPending} onClick={() => input.current?.click()}>
      <UploadSimpleIcon aria-hidden="true" />
      {t("Upload a file")}
    </Button>
  );
  const number = new Intl.NumberFormat(i18n.resolvedLanguage, {
    style: "unit",
    unit: "byte",
  });

  return (
    <Page
      title={t("Asset library")}
      description={t("Browse and download files shared in this workspace.")}
      actions={add}
    >
      {can("write") && (
        <input
          ref={input}
          type="file"
          hidden
          aria-label={t("Add a file to this workspace")}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) upload.mutate({ file, key: crypto.randomUUID() });
          }}
        />
      )}
      <ErrorNotice error={assets.error} retry={() => void assets.refetch()} />
      <ErrorNotice
        error={upload.error}
        retry={() => upload.variables && upload.mutate(upload.variables)}
      />
      <ErrorNotice error={download.error} />
      {upload.isSuccess && (
        <p role="status" className="text-muted-foreground">
          {t("File uploaded")}
        </p>
      )}
      {assets.isPending && <Loading variant="table" columns={4} />}
      {assets.data && (
        <>
          {assets.data.items.length ? (
            <ResourceTable
              caption={t("Asset library")}
              items={assets.data.items}
              columns={[
                {
                  label: t("Name"),
                  tone: "primary",
                  render: (asset) => (
                    <ResourceIdentity
                      name={asset.name}
                      description={
                        asset.retired_at
                          ? t("Retired file")
                          : asset.content_type
                      }
                      icon={<FileIcon aria-hidden="true" size={16} />}
                    />
                  ),
                },
                {
                  label: t("Size"),
                  render: (asset) => number.format(asset.size),
                },
                {
                  label: t("Created"),
                  render: (asset) => <Timestamp value={asset.created_at} />,
                },
                {
                  label: t("Actions"),
                  align: "right",
                  render: (asset) =>
                    !asset.retired_at && (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={t("Download {{name}}", {
                          name: asset.name,
                        })}
                        disabled={download.isPending}
                        onClick={() => download.mutate(asset)}
                      >
                        <DownloadSimpleIcon aria-hidden="true" />
                      </Button>
                    ),
                },
              ]}
            />
          ) : (
            <Empty
              icon={<FolderSimpleIcon aria-hidden="true" />}
              title={t("No files yet")}
              description={t(
                "Uploaded files and files generated by agents appear here.",
              )}
              action={add}
            />
          )}
          <Pagination page={page} next={assets.data.next_cursor} />
        </>
      )}
    </Page>
  );
}
