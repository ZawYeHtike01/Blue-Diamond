import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  doc,
  getDoc,
  updateDoc,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "../../firebase/firebase";
import { useApp, type NewsItem } from "../App";

// =================================
// Types
// =================================

type ImageKitAuth = {
  token: string;
  expire: number;
  signature: string;
};

type ImageKitUploadResponse = {
  url?: string;
  fileId?: string;
  message?: string;
};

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

  const bitmap = await createImageBitmap(file);

  const ratio = Math.min(
    MAX_WIDTH / bitmap.width,
    MAX_HEIGHT / bitmap.height,
    1,
  );

  const width = Math.round(bitmap.width * ratio);
  const height = Math.round(bitmap.height * ratio);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");

  if (!context) {
    bitmap.close();
    throw new Error("Image compression failed.");
  }

  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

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
      QUALITY,
    );
  });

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

export default function NewsUpdate() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
  showLoading,
  hideLoading,
} = useApp();
  const {
    news,
    setNews,
    setGlobalMsg,
  } = useApp();

  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [author, setAuthor] = useState("");

  const [imageUrl, setImageUrl] = useState("");
  const [imageFileId, setImageFileId] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // =================================
  // Load News
  // =================================

  useEffect(() => {
    let active = true;

    async function loadNews() {
      if (!id) {
        setError("News ID မတွေ့ပါ။");
        setLoading(false);
        return;
      }

      const cachedNews = news.find((item) => item.id === id);

      if (cachedNews) {
        setTitle(cachedNews.title);
        setDetails(cachedNews.details);
        setAuthor(cachedNews.author);
        setImageUrl(cachedNews.imageUrl);
        setImageFileId(cachedNews.imageFileId ?? "");
        setLoading(false);
        return;
      }

      try {
        const snapshot = await getDoc(doc(db, "news", id));

        if (!active) return;

        if (!snapshot.exists()) {
          setError("News ကို ရှာမတွေ့ပါ။");
          return;
        }

        const data = snapshot.data();

        setTitle(data.title ?? "");
        setDetails(data.details ?? "");
        setAuthor(data.author ?? "");
        setImageUrl(data.imageUrl ?? "");
        setImageFileId(data.imageFileId ?? "");

        // Add fetched document to global cache.
        const cachedItem: NewsItem = {
          id: snapshot.id,
          title: data.title ?? "",
          details: data.details ?? "",
          author: data.author ?? "",
          authorUid: data.authorUid ?? "",
          imageUrl: data.imageUrl ?? "",
          imageFileId: data.imageFileId ?? "",
          createdAt:
            data.createdAt instanceof Timestamp
              ? data.createdAt.toDate()
              : null,
          updatedAt:
            data.updatedAt instanceof Timestamp
              ? data.updatedAt.toDate()
              : null,
        };

        setNews((current) =>
          current.some((item) => item.id === snapshot.id)
            ? current
            : [...current, cachedItem],
        );
      } catch (err) {
        console.error("Failed to load news:", err);

        if (active) {
          setError("News ကို ဖတ်လို့မရပါ။");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadNews();

    return () => {
      active = false;
    };
    // Intentionally load once per News ID.
  }, [id, setNews]);

  // =================================
  // Upload Image to ImageKit
  // =================================

  async function uploadImage(file: File): Promise<{
    url: string;
    fileId: string;
  }> {
    const getImageKitAuth = httpsCallable<void, ImageKitAuth>(
      functions,
      "getImageKitAuth",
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
        "ImageKit public key မသတ်မှတ်ရသေးပါ။",
      );
    }

    const formData = new FormData();

    formData.append("file", file);
    formData.append(
      "fileName",
      `news-${Date.now()}-${file.name}`,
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
      },
    );

    const data =
      (await response.json()) as ImageKitUploadResponse;

    if (!response.ok || !data.url || !data.fileId) {
      throw new Error(
        data.message || "Image upload မအောင်မြင်ပါ။",
      );
    }

    return {
      url: data.url,
      fileId: data.fileId,
    };
  }

  // =================================
  // Update News
  // =================================

  async function handleUpdate(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (!id) {
      setError("News ID မတွေ့ပါ။");
      return;
    }

    if (
      !title.trim() ||
      !details.trim() ||
      !author.trim()
    ) {
      setError("အချက်အလက်အားလုံး ဖြည့်ပေးပါ။");
      return;
    }

    if (
      imageFile &&
      !imageFile.type.startsWith("image/")
    ) {
      setError("မှန်ကန်သော Image File ကို ရွေးပေးပါ။");
      return;
    }

    if (
      imageFile &&
      imageFile.size > 5 * 1024 * 1024
    ) {
      setError("ပုံအရွယ်အစား 5MB ထက်မကျော်ရပါ။");
      return;
    }

    setSaving(true);
    setError("");
    showLoading("LOADING");
    try {
      const newsRef = doc(db, "news", id);

      let nextImageUrl = imageUrl;
      let nextImageFileId = imageFileId;

      // Keep previous file ID for deletion after Firestore update.
      const oldImageFileId = imageFileId;

      // No file selected = keep existing image.
      if (imageFile) {
        const compressedImage = await compressImage(imageFile);

        console.log(
          "News image original:",
          formatFileSize(imageFile.size),
        );

        console.log(
          "News image compressed:",
          formatFileSize(compressedImage.size),
        );

        const uploaded = await uploadImage(compressedImage);

        nextImageUrl = uploaded.url;
        nextImageFileId = uploaded.fileId;
      }

      // =================================
      // Update Firestore First
      // =================================

      await updateDoc(newsRef, {
        title: title.trim(),
        details: details.trim(),
        author: author.trim(),
        imageUrl: nextImageUrl,
        imageFileId: nextImageFileId,
        updatedAt: serverTimestamp(),
      });

      // =================================
      // Update Global Cache
      // =================================

      setNews((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                title: title.trim(),
                details: details.trim(),
                author: author.trim(),
                imageUrl: nextImageUrl,
                imageFileId: nextImageFileId,
                updatedAt: new Date(),
              }
            : item,
        ),
      );

      // =================================
      // Delete Old ImageKit Image
      // =================================

      let successMessage = "News ကို Update လုပ်ပြီးပါပြီ။";

      if (
        imageFile &&
        oldImageFileId &&
        oldImageFileId !== nextImageFileId
      ) {
        try {
          const deleteOldNewsImage = httpsCallable<
            {
              newsId: string;
              oldFileId: string;
            },
            {
              success: boolean;
              message: string;
            }
          >(
            functions,
            "deleteOldNewsImage",
          );

          await deleteOldNewsImage({
            newsId: id,
            oldFileId: oldImageFileId,
          });
        } catch (deleteError) {
          // Firestore already updated. Do not undo the new image.
          console.error(
            "Failed to delete old News image:",
            deleteError,
          );

          successMessage =
            "News ကို Update လုပ်ပြီးပါပြီ။ သို့သော် ပုံအဟောင်းကို ImageKit မှ ဖျက်မရသေးပါ။";
        }
      }

      setGlobalMsg({
        type: "success",
        message: successMessage,
      });

      navigate("/admin/newslist");
    } catch (err) {
      console.error("Failed to update news:", err);

      const message =
        err instanceof Error
          ? err.message
          : "Update လုပ်ရာတွင် အမှားဖြစ်သွားပါသည်။";

      setError(message);

      setGlobalMsg({
        type: "error",
        message,
      });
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
          Loading news...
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
        <button
          type="button"
          onClick={() => navigate("/admin/newslist")}
          className="mb-8 text-xl font-bold transition-opacity hover:opacity-70"
        >
          ← 戻す
        </button>

        <header className="mb-10">
          <h1 className="text-xl font-black tracking-[3px] sm:text-2xl">
            UPDATE NEWS
          </h1>

          <p className="mt-2 text-sm text-neutral-500">
            Edit your news article
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-6 border border-red-900 bg-red-950/30 p-4 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        <form
          onSubmit={handleUpdate}
          className="space-y-7"
        >
          {/* Title */}
          <div>
            <label
              htmlFor="news-title"
              className="mb-2 block text-sm font-semibold text-neutral-300"
            >
              Title
            </label>

            <input
              id="news-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              required
              className="w-full border border-[#292929] bg-[#090909] px-4 py-3 text-white outline-none transition focus:border-[#397ff0]"
              placeholder="Enter news title"
            />
          </div>

          {/* Author */}
          <div>
            <label
              htmlFor="news-author"
              className="mb-2 block text-sm font-semibold text-neutral-300"
            >
              Author
            </label>

            <input
              id="news-author"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              required
              className="w-full border border-[#292929] bg-[#090909] px-4 py-3 text-white outline-none transition focus:border-[#397ff0]"
              placeholder="Enter author name"
            />
          </div>

          {/* Details */}
          <div>
            <label
              htmlFor="news-details"
              className="mb-2 block text-sm font-semibold text-neutral-300"
            >
              Details
            </label>

            <textarea
              id="news-details"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              required
              rows={8}
              className="w-full resize-y border border-[#292929] bg-[#090909] px-4 py-3 text-white outline-none transition focus:border-[#397ff0]"
              placeholder="Write your news..."
            />
          </div>

          {/* News Image */}
          <div>
            <label className="mb-3 block text-sm font-semibold text-neutral-300">
              News Image
            </label>

            {imageUrl && (
              <img
                src={imageUrl}
                alt="Current news"
                className="mb-4 max-h-72 w-full border border-[#292929] object-contain"
              />
            )}

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;

                if (file && file.size > 5 * 1024 * 1024) {
                  setError("ပုံအရွယ်အစား 5MB ထက်မကျော်ရပါ။");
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
                <p>
                  Original size: {formatFileSize(imageFile.size)}
                </p>
              </div>
            )}

            <p className="mt-2 text-xs text-neutral-600">
              ပုံအသစ်မရွေးပါက လက်ရှိပုံကို ဆက်သုံးပါမည်။
              Maximum 5MB. Images will be optimized before uploading.
            </p>
          </div>

          {/* Buttons */}
          <div className="flex flex-wrap gap-3 border-t border-[#292929] pt-6">
            <button
              type="submit"
              disabled={saving}
              className="bg-[#397ff0] px-6 py-3 text-sm font-bold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Updating..." : "Update News"}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => navigate("/admin/newslist")}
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