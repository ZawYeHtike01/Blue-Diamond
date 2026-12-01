import {
  useCallback,
  useEffect,
  useState,
} from "react";

import Reveal from "../../Reveal";
import { motion, AnimatePresence } from "motion/react";

import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  type QueryDocumentSnapshot,
  type DocumentData,
} from "firebase/firestore";

import { db } from "../../../firebase/firebase";

// =================================
// Types
// =================================

interface GalleryImage {
  id: string;
  imageUrl: string;
  imageName: string;
  createdAt: Date | null;
}

const PAGE_SIZE = 30;

// =================================
// Map Firestore Document
// =================================

const mapGalleryDocument = (
  item: QueryDocumentSnapshot<DocumentData>,
): GalleryImage => {
  const data = item.data();

  return {
    id: item.id,
    imageUrl: data.imageUrl ?? "",
    imageName: data.imageName ?? "",
    createdAt: data.createdAt?.toDate?.() ?? null,
  };
};

// =================================
// Component
// =================================

export default function Gallery() {
  const [images, setImages] = useState<GalleryImage[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [hasMore, setHasMore] = useState(false);

  const [lastVisible, setLastVisible] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [selectedImage, setSelectedImage] =
    useState<GalleryImage | null>(null);

  const [error, setError] = useState("");

  // =================================
  // Initial Load - First 30 Images
  // =================================

  useEffect(() => {
    let active = true;

    const loadGallery = async () => {
      setLoading(true);
      setError("");

      try {
        const galleryQuery = query(
          collection(db, "gallery"),
          orderBy("createdAt", "desc"),
          limit(PAGE_SIZE),
        );

        const snapshot = await getDocs(galleryQuery);

        if (!active) return;

        const galleryImages = snapshot.docs.map(
          mapGalleryDocument,
        );

        setImages(galleryImages);

        setLastVisible(
          snapshot.docs[snapshot.docs.length - 1] ?? null,
        );

        setHasMore(snapshot.docs.length === PAGE_SIZE);
      } catch (err) {
        console.error("Gallery Load Error:", err);

        if (active) {
          setError("Unable to load gallery. Please try again.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadGallery();

    return () => {
      active = false;
    };
  }, []);

  // =================================
  // Load More - Next 30 Images
  // =================================

  const handleLoadMore = async () => {
    if (!lastVisible || loadingMore || !hasMore) return;

    setLoadingMore(true);
    setError("");

    try {
      const nextQuery = query(
        collection(db, "gallery"),
        orderBy("createdAt", "desc"),
        startAfter(lastVisible),
        limit(PAGE_SIZE),
      );

      const snapshot = await getDocs(nextQuery);

      const nextImages = snapshot.docs.map(
        mapGalleryDocument,
      );

      setImages((current) => {
        const existingIds = new Set(
          current.map((image) => image.id),
        );

        return [
          ...current,
          ...nextImages.filter(
            (image) => !existingIds.has(image.id),
          ),
        ];
      });

      if (snapshot.docs.length > 0) {
        setLastVisible(
          snapshot.docs[snapshot.docs.length - 1],
        );
      }

      setHasMore(snapshot.docs.length === PAGE_SIZE);
    } catch (err) {
      console.error("Load More Error:", err);

      setError(
        "Unable to load more photos. Please try again.",
      );
    } finally {
      setLoadingMore(false);
    }
  };

  // =================================
  // Lightbox Navigation
  // =================================

  const navigateImage = useCallback(
    (direction: number) => {
      if (!selectedImage || images.length === 0) return;

      const currentIndex = images.findIndex(
        (image) => image.id === selectedImage.id,
      );

      if (currentIndex < 0) return;

      const nextIndex =
        (currentIndex + direction + images.length) %
        images.length;

      setSelectedImage(images[nextIndex]);
    },
    [images, selectedImage],
  );

  // =================================
  // Keyboard Navigation
  // =================================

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
              {images.length.toString().padStart(2, "0")}
              {hasMore ? "+" : ""} PHOTOS
            </span>
          </div>
        </Reveal>
      </div>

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

      {/* Error State */}

      {!loading && error && (
        <div className="mx-6 border border-red-500/30 bg-red-500/10 px-5 py-8 text-center text-sm text-red-400 md:mx-16">
          {error}

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="ml-3 underline"
          >
            Reload
          </button>
        </div>
      )}

      {/* Empty State */}

      {!loading && !error && images.length === 0 && (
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

                {/* Image Number */}

                <span className="pointer-events-none absolute bottom-3 left-3 text-[10px] font-bold tracking-widest text-white opacity-0 transition-opacity group-hover:opacity-100">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
            </Reveal>
          ))}
        </div>
      )}

      {/* Load More */}

      {!loading && images.length > 0 && hasMore && (
        <div className="flex justify-center px-6 py-12 md:px-16">
          <button
            type="button"
            onClick={() => void handleLoadMore()}
            disabled={loadingMore}
            className="group inline-flex min-w-52 items-center justify-center gap-3 border border-foreground/30 px-8 py-4 text-xs font-bold tracking-[0.25em] text-foreground transition duration-300 hover:border-primary hover:bg-primary hover:text-primary-foreground disabled:cursor-wait disabled:opacity-60"
            style={{
              fontFamily: "'Barlow Condensed', sans-serif",
            }}
          >
            {loadingMore ? "LOADING..." : "MORE PHOTOS"}

            {!loadingMore && (
              <span aria-hidden="true">↓</span>
            )}
          </button>
        </div>
      )}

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
            {/* Close */}

            <button
              type="button"
              onClick={() => setSelectedImage(null)}
              aria-label="Close image viewer"
              className="absolute right-6 top-5 z-10 text-4xl text-white/70 transition hover:text-white"
            >
              ×
            </button>

            {/* Previous */}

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

            {/* Selected Image */}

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
                alt={
                  selectedImage.imageName || "Gallery photo"
                }
                className="max-h-[78vh] max-w-full object-contain"
              />

              <p className="mt-4 text-center text-[10px] tracking-[0.3em] text-white/60">
                {images.findIndex(
                  (image) => image.id === selectedImage.id,
                ) + 1}{" "}
                / {images.length}
              </p>
            </motion.div>

            {/* Next */}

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