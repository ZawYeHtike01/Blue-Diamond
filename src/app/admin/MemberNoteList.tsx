
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import type { Timestamp } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";

import { onAuthStateChanged } from "firebase/auth";

import {
  AlertTriangle,
  Trash2,
  Search,
} from "lucide-react";

import {
  auth,
  functions,
} from "../../firebase/firebase";

import { useApp } from "../App";

// =================================
// Types
// =================================

interface MemberNote {
  id: string;
  name: string;
  since: string;
  type: string;
  tag: string;
  imageUrl: string;
  imageFileId?: string;
  note: string;
  createdAt: Timestamp | null;
}

const ITEMS_PER_PAGE = 3;

export default function MemberNoteList() {
  const navigate = useNavigate();
  const {
  showLoading,
  hideLoading,
} = useApp();
  const {
    setGlobalMsg,
    memberNotes,
    memberNotesLoading,
  } = useApp();

  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");

  const [visibleCount, setVisibleCount] =
    useState(ITEMS_PER_PAGE);

  // Delete Modal
  const [selectedMember, setSelectedMember] =
    useState<MemberNote | null>(null);

  const [deletingId, setDeletingId] =
    useState<string | null>(null);

  // =================================
  // Authentication
  // =================================

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        setIsLoggedIn(!!user);
      }
    );

    return () => unsubscribe();
  }, []);

  // =================================
  // Search
  // =================================

  const filteredMembers = memberNotes.filter(
    (member) => {
      const search = searchTerm.trim().toLowerCase();

      if (!search) return true;

      return (
        member.name.toLowerCase().includes(search) ||
        member.tag.toLowerCase().includes(search) ||
        member.type.toLowerCase().includes(search) ||
        member.since.toLowerCase().includes(search) ||
        member.note.toLowerCase().includes(search)
      );
    }
  );

  const visibleMembers = filteredMembers.slice(
    0,
    visibleCount
  );

  // =================================
  // Open Delete Modal
  // =================================

  const handleDelete = (member: MemberNote) => {
    setSelectedMember(member);
  };

  // =================================
  // Confirm Delete
  // =================================

  const confirmDelete = async () => {
    if (!selectedMember || deletingId !== null) {
      return;
    }

    const memberId = selectedMember.id;
    showLoading("LOADING");
    setDeletingId(memberId);

    try {
      const deleteMember = httpsCallable<
        { memberId: string },
        { success: boolean; message: string }
      >(
        functions,
        "deleteMemberNote"
      );

      await deleteMember({
        memberId,
      });

      setSelectedMember(null);

      setGlobalMsg(
        "Member Note and Image deleted successfully!"
      );
    } catch (error) {
      console.error(
        "Delete Member Error:",
        error
      );

      setGlobalMsg(
        "Failed to delete Member Note. Please try again."
      );
    } finally {
      setDeletingId(null);
      hideLoading();
    }
  };

  // =================================
  // UI
  // =================================

  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-12 md:px-10">

      {/* Header */}

      <div className="mb-12">
        <button
          type="button"
          onClick={() => navigate("/admin")}
          className="
            mb-8 text-xl font-bold text-white
            transition-colors hover:text-[#55D9E8]
          "
          style={{
            fontFamily: "'Barlow Condensed', sans-serif",
          }}
        >
          ← 戻す
        </button>

        <header className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-x font-black text-white tracking-[3px] sm:text-2xl">
              Member Note Mangement
            </h1>

            <p className="mt-3 text-sm text-neutral-500">
              Manage notes
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              navigate("/admin/membernotelist/submit")
            }
            className="
              shrink-0 bg-[#397ff0] px-4 py-3
              text-sm font-bold transition hover:bg-blue-600
            "
          >
            + Submit
          </button>
        </header>
      </div>

      {/* Search */}

      <div className="mb-10">
        <div className="relative">
          <Search
            size={18}
            className="
              absolute left-0 top-1/2
              -translate-y-1/2 text-neutral-500
            "
          />

          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setVisibleCount(ITEMS_PER_PAGE);
            }}
            placeholder="Search member name or instrument..."
            className="
              w-full border-0 border-b border-[#333]
              bg-transparent py-4 pl-8
              text-sm text-white outline-none
              transition-colors focus:border-[#55D9E8]
              placeholder:text-neutral-600
            "
          />
        </div>
      </div>

      {/* Member Count */}

      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-sm font-bold tracking-widest text-white">
          MEMBER LIST
        </h2>

        <span className="text-xs text-neutral-500">
          {filteredMembers.length} MEMBERS
        </span>
      </div>

      {/* Member Cards */}

      <div className="space-y-5">
        {memberNotesLoading ? (
          <div className="border border-[#292929] py-12 text-center text-neutral-500">
            Loading Members...
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="border border-[#292929] py-12 text-center text-neutral-500">
            No members found.
          </div>
        ) : (
          visibleMembers.map((member) => (
            <div
              key={member.id}
              className="
                flex flex-col justify-between gap-5
                border border-[#444] bg-transparent
                p-6 transition-colors
                hover:border-[#55D9E8]/70
                sm:flex-row sm:items-center
              "
            >
              {/* Member Information */}

              <div className="flex min-w-0 flex-1 items-center gap-4">
                <img
                  src={member.imageUrl}
                  alt={member.name}
                  loading="lazy"
                  className="
                    h-16 w-16 shrink-0
                    border border-[#292929]
                    object-cover
                  "
                />

                <div className="min-w-0">
                  <h3
                    className="
                      break-words text-xl font-black
                      text-white sm:text-2xl
                    "
                  >
                    {member.name || "Untitled"}
                  </h3>

                  <p className="mt-2 text-sm text-neutral-400">
                    Position: {member.type}
                  </p>

                  <p className="mt-1 text-sm text-neutral-400">
                    Instrument: {member.tag}
                  </p>

                  <p className="mt-1 text-xs text-neutral-500">
                    Since: {member.since}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}

              {isLoggedIn && (
                <div
                  className="
                    flex shrink-0 items-center gap-3
                    sm:justify-end
                  "
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();

                      const target =
                        `/admin/member-notes/edit/${member.id}`;

                      navigate(target);
                    }}
                    className="
                      relative z-50 pointer-events-auto
                      border border-[#55D9E8]
                      px-5 py-3 text-sm font-bold
                      text-[#55D9E8]
                      hover:bg-[#55D9E8] hover:text-black
                    "
                  >
                    Update
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(member)}
                    className="
                      flex items-center gap-2
                      border border-red-500
                      px-5 py-3 text-sm font-bold
                      text-red-400 transition
                      hover:bg-red-600 hover:text-white
                    "
                  >
                    <Trash2 size={15} />
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Load More */}

      {!memberNotesLoading &&
        visibleCount < filteredMembers.length && (
          <div className="mt-10 flex justify-center">
            <button
              type="button"
              onClick={() =>
                setVisibleCount(
                  (prev) => prev + ITEMS_PER_PAGE
                )
              }
              className="
                border border-[#55D9E8]
                px-10 py-4 text-sm font-black
                tracking-widest text-[#55D9E8]
                transition-all hover:bg-[#55D9E8]
                hover:text-black
              "
            >
              LOAD MORE ↓
            </button>
          </div>
        )}

      {/* All Members Loaded */}

      {!memberNotesLoading &&
        filteredMembers.length > 0 &&
        visibleCount >= filteredMembers.length && (
          <p
            className="
              mt-10 text-center text-xs
              tracking-widest text-neutral-600
            "
          >
            — ALL MEMBERS LOADED —
          </p>
        )}

      {/* Delete Confirmation Modal */}

      {selectedMember && (
        <div
          className="
            fixed inset-0 z-50 flex
            items-center justify-center
            bg-black/80 px-5 backdrop-blur-sm
          "
          onClick={(e) => {
            if (
              e.target === e.currentTarget &&
              deletingId === null
            ) {
              setSelectedMember(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
            className="
              w-full max-w-md border
              border-[#292929] bg-[#101010]
              p-6 shadow-2xl sm:p-8
            "
          >
            {/* Warning Icon */}

            <div
              className="
                mb-6 flex h-14 w-14
                items-center justify-center
                border border-red-900
                bg-red-950/40
              "
            >
              <AlertTriangle
                size={26}
                className="text-red-400"
              />
            </div>

            {/* Modal Title */}

            <h2
              id="delete-modal-title"
              className="
                text-xl font-black
                tracking-wide text-white
              "
            >
              Delete Member Note?
            </h2>

            <p
              className="
                mt-3 text-sm leading-relaxed
                text-neutral-400
              "
            >
              Are you sure you want to delete this Member Note?
              This action cannot be undone.
            </p>

            {/* Member Information */}

            <div
              className="
                mt-5 border border-[#292929]
                bg-[#080808] p-4
              "
            >
              <div className="flex items-center gap-4">
                <img
                  src={selectedMember.imageUrl}
                  alt={selectedMember.name}
                  className="h-14 w-14 shrink-0 object-cover"
                />

                <div className="min-w-0">
                  <p className="break-words font-bold text-white">
                    {selectedMember.name || "Untitled"}
                  </p>

                  <p className="mt-2 text-sm text-neutral-500">
                    Position: {selectedMember.type || "Unknown"}
                  </p>

                  <p className="mt-1 text-sm text-neutral-500">
                    Instrument: {selectedMember.tag || "Unknown"}
                  </p>

                  <p className="mt-1 text-xs text-neutral-600">
                    Since: {selectedMember.since || "Unknown"}
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Actions */}

            <div
              className="
                mt-7 flex flex-col-reverse
                gap-3 sm:flex-row sm:justify-end
              "
            >
              {/* Cancel */}

              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                disabled={deletingId !== null}
                className="
                  border border-[#333]
                  px-5 py-3 text-sm font-bold
                  text-neutral-300 transition
                  hover:bg-[#222]
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                "
              >
                Cancel
              </button>

              {/* Confirm Delete */}

              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={deletingId !== null}
                className="
                  flex items-center justify-center
                  gap-2 bg-red-600 px-5 py-3
                  text-sm font-bold text-white
                  transition hover:bg-red-700
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                "
              >
                <Trash2 size={15} />

                {deletingId !== null
                  ? "Deleting..."
                  : "Delete Member"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
