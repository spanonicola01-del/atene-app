import { ExternalLink, Newspaper } from "lucide-react";
import { GU_SERIES, guFeed, type GuSeries, type NewsFeed } from "@/lib/news";
import { latestDecisions, SOURCE_GROUPS, citeLabel, type Decision } from "@/lib/caselaw/store";

export const metadata = { title: "Novità" };
export const dynamic = "force-dynamic";

const fmt = (d: string | null) => d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) : "";

async function loadGu(s: GuSeries): Promise<(NewsFeed & { stale: boolean }) | null> {
  try { return await guFeed(s); } catch { return null; }
}
async function loadAdmin(): Promise<Decision[] | null> {
  try { return await latestDecisions([...SOURCE_GROUPS.giustizia_amministrativa.courts], 10); }
  catch (e) { console.error("novità: archivio della giurisprudenza non disponibile:", e instanceof Error ? e.message : e); return null; }
}

function Ext({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-text hover:text-accent hover:underline">
      {children}<ExternalLink className="ml-1 inline h-3 w-3 align-baseline" aria-hidden /><span className="sr-only"> (si apre in una nuova scheda)</span>
    </a>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string | null; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <div>
        <h2 className="text-lg">{title}</h2>
        {subtitle && <p className="text-sm text-text-muted">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

export default async function Page() {
  const series = Object.keys(GU_SERIES) as GuSeries[];
  const feeds = await Promise.all(series.map(loadGu));
  const admin = await loadAdmin();
  return (
    <div className="mx-auto grid max-w-page gap-8 px-4 py-8">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-xl"><Newspaper className="h-5 w-5 text-text-muted" aria-hidden />Novità</h1>
        <p className="text-sm text-text-muted">
          Dalle fonti pubbliche ufficiali. Fonte: Gazzetta Ufficiale della Repubblica Italiana (gazzettaufficiale.it);
          i testi qui riportati non sono autentici e sono gratuiti: fa fede solo la Gazzetta pubblicata a mezzo stampa.
        </p>
      </div>

      {series.map((s, i) => {
        const f = feeds[i];
        return (
          <Section key={s} title={GU_SERIES[s].short} subtitle={`${GU_SERIES[s].label}${f?.issue ? ` · ${f.issue.replace(/^.*?(n\. \d+ del [\d-]+)$/, "$1")}` : ""}`}>
            {!f && <p className="text-sm text-text-muted">La Gazzetta Ufficiale non risponde in questo momento. Riprova più tardi.</p>}
            {f?.stale && <p className="text-sm text-text-muted">La Gazzetta non risponde: questo è l'ultimo sommario letto.</p>}
            {f && f.items.length === 0 && <p className="text-sm text-text-muted">Nessun atto in questo numero.</p>}
            {f && f.items.length > 0 && (
              <ul className="grid gap-3">
                {f.items.slice(0, 15).map((it) => (
                  <li key={it.url} className="grid gap-0.5 border-b border-border pb-3 last:border-0">
                    <Ext href={it.url}>{it.title}</Ext>
                    {it.summary && <p className="line-clamp-3 text-sm text-text-muted" title={it.summary}>{it.summary}</p>}
                  </li>
                ))}
              </ul>
            )}
            {f && f.items.length > 15 && <p className="text-sm text-text-muted">e altri {f.items.length - 15} atti nel sommario della Gazzetta.</p>}
          </Section>
        );
      })}

      <Section title="Giustizia amministrativa" subtitle="Ultime decisioni nell'archivio di Macalegge (dati aperti della giustizia amministrativa)">
        {!admin?.length
          ? <p className="text-sm text-text-muted">L'archivio della giurisprudenza non è ancora caricato su questo server.</p>
          : (
            <ul className="grid gap-3">
              {admin.map((d) => (
                <li key={d.id} className="grid gap-0.5 border-b border-border pb-3 last:border-0">
                  {d.source_url ? <Ext href={d.source_url}>{citeLabel(d)}</Ext> : <span className="font-medium">{citeLabel(d)}</span>}
                  <p className="text-sm text-text-muted">{[fmt(d.published_on), d.subject].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ul>
          )}
      </Section>
    </div>
  );
}
