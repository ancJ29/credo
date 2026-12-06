# audit-backbone — docs

- [`memo/the-listener-is-the-boundary.md`](memo/the-listener-is-the-boundary.md) — why the keyed and open routes sit on two muxes, a gate on each, no 405, `/health`, loopback; the keyed one reads any tenant's feeds with the key.
- [`memo/the-reader-takes-a-token.md`](memo/the-reader-takes-a-token.md) — why the open listener's feeds read with a one-hour token, its price, CORS `*`, and why there is no rate limit.
- [`memo/a-201-means-committed.md`](memo/a-201-means-committed.md) — why a write answers only after its commit, what a 201 survives, and why there is no queue or group commit.
- [`memo/retention-is-a-predicate.md`](memo/retention-is-a-predicate.md) — the sweep is the only retention there is.
