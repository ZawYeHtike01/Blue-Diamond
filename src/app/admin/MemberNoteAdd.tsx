
import { useState, type FormEvent } from "react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "../../firebase/firebase";
import { useApp } from "../App";
import { useNavigate } from "react-router-dom";
interface ImageKitAuth {
  token: string;
  expire: number;
  signature: string;
}

interface ImageKitUploadResponse {
  url?: string;
  message?: string;
}

const initialForm = {
  name: "",
  since: new Date().getFullYear().toString(),
  type: "Member",
  tag: "Guitar",
  note: "",
};

const MEMBER_TYPES = ["部長", "副部長", "Member"];
const MEMBER_TAGS = ["Guitarist", "Piano", "Drum", "Vocalist"];

export default function MemberNoteAdd() {
  const { setGlobalMsg } = useApp();
const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [image, setImage] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  const publicKey = import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY;

  // ImageKit Upload
  const uploadImage = async (file: File): Promise<string> => {
    if (!publicKey) {
      throw new Error("ImageKit Public Key is missing.");
    }

    const getImageKitAuth = httpsCallable<
      Record<string, never>,
      ImageKitAuth
    >(functions, "getImageKitAuth");

    const authResult = await getImageKitAuth({});
    const { token, expire, signature } = authResult.data;

    const formData = new FormData();

    formData.append("file", file);
    formData.append("fileName", `${Date.now()}-${file.name}`);
    formData.append("publicKey", publicKey);
    formData.append("token", token);
    formData.append("expire", String(expire));
    formData.append("signature", signature);

    const response = await fetch(
      "https://upload.imagekit.io/api/v1/files/upload",
      {
        method: "POST",
        body: formData,
      }
    );

    const result =
      (await response.json()) as ImageKitUploadResponse;

    if (!response.ok || !result.url) {
      throw new Error(result.message || "Image upload failed.");
    }

    return result.url;
  };

  // Submit Form
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (loading) return;

    if (!image) {
      setGlobalMsg({
        type: "error",
        message: "Please select a member image.",
      });
      return;
    }

    if (!image.type.startsWith("image/")) {
      setGlobalMsg({
        type: "error",
        message: "Please select a valid image.",
      });
      return;
    }

    if (image.size > 5 * 1024 * 1024) {
      setGlobalMsg({
        type: "error",
        message: "Image size must be 5MB or less.",
      });
      return;
    }

    setLoading(true);

    try {
      // Upload image
      const imageUrl = await uploadImage(image);

      // Save to Firestore
      await addDoc(collection(db, "memberNotes"), {
        name: form.name.trim(),
        since: form.since,
        type: form.type,
        tag: form.tag,
        imageUrl,
        note: form.note.trim(),
        createdAt: serverTimestamp(),
      });

      // Reset Form
      setForm(initialForm);
      setImage(null);

      const fileInput = document.getElementById(
        "member-image"
      ) as HTMLInputElement | null;

      if (fileInput) fileInput.value = "";

      setGlobalMsg({
        type: "success",
        message: "Member Note saved successfully!",
      });
    } catch (error) {
      console.error(error);

      setGlobalMsg({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Failed to save Member Note.",
      });
    } finally {
      setLoading(false);
      navigate("/admin/membernotelist");
    }
  };

  const inputClass = `
    w-full border-0 border-b border-border 
    bg-transparent py-3 text-sm text-foreground
    outline-none transition-colors
    focus:border-primary
    placeholder:text-muted-foreground
  `;

  return (
    <section className="mx-auto w-full max-w-2xl px-6 py-12 md:px-10">
        <button
        type="button"
        onClick={() => navigate(`/admin/membernotelist`)}
        className="mb-8 text-white text-xl font-bold transition-opacity hover:opacity-70"
        style={{ position: "fixed", cursor: "pointer" }}
      >
        ← 戻す
      </button>
      {/* Header */}
      <div className="mb-10 mt-[3rem]">
        <h2
          className="text-5xl font-black uppercase text-foreground md:text-6xl"
          style={{ fontFamily: "'Big Shoulders Display', sans-serif" }}
        >
          MEMBER'S NOTE
        </h2>

        <p className="mt-3 text-xs text-muted-foreground">
          Add member information and their personal note.
        </p>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-7">
        {/* Name */}
        <div>
          <label
            htmlFor="member-name"
            className="mb-2 block text-[10px] font-bold tracking-widest text-muted-foreground"
          >
            MEMBER NAME *
          </label>

          <input
            id="member-name"
            type="text"
            value={form.name}
            onChange={(e) =>
              setForm({ ...form, name: e.target.value })
            }
            placeholder="Enter member name"
            className={inputClass}
            required
          />
        </div>

        {/* Since */}
        <div>
          <label
            htmlFor="member-since"
            className="mb-2 block text-[10px] font-bold tracking-widest text-muted-foreground"
          >
            SINCE *
          </label>

          <input
            id="member-since"
            type="number"
            min="1900"
            max={new Date().getFullYear()}
            value={form.since}
            onChange={(e) =>
              setForm({ ...form, since: e.target.value })
            }
            placeholder="2025"
            className={inputClass}
            required
          />
        </div>

        {/* Position */}
        <div>
          <label
            htmlFor="member-type"
            className="mb-2 block text-[10px] font-bold tracking-widest text-muted-foreground"
          >
            MEMBER POSITION *
          </label>

          <select
            id="member-type"
            value={form.type}
            onChange={(e) =>
              setForm({ ...form, type: e.target.value })
            }
            className={inputClass}
            required
          >
            {MEMBER_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        {/* Instrument */}
        <div>
          <label
            htmlFor="member-tag"
            className="mb-2 block text-[10px] font-bold tracking-widest text-muted-foreground"
          >
            INSTRUMENT / PART *
          </label>

          <select
            id="member-tag"
            value={form.tag}
            onChange={(e) =>
              setForm({ ...form, tag: e.target.value })
            }
            className={inputClass}
            required
          >
            {MEMBER_TAGS.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </div>

        {/* Image */}
        <div>
          <label
            htmlFor="member-image"
            className="mb-2 block text-[10px] font-bold tracking-widest text-muted-foreground"
          >
            MEMBER IMAGE *
          </label>

          <input
            id="member-image"
            type="file"
            accept="image/*"
            onChange={(e) =>
              setImage(e.target.files?.[0] ?? null)
            }
            className="
              w-full cursor-pointer border border-border
              bg-background p-3 text-xs text-muted-foreground
              file:mr-4 file:border-0 file:bg-primary
              file:px-4 file:py-2 file:font-bold
              file:text-primary-foreground
            "
            required
          />

          {image && (
            <p className="mt-2 text-xs text-primary">
              Selected: {image.name}
            </p>
          )}

          <p className="mt-2 text-[10px] text-muted-foreground">
            Maximum image size: 5MB
          </p>
        </div>

        {/* Note */}
        <div>
          <label
            htmlFor="member-note"
            className="mb-2 block text-[10px] font-bold tracking-widest text-muted-foreground"
          >
            MEMBER NOTE *
          </label>

          <textarea
            id="member-note"
            value={form.note}
            onChange={(e) =>
              setForm({ ...form, note: e.target.value })
            }
            placeholder="Write something about this member..."
            rows={6}
            className={`${inputClass} resize-y`}
            required
          />
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={loading}
          className="
            w-full bg-primary px-6 py-4
            text-xs font-black tracking-[0.2em]
            text-primary-foreground
            transition-colors hover:bg-foreground
            disabled:cursor-not-allowed disabled:opacity-50
          "
          style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
        >
          {loading ? "UPLOADING & SAVING..." : "SAVE MEMBER NOTE →"}
        </button>
      </form>
    </section>
  );
}
