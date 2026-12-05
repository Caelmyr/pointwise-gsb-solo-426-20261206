# Impulse Siding

Serve with `python3 -m http.server 8060`, then open the index. It runs without installing packages. Run `node --test` for the rail, sensors and file checks.

Stage either C load, choose a release speed and set the A–B connector. Step once or watch the complete run ledger. Adjacent point carts collide at their exact fractional time, and a fitted connector locks the originals together on contact. Docks bring arriving carts to rest and retain their incoming velocity.

Export a contact CSV, a JSON slip and two real observed C positions. Each gate PNG has two equal rows with the C colour at its own real rail pixel, at one sixtieth of a rail unit per pixel. The JSON slip carries both exact gate positions and times. Load either observation slip again to verify against the current C run. Save a shift midway and reopen it, or archive any earlier slip for export after staging new carts.

## IS-02 double-end strut recovery

Switch the bench mode to **IS-02 double-end recovery**. The light C load, release speed 4 and unlocked A–B pair are fixed; A/B/C keep masses 1/1/2 and rulers 0/4/10, with stations at −4 and 20. Before the run fit one massless front strut on B, in either the 5 or the 6 unit length. The strut only pushes C: it transmits a non-negative compression impulse, never pulls and never locks B and C together. The B–C gap is `10 − 4 − strut length`; the A–B gap and the original rulers are unchanged.

* **Preview both rods first** (`预看两档并选杆`): projections never enter a real ledger. The bench adopts a rod only when both named arrivals are in their receiver bands. A rod is banned when the other recovers more on one side without reducing the other; among remaining rods it picks the larger real recoverable total, then the larger C (right) recovery, then the shorter rod. If neither rod qualifies both ends the bench waits for adjustment.
* When several joints close at the same exact fraction, every connected joint already touching and not separating takes the impulse together: one shared pre-impact velocity set and one shared post-impact set, restitution 1 at every participating joint (separation speed = closing speed), momentum conserved over the whole string, and a strut joint drops out whenever its impulse would be negative. Joints still separated wait for their own real contact.
* Stations stop the arriving cart under the original rule and remove it from later on-rail contact; they read the signed incoming velocity before the stop and book recoverable kinetic energy `½ m v²` using the real mass. Only A at the left station and C at the right station count. One shift fits exactly one rod.
* Save a shift immediately after the first impact and reopen it: the same rod and every already-happened fractional impact continue unchanged.
* The recovery bench first independently rebuilds the full two-station record from the actual fitting, advances and fractional contacts, then fills in the current two receiver bands and returns `deliverable`, `pending` (missing real arrival, missing rating or projection only) or `isolated` (a real energy outside the current band). Refusals keep every cart and the real history untouched.
* Exports: a simultaneous-collision and double-end-arrival JSON (`is-02-…-collision-arrival.json`) and a fractional-time CSV with one row per joint impulse or station arrival. The original IS-01 bench, bare rail, A–B magnetic lock, gate PNGs and slip verification remain available from their original entry points and schema.

Run `node --test` for the rail, sensors, recovery bench and file checks.
