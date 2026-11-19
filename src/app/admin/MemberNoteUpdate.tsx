
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  doc,
  getDoc,
  updateDoc,
  Timestamp,
} from "firebase/firestore";

import { httpsCallable } from "firebase/functions";

import { db, functions } from "../../firebase/firebase";

import {
  useApp,
  type MemberNote,
} from "../App";

// =================================
// Types
// =================================

type ImageKitAuth = {
  token: string;
  expire: number;
  signature: string;
};

interface ImageKitUploadResponse {
  url?: string;
  fileId?: string;
  message?: string;
}

interface UploadedImage {
  url: string;
  fileId: string;
}

// =================================
// Image Compression
// =================================

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const compressImage = async (file: File): Promise<File> => {
  const MAX_WIDTH = 1600;
  const MAX_HEIGHT = 1600;
  const QUALITY = 0.9;

  const imageBitmap = await createImageBitmap(file);

  const ratio = Math.min(
    MAX_WIDTH / imageBitmap.width,
    MAX_HEIGHT / imageBitmap.height,
    1
  );

  const width = Math.round(imageBitmap.width * ratio);
  const height = Math.round(imageBitmap.height * ratio);

  const canvas = document.createElement("canvas");

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    imageBitmap.close();
    throw new Error("Image compression failed.");
  }

  ctx.drawImage(imageBitmap, 0, 0, width, height);
  imageBitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error("Failed to compress image."));
        }
      },
      "image/webp",
      QUALITY
    );
  });

  // Use original if WebP is not smaller
  if (blob.size >= file.size) {
    return file;
  }

  const fileName = `${file.name.replace(/\.[^/.]+$/, "")}.webp`;

  return new File([blob], fileName, {
    type: "image/webp",
    lastModified: Date.now(),
  });
};

// =================================
// Component
// =================================

export default function MemberNoteUpdate() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
  showLoading,
  hideLoading,
} = useApp();
  const {
    memberNotes,
    setMemberNotes,
    memberNotesLoading,
    setGlobalMsg,
  } = useApp();

  // Form States
  const [name, setName] = useState("");
  const [since, setSince] = useState("");

  const [type, setType] =
    useState<MemberNote["type"]>("Member");

  const [tag, setTag] =
    useState<MemberNote["tag"]>("Guitar");

  const [imageUrl, setImageUrl] = useState("");
  const [imageFileId, setImageFileId] = useState("");

  const [imageFile, setImageFile] = useState<File | null>(null);

  const [note, setNote] = useState("");

  // Status
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [initializedId, setInitializedId] = useState<string | null>(
    null
  );

  // =================================
  // Load Member
  // =================================

  useEffect(() => {
    let active = true;

    async function loadMember() {
      if (!id) {
        setError("Member ID မတွေ့ပါ။");
        setLoading(false);
        return;
      }

      if (initializedId === id) return;

      if (memberNotesLoading) return;

      const cachedMember = memberNotes.find(
        (item) => item.id === id
      );

      if (cachedMember) {
        setName(cachedMember.name);
        setSince(cachedMember.since);
        setType(cachedMember.type);
        setTag(cachedMember.tag);
        setImageUrl(cachedMember.imageUrl);
        setImageFileId(cachedMember.imageFileId ?? "");
        setNote(cachedMember.note);

        setInitializedId(id);
        setLoading(false);

        return;
      }

      try {
        const snapshot = await getDoc(
          doc(db, "memberNotes", id)
        );

        if (!active) return;

        if (!snapshot.exists()) {
          setError("Member ကို ရှာမတွေ့ပါ။");
          return;
        }

        const data = snapshot.data();

        const member: MemberNote = {
          id: snapshot.id,
          name: data.name ?? "",
          since: data.since ?? "",
          type: data.type ?? "Member",
          tag: data.tag ?? "Guitar",
          imageUrl: data.imageUrl ?? "",
          imageFileId: data.imageFileId ?? "",
          note: data.note ?? "",
          createdAt:
            data.createdAt instanceof Timestamp
              ? data.createdAt
              : null,
        };

        setName(member.name);
        setSince(member.since);
        setType(member.type);
        setTag(member.tag);
        setImageUrl(member.imageUrl);
        setImageFileId(member.imageFileId ?? "");
        setNote(member.note);

        setMemberNotes((current) => [
          ...current.filter((item) => item.id !== member.id),
          member,
        ]);

        setInitializedId(id);
      } catch (err) {
        console.error("Failed to load member:", err);

        if (active) {
          setError("Member ကို ဖတ်လို့မရပါ။");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadMember();

    return () => {
      active = false;
    };
  }, [
    id,
    memberNotes,
    memberNotesLoading,
    initializedId,
    setMemberNotes,
  ]);

  // =================================
  // ImageKit Upload
  // =================================

  async function uploadImage(file: File): Promise<UploadedImage> {
    const getImageKitAuth = httpsCallable<void, ImageKitAuth>(
      functions,
      "getImageKitAuth"
    );

    const result = await getImageKitAuth();

    const {
      token,
      expire,
      signature,
    } = result.data;

    const publicKey = import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY;

    if (!publicKey) {
      throw new Error(
        "ImageKit public key မသတ်မှတ်ရသေးပါ။"
      );
    }

    const formData = new FormData();

    formData.append("file", file);

    formData.append(
      "fileName",
      `member-${Date.now()}-${file.name}`
    );

    formData.append("publicKey", publicKey);
    formData.append("token", token);
    formData.append("expire", String(expire));
    formData.append("signature", signature);
    formData.append("useUniqueFileName", "true");

    const response = await fetch(
      "https://upload.imagekit.io/api/v1/files/upload",
      {
        method: "POST",
        body: formData,
      }
    );

    const data =
      (await response.json()) as ImageKitUploadResponse;

    if (!response.ok || !data.url || !data.fileId) {
      throw new Error(
        data.message || "Image upload မအောင်မြင်ပါ။"
      );
    }

    return {
      url: data.url,
      fileId: data.fileId,
    };
  }

  // =================================
  // Update Member
  // =================================

  async function handleUpdate(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!id) {
      setError("Member ID မတွေ့ပါ။");
      return;
    }

    if (!name.trim() || !since.trim()) {
      setError("အချက်အလက်အားလုံး ဖြည့်ပေးပါ။");
      return;
    }

    if (imageFile && !imageFile.type.startsWith("image/")) {
      setError("မှန်ကန်သော Image File ကို ရွေးပေးပါ။");
      return;
    }

    if (imageFile && imageFile.size > 15 * 1024 * 1024) {
      setError("ပုံအရွယ်အစား 15MB ထက်မကျော်ရပါ။");
      return;
    }

    setSaving(true);
    setError("");
    showLoading("LOADING");

    try {
      const memberRef = doc(db, "memberNotes", id);

      let nextImageUrl = imageUrl;
      let nextImageFileId = imageFileId;

      // Keep the previous image ID for deletion later.
      const oldImageFileId = imageFileId;

      // Upload new image only if selected
      if (imageFile) {
        const compressedImage = await compressImage(imageFile);

        console.log(
          "Original:",
          formatFileSize(imageFile.size)
        );

        console.log(
          "Compressed:",
          formatFileSize(compressedImage.size)
        );

        const uploaded = await uploadImage(compressedImage);

        nextImageUrl = uploaded.url;
        nextImageFileId = uploaded.fileId;
      }

      const updatedData = {
        name: name.trim(),
        since: since.trim(),
        type,
        tag,
        imageUrl: nextImageUrl,
        imageFileId: nextImageFileId,
        note: note.trim(),
      };

      // Update Firestore first
      await updateDoc(memberRef, updatedData);

      // Update Global Cache after Firestore succeeds
      setMemberNotes((current) =>
        current.map((member) =>
          member.id === id
            ? {
                ...member,
                ...updatedData,
              }
            : member
        )
      );

      // Delete old ImageKit image only after successful update
      let updateMessage = "Member Note Update Successfully!";

      if (
        imageFile &&
        oldImageFileId &&
        oldImageFileId !== nextImageFileId
      ) {
        try {
          const deleteOldImage = httpsCallable<
            { memberId: string; oldFileId: string },
            { success: boolean; message: string }
          >(
            functions,
            "deleteOldMemberImage"
          );

          await deleteOldImage({
            memberId: id,
            oldFileId: oldImageFileId,
          });

          console.log(
            "Old ImageKit image deleted successfully."
          );
        } catch (deleteError) {
          console.error(
            "Old image deletion failed:",
            deleteError
          );

          updateMessage =
            "Member Note updated, but the old image could not be deleted from ImageKit.";
        }
      }

      setGlobalMsg(updateMessage);

      navigate("/admin/membernotelist");
    } catch (err) {
      console.error("Failed to update member:", err);

      const message =
        err instanceof Error
          ? err.message
          : "Update လုပ်ရာတွင် အမှားဖြစ်သွားပါသည်။";

      setError(message);
      setGlobalMsg(message);
    } finally {
      setSaving(false);
      hideLoading();
    }
  }

  // =================================
  // Loading UI
  // =================================

  if (loading) {
    return (
      <main className="min-h-screen border-x-2 border-t-2 border-[#168bdb] bg-[#050505] px-5 py-8 text-white sm:px-10 md:px-16">
        <div className="mx-auto mt-[3rem] max-w-4xl text-neutral-500">
          Loading member...
        </div>
      </main>
    );
  }

  // =================================
  // Main UI
  // =================================

  return (
    <main className="min-h-screen border-x-2 border-t-2 border-[#168bdb] bg-[#050505] px-5 py-8 text-white sm:px-10 md:px-16">
      <div className="mx-auto mt-[3rem] max-w-4xl">

        {/* Back Button */}
        <button
          type="button"
          onClick={() => navigate("/admin/membernotelist")}
          className="mb-8 text-xl font-bold transition-opacity hover:opacity-70"
        >
          ← 戻す
        </button>

        {/* Header */}
        <header className="mb-10">
          <h1 className="text-xl font-black tracking-[3px] sm:text-2xl">
            UPDATE MEMBER NOTE
          </h1>

          <p className="mt-2 text-sm text-neutral-500">
            Edit member information
          </p>
        </header>

        {/* Error Message */}
        {error && (
          <div
            role="alert"
            className="mb-6 border border-red-900 bg-red-950/30 p-4 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {/* Form */}
        <form
          onSubmit={handleUpdate}
          className="space-y-7"
        >

          {/* Member Name */}
          <div>
            <label
              htmlFor="member-name"
              className="mb-2 block text-sm font-semibold text-neutral-300"
            >
              Member Name
            </label>

            <input
              id="member-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
              required
              className="w-full border border-[#292929] bg-[#090909] px-4 py-3 text-white outline-none transition focus:border-[#397ff0]"
              placeholder="Enter member name"
            />
          </div>

          {/* Since */}
          <div>
            <label
              htmlFor="member-since"
              className="mb-2 block text-sm font-semibold text-neutral-300"
            >
              Since
            </label>

            <input
              id="member-since"
              value={since}
              onChange={(e) => setSince(e.target.value)}
              required
              className="w-full border border-[#292929] bg-[#090909] px-4 py-3 text-white outline-none transition focus:border-[#397ff0]"
              placeholder="Enter joined date"
            />
          </div>

          {/* Position */}
          <div>
            <label
              htmlFor="member-type"
              className="mb-2 block text-sm font-semibold text-neutral-300"
            >
              Position
            </label>

            <select
              id="member-type"
              value={type}
              onChange={(e) =>
                setType(e.target.value as MemberNote["type"])
              }
              className="w-full border border-[#292929] bg-[#090909] px-4 py-3 text-white outline-none transition focus:border-[#397ff0]"
            >
              <option value="部長">部長</option>
              <option value="副部長">副部長</option>
              <option value="Member">Member</option>
            </select>
          </div>

          {/* Instrument */}
          <div>
            <label
              htmlFor="member-tag"
              className="mb-2 block text-sm font-semibold text-neutral-300"
            >
              Instrument
            </label>

            <select
              id="member-tag"
              value={tag}
              onChange={(e) =>
                setTag(e.target.value as MemberNote["tag"])
              }
              className="w-full border border-[#292929] bg-[#090909] px-4 py-3 text-white outline-none transition focus:border-[#397ff0]"
            >
              <option value="Guitar">Guitar</option>
              <option value="Piano">Piano</option>
              <option value="Drum">Drum</option>
              <option value="Vocalist">Vocalist</option>
            </select>
          </div>

          {/* Member Image */}
          <div>
            <label className="mb-3 block text-sm font-semibold text-neutral-300">
              Member Image
            </label>

            {/* Current Image Preview */}
            {imageUrl && (
              <img
                src={imageUrl}
                alt="Current member"
                className="mb-4 max-h-72 w-full border border-[#292929] object-contain"
              />
            )}

            {/* Image File Input */}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;

                if (file && file.size > 15 * 1024 * 1024) {
                  setError(
                    "ပုံအရွယ်အစား 15MB ထက်မကျော်ရပါ။"
                  );

                  e.target.value = "";
                  setImageFile(null);
                  return;
                }

                setError("");
                setImageFile(file);
              }}
              className="block w-full text-sm text-neutral-400 file:mr-4 file:border-0 file:bg-[#397ff0] file:px-4 file:py-2 file:font-semibold file:text-white hover:file:bg-blue-600"
            />

            {imageFile && (
              <div className="mt-2 text-xs text-[#55D9E8]">
                <p>Selected: {imageFile.name}</p>
                <p>Original size: {formatFileSize(imageFile.size)}</p>
              </div>
            )}

            <p className="mt-2 text-xs text-neutral-600">
              ပုံအသစ်မရွေးပါက လက်ရှိပုံကို ဆက်သုံးပါမည်.
              Maximum original image size: 15MB.
              Images will be optimized before uploading.
            </p>
          </div>

          {/* Member Note */}
          <div>
            <label
              htmlFor="member-note"
              className="mb-2 block text-sm font-semibold text-neutral-300"
            >
              Member Note
            </label>

            <textarea
              id="member-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={8}
              className="w-full resize-y border border-[#292929] bg-[#090909] px-4 py-3 text-white outline-none transition focus:border-[#397ff0]"
              placeholder="Write member note..."
            />
          </div>

          {/* Buttons */}
          <div className="flex flex-wrap gap-3 border-t border-[#292929] pt-6">

            <button
              type="submit"
              disabled={saving}
              className="bg-[#397ff0] px-6 py-3 text-sm font-bold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Updating..." : "Update Member"}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => navigate("/admin/membernotelist")}
              className="border border-[#292929] px-6 py-3 text-sm font-semibold text-neutral-300 transition hover:border-neutral-500 disabled:opacity-50"
            >
              Cancel
            </button>

          </div>

        </form>
      </div>
    </main>
  );
}
