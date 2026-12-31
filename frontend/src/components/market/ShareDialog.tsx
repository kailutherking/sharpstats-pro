import { useEffect, useRef, useState } from "react";
import { Copy, Download, Share2 } from "lucide-react";
import { drawShareCard, shareDetails } from "../../lib/shareCard";
import type { PostView } from "../../lib/socialTypes";
import { Modal, ModalCloseButton } from "../Modal";
import { PlatformIcon } from "../social/PlatformIcon";
import { quietButton, sheetClass } from "./marketUi";

/** Share card, link and platform buttons. Premium picks are always shared locked. */
export function ShareDialog({ post, onClose }: { post: PostView; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const details = shareDetails(post);
  const restricted = post.visibility !== "public";
  useEffect(() => { if (canvas.current) { drawShareCard(canvas.current, post); } }, [post]);
  const image = () => new Promise<File | null>((resolve) => {
    if (!canvas.current) { resolve(null); return; }
    canvas.current.toBlob((blob) => resolve(blob ? new File([blob], `sharpstats-pick-${post.id}.png`, { type: "image/png" }) : null), "image/png");
  });
  async function attempt(action: () => Promise<string>) {
    setNote("");
    setError("");
    try { setNote(await action()); }
    catch (error_) { if (!(error_ instanceof DOMException && error_.name === "AbortError")) { setError("That didn’t work in this browser. Copy the link instead."); } }
  }
  const copy = (text: string, message: string) => attempt(async () => { await navigator.clipboard.writeText(text); return message; });
  const download = () => attempt(async () => {
    const file = await image();
    if (!file) { throw new Error("No image"); }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    return "Image saved. Add it to an Instagram post or story from your photos.";
  });
  const native = () => attempt(async () => {
    const file = await image();
    const withImage = file ? { files: [file], text: details.text, url: details.url } : null;
    await navigator.share(withImage && navigator.canShare?.(withImage) ? withImage : { text: details.text, url: details.url });
    return "";
  });
  return <Modal aria-label="Share" onClose={onClose} className={sheetClass}>
    <div className="flex items-start justify-between gap-3">
      <div><h3 className="font-display text-lg font-bold">Share</h3><p className="mt-1 text-xs text-muted">{post.access === "premium" ? "The selection and analysis stay locked on the card and the link." : restricted ? "Only people who can already see this post can open the link." : "Anyone with the link can see this."}</p></div>
      <ModalCloseButton onClose={onClose} />
    </div>
    <canvas ref={canvas} role="img" aria-label={`Share card: ${details.title}. ${details.lines.join(". ")}`} className="mx-auto mt-4 aspect-square w-full max-w-72 rounded-xl border border-line" />
    <div className="mt-4 grid grid-cols-2 gap-2">
      <button type="button" onClick={() => void copy(details.url, "Link copied.")} className={quietButton}><Copy size={13} />Copy link</button>
      <a href={`https://x.com/intent/post?${new URLSearchParams({ text: details.text, url: details.url }).toString()}`} target="_blank" rel="noopener noreferrer" className={quietButton}><PlatformIcon platform="x" />Post on X</a>
      <button type="button" onClick={() => void copy(`${details.text}\n${details.url}`, "Copied. Paste it into a Discord channel.")} className={quietButton}><PlatformIcon platform="discord" />Copy for Discord</button>
      <button type="button" onClick={() => void download()} className={quietButton}><Download size={13} />Save image</button>
      {typeof navigator.share === "function" && <button type="button" onClick={() => void native()} className={`${quietButton} col-span-2`}><Share2 size={13} />More: Instagram, messages and other apps</button>}
    </div>
    <div role="status">{note && <p className="mt-3 text-xs text-secondary">{note}</p>}</div>
    {error && <p role="alert" className="mt-3 text-xs text-danger">{error}</p>}
  </Modal>;
}
