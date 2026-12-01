import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";

import Reveal from "../Reveal";
import { motion, AnimatePresence } from "motion/react";

import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  type QueryDocumentSnapshot,
  type DocumentData,
} from "firebase/firestore";

import { httpsCallable } from "firebase/functions";

import { db, functions } from "../../firebase/firebase";
import { useApp } from "../App";

// =================================
// Types
// =================================

interface GalleryImage {
  id: string;
  imageUrl: string;
  imageFileId: string;
  imageName: string;
  uploadedBy: string;
  createdAt: Date | null;
}

interface ImageKitAuth {
  token: string;
  expire: number;
  signature: string;
}

interface ImageKitUploadResponse {
  url?: string;
  fileId?: string;
  name?: string;
  message?: string;
}

const PAGE_SIZE = 15;

const mapGalleryDocument = (
  item: QueryDocumentSnapshot<DocumentData>,
): GalleryImage => {
  const data = item.data();

  return {
    id: item.id,
    imageUrl: data.imageUrl ?? "",
    imageFileId: data.imageFileId ?? "",
    imageName: data.imageName ?? "",
    uploadedBy: data.uploadedBy ?? "",
    createdAt: data.createdAt?.toDate?.() ?? null,
  };
};

// =================================
// Image Compression
// =================================

const compressImage = async (file: File): Promise<File> => {
  const MAX_WIDTH = 1600;
  const MAX_HEIGHT = 1600;
  const QUALITY = 0.88;

  const bitmap = await createImageBitmap(file);

  const ratio = Math.min(
    MAX_WIDTH / bitmap.width,
    MAX_HEIGHT / bitmap.height,
    1,
  );

  const canvas = document.createElement("canvas");

  canvas.width = Math.round(bitmap.width * ratio);
  canvas.height = Math.round(bitmap.height * ratio);

  const context = canvas.getContext("2d");

  if (!context) {
    bitmap.close();
    throw new Error("Image compression failed.");
  }

  context.drawImage(
    bitmap,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error("Unable to compress image."));
        }
      },
      "image/webp",
      QUALITY,
    );
  });

  // Use the original if WebP is larger.
  if (blob.size >= file.size) {
    return file;
  }

  return new File(
    [blob],
    `${file.name.replace(/\.[^/.]+$/, "")}.webp`,
    {
      type: "image/webp",
      lastModified: Date.now(),
    },
  );
};

// =================================
// Component
// =================================

export default function ImageGalleryAdmin() {
  const { user } = useApp();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [images, setImages] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [lastVisible, setLastVisible] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [selectedImage, setSelectedImage] =
    useState<GalleryImage | null>(null);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<GalleryImage | null>(null);

  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadMessage, setUploadMessage] = useState("");

  const [notice, setNotice] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // =================================
  // Firestore Pagination (30 images per page)
  // =================================

  useEffect(() => {
    let active = true;

    const loadInitialImages = async () => {
      setLoading(true);

      try {
        const firstPageQuery = query(
          collection(db, "gallery"),
          orderBy("createdAt", "desc"),
          limit(PAGE_SIZE),
        );

        const snapshot = await getDocs(firstPageQuery);
        if (!active) return;

        setImages(snapshot.docs.map(mapGalleryDocument));
        setLastVisible(snapshot.docs[snapshot.docs.length - 1] ?? null);
        setHasMore(snapshot.docs.length === PAGE_SIZE);
      } catch (error) {
        console.error("Gallery Initial Load Error:", error);

        if (active) {
          setNotice({
            type: "error",
            message: "Gallery ကို ဖတ်လို့မရပါ။",
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadInitialImages();

    return () => {
      active = false;
    };
  }, []);

  const handleLoadMore = async () => {
    if (!lastVisible || loadingMore || !hasMore) return;

    setLoadingMore(true);

    try {
      const nextPageQuery = query(
        collection(db, "gallery"),
        orderBy("createdAt", "desc"),
        startAfter(lastVisible),
        limit(PAGE_SIZE),
      );

      const snapshot = await getDocs(nextPageQuery);
      const nextImages = snapshot.docs.map(mapGalleryDocument);

      setImages((current) => {
        const existingIds = new Set(current.map((image) => image.id));
        return [
          ...current,
          ...nextImages.filter((image) => !existingIds.has(image.id)),
        ];
      });

      setLastVisible(snapshot.docs[snapshot.docs.length - 1] ?? lastVisible);
      setHasMore(snapshot.docs.length === PAGE_SIZE);
    } catch (error) {
      console.error("Gallery Load More Error:", error);
      setNotice({
        type: "error",
        message: "နောက်ထပ်ပုံများကို ဖတ်လို့မရပါ။ ထပ်ကြိုးစားကြည့်ပါ။",
      });
    } finally {
      setLoadingMore(false);
    }
  };

  // =================================
  // Clear Preview URLs
  // =================================

  useEffect(() => {
    return () => {
      previewUrls.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, [previewUrls]);

  // =================================
  // Select Images
  // =================================

  const handleSelectFiles = (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files ?? []);

    if (!files.length) return;

    setNotice(null);

    const validFiles: File[] = [];
    const invalidFiles: string[] = [];

    files.forEach((file) => {
      if (!file.type.startsWith("image/")) {
        invalidFiles.push(file.name);
        return;
      }

      if (file.size > 10 * 1024 * 1024) {
        invalidFiles.push(`${file.name} (over 10MB)`);
        return;
      }

      validFiles.push(file);
    });

    if (invalidFiles.length > 0) {
      setNotice({
        type: "error",
        message: `ကျော်လွန်နေသော သို့မဟုတ် မမှန်ကန်သော ဖိုင်များ: ${invalidFiles.join(", ")}`,
      });
    }

    if (validFiles.length === 0) {
      event.target.value = "";
      return;
    }

    setSelectedFiles(validFiles);

    const urls = validFiles.map((file) =>
      URL.createObjectURL(file),
    );

    setPreviewUrls(urls);
    setShowUploadModal(true);
  };

  // =================================
  // Remove Selected Preview
  // =================================

  const removeSelectedFile = (index: number) => {
    setSelectedFiles((current) =>
      current.filter((_, i) => i !== index),
    );

    setPreviewUrls((current) => {
      const removedUrl = current[index];

      if (removedUrl) {
        URL.revokeObjectURL(removedUrl);
      }

      return current.filter((_, i) => i !== index);
    });
  };

  // =================================
  // Upload One Image
  // =================================

  const uploadOneImage = async (
    file: File,
  ): Promise<{
    url: string;
    fileId: string;
    name: string;
  }> => {
    const compressedFile = await compressImage(file);

    const getImageKitAuth = httpsCallable<
      Record<string, never>,
      ImageKitAuth
    >(functions, "getImageKitAuth");

    const authResult = await getImageKitAuth({});
    const { token, expire, signature } = authResult.data;

    const publicKey = import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY;

    if (!publicKey) {
      throw new Error(
        "VITE_IMAGEKIT_PUBLIC_KEY ကို သတ်မှတ်ထားခြင်းမရှိပါ။",
      );
    }

    const formData = new FormData();

    formData.append("file", compressedFile);
    formData.append(
      "fileName",
      `gallery-${Date.now()}-${compressedFile.name}`,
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

    const result =
      (await response.json()) as ImageKitUploadResponse;

    if (!response.ok || !result.url || !result.fileId) {
      throw new Error(
        result.message || "ImageKit Upload မအောင်မြင်ပါ။",
      );
    }

    return {
      url: result.url,
      fileId: result.fileId,
      name: result.name || compressedFile.name,
    };
  };  // =================================
  // Upload Multiple Images
  // =================================

  const handleUpload = async () => {
    if (!user || selectedFiles.length === 0 || uploading) {
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setNotice(null);

    let uploadedCount = 0;
    const failedFiles: string[] = [];

    try {
      for (let index = 0; index < selectedFiles.length; index++) {
        const file = selectedFiles[index];

        setUploadMessage(
          `UPLOADING ${index + 1} / ${selectedFiles.length}`,
        );

        try {
          const uploaded = await uploadOneImage(file);

          const newDoc = await addDoc(collection(db, "gallery"), {
            imageUrl: uploaded.url,
            imageFileId: uploaded.fileId,
            imageName: uploaded.name,
            uploadedBy: user.uid,
            createdAt: serverTimestamp(),
          });

          setImages((current) => [
            {
              id: newDoc.id,
              imageUrl: uploaded.url,
              imageFileId: uploaded.fileId,
              imageName: uploaded.name,
              uploadedBy: user.uid,
              createdAt: new Date(),
            },
            ...current,
          ]);

          uploadedCount++;
        } catch (error) {
          console.error(
            `Failed to upload ${file.name}:`,
            error,
          );

          failedFiles.push(file.name);
        }

        setUploadProgress(
          Math.round(((index + 1) / selectedFiles.length) * 100),
        );
      }

      if (uploadedCount > 0 && failedFiles.length === 0) {
        setNotice({
          type: "success",
          message: `${uploadedCount} ပုံ Upload အောင်မြင်ပါပြီ။`,
        });
      } else if (uploadedCount > 0) {
        setNotice({
          type: "error",
          message: `${uploadedCount} ပုံတင်ပြီး၊ ${failedFiles.length} ပုံ မအောင်မြင်ပါ။`,
        });
      } else {
        setNotice({
          type: "error",
          message: "ပုံများ Upload မအောင်မြင်ပါ။",
        });
      }

      if (uploadedCount > 0) {
        setSelectedFiles([]);
        setPreviewUrls([]);
        setShowUploadModal(false);

        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    } finally {
      setUploading(false);
      setUploadMessage("");
    }
  };

  // =================================
  // Delete Gallery Image
  // =================================

  const handleDelete = async () => {
    if (!deleteTarget || !user || deleting) return;

    setDeleting(true);
    setNotice(null);

    try {
      const deleteGalleryImage = httpsCallable<
        { galleryId: string },
        { success: boolean }
      >(functions, "deleteGalleryImage");

      await deleteGalleryImage({
        galleryId: deleteTarget.id,
      });

      setImages((current) =>
        current.filter((image) => image.id !== deleteTarget.id),
      );

      if (selectedImage?.id === deleteTarget.id) {
        setSelectedImage(null);
      }

      setDeleteTarget(null);

      setNotice({
        type: "success",
        message: "ပုံကို Gallery မှ ဖျက်ပြီးပါပြီ။",
      });
    } catch (error) {
      console.error("Gallery Delete Error:", error);

      setNotice({
        type: "error",
        message: "ပုံဖျက်ရာတွင် အမှားဖြစ်သွားပါသည်။",
      });
    } finally {
      setDeleting(false);
    }
  };

  // =================================
  // Lightbox Navigation
  // =================================

  const navigateImage = useCallback(
    (direction: number) => {
      if (!selectedImage || images.length === 0) return;

      const currentIndex = images.findIndex(
        (item) => item.id === selectedImage.id,
      );

      if (currentIndex < 0) return;

      const nextIndex =
        (currentIndex + direction + images.length) %
        images.length;

      setSelectedImage(images[nextIndex]);
    },
    [images, selectedImage],
  );

  useEffect(() => {
    if (!selectedImage) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedImage(null);
      }

      if (event.key === "ArrowRight") {
        navigateImage(1);
      }

      if (event.key === "ArrowLeft") {
        navigateImage(-1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedImage, navigateImage]);

  // =================================
  // Grid Layout
  // =================================

  const getGridClass = (index: number) => {
    const pattern = index % 5;

    switch (pattern) {
      case 0:
        return "row-span-2 aspect-[2/3] md:aspect-auto";

      case 1:
        return "col-span-2 aspect-video";

      case 4:
        return "col-span-2 aspect-video";

      default:
        return "aspect-square";
    }
  };

  // =================================
  // UI
  // =================================

  return (
    <>
      {/* Gallery Header */}
      <div className="px-6 md:px-16">
        <Reveal>
          <div className="mb-4 flex items-center gap-5">
            <div
              className="text-[11px] uppercase tracking-[0.35em] text-primary"
              style={{
                fontFamily: "'Barlow Condensed', sans-serif",
                fontWeight: 700,
              }}
            >
              GALLERY
            </div>

            <div className="h-px flex-1 bg-border" />

            {user && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-block cursor-pointer border border-foreground/30 bg-transparent px-4 py-3 text-sm font-bold uppercase tracking-widest text-foreground transition-colors duration-200 hover:border-primary hover:text-primary"
                style={{
                  fontFamily: "'Barlow Condensed', sans-serif",
                }}
              >
                + Add
              </button>
            )}
          </div>

          <div className="mb-12 flex items-end justify-between gap-4">
            <h2
              className="text-5xl font-black uppercase leading-none text-foreground md:text-7xl"
              style={{
                fontFamily: "'Big Shoulders Display', sans-serif",
              }}
            >
              PHOTOS
            </h2>

            <span className="mb-1 text-xs tracking-widest text-muted-foreground">
              {images.length.toString().padStart(2, "0")}{hasMore ? "+" : ""} PHOTOS
            </span>
          </div>
        </Reveal>
      </div>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleSelectFiles}
        className="hidden"
      />

      {/* Notice */}
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`mx-6 mb-5 border px-4 py-3 text-sm md:mx-16 ${
              notice.type === "success"
                ? "border-blue-500/30 bg-blue-500/10 text-blue-400"
                : "border-red-500/30 bg-red-500/10 text-red-400"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <span>{notice.message}</span>

              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Close message"
                className="text-lg"
              >
                ×
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Loading State */}
      {loading && (
        <div className="grid grid-cols-2 gap-1 md:grid-cols-4">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className={`animate-pulse bg-muted ${
                index === 0
                  ? "row-span-2 aspect-[2/3]"
                  : index === 1 || index === 4
                    ? "col-span-2 aspect-video"
                    : "aspect-square"
              }`}
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && images.length === 0 && (
        <div className="mx-6 border border-border px-5 py-20 text-center md:mx-16">
          <div className="mb-5 text-4xl text-primary">◇</div>

          <h3
            className="text-2xl font-black uppercase tracking-wider text-foreground"
            style={{
              fontFamily: "'Big Shoulders Display', sans-serif",
            }}
          >
            NO PHOTOS YET
          </h3>

          <p className="mt-3 text-sm text-muted-foreground">
            Our memories will appear here.
          </p>

          {user && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-7 border border-primary px-6 py-3 text-xs font-bold tracking-widest text-primary transition hover:bg-primary hover:text-primary-foreground"
            >
              + ADD FIRST PHOTO
            </button>
          )}
        </div>
      )}

      {/* Gallery Grid */}
      {!loading && images.length > 0 && (
        <div className="grid grid-cols-2 gap-1 md:grid-cols-4">
          {images.map((image, index) => (
            <Reveal
              key={image.id}
              className={`${getGridClass(index)} group relative overflow-hidden bg-muted`}
              delay={(index % 5) * 0.05}
            >
              <div className="relative h-full w-full overflow-hidden">
                <motion.img
                  src={image.imageUrl}
                  alt={image.imageName || "Blue Diamond Gallery"}
                  loading="lazy"
                  whileHover={{ scale: 1.05 }}
                  transition={{ duration: 0.5 }}
                  onClick={() => setSelectedImage(image)}
                  className="h-full w-full cursor-zoom-in object-cover opacity-80 transition-all duration-500 hover:opacity-100"
                />

                {/* Hover Overlay */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

                {/* Delete Button */}
                {user && (
                  <button
                    type="button"
                    aria-label="Delete photo"
                    onClick={() => setDeleteTarget(image)}
                    className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center border border-white/30 bg-black/70 text-white opacity-100 transition hover:border-red-500 hover:bg-red-600 md:opacity-0 md:group-hover:opacity-100"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 6h18" />
                      <path d="M8 6V4h8v2" />
                      <path d="m19 6-1 14H6L5 6" />
                      <path d="M10 11v5M14 11v5" />
                    </svg>
                  </button>
                )}

                {/* Image Number */}
                <span className="pointer-events-none absolute bottom-3 left-3 text-[10px] font-bold tracking-widest text-white opacity-0 transition-opacity group-hover:opacity-100">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
            </Reveal>
          ))}
        </div>
      )}      {/* Load More */}
      {!loading && images.length > 0 && hasMore && (
        <div className="flex justify-center px-6 py-12 md:px-16">
          <button
            type="button"
            onClick={() => void handleLoadMore()}
            disabled={loadingMore}
            className="group inline-flex min-w-52 items-center justify-center gap-3 border border-foreground/30 px-8 py-4 text-xs font-bold tracking-[0.25em] text-foreground transition duration-300 hover:border-primary hover:bg-primary hover:text-primary-foreground disabled:cursor-wait disabled:opacity-60"
            style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
          >
            {loadingMore ? "LOADING..." : "MORE PHOTOS"}
            {!loadingMore && <span aria-hidden="true">↓</span>}
          </button>
        </div>
      )}

      {/* ================================= */}
      {/* Upload Preview Modal */}
      {/* ================================= */}

      <AnimatePresence>
        {showUploadModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
            onClick={(event) => {
              if (
                event.target === event.currentTarget &&
                !uploading
              ) {
                setShowUploadModal(false);
                setSelectedFiles([]);
                setPreviewUrls([]);
              }
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20 }}
              className="max-h-[90vh] w-full max-w-3xl overflow-y-auto border border-border bg-background p-5 md:p-8"
            >
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold tracking-[0.3em] text-primary">
                    GALLERY MANAGEMENT
                  </p>

                  <h3
                    className="mt-2 text-3xl font-black uppercase text-foreground"
                    style={{
                      fontFamily: "'Big Shoulders Display', sans-serif",
                    }}
                  >
                    ADD PHOTOS
                  </h3>
                </div>

                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    setShowUploadModal(false);
                    setSelectedFiles([]);
                    setPreviewUrls([]);
                  }}
                  className="text-2xl text-muted-foreground transition hover:text-foreground disabled:opacity-30"
                >
                  ×
                </button>
              </div>

              <p className="mb-5 text-sm text-muted-foreground">
                {selectedFiles.length} photos selected · Maximum 10MB per image
              </p>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {previewUrls.map((url, index) => (
                  <div
                    key={`${url}-${index}`}
                    className="group relative aspect-square overflow-hidden bg-muted"
                  >
                    <img
                      src={url}
                      alt={`Preview ${index + 1}`}
                      className="h-full w-full object-cover"
                    />

                    {!uploading && (
                      <button
                        type="button"
                        onClick={() => removeSelectedFile(index)}
                        aria-label="Remove selected photo"
                        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center bg-black/80 text-white transition hover:bg-red-600"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {uploading && (
                <div className="mt-7">
                  <div className="mb-2 flex justify-between text-xs font-bold tracking-widest">
                    <span className="text-primary">
                      {uploadMessage}
                    </span>

                    <span className="text-foreground">
                      {uploadProgress}%
                    </span>
                  </div>

                  <div className="h-1.5 overflow-hidden bg-muted">
                    <motion.div
                      className="h-full bg-primary"
                      initial={{ width: 0 }}
                      animate={{
                        width: `${uploadProgress}%`,
                      }}
                      transition={{ duration: 0.25 }}
                    />
                  </div>
                </div>
              )}

              <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    setShowUploadModal(false);
                    setSelectedFiles([]);
                    setPreviewUrls([]);
                  }}
                  className="border border-border px-6 py-3 text-xs font-bold tracking-widest text-foreground transition hover:border-primary disabled:opacity-40"
                >
                  CANCEL
                </button>

                <button
                  type="button"
                  disabled={
                    uploading || selectedFiles.length === 0
                  }
                  onClick={() => void handleUpload()}
                  className="bg-primary px-7 py-3 text-xs font-bold tracking-widest text-primary-foreground transition hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {uploading
                    ? "UPLOADING..."
                    : `UPLOAD ${selectedFiles.length} PHOTOS →`}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================= */}
      {/* Delete Confirmation Modal */}
      {/* ================================= */}

      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 p-5 backdrop-blur-sm"
            onClick={(event) => {
              if (
                event.target === event.currentTarget &&
                !deleting
              ) {
                setDeleteTarget(null);
              }
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 15 }}
              className="w-full max-w-sm border border-border bg-background p-6"
            >
              <p className="text-[10px] font-bold tracking-[0.3em] text-red-400">
                DELETE PHOTO
              </p>

              <h3
                className="mt-3 text-3xl font-black uppercase text-foreground"
                style={{
                  fontFamily: "'Big Shoulders Display', sans-serif",
                }}
              >
                ARE YOU SURE?
              </h3>

              <img
                src={deleteTarget.imageUrl}
                alt="Selected photo to delete"
                className="mt-5 aspect-video w-full object-cover opacity-80"
              />

              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                ဒီပုံကို Gallery နဲ့ ImageKit နှစ်ခုလုံးကနေ ဖျက်မှာဖြစ်ပါတယ်။
                ဒီလုပ်ဆောင်ချက်ကို ပြန်ပြင်လို့မရပါ။
              </p>

              <div className="mt-7 flex gap-3">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="flex-1 border border-border px-4 py-3 text-xs font-bold tracking-widest text-foreground transition hover:border-primary disabled:opacity-40"
                >
                  CANCEL
                </button>

                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDelete()}
                  className="flex-1 bg-red-600 px-4 py-3 text-xs font-bold tracking-widest text-white transition hover:bg-red-700 disabled:opacity-40"
                >
                  {deleting ? "DELETING..." : "DELETE"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================= */}
      {/* Full Screen Lightbox */}
      {/* ================================= */}

      <AnimatePresence>
        {selectedImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/95 p-4 backdrop-blur-md"
            onClick={() => setSelectedImage(null)}
          >
            <button
              type="button"
              onClick={() => setSelectedImage(null)}
              aria-label="Close image viewer"
              className="absolute right-6 top-5 z-10 text-4xl text-white/70 transition hover:text-white"
            >
              ×
            </button>

            <button
              type="button"
              aria-label="Previous image"
              onClick={(event) => {
                event.stopPropagation();
                navigateImage(-1);
              }}
              className="absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-white/20 bg-black/40 text-2xl text-white transition hover:border-primary hover:text-primary md:left-8"
            >
              ‹
            </button>

            <motion.div
              key={selectedImage.id}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="flex max-h-[85vh] max-w-[85vw] flex-col items-center"
              onClick={(event) => event.stopPropagation()}
            >
              <img
                src={selectedImage.imageUrl}
                alt={selectedImage.imageName || "Gallery photo"}
                className="max-h-[78vh] max-w-full object-contain"
              />

              <p className="mt-4 text-center text-[10px] tracking-[0.3em] text-white/60">
                {images.findIndex(
                  (item) => item.id === selectedImage.id,
                ) + 1}{" "}
                / {images.length}
              </p>
            </motion.div>

            <button
              type="button"
              aria-label="Next image"
              onClick={(event) => {
                event.stopPropagation();
                navigateImage(1);
              }}
              className="absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-white/20 bg-black/40 text-2xl text-white transition hover:border-primary hover:text-primary md:right-8"
            >
              ›
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}