"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Loader2, QrCode, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Props = { url: string; title: string; company: string; logo?: string | null; label?: string; size?: "default" | "lg"; className?: string };

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });

/** Wraps text to at most `max` lines that fit `width`. */
function lines(ctx: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const out: string[] = []; let cur = "";
  for (const w of text.split(/\s+/)) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > width && cur) { out.push(cur); cur = w; } else cur = next;
  }
  if (cur) out.push(cur);
  if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].replace(/\s*\S*$/, "…"); }
  return out;
}

/** A printable poster: logo + company, form title, big QR code, "Scan to share your feedback", the link. PNG. */
async function poster({ url, title, company, logo }: Props): Promise<Blob> {
  const W = 1200, H = 1600, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  const font = (px: number, weight = 600) => `${weight} ${px}px Inter, "Segoe UI", Arial, sans-serif`;
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#1d4ed8"; ctx.fillRect(0, 0, W, 18);

  let y = 110;
  if (logo) {
    try { const img = await loadImage(logo); const s = 120; ctx.drawImage(img, (W - s) / 2, y - 40, s, s); y += 120; } catch { /* no logo on the poster */ }
  }
  ctx.textAlign = "center"; ctx.fillStyle = "#64748b"; ctx.font = font(36, 500);
  ctx.fillText(company, W / 2, y + 20); y += 100;

  ctx.fillStyle = "#0f172a"; ctx.font = font(60, 700);
  for (const l of lines(ctx, title, W - 160, 2)) { ctx.fillText(l, W / 2, y); y += 72; }

  const qr = document.createElement("canvas");
  await QRCode.toCanvas(qr, url, { width: 820, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f172a", light: "#ffffff" } });
  ctx.drawImage(qr, (W - 820) / 2, y + 10); y += 870;

  ctx.fillStyle = "#1d4ed8"; ctx.font = font(48, 700);
  ctx.fillText("Scan to share your feedback", W / 2, y + 20);
  ctx.fillStyle = "#64748b"; ctx.font = font(26, 400);
  ctx.fillText(url.length > 70 ? url.slice(0, 67) + "…" : url, W / 2, y + 75);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("Couldn't make the image"))), "image/png"));
}

const fileName = (title: string) => `${title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "feedback"}-qr.png`;

/** "QR code" button → dialog with the code, Download (poster PNG) and Share (image via the phone's share sheet). */
export function QrButton(p: Props) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<"dl" | "share" | null>(null);
  const canShareFiles = typeof navigator !== "undefined" && !!navigator.canShare
    && navigator.canShare({ files: [new File([new Blob()], "x.png", { type: "image/png" })] });

  useEffect(() => {
    if (open && !preview) QRCode.toDataURL(p.url, { width: 560, margin: 1, errorCorrectionLevel: "M" }).then(setPreview).catch(() => toast.error("Couldn't make the QR code"));
  }, [open, preview, p.url]);
  useEffect(() => setPreview(null), [p.url]);

  async function download() {
    setBusy("dl");
    try {
      const blob = await poster(p);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = fileName(p.title);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch (e) { toast.error((e as Error).message); }
    setBusy(null);
  }

  async function share() {
    setBusy("share");
    try {
      const file = new File([await poster(p)], fileName(p.title), { type: "image/png" });
      if (canShareFiles) await navigator.share({ files: [file], title: p.title, text: `${p.title}: ${p.url}` });
      else if (navigator.share) await navigator.share({ title: p.title, url: p.url });
      else { await navigator.clipboard.writeText(p.url); toast.success("Link copied"); }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error("Couldn't share. Use Download instead.");
    }
    setBusy(null);
  }

  return (
    <>
      <Button variant="outline" size={p.size} className={p.className} onClick={() => setOpen(true)}><QrCode /> {p.label ?? "QR code"}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>QR code</DialogTitle>
            <DialogDescription>People scan it with their phone camera to open the form. Download it to print or post.</DialogDescription>
          </DialogHeader>
          <div className="mx-auto grid aspect-square w-full max-w-64 place-items-center rounded-lg border bg-white p-3">
            {preview
              // eslint-disable-next-line @next/next/no-img-element -- generated data: URL
              ? <img src={preview} alt={`QR code for ${p.title}`} className="size-full" />
              : <Loader2 className="size-6 animate-spin text-slate-400" />}
          </div>
          <p className="truncate text-center font-mono text-xs text-muted-foreground">{p.url}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={download} disabled={!!busy}>{busy === "dl" ? <Loader2 className="animate-spin" /> : <Download />} Download</Button>
            <Button variant="outline" onClick={share} disabled={!!busy}>{busy === "share" ? <Loader2 className="animate-spin" /> : <Share2 />} Share</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
