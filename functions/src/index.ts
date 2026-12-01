import {setGlobalOptions} from "firebase-functions";
import {
  onCall,
  HttpsError,
} from "firebase-functions/v2/https";
import {defineSecret} from "firebase-functions/params";
import {initializeApp} from "firebase-admin/app";
import {getFirestore} from "firebase-admin/firestore";
import {
  randomUUID,
  createHmac,
} from "node:crypto";

initializeApp();

setGlobalOptions({
  maxInstances: 10,
});

const imageKitPrivateKey = defineSecret(
  "IMAGEKIT_PRIVATE_KEY"
);

// =================================
// ImageKit Upload Authentication
// =================================

export const getImageKitAuth = onCall(
  {
    secrets: [imageKitPrivateKey],
    maxInstances: 5,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in first."
      );
    }

    const privateKey = imageKitPrivateKey.value();

    if (!privateKey || !privateKey.trim()) {
      throw new HttpsError(
        "internal",
        "ImageKit private key is not configured."
      );
    }

    const token = randomUUID();

    const expire =
      Math.floor(Date.now() / 1000) + 30 * 60;

    const signature = createHmac("sha1", privateKey)
      .update(token + expire)
      .digest("hex");

    return {
      token,
      expire,
      signature,
    };
  }
);

// =================================
// Delete Old News Image Only
// =================================

export const deleteOldNewsImage = onCall(
  {
    secrets: [imageKitPrivateKey],
    maxInstances: 5,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in first."
      );
    }

    const {newsId, oldFileId} = request.data ?? {};

    if (
      typeof newsId !== "string" ||
      !newsId.trim() ||
      typeof oldFileId !== "string" ||
      !oldFileId.trim()
    ) {
      throw new HttpsError(
        "invalid-argument",
        "News ID and old image file ID are required."
      );
    }

    try {
      const adminDb = getFirestore();
      const newsRef = adminDb.collection("news").doc(newsId);
      const snapshot = await newsRef.get();

      if (!snapshot.exists) {
        throw new HttpsError(
          "not-found",
          "News not found."
        );
      }

      const currentFileId = snapshot.data()?.imageFileId;

      // Never delete a file that is still referenced by this News document.
      if (currentFileId === oldFileId) {
        throw new HttpsError(
          "failed-precondition",
          "The old image is still being used."
        );
      }

      const privateKey = imageKitPrivateKey.value();

      if (!privateKey || !privateKey.trim()) {
        throw new HttpsError(
          "internal",
          "ImageKit private key is not configured."
        );
      }

      const basicAuth = Buffer.from(
        `${privateKey}:`
      ).toString("base64");

      const response = await fetch(
        `https://api.imagekit.io/v1/files/${encodeURIComponent(oldFileId)}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Basic ${basicAuth}`,
          },
        }
      );

      // Treat an already deleted file as success.
      if (!response.ok && response.status !== 404) {
        const errorText = await response.text();

        console.error(
          "ImageKit Old News Image Delete Error:",
          response.status,
          errorText
        );

        throw new HttpsError(
          "internal",
          "Failed to delete old News image."
        );
      }

      return {
        success: true,
        message: "Old News image deleted successfully.",
      };
    } catch (error) {
      console.error(
        "Delete Old News Image Error:",
        error
      );

      if (error instanceof HttpsError) {
        throw error;
      }

      throw new HttpsError(
        "internal",
        "Failed to delete old News image."
      );
    }
  }
);

// =================================
// Delete News + ImageKit Image
// =================================

export const deleteNewsWithImage = onCall(
  {
    secrets: [imageKitPrivateKey],
    maxInstances: 5,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in first."
      );
    }

    const newsId = request.data?.newsId;

    if (
      typeof newsId !== "string" ||
      !newsId.trim()
    ) {
      throw new HttpsError(
        "invalid-argument",
        "News ID is required."
      );
    }

    try {
      const adminDb = getFirestore();
      const newsRef = adminDb.collection("news").doc(newsId);
      const snapshot = await newsRef.get();

      if (!snapshot.exists) {
        throw new HttpsError(
          "not-found",
          "News not found."
        );
      }

      const imageFileId = snapshot.data()?.imageFileId;

      // Delete ImageKit image first.
      if (
        typeof imageFileId === "string" &&
        imageFileId.trim()
      ) {
        const privateKey = imageKitPrivateKey.value();

        if (!privateKey || !privateKey.trim()) {
          throw new HttpsError(
            "internal",
            "ImageKit private key is not configured."
          );
        }

        const basicAuth = Buffer.from(
          `${privateKey}:`
        ).toString("base64");

        const response = await fetch(
          `https://api.imagekit.io/v1/files/${encodeURIComponent(imageFileId)}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Basic ${basicAuth}`,
            },
          }
        );

        // Do not delete the Firestore News document if ImageKit deletion fails.
        if (!response.ok && response.status !== 404) {
          const errorText = await response.text();

          console.error(
            "ImageKit News Delete Error:",
            response.status,
            errorText
          );

          throw new HttpsError(
            "internal",
            "ImageKit image deletion failed. News was not deleted."
          );
        }
      }

      await newsRef.delete();

      return {
        success: true,
        message: "News deleted successfully.",
      };
    } catch (error) {
      console.error(
        "Delete News Error:",
        error
      );

      if (error instanceof HttpsError) {
        throw error;
      }

      throw new HttpsError(
        "internal",
        "Failed to delete News."
      );
    }
  }
);

// =================================
// Delete Old Member Image Only
// =================================

export const deleteOldMemberImage = onCall(
  {
    secrets: [imageKitPrivateKey],
    maxInstances: 5,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in first."
      );
    }

    const {memberId, oldFileId} = request.data ?? {};

    if (
      typeof memberId !== "string" ||
      !memberId.trim() ||
      typeof oldFileId !== "string" ||
      !oldFileId.trim()
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Member ID and old image file ID are required."
      );
    }

    try {
      const adminDb = getFirestore();

      const memberRef = adminDb
        .collection("memberNotes")
        .doc(memberId);

      const memberSnapshot = await memberRef.get();

      if (!memberSnapshot.exists) {
        throw new HttpsError(
          "not-found",
          "Member Note not found."
        );
      }

      const currentFileId =
        memberSnapshot.data()?.imageFileId;

      if (currentFileId === oldFileId) {
        throw new HttpsError(
          "failed-precondition",
          "The old image is still being used by this member."
        );
      }

      const privateKey = imageKitPrivateKey.value();

      if (!privateKey || !privateKey.trim()) {
        throw new HttpsError(
          "internal",
          "ImageKit private key is not configured."
        );
      }

      const basicAuth = Buffer.from(
        `${privateKey}:`
      ).toString("base64");

      const response = await fetch(
        `https://api.imagekit.io/v1/files/${encodeURIComponent(oldFileId)}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Basic ${basicAuth}`,
          },
        }
      );

      if (!response.ok && response.status !== 404) {
        const errorText = await response.text();

        console.error(
          "ImageKit Old Member Image Delete Error:",
          response.status,
          errorText
        );

        throw new HttpsError(
          "internal",
          "Failed to delete the old ImageKit image."
        );
      }

      return {
        success: true,
        message: "Old image deleted successfully.",
      };
    } catch (error) {
      console.error(
        "Delete Old Member Image Error:",
        error
      );

      if (error instanceof HttpsError) {
        throw error;
      }

      throw new HttpsError(
        "internal",
        "Failed to delete old member image."
      );
    }
  }
);

// =================================
// Delete Member Note + ImageKit Image
// =================================

export const deleteMemberNote = onCall(
  {
    secrets: [imageKitPrivateKey],
    maxInstances: 5,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in first."
      );
    }

    const memberId = request.data?.memberId;

    if (
      typeof memberId !== "string" ||
      !memberId.trim()
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Member ID is required."
      );
    }

    try {
      const adminDb = getFirestore();

      const memberRef = adminDb
        .collection("memberNotes")
        .doc(memberId);

      const memberSnapshot = await memberRef.get();

      if (!memberSnapshot.exists) {
        throw new HttpsError(
          "not-found",
          "Member Note not found."
        );
      }

      const memberData = memberSnapshot.data();
      const imageFileId = memberData?.imageFileId;

      // Delete ImageKit image first.
      if (
        typeof imageFileId === "string" &&
        imageFileId.trim()
      ) {
        const privateKey = imageKitPrivateKey.value();

        if (!privateKey || !privateKey.trim()) {
          throw new HttpsError(
            "internal",
            "ImageKit private key is not configured."
          );
        }

        const basicAuth = Buffer.from(
          `${privateKey}:`
        ).toString("base64");

        const response = await fetch(
          `https://api.imagekit.io/v1/files/${encodeURIComponent(imageFileId)}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Basic ${basicAuth}`,
            },
          }
        );

        if (
          !response.ok &&
          response.status !== 404
        ) {
          const errorText = await response.text();

          console.error(
            "ImageKit Member Delete Error:",
            response.status,
            errorText
          );

          throw new HttpsError(
            "internal",
            "ImageKit image deletion failed. Member data was not deleted."
          );
        }
      }

      await memberRef.delete();

      return {
        success: true,
        message: "Member Note deleted successfully.",
      };
    } catch (error) {
      console.error(
        "Delete Member Note Error:",
        error
      );

      if (error instanceof HttpsError) {
        throw error;
      }

      throw new HttpsError(
        "internal",
        "Failed to delete Member Note."
      );
    }
  }
);

// =================================
// Delete Gallery Image + ImageKit
// =================================

export const deleteGalleryImage = onCall(
  {
    secrets: [imageKitPrivateKey],
    maxInstances: 5,
  },
  async (request) => {
    // Authentication
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Please sign in first."
      );
    }

    const galleryId = request.data?.galleryId;

    if (
      typeof galleryId !== "string" ||
      !galleryId.trim()
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Gallery ID is required."
      );
    }

    try {
      const adminDb = getFirestore();

      const galleryRef = adminDb
        .collection("gallery")
        .doc(galleryId);

      const snapshot = await galleryRef.get();

      if (!snapshot.exists) {
        throw new HttpsError(
          "not-found",
          "Gallery image not found."
        );
      }

      const imageFileId = snapshot.data()?.imageFileId;

      // Delete ImageKit image first.
      if (
        typeof imageFileId === "string" &&
        imageFileId.trim()
      ) {
        const privateKey = imageKitPrivateKey.value();

        if (!privateKey || !privateKey.trim()) {
          throw new HttpsError(
            "internal",
            "ImageKit private key is not configured."
          );
        }

        const basicAuth = Buffer.from(
          `${privateKey}:`
        ).toString("base64");

        const response = await fetch(
          `https://api.imagekit.io/v1/files/${encodeURIComponent(imageFileId)}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Basic ${basicAuth}`,
            },
          }
        );

        // Keep Firestore document if ImageKit deletion fails.
        if (!response.ok && response.status !== 404) {
          const errorText = await response.text();

          console.error(
            "ImageKit Gallery Delete Error:",
            response.status,
            errorText
          );

          throw new HttpsError(
            "internal",
            "ImageKit image deletion failed. Gallery data was not deleted."
          );
        }
      }

      // Delete Firestore document after ImageKit succeeds.
      await galleryRef.delete();

      return {
        success: true,
        message: "Gallery image deleted successfully.",
      };
    } catch (error) {
      console.error(
        "Delete Gallery Image Error:",
        error
      );

      if (error instanceof HttpsError) {
        throw error;
      }

      throw new HttpsError(
        "internal",
        "Failed to delete Gallery image."
      );
    }
  }
);
