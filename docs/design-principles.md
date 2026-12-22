# Design principles

Standing values this project keeps re-deriving in review, written down once so
they can be cited by number ("per [DP-1](design-principles.md#dp-1)") instead of re-argued.

These are **principles, not decisions.** A [decision](decisions/README.md)
records a choice among alternatives at a point in time; a principle is a value
that decisions *cite*.

**Principles are living documents.** Each carries a version, and a revised one
says so. A principle stated about one artifact is a principle nobody applies to
the next one, so when the same reasoning shows up somewhere the wording doesn't
cover, widen the wording and bump the version — don't write a second principle.

Add one on the *second* re-derivation of the same reasoning: one instance is a
decision, a pattern is a principle.

Each principle ends with an **origin note** naming the incident that earned it,
and the decisions whose experience produced it. This is not decoration. A rule
whose evidence is missing reads as taste, and taste gets re-litigated by the
next person with different taste.

<!-- GENERATED below this line by `luria index`, from the fragments in
     docs/principles/. Edit those, not this file. -->

---

<a id="dp-1"></a>

## 1. A file every contribution must touch is a lock — hand out fragments, generate the view

When contributing requires editing a file *everyone else* also edits, in the
same place, that file is a lock. Concurrent branches serialize on it, and the
conflicts carry no information — two changes that share nothing still collide
because both appended after the last thing. That is contention, not
carelessness, so "resolve them carefully" is not the fix.

Let each contribution own a file nobody else writes, and *generate* the shared
artifact from those. When the shared file's content is derivable, generate it
outright — then there is no collection step to forget.

*v1 · **Active** · origin: Seeded from Luria. Replace this note with your own first instance*

<a id="dp-2"></a>

## 2. A hand-maintained projection of a source of truth will drift — derive it

No hand-maintained parallel copy of what an authoritative source already knows.
The copy is written carefully and drifts anyway; a missed entry ships silently.

Remedies, strongest first: **derive** the projection; or **guard the property,
not the list** (a test asserting "the list contains these names" is the drifting
list in a costume); or, if a hand list must remain, **choose its failure
polarity** and say so in a comment. Fail-stale — the miss ships as silently
wrong behavior — is never acceptable, and is the naive default.

*v1 · **Active** · origin: Seeded from Luria. Replace this note with your own first instance*

<a id="dp-3"></a>

## 3. Culture must be compiled

A stateless collaborator can't be socialized, so a norm that exists only as
prose is followed probabilistically. Norms that matter get walked up the ladder
*prose → convention → mechanism → guarantee*. When you find yourself repeating a
correction, that is the signal to walk the norm up a rung.

*v1 · **Active** · origin: Seeded from Luria. Replace this note with your own first instance*

<a id="dp-4"></a>

## 4. Fire before trusting

Every guard, alert and CI gate gets one deliberate sabotage run to prove it
catches, before anyone relies on it. **Provisioned is not working.** Even a
fail-safe guard needs firing once, or it silently never delivers the benefit it
exists for. Say so in the record when you fire one.

*v1 · **Active** · origin: Seeded from Luria. Replace this note with your own first instance*

<a id="dp-5"></a>

## 5. No private brains

Knowledge is shared across collaborators regardless of species. Agent files are
legitimate as **bootloaders** — pointers to the shared record — never as
knowledge stores. The test: *would a new human hire need this?* Then it belongs
in the shared docs.

*v1 · **Active** · origin: Seeded from Luria. Replace this note with your own first instance*

<a id="dp-6"></a>

## 6. It's not mine, but I'll pick it up anyway

When you encounter debt — a stale comment, a drifted convention, a dead test, a
number that collides, a guard nobody wired up — **fix it**, whether or not it
belongs to the thing you came here for. Leaving the shared space tidier than you
found it takes precedence over staying inside your task's boundary.

The principle exists because the *default* is the opposite, and the default is
expensive. Debt survives not because anyone decided to keep it but because every
individual encounter with it was, reasonably, someone else's problem — so the
cost is paid over and over in small amounts by people who each correctly
concluded it wasn't theirs to fix. *If not me, then who? If not now, then when?*
is the whole argument, and the answers are usually *nobody* and *never*.

This matters most in a **record**, because a record's debt is invisible while
the machinery still runs. An instruction that stopped being true, a citation to
a document that moved, a status nobody flipped — none of it fails a build, and
all of it costs the next reader.

Two rules keep it from becoming license to sprawl:

- **Repair, don't redesign.** Picking up litter is not remodelling the building.
  If the tidy-up turns out to be a decision rather than a repair — it needs a
  decision record, or it changes behaviour someone relies on — file it rather
  than smuggling it in.
- **Say what you picked up.** An unexplained unrelated change in a diff reads as
  noise, or worse as a mistake. One line in the commit message turns it into a
  gift.

*v1 · **Active** · origin: Seeded from Luria. Replace this note with your own first instance*

<a id="dp-7"></a>

## 7. No silent refusal

When mantle can't do something, it says so, and says why. It never quietly
does nothing. **A blank page is not a state.**

Why: nothing happening and everything working look the same from outside
([LU-DP-015](https://github.com/dmarx/luria/blob/main/docs/design-principles.md#dp-15)). A refusal that explains itself teaches the reader the tool's
model. A silent one teaches them the tool is broken, and they stop trusting
the parts that work.

Applied here:

- A page that can't be fetched or rendered shows the reason on the page:
  which URL failed, with which status, or which construct the renderer
  rejected.
- A manifest of a schema version this build doesn't read is refused by
  name, with the versions it does read.
- The build fails loudly when it was asked to publish nothing (an empty
  manifest, a source directory with no markdown). An empty site is never a
  green build.

The expensive corollary: every *partial* result needs saying too. A search
over a sharded index that failed to load one shard says which results may
be missing. It doesn't present the rest as complete.

*v1 · **Active** · origin: Adopted from [LU-DP-001](https://github.com/dmarx/luria/blob/main/docs/design-principles.md#dp-1) and [SG-DP-001](https://github.com/dmarx/strata-g/blob/main/docs/design-principles.md#dp-1), where it is in force in both projects; here it is [ADR-001](../record/decisions.d/ADR-001.md)'s R7 before there is code to apply it to*

<a id="dp-8"></a>

## 8. One authoritative implementation, read the same way everywhere

For each behaviour there is one implementation, and every consumer calls
it. A second copy, "just for this case", is a second opinion that will
eventually disagree.

Why: two implementations of the same rule drift, and the drift shows up
where nobody is looking. luria's record states this after a link resolver
and a site generator each spelled link targets their own way.

Applied here:

- **One markdown pipeline** renders every page, in the shell and in anything
  that embeds a document ([ADR-001](../record/decisions.d/ADR-001.md) R5).
- **Path → URL and anchor slugs** are luria's for a luria record. mantle
  reads the anchors the producer wrote rather than re-deriving them.
- **Manifest validation** is one module, used by the build that writes a
  manifest and by the shell that reads one, so the two can't accept
  different files.

The corollary: when a second consumer needs a slightly different behaviour,
add a parameter to the one implementation. Don't fork it.

*v1 · **Active** · origin: Adopted from [LU-DP-004](https://github.com/dmarx/luria/blob/main/docs/design-principles.md#dp-4) and [SG-DP-010](https://github.com/dmarx/strata-g/blob/main/docs/design-principles.md#dp-10). mantle's [ADR-001](../record/decisions.d/ADR-001.md) R5 (one renderer) is this principle applied to markdown*

<a id="dp-9"></a>

## 9. A measurement that cannot fail is not evidence

Before believing a measurement, make it able to fail. An empty measurement
and an unchanged one look the same: both print zero, both read as a pass.

Why: a check that can't fail passes forever, including on the day it stops
measuring anything. strata-g learned this four times, twice after the wrong
conclusion had been reported. Its three assertions are cheap:

- **observed:** the count of what was measured is non-zero;
- **changed:** where a change is expected, an identical before/after is a
  finding about the instrument, not the code;
- **sensitive:** perturb something the measurement should detect, and
  confirm the reading moves.

Applied here:

- A build-size budget (R2) is checked only after the report shows the build
  saw the expected number of pages.
- A page-weight test (R3) loads a fixture page known to exceed the
  threshold, and asserts pagination engaged, before it asserts anything is
  under budget.
- Build-time series (R6) record the runner and the input size with each
  point, so a flat line can be told apart from a broken probe.

The reviewer's question is not "is this number right?" but **"what would
make this number different?"**

*v1 · **Active** · origin: Adopted from [SG-DP-022](https://github.com/dmarx/strata-g/blob/main/docs/design-principles.md#dp-22), which caught wrong conclusions four times in strata-g, twice after they had been reported as findings. mantle's requirements are budgets checked against measurements ([ADR-001](../record/decisions.d/ADR-001.md) R1-R3, R6)*

<a id="dp-10"></a>

## 10. A guard pins the invariant that was violated, not the patch that fixed it

A test written after a bug asserts the property the bug broke. It does not
restate the fix.

Why: reading the diff backwards gives "assert the code calls B". That passes
the day it is written, fails only if someone edits that exact line, and lets
the same bug back in two lines over, through a different call, or in a file
that didn't exist yet. It looks like coverage, and isn't.

Applied here:

- A page that rendered blank is guarded by "every fixture page reaches
  `rendered` or `error` with a reason", not by "this function is now
  awaited".
- A broken link after a path change is guarded by "every link in every
  fixture resolves to a page in the manifest", not by a test of the one
  rewritten path.

The corollary: the invariant guard usually covers more than the bug did,
and it can be failing somewhere else on the day it lands. That is it doing
its job. Fix or list those cases; don't narrow the guard.

*v1 · **Active** · origin: Adopted from [SG-DP-024](https://github.com/dmarx/strata-g/blob/main/docs/design-principles.md#dp-24), the companion to [SG-DP-022](https://github.com/dmarx/strata-g/blob/main/docs/design-principles.md#dp-22) there*

<a id="dp-11"></a>

## 11. A capability isn't generic until it has been demonstrated on more than one consumer

Call a capability generic only after a second consumer has used it.

Why: an interface written for one caller is shaped like that caller by
construction. It compiles, it passes, and its coupling is invisible until
someone else tries it. The second consumer is worth far more than the first.

Applied here:

- **"Usable without luria"** is a claim until a plain directory of markdown
  publishes through `mantle scan` with no luria installed. Until then the
  manifest schema is luria's shape with a general-sounding name.
- The fixture set includes at least two producers (a luria record and a
  plain tree) from the first build, so a luria-only assumption fails a test,
  not a user.
- Display properties a producer passes (status, kind, typed links) are
  rendered generically. A field mantle special-cases by name is a coupling to
  one producer.

The corollary: don't build an abstraction ahead of its second consumer.
Write the concrete case, and generalise when the second one arrives.

*v1 · **Active** · origin: Adopted from [SG-DP-021](https://github.com/dmarx/strata-g/blob/main/docs/design-principles.md#dp-21). mantle's README and [ADR-001](../record/decisions.d/ADR-001.md) promise it is usable without luria. That promise is exactly this kind of claim*

<a id="dp-12"></a>

## 12. Put a seam where you'll change what's behind it

Before changing how something is represented, or what answers for it, put
one boundary in front of it. Move every consumer onto that boundary first.
Then make the change behind it.

Why: a change that has to edit every consumer at once lands as one big
risky diff. Behind a seam, it is a one-site edit, landed in steps, green at
each one, and the consumers never learn the representation moved.

Applied here:

- **Where a document comes from** (deployed bytes, a raw source URL, a
  database query) sits behind one `fetchDocument` boundary from the first
  version, because [ADR-001](../record/decisions.d/ADR-001.md) already names three answers to that question.
- **Where a view's rows come from** (committed markdown now, a graph query
  later) is a seam of its own for the same reason.

The corollary: a seam is cheap to keep but not free. Put one only where a
change is planned or has happened twice. A seam in front of everything is
indirection.

*v1 · **Active** · origin: Adopted from [SG-DP-012](https://github.com/dmarx/strata-g/blob/main/docs/design-principles.md#dp-12). mantle's [ADR-001](../record/decisions.d/ADR-001.md) already plans three successive data sources for the same reads: deployed bytes, raw.githubusercontent.com, and later a LadybugDB export*

<a id="dp-13"></a>

## 13. Presentation is free to change; durable identity is not

Wording, layout and labels are presentation: change them whenever a better
one appears. Anything something outside mantle depends on is identity:
change it only with an alias or a migration.

Why: a renamed label costs nothing. A renamed URL breaks every inbound link,
and a renamed manifest key breaks every producer that writes it. The two
look alike in a diff and cost nothing alike.

Applied here:

- **URLs are source paths** ([ADR-001](../record/decisions.d/ADR-001.md) R4), and anchors are the producer's, so
  moving a record onto mantle breaks no link. A page that moves gets a
  redirect entry, not a dead URL.
- **Manifest keys are a contract** with every producer. Renaming one is a
  schema version bump, read side by side with the old one for a release.
- **A test selects by identity** (a data attribute, a page code), never by
  visible text, so a copy edit can't break it.

*v1 · **Active** · origin: Adopted from [SG-DP-006](https://github.com/dmarx/strata-g/blob/main/docs/design-principles.md#dp-6). mantle's [ADR-001](../record/decisions.d/ADR-001.md) R4 (stable URLs) and its cross-repository manifest contract are both identity in this sense*

<a id="dp-14"></a>

## 14. Pilot a change on a sample before sweeping

When a change will land on many things, apply it to a small sample first,
let the owner look, and then sweep.

Why: a rule can be read and agreed with and still come out wrong in
application. Its wording describes what the author pictured, and the things
it lands on vary more than that. The sample is where the gap shows, while it
is cheap to fix.

Applied here:

- **Records move onto mantle smallest first**: luria's own record, then
  strata-g's or mantle's, and nucleation's last. Each move is checked
  against the published Quartz site it replaces before the next one starts.
- A manifest schema change is applied to the fixtures and one real producer
  before the others are asked to follow.

*v1 · **Active** · origin: Adopted from [NU-DP-007](https://github.com/dmarx/nucleation/blob/main/docs/design-principles.md#dp-7). mantle's first real use is moving existing Luria records off Quartz, and those records range from about 400 documents (luria's) to about 13,400 (nucleation's)*

<a id="dp-15"></a>

## 15. Practice how you play — experiment on the feature already integrated, so adopting it is a merge

When a feature is an experiment, build it where the feature would live:
at the paths, with the build and the tests, that it will have if it is
adopted, on a branch of its own. The branch is the quarantine. An open
pull request is the experiment, merging it adopts the feature, and closing
it rejects the feature. Adopting it should be a merge, never a move.

Why: git already keeps an unmerged experiment off the main line, so
nothing is gained by also building it somewhere the product doesn't
live. What is lost is paid for at integration. Everything built outside
the feature's real place is built for the wrong one: its imports, its
paths, its package manifests, its build, and which checks run on it. All
of that has to be found and rewritten once the answer is yes, and the
longer the experiment runs, the more of it there is. Meanwhile it is not
exercised the way the product will be, so what it proves is partly about
the wrong thing. An experiment run on the integrated feature skips that
step and tests what will actually ship.

This is not about a folder. A directory named `experiments/` is fine for
what belongs in one: measurements, harnesses that compare alternatives,
and results that decisions cite. These import the product rather than
being it. The objection is to developing a feature somewhere other than
where it will live, whatever that place is called.

What it costs here: mantle's repository was empty when its spikes
started. The features grew inside `experiments/`, each with its own
package, its own build and tests that CI didn't run. One spike imported
another by relative path (`../../static-search/web/src/`). The page got
Browse, documents, graph views and two searches there, and the record site
was then built from inside a spike ([ADR-011](../record/decisions.d/ADR-011.md)). Adopting what already worked
took a 93-file move. It also meant untangling two builds that mixed the
product with checks only nucleation could run, and finding that the
record site had shipped without search, because the index's build had
stayed behind ([ADR-012](../record/decisions.d/ADR-012.md)).

Applied here:

- **A feature experiment starts on a branch, in `src/`, `mantle/`,
  `scripts/` and `tests/`**, behind whatever lets the owner see it: a
  route, a flag, a build option. Its pull request says it is an experiment.
- **Its answer is filed with the pull request that settles it**, as a
  decision or a devlog entry saying yes or no.
- **`experiments/` keeps measurements**: the spikes' results and
  harnesses, and new ones that will be rerun. Feature code doesn't go
  there ([ADR-013](../record/decisions.d/ADR-013.md)).

*v1 · **Active** · origin: The owner, on 2026-12-21, after promoting mantle's spikes out of `experiments/` took a 93-file move: segregating experiments in the source tree is unnecessary when branches already segregate them, and it complicates integration. "Practice how you play." And then: nothing against a folder named `experiments/`, which can stay for measurements; the issue is developing features in a way that adds an integration step later, when they could have been experimented with already integrated*

<a id="dp-16"></a>

## 16. Where a code and its title name a document together, the code is the link and the title is text

Where a page names a document by its code and its title together, link the
code and leave the title as plain text beside it. A title links only where
no code is shown with it.

Why: a long title made into a link is a wall of underlined colour. It reads
as one control, not as a sentence, and a list of them reads as one block. A
code is short, has the same shape everywhere and names exactly one document,
so as the anchor it gives every name the same small target in the same
place, and the title beside it reads as prose. The two together also made
links wrap across lines, where a click on the gap between them misses.

Applied here (`codeTitle` in `src/dom.js`):

- A document page's Links and Linked from panel: the relation, then the code
  as the link and the title as text.
- A list view's title column is a link only when the view shows no code
  column; with one, the code is the link.
- Search results and the "Similar to" heading, a term page's table, and the
  graph views' steps, which already linked only the code.

The corollary: a title stays a link where it is the only name shown, as in
a list view configured without a code column. The rule is about not linking
the same document twice side by side, not about titles never being links.

*v1 · **Active** · origin: The owner, on 2026-12-22, reading nucleation's EXEC-019, whose Links panel names eleven documents by code and long title, each pair one link: link just the code and leave the title as text, so we don't end up with a big wall of blue*
