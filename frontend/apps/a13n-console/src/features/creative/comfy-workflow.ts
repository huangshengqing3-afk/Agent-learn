import type { Recipe } from "./workflow-model";

// Local execution only. No workspace cookies or authorization headers go to ComfyUI.
export const comfyOrigin = "http://127.0.0.1:8188";
type Graph = Record<
  string,
  { class_type: string; inputs: Record<string, unknown> }
>;
function node(class_type: string, inputs: Record<string, unknown>) {
  return { class_type, inputs };
}
export const videoModel = "wan2.1_flf2v_720p_14B_fp16.safetensors";
const videoVae = "wan_2.1_vae.safetensors";
const videoText = "umt5_xxl_fp8_e4m3fn_scaled.safetensors";
export function buildGraph(
  recipe: Recipe,
  seed: number,
  first: string,
  extra?: string,
): Graph {
  const graph: Graph = { first: node("LoadImage", { image: first }) };
  const video = recipe.mode === "video",
    mask = recipe.mode === "mask";
  const [width, height] =
    recipe.ratio === "9:16"
      ? [432, 768]
      : recipe.ratio === "1:1"
        ? [640, 640]
        : [768, 432];
  let model = ["checkpoint", 0],
    clip = ["checkpoint", 1],
    vae = ["checkpoint", 2];
  if (video) {
    model = ["shift", 0];
    clip = ["textModel", 0];
    vae = ["vae", 0];
    graph.unet = node("UNETLoader", {
      unet_name: recipe.model,
      weight_dtype: "default",
    });
    graph.shift = node("ModelSamplingSD3", { model: ["unet", 0], shift: 8 });
    graph.textModel = node("CLIPLoader", {
      clip_name: videoText,
      type: "wan",
      device: "default",
    });
    graph.vae = node("VAELoader", { vae_name: videoVae });
    graph.vision = node("CLIPVisionLoader", {
      clip_name: "clip_vision_h.safetensors",
    });
    graph.startVision = node("CLIPVisionEncode", {
      clip_vision: ["vision", 0],
      image: ["first", 0],
      crop: "none",
    });
    if (extra) {
      graph.last = node("LoadImage", { image: extra });
      graph.endVision = node("CLIPVisionEncode", {
        clip_vision: ["vision", 0],
        image: ["last", 0],
        crop: "none",
      });
    }
    graph.frames = node("WanFirstLastFrameToVideo", {
      positive: ["positive", 0],
      negative: ["negative", 0],
      vae,
      width,
      height,
      length: 49,
      batch_size: 1,
      start_image: ["first", 0],
      clip_vision_start_image: ["startVision", 0],
      ...(extra
        ? { end_image: ["last", 0], clip_vision_end_image: ["endVision", 0] }
        : {}),
    });
  } else {
    graph.checkpoint = node("CheckpointLoaderSimple", {
      ckpt_name: recipe.model,
    });
    if (mask) {
      if (!extra) throw new Error("Paint the area to change");
      graph.mask = node("LoadImageMask", { image: extra, channel: "red" });
      graph.latent = node("VAEEncodeForInpaint", {
        pixels: ["first", 0],
        vae,
        mask: ["mask", 0],
        grow_mask_by: 6,
      });
    } else {
      if (recipe.ratio !== "original")
        graph.scale = node("ImageScale", {
          image: ["first", 0],
          width,
          height,
          upscale_method: "lanczos",
          crop: "center",
        });
      graph.latent = node("VAEEncode", {
        pixels: [graph.scale ? "scale" : "first", 0],
        vae,
      });
    }
  }
  graph.positive = node("CLIPTextEncode", { text: recipe.prompt, clip });
  graph.negative = node("CLIPTextEncode", { text: "", clip });
  graph.sample = node("KSampler", {
    seed,
    steps: video ? 24 : 22,
    cfg: video ? 5 : 6,
    sampler_name: "euler",
    scheduler: "normal",
    model,
    positive: video ? ["frames", 0] : ["positive", 0],
    negative: video ? ["frames", 1] : ["negative", 0],
    latent_image: video ? ["frames", 2] : ["latent", 0],
    denoise: recipe.mode === "variant" ? 0.55 : 1,
  });
  graph.decode = node("VAEDecode", { samples: ["sample", 0], vae });
  if (video) {
    graph.movie = node("CreateVideo", { images: ["decode", 0], fps: 16 });
    graph.output = node("SaveVideo", {
      video: ["movie", 0],
      filename_prefix: "A13n/movie",
      format: "mp4",
      "format.codec": "h264",
      "format.codec.encoding": "auto",
      codec: "h264",
    });
  } else {
    if (mask)
      graph.composite = node("ImageCompositeMasked", {
        destination: ["first", 0],
        source: ["decode", 0],
        mask: ["mask", 0],
        x: 0,
        y: 0,
        resize_source: true,
      });
    graph.output = node("SaveImage", {
      images: [mask ? "composite" : "decode", 0],
      filename_prefix: "A13n/image",
    });
  }
  return graph;
}
async function request(path: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(comfyOrigin + path, {
      ...init,
      credentials: "omit",
      signal: init.signal ?? AbortSignal.timeout(30000),
    });
  } catch (err) {
    if (init.signal?.aborted) throw err;
    throw new Error(
      "Local ComfyUI is unreachable. Start port 8188 and allow this preview origin.",
    );
  }
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    const errors = Object.values(detail?.node_errors ?? {}).flatMap(
      (v) =>
        (v as { errors?: { details?: string }[] }).errors?.map(
          (x) => x.details,
        ) ?? [],
    );
    throw new Error(
      errors.join(" · ") ||
        detail?.error?.message ||
        "ComfyUI HTTP " + res.status,
    );
  }
  return res;
}
export async function localModels(
  video: boolean,
  signal?: AbortSignal,
): Promise<string[]> {
  const list = await (
    await request("/models/" + (video ? "diffusion_models" : "checkpoints"), {
      signal,
    })
  ).json();
  return Array.isArray(list)
    ? list.filter((x) => typeof x === "string" && (!video || /flf2v/i.test(x)))
    : [];
}
export async function sendImage(blob: Blob, name: string) {
  const form = new FormData();
  form.append(
    "image",
    blob,
    crypto.randomUUID() + "-" + name.replace(/[^a-zA-Z0-9._-]/g, "_"),
  );
  const file = await (
    await request("/upload/image", { method: "POST", body: form })
  ).json();
  if (typeof file.name !== "string") throw new Error("Image upload failed");
  return (file.subfolder ? file.subfolder + "/" : "") + file.name;
}
export async function queueGraph(graph: Graph): Promise<string> {
  const res = await (
    await request("/prompt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: graph }),
    })
  ).json();
  if (typeof res.prompt_id !== "string")
    throw new Error("ComfyUI did not accept the workflow");
  return res.prompt_id;
}
type Output = { filename: string; subfolder?: string; type?: string };
export async function localResult(ticket: string, signal: AbortSignal) {
  const history = await (
    await request("/history/" + encodeURIComponent(ticket), { signal })
  ).json();
  const job = history[ticket];
  if (!job) return null;
  if (job.status?.status_str === "error") {
    const detail = job.status.messages?.find(
      ([tag]: [string]) => tag === "execution_error",
    )?.[1];
    return {
      failure: String(detail?.exception_message ?? "Generation failed"),
    };
  }
  const out = job.outputs?.output;
  const files: Output[] = out?.images ?? out?.videos ?? out?.gifs ?? [];
  if (!files.length && !job.status?.completed) return null;
  return { files };
}
export async function loadResult(output: Output, signal: AbortSignal) {
  const query = new URLSearchParams({
    filename: output.filename,
    subfolder: output.subfolder ?? "",
    type: "output",
  });
  const blob = await (await request("/view?" + query, { signal })).blob();
  const type = /\.mp4$/i.test(output.filename)
    ? "video/mp4"
    : blob.type.startsWith("image/")
      ? blob.type
      : "image/png";
  return new File([blob], output.filename, { type });
}
