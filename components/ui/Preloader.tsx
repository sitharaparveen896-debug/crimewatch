/** Runs before first paint: the preloader shows once per browser tab, not on every page load. */
const BOOT = `try{if(sessionStorage.getItem("cw-booted"))document.documentElement.classList.add("booted");else sessionStorage.setItem("cw-booted","1")}catch(e){document.documentElement.classList.add("booted")}`;

/** Branded first-visit preloader. Styles and timing are in globals.css. */
export function Preloader() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      <div className="preloader" aria-hidden>
        <svg viewBox="0 0 120 120" className="size-32">
          <circle className="preloader-ring" cx="60" cy="60" r="54" stroke="#ffc93c" />
          <circle className="preloader-ring" cx="60" cy="60" r="46" stroke="#ff7ab2" style={{ animationDelay: "-0.35s" }} />
          <circle className="preloader-ring" cx="60" cy="60" r="38" stroke="#7cc4ff" style={{ animationDelay: "-0.7s" }} />
          <path d="M60 36 L79 43 L78 66 L60 80 L42 66 L41 43 Z" fill="#fff" />
          <path className="preloader-check" d="M50 57 L57 64 L71 49" stroke="#007a6c" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="font-banner text-[2.5rem] leading-none tracking-wide">CrimeWatch Kochi</span>
      </div>
    </>
  );
}
