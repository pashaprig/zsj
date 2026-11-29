'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { COVER_MAX_BYTES, COVER_MAX_SIDE, COVER_MIN_SIDE, type CoverReason } from '@/modules/issues';
import { ADMIN_STRINGS } from '../../_lib/strings';

/**
 * CoverPicker (screens.md §New components): a file field that keeps the chosen picture in the page across
 * refusals, previews it with its size and pixel size, and pre-checks it in the browser — type by content,
 * 10 MB, longer side 600–6 000 px. The server stays the judge (sad.md §4, AC-03).
 */

const S = ADMIN_STRINGS.covers;

export const coverReasonText = (reason: CoverReason): string => S.reasons[reason];

/** JPEG FF D8 FF · PNG 89 50 4E 47 · WebP RIFF....WEBP — by content, never by the file name. */
export function sniffType(head: Uint8Array): 'jpeg' | 'png' | 'webp' | null {
  const at = (i: number, ...b: number[]) => b.every((v, k) => head[i + k] === v);
  if (at(0, 0xff, 0xd8, 0xff)) return 'jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'png';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'webp';
  return null;
}

export type ReadDimensions = (file: File) => Promise<{ width: number; height: number }>;

/** The browser decodes the picture (upright, by its orientation) to learn its pixel size. */
const browserDimensions: ReadDimensions = async (file) => {
  const bitmap = await createImageBitmap(file);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return size;
};

/** null when the picture may be sent, else the reason shown at once (the server checks again). */
export async function precheckCover(file: File, readDimensions: ReadDimensions = browserDimensions) {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (!sniffType(head)) return 'unsupported_type' as const;
  if (file.size > COVER_MAX_BYTES) return 'file_too_large' as const;
  let longer: number;
  try {
    const { width, height } = await readDimensions(file);
    longer = Math.max(width, height);
  } catch {
    return 'unreadable' as const;
  }
  if (longer < COVER_MIN_SIDE) return 'side_too_short' as const;
  if (longer > COVER_MAX_SIDE) return 'side_too_long' as const;
  return null;
}

/**
 * The reason shown under a picker: the browser's own check first; the server's reason from the last send only
 * until the Admin chooses or removes a picture — it was about the old one (AC-03).
 */
export function shownReason(r: {
  local: CoverReason | null;
  error: CoverReason | null | undefined;
  dismissed: boolean;
}): CoverReason | null {
  return r.local ?? (r.dismissed ? null : (r.error ?? null));
}

const MB = 1024 * 1024;
const formatSize = (bytes: number) =>
  bytes >= MB
    ? `${(bytes / MB).toFixed(1).replace('.', ',')} МБ`
    : `${Math.max(1, Math.round(bytes / 1024))} КБ`;

type CoverPickerProps = {
  id?: string;
  label: string;
  /** The chosen picture, held by the page (never by the browser's file field). */
  file: File | null;
  onChange: (file: File | null) => void;
  /** The server's reason for this picture (a 400 from the upload route). */
  error?: CoverReason | null;
  /** The form's last answer; a new one shows its server reason again. */
  answer?: unknown;
  readDimensions?: ReadDimensions;
};

export function CoverPicker({ id, label, file, onChange, error, answer, readDimensions }: CoverPickerProps) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  const errorId = `${inputId}-error`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [local, setLocal] = useState<CoverReason | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [seenAnswer, setSeenAnswer] = useState(answer);
  if (answer !== seenAnswer) {
    // A new answer from the server: its reason (if any) is about the picture just sent.
    setSeenAnswer(answer);
    setDismissed(false);
  }
  const [preview, setPreview] = useState<{ url: string; width: number; height: number } | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    let alive = true;
    (readDimensions ?? browserDimensions)(file)
      .then((d) => alive && setPreview({ url, ...d }))
      .catch(() => alive && setPreview({ url, width: 0, height: 0 }));
    return () => {
      alive = false;
      setPreview(null);
      URL.revokeObjectURL(url);
    };
  }, [file, readDimensions]);

  async function choose(chosen: File | undefined) {
    if (inputRef.current) inputRef.current.value = '';
    if (!chosen) return;
    setDismissed(true);
    const reason = await precheckCover(chosen, readDimensions);
    setLocal(reason);
    onChange(reason ? null : chosen);
  }

  const reason = shownReason({ local, error, dismissed });
  const described = reason ? errorId : undefined;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={inputId}>{label}</Label>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-invalid={reason ? true : undefined}
        aria-describedby={described}
        onChange={(e) => void choose(e.target.files?.[0])}
      />
      {file ? (
        <div className="flex items-start gap-3">
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element -- a local object URL preview, not a site image
            <img src={preview.url} alt="" className="h-28 w-20 rounded border object-cover" />
          )}
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <span className="truncate">{file.name}</span>
            <span className="text-muted-foreground">
              {formatSize(file.size)}
              {preview && preview.width > 0 ? ` · ${S.pixels(preview.width, preview.height)}` : ''}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`${S.change}: ${label}`}
                aria-describedby={described}
                onClick={() => inputRef.current?.click()}
              >
                {S.change}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`${S.remove}: ${label}`}
                onClick={() => {
                  setLocal(null);
                  setDismissed(true);
                  onChange(null);
                }}
              >
                {S.remove}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          aria-label={`${S.choose}: ${label}`}
          aria-invalid={reason ? true : undefined}
          aria-describedby={described}
          onClick={() => inputRef.current?.click()}
        >
          {S.choose}
        </Button>
      )}
      {reason && (
        <p id={errorId} className="text-sm text-destructive">
          {coverReasonText(reason)}
        </p>
      )}
    </div>
  );
}
