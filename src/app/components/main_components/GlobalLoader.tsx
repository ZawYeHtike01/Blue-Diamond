interface GlobalLoaderProps {
  message?: string;
  initial?: boolean;
}

export default function GlobalLoader({
  message = "PLEASE WAIT...",
  initial = false,
}: GlobalLoaderProps) {
  return (
    <div
      className="fixed inset-0 z-[99999] flex min-h-screen items-center justify-center overflow-hidden bg-[#050505]"
      role="status"
      aria-live="polite"
      aria-label={initial ? "Initializing website" : message}
    >
      <style>{`
        @keyframes bd-equalizer {
          0%, 100% {
            transform: scaleY(0.25);
            opacity: 0.45;
          }
          50% {
            transform: scaleY(1);
            opacity: 1;
          }
        }

        @keyframes bd-fade-in {
          from {
            opacity: 0;
            transform: translateY(15px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes bd-glow {
          0%, 100% {
            opacity: 0.35;
            transform: scale(0.9);
          }
          50% {
            opacity: 0.8;
            transform: scale(1.1);
          }
        }

        @keyframes bd-dot {
          0%, 80%, 100% {
            opacity: 0.25;
            transform: translateY(0);
          }
          40% {
            opacity: 1;
            transform: translateY(-4px);
          }
        }

        .bd-loader-content {
          animation: bd-fade-in 0.7s ease-out both;
        }

        .bd-equalizer-bar {
          transform-origin: center;
          animation: bd-equalizer 0.8s ease-in-out infinite;
        }

        .bd-loader-glow {
          animation: bd-glow 3s ease-in-out infinite;
        }

        .bd-loader-dot {
          animation: bd-dot 1.2s ease-in-out infinite;
        }

        @media (prefers-reduced-motion: reduce) {
          .bd-loader-content,
          .bd-equalizer-bar,
          .bd-loader-glow,
          .bd-loader-dot {
            animation: none !important;
          }
        }
      `}</style>

      <div className="bd-loader-content relative flex w-full flex-col items-center px-6 text-center">
        {/* Background Glow */}
        <div className="bd-loader-glow pointer-events-none absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-600/10 blur-[90px]" />

        {/* Logo */}
        <div className="relative">
          <h1 className="text-3xl font-black tracking-[5px] text-white sm:text-4xl">
            BLUE{" "}
            <span className="text-[#3B82F6]">
              DIAMOND
            </span>
          </h1>
        </div>

        <p className="relative mt-4 text-[10px] font-semibold tracking-[7px] text-[#777]">
          MUSIC BAND
        </p>

        {/* Equalizer */}
        <div className="relative mb-8 mt-12 flex h-14 items-center justify-center gap-[5px]">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(
            (item) => (
              <span
                key={item}
                className="bd-equalizer-bar block w-[4px] rounded-full bg-[#3B82F6]"
                style={{
                  height: `${18 + ((item * 17) % 30)}px`,
                  animationDelay: `${item * 0.09}s`,
                }}
              />
            ),
          )}
        </div>

        {/* Loading Message */}
        <p className="relative text-[10px] font-bold tracking-[3px] text-[#60A5FA]">
          {initial ? "INITIALIZING EXPERIENCE" : message}
        </p>

        {/* Dots */}
        <div className="relative mt-5 flex items-center gap-2">
          {[0, 1, 2].map((item) => (
            <span
              key={item}
              className="bd-loader-dot h-1 w-1 rounded-full bg-[#3B82F6]"
              style={{
                animationDelay: `${item * 0.2}s`,
              }}
            />
          ))}
        </div>

        {initial && (
          <p className="relative mt-10 text-[9px] tracking-[2px] text-[#444]">
            WELCOME TO BLUE DIAMOND
          </p>
        )}
      </div>
    </div>
  );
}