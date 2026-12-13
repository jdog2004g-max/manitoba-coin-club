import { useEffect, useId, useMemo, useState } from 'react';
import { ExternalLink, Mail, Search, X } from 'lucide-react';
import { RESOURCE_LINKS, type ResourceCategory } from '@/data/clubData';
import {
  getSupabaseClient,
  isSafeResourceUrl,
  RESOURCE_CATEGORIES,
  type ResourceItem,
} from '@/lib/supabase';

const CATEGORIES: Array<'All' | ResourceCategory> = ['All', ...RESOURCE_CATEGORIES];

interface DisplayResource {
  id?: number;
  name: string;
  url: string;
  category: ResourceCategory;
  region?: string | null;
  description: string;
}

export default function ResourceDirectory() {
  const [resources, setResources] = useState<DisplayResource[]>(RESOURCE_LINKS);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ResourceCategory>('All');
  const searchInputId = useId();

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    let cancelled = false;
    supabase
      .from('resources')
      .select('*')
      .eq('is_published', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const safeRows = (data as ResourceItem[]).filter((r) => isSafeResourceUrl(r.url));
        setResources(safeRows);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resources.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.region && item.region.toLowerCase().includes(q))
      );
    });
  }, [resources, query, selectedCategory]);

  const grouped = useMemo(() => {
    const map = new Map<ResourceCategory, DisplayResource[]>();
    // Preserve canonical category display order
    for (const cat of RESOURCE_CATEGORIES) {
      map.set(cat, []);
    }
    for (const item of filtered) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries()).filter(([, list]) => list.length > 0);
  }, [filtered]);

  return (
    <div className="space-y-8">
      <search className="archival-card p-5 sm:p-6 space-y-5">
        <form
          onSubmit={(e) => e.preventDefault()}
          className="space-y-4"
          aria-label="Filter collector resources"
        >
          <div>
            <label htmlFor={searchInputId} className="block text-sm font-bold text-navy-900 mb-1.5">
              Search resources, dealers, clubs, or mints
            </label>
            <div className="relative">
              <Search
                className="w-5 h-5 text-ink-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id={searchInputId}
                type="search"
                name="q"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Try “Winnipeg”, “grading”, “banknotes”, or “RCNA”…"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full pl-11 pr-11"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search query"
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded text-ink-600 hover:bg-parchment-100 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <fieldset className="border-0 p-0 m-0">
            <legend className="text-xs font-bold uppercase tracking-[0.12em] text-ink-600 mb-2">
              Category Filter
            </legend>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedCategory(category)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-md text-sm font-semibold transition-colors cursor-pointer border ${
                      active
                        ? 'bg-navy-900 text-white border-navy-900'
                        : 'bg-parchment-50 text-navy-900 border-parchment-300 hover:bg-parchment-100'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </form>

        <p role="status" aria-live="polite" className="text-sm text-ink-600 pt-1 border-t border-parchment-200">
          Showing <strong className="text-navy-900 tabular-nums">{filtered.length}</strong> of{' '}
          <span className="tabular-nums">{resources.length}</span> curated collector resources
          {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}.
        </p>
      </search>

      {grouped.length === 0 ? (
        <div className="archival-card p-8 text-center space-y-3">
          <p className="font-serif text-xl font-bold text-navy-900">No matching resources found</p>
          <p className="text-ink-700 text-sm">
            Try clearing your search term or selecting “All” categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedCategory('All');
            }}
            className="min-h-[44px] px-5 py-2 rounded-md bg-navy-900 text-white font-semibold text-sm hover:bg-navy-800 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {grouped.map(([category, items]) => (
            <section key={category} aria-labelledby={`cat-${category.replace(/\W+/g, '-').toLowerCase()}`}>
              <div className="flex items-baseline justify-between gap-2 mb-4 pb-2 border-b border-parchment-200">
                <h2
                  id={`cat-${category.replace(/\W+/g, '-').toLowerCase()}`}
                  className="font-serif text-2xl font-bold text-navy-900"
                >
                  {category}
                </h2>
                <span className="text-xs font-bold uppercase tracking-wider text-bronze-800 tabular-nums">
                  {items.length} {items.length === 1 ? 'link' : 'links'}
                </span>
              </div>

              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 list-none p-0 m-0">
                {items.map((item) => {
                  const isMailto = item.url.startsWith('mailto:');
                  return (
                    <li key={item.id ?? item.name} className="archival-card p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-serif text-lg font-bold text-navy-900 leading-snug">
                            <a
                              href={item.url}
                              target={isMailto ? undefined : '_blank'}
                              rel={isMailto ? undefined : 'noopener noreferrer'}
                              className="text-navy-900 hover:text-bronze-800 underline-offset-4 hover:underline"
                            >
                              {item.name}
                            </a>
                          </h3>
                          {item.region && (
                            <span className="shrink-0 text-xs font-semibold bg-parchment-100 text-ink-700 px-2 py-0.5 rounded">
                              {item.region}
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-sm text-ink-700 leading-relaxed">
                          {item.description}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-parchment-100">
                        <a
                          href={item.url}
                          target={isMailto ? undefined : '_blank'}
                          rel={isMailto ? undefined : 'noopener noreferrer'}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-bronze-800 hover:text-navy-900 no-underline"
                        >
                          {isMailto ? (
                            <>
                              <Mail className="w-4 h-4" aria-hidden="true" />
                              Email {item.url.replace('mailto:', '')}
                            </>
                          ) : (
                            <>
                              Visit website
                              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                              <span className="visually-hidden"> (opens {item.name} in a new tab)</span>
                            </>
                          )}
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
