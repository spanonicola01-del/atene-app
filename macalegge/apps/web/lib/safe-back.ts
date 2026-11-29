/** Solo percorsi interni: evita che ?back= porti fuori dall'app. */
export function safeBack(back: string | undefined, fallback = "/templates"): string {
  return back && /^\/(p\/[\w-]+\/review|templates)(\/|$|\?)/.test(back) ? back : fallback;
}
