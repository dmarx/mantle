// src/components/types.ts
// What each hook of "mantle" gives a template, by name (ADR-tmpda44v): the contract with every site's copies. The build checks
// templates against it (scripts/check-templates.mjs), and mantle's tests check what the pages are given against it.
// What a record calls its fields and relations is its own, so those names are record.ts's.
// A name is added here freely. Renaming or removing one breaks copies, so the changelog says so.
import type { FieldValues, RecordName } from "mantle/record";
import type { AllHTMLAttributes, ComponentPropsWithoutRef, ElementType, ReactNode } from "react";

/** `as` is the element around what a component shows, and the rest are attributes of it, whichever it is. */
export interface PartProps extends Omit<AllHTMLAttributes<any>, "children" | "as"> { as?: ElementType }
export interface FieldProps extends PartProps { name: RecordName }
export interface LabelProps extends PartProps { of: EntryField | Relation | ListColumn }
export interface ValueProps extends PartProps { of: EntryField }
export interface FieldsProps extends PartProps { in?: "header" | "facts"; children?: (field: EntryField) => ReactNode }
export interface RelationsProps extends PartProps { only?: RecordName | RecordName[]; except?: RecordName | RecordName[]; children?: (relation: Relation) => ReactNode }
export interface BacklinksProps extends PartProps { children?: (link: Backlink) => ReactNode }
export interface EntryProps { of?: Row | string; children?: ReactNode }
export interface EntriesProps extends PartProps { of: (Row | string)[]; empty?: ReactNode; children?: (row: any) => ReactNode }
export interface EntryLinksProps { of: (Row | string)[] }
export interface PagerProps extends Omit<PartProps, "as"> { of?: Paging }
export interface EntryLinkProps extends Omit<ComponentPropsWithoutRef<"a">, "href"> { code: string }
export interface MarkdownProps { inline?: boolean; children?: ReactNode }
export interface CompositionProps { root: string }
export interface PassageProps { code: string; level?: number }
export interface TableProps { rows: Row[]; columns: (TableColumn | false | null | undefined)[] }
export interface TableColumn { header: string; value: string | ((row: any) => ReactNode) }

/** A row of a query, by its columns' names, which are the query's to say. */
export type Row = Record<string, any>;
export interface PageLink { title: string; href: string }
/** A file in the repository, where the repository shows it. */
export interface SourceFile { href: string; label: string; path: string }

// useEntry()
export interface EntryField { name: string; label: string; value: any }
export interface LinkedEntry { code: string; title: string }
export interface Relation { reading: string; label: string; links: LinkedEntry[] }
export interface Backlink { relation: string; code: string; title: string }
export interface DefinedTerm { value: string; label: string; index: string; href: string }
export interface Citation { label: string; title: string; mentions: number; href: string }
export interface DocumentEntry {
  code: string; title: string; scheme: string;
  kind: PageLink | null; source: SourceFile | null;
  /** Each field's value by its name, and `fields` the same with their labels, in order. */
  values: FieldValues; fields: EntryField[]; header: EntryField[]; facts: EntryField[];
  relations: Relation[]; linkedFrom: Backlink[]; defines: DefinedTerm[];
  citations: Citation[] | null; citationsFailed: boolean;
  similar: { all: string; linked: string } | null;
  graph: boolean; docsHome: boolean;
}

// useTerm(), and useTermIndex()
export interface Term {
  value: string; label: string; blurb: string; code: string | null;
  /** On a page per term that views.yaml names. */ vocabulary?: string;
  /** On a term's own page, as is `definition`. */ index?: PageLink & { field: string };
  definition?: Row | null;
}
export interface IndexedTerm { value: string; label: string; blurb: string; n: number; href: string }
export interface TermIndex { title: string; field: string; blurb: string; n: number; terms: IndexedTerm[] }

// useList()
/** Which of its pages a list is at: what <Pager of> takes. */
export interface Paging { total: number; page: number; pages: number; previous: string | null; next: string | null }
export interface FilterValue { value: string; label: string; blurb: string; n: number; href: string; picked: boolean }
export interface ListFilter { field: string; label: string; values: FilterValue[] }
export interface ListColumn { name: string; label: string; sort: string | null; sorted: "asc" | "desc" | null }
export interface ListRow { code: string; title: string; scheme: string; kind: string; values: FieldValues; fields: EntryField[] }
export interface ListPage extends Paging {
  title: string; scheme: string | null; blurb: string;
  all: { n: number; href: string; picked: boolean } | null;
  filters: ListFilter[]; columns: ListColumn[]; rows: ListRow[];
  go(href: string): void;
}

// useGraphView()
export interface GraphView { title: string; rows: number; ms: number; sql: string }

// useManuscript(): its contents, or one chapter of it
export interface ChapterLink { title: string; words: number; href: string }
export interface ManuscriptPage {
  title: string;
  index?: PageLink; blurb?: string; chapters?: ChapterLink[]; documents?: { label: string; href: string } | null;
  work?: PageLink; source?: SourceFile | null; graph?: boolean; previous?: PageLink | null; next?: PageLink | null;
}

// useSearch()
export interface SearchState { engine: string; q: string; like: string | null; near: string | null; hops: number; boost: boolean; page: number; filters: Record<string, string[]> }
export interface SearchValue { value: string; label: string; n: number }
export interface SearchFilter { field: string; label: string; values: SearchValue[]; picked: string[] }
export interface SearchResult { code: string; title: string; score: number }
export interface SearchAnswer extends Paging { first: number; why: string; ms: number; bytes: number; results: SearchResult[] }
export interface SearchPage {
  state: SearchState; asked: SearchState; filters: SearchFilter[]; answer: SearchAnswer | null; likeTitle: string | null; talk: string | null;
  go(patch: Partial<SearchState>): void; pick(field: string, values: string[]): void;
  href(patch: Partial<SearchState>): string; similar(code: string): string;
}

// useBrowse()
export interface BrowseKind { name: string; scheme: string; title: string; blurb: string; n: number; href: string }
export interface BrowseGraph { name: string; title: string; scheme: string; kind: string; href: string }
export interface BrowseTerm { value: string; label: string; href: string }
export interface BrowseComposed { name: string; title: string; list: string; href?: string; terms?: BrowseTerm[] }
export interface BrowseIndex { field: string; title: string; used: number; n: number; href: string }
export interface BrowseManuscript { work: string; label: string; chapters: number; words: number; href: string }
export interface BrowsePage { docs: boolean; kinds: BrowseKind[]; graphs: BrowseGraph[]; pages: BrowseComposed[]; terms: BrowseIndex[]; manuscripts: BrowseManuscript[] }

// useTalk()
export type Said = string | { code: string; unknown?: undefined } | { unknown: number; code?: undefined };
export interface TalkModel { name: string; host: string; available: boolean; gb: number | null; loaded: boolean; error: string | null }
export interface TalkSource { code: string; title: string; passages: { heading: string; text: string }[] }
export interface TalkTurn {
  id: number; question: string; state: "working" | "done" | "stopped" | "error"; status: string;
  searches: string[] | null; found: LinkedEntry[] | null; linked: (LinkedEntry & { via: { code: string; reading: string }[] })[] | null;
  read: number | null; sources: TalkSource[] | null; answer: Said[][] | null;
  closest: LinkedEntry[] | null; unwritten: boolean; written: Said[][] | null;
}
export interface TalkPage {
  title: string; ask: string; model: TalkModel | null; running: boolean; turns: TalkTurn[];
  send(question: string): void; stop(): void; restart(): void; writeAnyway(id: number): void;
}

// useHeader()
export interface HeaderLink { part: string; label: string; href: string; title?: string; current: boolean }
export interface HeaderSearch {
  q: string; write(q: string): void; engine: string; pick(engine: string): void;
  nearby: { code: string; on: boolean } | null; within(on: boolean): void;
  busy: { progress: string; title: string } | null;
  submit(): void; focus(): void; blur(): void;
}
export interface HeaderPage { title: string; home: string; links: HeaderLink[]; repository: { label: string; href: string } | null; search: HeaderSearch | null }

/** What mantle's own code draws where a template places it. Not a template's to call, so no type above has it. */
export type Draw = Partial<Record<"title" | "body" | "graph" | "value" | "label", (node: HTMLElement, of?: any, gone?: () => void) => void>>;
/** What a page is given: what its hook gives, with what only mantle's components use. */
export type Given<T> = T & { draw?: Draw; declares?: string[] };
