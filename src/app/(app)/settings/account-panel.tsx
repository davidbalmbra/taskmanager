"use client";

import { Button, Input, Label } from "@/components/ui";
import { FormError, Spinner } from "@/components/motion";
import { useFormAction } from "@/components/use-form-action";
import { changePasswordAction, removeAvatarAction, updateProfileAction, uploadAvatarAction } from "@/app/actions/settings";
import { Avatar, useAvatarUrl } from "@/components/avatar";
import { Camera, Trash2, Upload } from "lucide-react";
import { useRef } from "react";
import { Section, SavedNote } from "./section";
import { useState, useTransition } from "react";
import { motion } from "motion/react";
import { Toggle } from "@/components/toggle";
import { setMyNotifyPrefAction } from "@/app/actions/email";
import { TEMPLATE_INFO, type NotifyPrefs } from "@/lib/email/config-types";

type Notify = { prefs: NotifyPrefs; emailOn: boolean; events: Record<keyof NotifyPrefs, boolean> };

export function AccountPanel({ me, notify }: { me: { id: number; name: string; email: string }; notify: Notify }) {
  const [profile, onProfile, savingProfile] = useFormAction(updateProfileAction);
  const [pw, onPw, savingPw] = useFormAction(changePasswordAction);
  return (
    <>
      <Section title="Profile" text="Your email is also what you sign in with.">
        <PhotoPicker userId={me.id} name={me.name} />
        <form onSubmit={onProfile} className="max-w-md space-y-4">
          <div><Label htmlFor="p-name">Name</Label><Input id="p-name" name="name" defaultValue={me.name} required /></div>
          <div><Label htmlFor="p-email">Email</Label><Input id="p-email" name="email" type="email" defaultValue={me.email} required /></div>
          <FormError message={profile?.error} />
          <div className="flex items-center gap-4">
            <Button type="submit" disabled={savingProfile}>{savingProfile && <Spinner />} Save profile</Button>
            <SavedNote message={profile?.ok ? profile.message : undefined} />
          </div>
        </form>
      </Section>
      <Section title="Password">
        <form
          onSubmit={(e) => {
            onPw(e);
            e.currentTarget.reset();
          }}
          className="max-w-md space-y-4"
        >
          <div><Label htmlFor="pw-current">Current password</Label><Input id="pw-current" name="current" type="password" required autoComplete="current-password" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="pw-new">New password</Label><Input id="pw-new" name="password" type="password" required minLength={8} autoComplete="new-password" /></div>
            <div><Label htmlFor="pw-confirm">Confirm</Label><Input id="pw-confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" /></div>
          </div>
          <FormError message={pw?.error} />
          <div className="flex items-center gap-4">
            <Button type="submit" disabled={savingPw}>{savingPw && <Spinner />} Change password</Button>
            <SavedNote message={pw?.ok ? pw.message : undefined} />
          </div>
        </form>
      </Section>
      <NotifySection {...notify} />
    </>
  );
}

function NotifySection({ prefs, emailOn, events }: Notify) {
  const [state, setState] = useState(prefs);
  const [, start] = useTransition();
  const kinds = (Object.keys(prefs) as (keyof NotifyPrefs)[]).filter((k) => events[k]);
  return (
    <Section
      title="Email notifications"
      text={emailOn ? "Pick which emails you get. You're never emailed about your own changes." : "Email isn't set up for this workspace yet, but you can choose now for when it is."}
    >
      {kinds.length === 0 ? (
        <p className="text-sm text-zinc-500">Your admin has turned off all task emails.</p>
      ) : (
        <ul className="space-y-4">
          {kinds.map((k, i) => (
            <motion.li key={k} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="flex items-center gap-4">
              <Toggle
                checked={state[k]}
                onChange={(v) => {
                  setState((s) => ({ ...s, [k]: v }));
                  start(async () => void (await setMyNotifyPrefAction(k, v)));
                }}
                label=""
              />
              <div>
                <p className="text-sm font-medium">{TEMPLATE_INFO[k].label}</p>
                <p className="text-xs text-zinc-500">{TEMPLATE_INFO[k].text}</p>
              </div>
            </motion.li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Crop the middle square of a picture and shrink it, so uploads are small and quick. */
async function squareImage(file: File, size = 256): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.9));
  // Browsers that can't write WebP fall back to PNG.
  return blob ?? (await new Promise<Blob>((r, j) => canvas.toBlob((b) => (b ? r(b) : j(new Error("encode"))), "image/png")));
}

function PhotoPicker({ userId, name }: { userId: number; name: string }) {
  const photo = useAvatarUrl(userId);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [pending, start] = useTransition();

  const upload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("That isn't a picture. Use a PNG, JPEG or WebP.");
    setError(null);
    start(async () => {
      try {
        const blob = await squareImage(file);
        const fd = new FormData();
        fd.set("photo", new File([blob], `photo.${blob.type === "image/webp" ? "webp" : "png"}`, { type: blob.type }));
        const r = await uploadAvatarAction(fd);
        if (r.error) setError(r.error);
      } catch {
        setError("Couldn't read that picture. Try a PNG or JPEG.");
      }
    });
  };

  return (
    <div className="mb-6 flex items-center gap-5">
      <motion.button
        type="button"
        aria-label={photo ? "Change profile photo" : "Upload a profile photo"}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          upload(e.dataTransfer.files[0]);
        }}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.96 }}
        className={`group relative cursor-pointer rounded-full ${over ? "ring-2 ring-violet-400 ring-offset-2 ring-offset-zinc-950" : ""}`}
      >
        <motion.span key={photo ?? "none"} initial={{ opacity: 0, scale: 0.8, rotate: -8 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 20 }} className="block">
          <Avatar name={name} userId={userId} size={80} />
        </motion.span>
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100">
          {pending ? <Spinner /> : <Camera size={22} />}
        </span>
      </motion.button>
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="subtle" className="py-1.5 text-sm" disabled={pending} onClick={() => input.current?.click()}>
            {pending ? <Spinner /> : <Upload size={14} />} {photo ? "Change photo" : "Upload photo"}
          </Button>
          {photo && (
            <Button type="button" variant="ghost" className="py-1.5 text-sm" disabled={pending} onClick={() => start(async () => void (await removeAvatarAction()))}>
              <Trash2 size={14} /> Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-zinc-500">PNG, JPEG or WebP. It&rsquo;s cropped to a square and shown wherever your initials were.</p>
        <FormError message={error} />
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
