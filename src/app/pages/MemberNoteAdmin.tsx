
import { useState } from "react";
import { motion } from "motion/react";
import Reveal from "../Reveal";
import { useApp } from "../App";
import { useNavigate } from "react-router-dom";

const COLORS = [
  "#3b82f6",
  "#1d4ed8",
  "#60a5fa",
  "#2563eb",
  "#0ea5e9",
];

const ITEMS_PER_PAGE = 3;

export default function MemberNoteAdmin() {
  const {
    memberNotes,
    memberNotesLoading,
  } = useApp();

  const [selectedMember, setSelectedMember] = useState<string | null>(
    null
  );
  const navigate= useNavigate()

  // Initially show only 3 members.
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE);

  // Show 3 more members each time.
  const visibleMembers = memberNotes.slice(0, visibleCount);

  const handleLoadMore = () => {
    setVisibleCount((prev) => prev + ITEMS_PER_PAGE);
  };

  return (
    <>
      <div className="px-6 md:px-16">

        {/* Header */}
        <Reveal>
          <div className="mb-4 flex items-center gap-5">
            <div
              className="text-[11px] uppercase tracking-[0.35em] text-primary"
              style={{
                fontFamily: "'Barlow Condensed', sans-serif",
                fontWeight: 700,
              }}
            >
              HEllO
            </div>

            <div className="h-px flex-1 bg-border" />
            <button
                  type="button"
                  onClick={() => navigate("/admin/membernotelist")}
                  className="
                    inline-block cursor-pointer border
                    border-foreground/30 bg-transparent
                    px-4 py-3 text-sm font-bold uppercase
                    tracking-widest text-foreground
                    transition-colors duration-200
                    hover:border-primary hover:text-primary
                  "
                  style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                >
                  + Add
                </button>
          </div>
              
          <h2
            className="
              mb-16 text-5xl font-black uppercase
              leading-none text-foreground md:mb-24 md:text-7xl
            "
            style={{
              fontFamily: "'Big Shoulders Display', sans-serif",
            }}
          >
            MEMBER'S NOTE
          </h2>
          
        </Reveal>

        {/* Loading */}
        {memberNotesLoading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Loading member notes...
          </div>
        ) : memberNotes.length === 0 ? (
          /* Empty State */
          <div className="py-12 text-center text-sm text-muted-foreground">
            No member notes available.
          </div>
        ) : (
          <>
            {/* Member Cards */}
            <div className="grid gap-4 md:grid-cols-1 md:gap-6">

              {visibleMembers.map((member, i) => {
                const isSelected = selectedMember === member.id;
                const color = COLORS[i % COLORS.length];

                return (
                  <Reveal
                    key={member.id}
                    delay={(i % ITEMS_PER_PAGE) * 0.12}
                    direction="up"
                  >
                    <motion.div
                      whileHover={{ y: -5 }}
                      transition={{ duration: 0.25 }}
                      className="
                        group cursor-pointer overflow-hidden
                        border border-border bg-card
                        transition-all duration-300 hover:border-primary
                      "
                      onClick={() =>
                        setSelectedMember(
                          isSelected ? null : member.id
                        )
                      }
                    >

                      {/* Member Image */}
                      <div className="relative aspect-[3/4] overflow-hidden bg-muted">

                        {member.imageUrl ? (
                          <img
                            src={member.imageUrl}
                            alt={member.name}
                            loading="lazy"
                            className="
                              h-full w-full object-cover opacity-75
                              transition-all duration-500
                              group-hover:scale-105 group-hover:opacity-90
                            "
                          />
                        ) : (
                          <div className="
                            flex h-full w-full items-center
                            justify-center bg-muted
                            text-4xl font-black text-muted-foreground
                          ">
                            {member.name?.charAt(0) || "?"}
                          </div>
                        )}

                        {/* Instrument Tag */}
                        <div
                          className="
                            absolute left-4 top-4 px-3 py-1
                            text-[10px] font-bold tracking-widest
                            text-primary-foreground
                          "
                          style={{
                            backgroundColor: color,
                            fontFamily: "'Barlow Condensed', sans-serif",
                          }}
                        >
                          {member.tag}
                        </div>

                        {/* Member Number */}
                        <div
                          className="
                            absolute bottom-4 right-4 text-6xl
                            font-black leading-none text-white/10
                          "
                          style={{
                            fontFamily: "'Big Shoulders Display', sans-serif",
                          }}
                        >
                          {String(i + 1).padStart(2, "0")}
                        </div>

                      </div>

                      {/* Member Information */}
                      <div className="p-5 md:p-6">

                        <div
                          className="
                            mb-1 text-[10px] tracking-widest
                            text-muted-foreground
                          "
                          style={{
                            fontFamily: "'Barlow Condensed', sans-serif",
                            fontWeight: 600,
                          }}
                        >
                          {member.type?.toUpperCase()} — {member.since}
                        </div>

                        <h3
                          className="
                            mb-2 text-2xl font-black uppercase
                            text-foreground transition-colors
                            group-hover:text-primary
                          "
                          style={{
                            fontFamily: "'Big Shoulders Display', sans-serif",
                          }}
                        >
                          {member.name}
                        </h3>

                        {/* Details */}
                        {isSelected && (
                          <p
                            className="
                              mb-4 border-t border-border pt-4
                              whitespace-pre-wrap
                              text-sm font-light leading-relaxed
                              text-muted-foreground
                            "
                          >
                            {member.note || "No personal note available."}
                          </p>
                        )}

                        {/* Details Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();

                            setSelectedMember(
                              isSelected ? null : member.id
                            );
                          }}
                          className="
                            flex items-center gap-2 text-[11px]
                            font-bold uppercase tracking-widest
                            text-primary transition-colors
                            hover:text-foreground
                          "
                          style={{
                            fontFamily: "'Barlow Condensed', sans-serif",
                          }}
                        >
                          {isSelected ? "CLOSE ✕" : "DETAILS →"}
                        </button>

                      </div>
                    </motion.div>
                  </Reveal>
                );
              })}

            </div>

            {/* Load More */}
            {visibleCount < memberNotes.length && (
              <Reveal delay={0.1}>
                <div
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginTop: "2rem",
                  }}
                >
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    className="
                      cursor-pointer border-0 bg-primary
                      px-4 py-2 text-[10px] font-black
                      tracking-widest text-primary-foreground
                      transition-colors duration-150 hover:bg-foreground
                    "
                    style={{
                      fontFamily: "'Barlow Condensed', sans-serif",
                    }}
                  >
                    MORES →
                  </button>
                </div>
              </Reveal>
            )}

          </>
        )}

      </div>
    </>
  );
}
