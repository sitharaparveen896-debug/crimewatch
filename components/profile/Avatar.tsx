/** The user's own picture, or the first letter of the alias. */
export function Avatar({ alias, picture, className = "size-9 text-base" }: { alias: string; picture: string | null; className?: string }) {
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-brand font-bold text-white ${className}`}>
      {picture ? (
        // eslint-disable-next-line @next/next/no-img-element -- private image behind the login, already sized by the server
        <img src={picture} alt="" className="size-full object-cover" />
      ) : (
        alias.charAt(0)
      )}
    </span>
  );
}
