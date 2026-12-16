# /// script
# requires-python = ">=3.10"
# dependencies = ["z3-solver==5.5.0.0"]
# ///
"""Check the reader model. Run with uv run --no-project tests/formal/reader.py.

The formulas describe the operations in the files named below. They do not
parse TypeScript or assume that a browser will eventually deliver an event.
"""

from z3 import (
    And, Array, Bools, Concat, If, IntSort, Ints, K, Not,
    Solver, Store, Strings, sat, unsat,
)


def prove(name, goal, *preconditions):
    solver = Solver()
    solver.add(*preconditions)
    if solver.check() != sat:
        raise AssertionError(f"{name}: inconsistent or undecided premises")
    solver.add(Not(goal))
    result = solver.check()
    if result != unsat:
        raise AssertionError(f"{name}: {solver.model() if result == sat else result}")
    print(f"unsat  {name}")


def witness(name, *conditions):
    solver = Solver()
    solver.add(*conditions)
    if solver.check() != sat:
        raise AssertionError(f"{name}: missing counterexample")
    print(f"sat    {name}: {solver.model()}")


# src/utils/wiki-index.ts. Integer node handles denote distinct typed keys.
slug, other = Strings("slug other")
prove("different collections", Concat("post:", slug) != Concat("thinking:", other))
prove("same collection", (Concat("post:", slug) == Concat("post:", other)) == (slug == other))
x, y, source, target = Ints("x y source target")
vertex = IntSort()
empty = K(vertex, K(vertex, False))
forward = Array("forward", vertex, K(vertex, False).sort())
back = Array("back", vertex, K(vertex, False).sort())


def insert(graph, src, dst):
    return If(src == dst, graph, Store(graph, src, Store(graph[src], dst, True)))


def consistent(outgoing, incoming):
    return And(outgoing[x][y] == incoming[y][x], Not(outgoing[x][x]))


# The step needs only the invariant at the arbitrary pair being queried.
out = insert(forward, source, target)
inc = insert(back, target, source)
prove("empty graph", consistent(empty, empty))
prove("transpose and no self loops", consistent(out, inc), consistent(forward, back))
prove("duplicate edge", insert(out, source, target) == out)
prove("add every non-self edge", out[source][target], source != target)

# src/utils/filter-url.ts. Values stand for the entire ordered list for one
# parameter. An empty list denotes deletion. Order between keys is irrelevant.
params = Array("params", IntSort(), IntSort())
k, j, value, other_value = Ints("k j value other_value")
edited = Store(params, k, value)
prove("idempotent filter", Store(edited, k, value) == edited)
prove("untouched parameters", edited[j] == params[j], j != k)
prove("independent filters commute",
      Store(edited, j, other_value) == Store(Store(params, j, other_value), k, value), j != k)

# src/utils/books-filter.ts. Matches are a fixed ordered list between inputs.
n, a, shown, i = Ints("n anchor shown i")
limit = If(a + 1 > 36, a + 1, 36)
initial = If(n < limit, n, limit)
prove("anchor is in first batch", And(initial >= 0, initial <= n, initial > a),
      n >= 0, a >= -1, a < n)
end = If(shown + 36 < n, shown + 36, n)
valid = And(0 <= shown, shown <= n)
prove("strictly decreasing number left", And(0 <= n - end, n - end < n - shown),
      valid, shown < n)
prove("last batch is stable", end == n, valid, shown == n)
old = And(0 <= i, i < shown)
added = And(shown <= i, i < end)
prove("visible prefix without overlap",
      And(Not(And(old, added)), (old | added) == And(0 <= i, i < end)), valid)

# scripts/ai_report/weekly.py. Fresh date, all numbered archives readable.
count, largest, used = Ints("count largest used")
new_issue = If(count > largest, count, largest) + 1
prove("fresh issue exceeds every recognized issue", new_issue > used,
      count >= 0, largest >= 0, used <= largest)
witness("old count + 1 on archive {2,3}", count == 2, used == 3, count + 1 == used)

# src/utils/setting-utils.ts and src/components/Intro.astro. Revisions are
# exact, monotonically increasing integers within a single document lifetime.
rev, latest, wanted, current = Ints("callback latest wanted current")
applied, visible = Bools("applied visible")
result = If(And(rev == latest, Not(applied)), wanted, current)
prove("stale or repeated theme cannot win", result == current, (rev < latest) | applied)
prove("fresh theme is applied", result == wanted, rev == latest, Not(applied))
witness("unguarded reverse callbacks", rev == 1, latest == 2, wanted == 1, current == 0,
        rev < latest, wanted != current)
after_finish = latest + 1
prove("cancelled intro token cannot resume", Not(And(visible, rev == after_finish)),
      rev <= latest)

# src/utils/wiki-graph-runtime.ts. The old filter counts a self-edge once.
# For any prefix length, equivalent counts stay equal after the next edge.
old_count, bucket = Ints("old_count bucket")
scan = old_count + If((x == source) | (x == target), 1, 0)
indexed = bucket + If(x == source, 1, 0) + If(And(source != target, x == target), 1, 0)
prove("degree index agrees with edge scan", indexed == scan, old_count == bucket)

# src/utils/banner-state.ts. Here images can be any nonnegative integer.
images, = Ints("images")
home, desktop, banner, carousel, reduced = Bools("home desktop banner carousel reduced")
show = And(banner, images > 0, desktop | home)
rotate = And(show, carousel, images > 1, Not(reduced))
copy_mode = If(show, If(home, 1, 2), 0)
prove("mobile context has no banner", And(Not(show), copy_mode == 0, Not(rotate)),
      Not(home), Not(desktop), images >= 0)
prove("rotation needs motion and multiple images", And(show, Not(reduced), images >= 2),
      rotate)
prove("banner copy modes partition visible states", (copy_mode != 0) == show, images >= 0)

# src/layouts/Layout.astro. Swup 4.8.2 registers its popstate listener
# synchronously in enable(), before the first await. Model only startup.
created, enabled, owned, moved = Bools("created enabled owned moved")
early_reload = And(Not(enabled), Not(created), owned, moved)
swup_handles = And(created, owned, moved)
prove("one eligible handler for a cross-path Swup traversal",
      early_reload != swup_handles, owned, moved, Not(enabled) | created)
prove("no early reload for unrelated history", Not(early_reload), Not(owned) | Not(moved))

# Layout.astro. A script replay during a Swup visit retains document.referrer.
# Classify the fragment into empty, explicit #intro, or other (including #blog).
loading, external, arrival, autoplay = Bools("loading external arrival autoplay")
bare, explicit = Bools("bare explicit")
old_play = explicit | And(bare, autoplay, external, arrival)
play = explicit | And(loading, bare, autoplay, external, arrival)
prove("normal entry policy unchanged", play == old_play, loading)
prove("internal visits require an explicit replay", play == explicit, Not(loading))
witness("old navigation replays original referrer", Not(loading), external, arrival,
        autoplay, bare, Not(explicit), old_play, Not(play))
