# BiyaheTrack: Feature List and Phases (v0.3)

Extends the research paper. Live tracking of registered PUVs is the **core feature**. Community availability reports are the fallback.

## Stack
- **Frontend (one codebase):** React.js (Vite) with TypeScript, React Router, Mapbox GL JS via `react-map-gl`. The commuter, driver and contributor screens are built **mobile-first**. The moderator/admin console is a desktop layout in the same project.
- **Native apps:** Capacitor wraps the React build into Android and iOS apps. It is added in Phase 3, when real GPS is needed. Phase 1 and 2 run in the browser.
- **Phase 1 data:** local mock data plus a simulated live feed, with no backend.
- **Later:** backend (to be decided), Redis plus WebSocket for the live feed, PostgreSQL with PostGIS.

## Decisions
| # | Decision |
|---|---|
| 1 | Commuters see vehicle **type, route, seat status, ETA, fare**. Plate and driver identity are never shown publicly. |
| 2 | Adaptive GPS interval on the driver app: 3 s moving, 10-15 s slow, 30 s stopped, slower on low battery. |
| 3 | Drivers see a "what is shared / who sees it / not used for enforcement" screen and must accept it before their first trip. |
| 4 | Community availability reports stay as the fallback when no vehicle is broadcasting. |
| 5 | TODA tricycles have fixed routes. The driver or TODA officer records the route, stops and turn points. Free-roam tricycles use "nearby" mode. |
| 6 | Anti-spoofing checks on registration and trips. |
| 7 | Maps use Mapbox. |
| 8 | LRT is a read-only layer (static schedule or official feed). No driver GPS. |
| 9 | **Management accounts.** A TODA, jeepney or bus cooperative, or a bus company opens one management (operator) account and registers its own drivers and vehicles. Drivers don't register alone. Each driver belongs to an operator. |
| 10 | A management account is verified once by a moderator or partner agency (for example, by checking the TODA or franchise papers). After that, the operator approves its own drivers and vehicles. A moderator can still audit and suspend. |

---

## Feature list

Priority: **P1** = core, **P2** = important, **P3** = later. The Phase column says when the feature is built.

### A. Commuter
| ID | Feature | Priority | Phase |
|---|---|---|---|
| C1 | Home map with current location, search for origin and destination, nearby terminals | P1 | 1 |
| C2 | Live vehicle markers on the map (jeepney, bus, UV, tricycle) with type icon, seat colour plus text label | P1 | 1 (simulated), 3 (real) |
| C3 | Vehicle detail sheet: type, route, seat status, ETA to my stop, fare, "updated Ns ago" | P1 | 1 |
| C4 | Stale handling: grey after 30 s, hidden after 90 s | P1 | 1 |
| C5 | Ride options list: route, vehicle type, fare, time, transfers, availability badge | P1 | 1 |
| C6 | Travel guide: route path, numbered board / ride / alight steps, turn points | P1 | 1 |
| C7 | Community availability badge (Many / Few / None / No recent report) as fallback | P1 | 1 |
| C8 | Report availability (queue, seat status, expected departure) | P2 | 1 (UI), 3 (real) |
| C9 | Flag an error or abuse on a route or vehicle | P2 | 1 (UI) |
| C10 | Tricycle "nearby" mode (area count, no exact positions) | P2 | 1 |
| C11 | LRT layer: lines, stations, static schedule | P2 | 1 (static) |
| C12 | Offline region packs and a report queue | P3 | 4 |
| C13 | English and Filipino language toggle | P2 | 1 |
| C14 | Saved places and recent searches | P3 | 2 |

### B. Driver / conductor
| ID | Feature | Priority | Phase |
|---|---|---|---|
| D1 | Sign up and sign in as a driver | P1 | 1 (UI), 3 (real) |
| D1a | Accept an invitation from the operator (link or code) and set up the driver profile and password | P1 | 1 (UI), 3 (real) |
| D2 | Vehicle details are entered by the operator (see F4). The driver sees an assigned vehicle with status: Pending, Approved, Suspended | P1 | 1 (UI), 3 (real) |
| D3 | Consent screen shown before the first trip | P1 | 1 |
| D4 | Start / Pause / End trip | P1 | 1 (simulated) |
| D5 | One-tap seat status: Empty, Filling, Full | P1 | 1 |
| D6 | Live location sharing with a visible "you are sharing" indicator | P1 | 1 (simulated), 3 (real) |
| D7 | Adaptive GPS and a battery saver | P2 | 3 |
| D8 | Trip summary at the end of a trip | P3 | 2 |

### C. Contributor and TODA route builder
| ID | Feature | Priority | Phase |
|---|---|---|---|
| R1 | Route recorder: record the path while riding, or draw it on the map | P1 | 1 (draw), 3 (record) |
| R2 | Stop editor: name and order stops | P1 | 1 |
| R3 | Turn point editor: ordered waypoints with a label, for example "turn left at Palengke" | P1 | 1 |
| R4 | Route details: loop or one-way, fare table, operating hours | P2 | 1 |
| R5 | Submit for review, and a my-contributions status list | P2 | 1 (UI) |
| R6 | Reputation points and badges | P3 | 2 |
| R7 | Operator staff can define and edit the group's routes (replaces the separate TODA officer role, see section F) | P1 | 1 |

### F. Operator / management (TODA, cooperative, bus company)
| ID | Feature | Priority | Phase |
|---|---|---|---|
| F1 | Operator sign-up: organization name, type (TODA / jeepney coop / bus company / other), region, contact person, documents. Status: Pending, Verified, Suspended | P1 | 1 (UI), 3 (real) |
| F2 | Operator staff accounts and roles: owner, admin, dispatcher | P2 | 2 |
| F3 | Driver roster: add a driver directly, invite by link or code, or approve a join request. Deactivate or remove a driver. | P1 | 1 |
| F4 | Vehicle roster: add a vehicle (type, plate (private), capacity, documents), assign it to a route and to one or more drivers, and set its status | P1 | 1 |
| F5 | Route management: create and edit the group's routes, stops, turn points and fares with the route builder (R1-R4). Changes by a verified operator can be published right away with the "operator reported" label, then audited. | P1 | 1 |
| F6 | Live fleet view: the operator's own vehicles on the map with trip status, seat status and stale warnings. The operator sees exact positions of its own fleet only. | P1 | 1 (simulated), 3 (real) |
| F7 | Dispatch tools: mark a driver on duty or off duty, and schedule shifts | P3 | 4 |
| F8 | Operator dashboard: active drivers, trips today, seat status summary, flagged trips | P2 | 2 |
| F9 | Bulk import of drivers and vehicles from CSV | P3 | 2 |
| F10 | Operator activity log: who added or changed which driver, vehicle or route | P2 | 2 |

### D. Moderator and admin
| ID | Feature | Priority | Phase |
|---|---|---|---|
| M1 | Review queue for contributions and operator verification requests | P1 | 2 |
| M2 | Compare a proposed path with the current path on the map, with evidence | P1 | 2 |
| M3 | Approve, reject, or request more information | P1 | 2 |
| M4 | Flagged trips (off route, spoof suspicion) and flagged items | P2 | 2 |
| M5 | Coverage and data-quality dashboard | P2 | 2 |
| M6 | Region management and moderator assignment | P3 | 2 |
| M7 | Audit log view | P3 | 2 |

### E. Platform (backend and trust)
| ID | Feature | Priority | Phase |
|---|---|---|---|
| T1 | Auth and roles: commuter, contributor, driver, operator (owner / admin / dispatcher), moderator, agency, planner, admin. Drivers and vehicles are scoped to their operator. | P1 | 3 |
| T2 | Live pipeline: validator, Redis, pub/sub, WebSocket | P1 | 3 |
| T3 | Anti-spoofing: route adherence (more than 150 m off for more than 60 s), speed limit, mock-location flag, timestamp check, one active trip per vehicle | P1 | 3 |
| T4 | Geographic, crowd and social verification rules, with source labels | P1 | 3 |
| T5 | Availability score from weighted recent reports | P2 | 3 |
| T6 | Consent log and data-minimization jobs (raw positions reduced after a trip) | P1 | 3 |
| T7 | GTFS and open-data export | P3 | 4 |
| T8 | Notifications (push, SMS) | P3 | 4 |

---

## Phases

### Phase 1: UI/UX prototype (React web, mobile-first, mock data)
**Goal:** every main screen and flow works properly in the browser on a phone-sized screen, with no backend. Data is fake but realistic, so the flows can be tested by real users.

**Setup**
- Vite, React and TypeScript project, React Router, a design system (colours, type scale, components), mobile-first layout that is also usable on desktop.
- Mapbox public token in an env variable (`VITE_MAPBOX_TOKEN`), kept out of git.
- A mock data layer behind a service interface (`api/` functions returning promises from local JSON). Phase 3 swaps it for real calls without touching the screens.
- A **live simulator**: vehicles move along the Dasmariñas to Silang route lines, with changing seat status, so the map looks alive.
- Fake sign-in with a role switcher (Commuter, Driver, Operator, Contributor, Moderator) for demos.
- Installable PWA shell (manifest, icons) so testers can add it to their home screen. GPS in a PWA is unreliable when the screen is off, so real tracking waits for Phase 3.

**Screens**
1. **Commuter:** Home map, search, ride options, ride detail with travel guide, vehicle detail sheet, report availability, flag error, LRT lines.
2. **Driver:** Accept the operator invitation, see the assigned vehicle, consent, start trip, trip screen (seat status, sharing indicator), end trip.
3. **Operator:** Sign-up and a "pending verification" state, driver roster with invite and approve, vehicle roster, route management, live fleet map.
4. **Route builder:** Draw the route, stops, turn points, fares, submit.
5. **Shared:** Language toggle (English / Filipino), loading, empty and error states, offline banner.

**UX requirements**
- Usable one-handed on a phone. Status is always shown as text as well as colour. Low data use.
- Accessibility: keyboard navigation, contrast checks, screen-reader labels.
- Empty-map handling: when no vehicle is live, the community badge shows (C7).

**Exit criteria**
- All P1 items marked Phase 1 are clickable end to end.
- The simulated vehicles show, go stale and disappear correctly (C4).
- A walkthrough with 5 or more test users (commuters and at least 2 drivers), with SUS scores and a list of fixes.
- No backend or real GPS needed to demo. It runs in Chrome and Safari on a phone and on desktop.

### Phase 2: Moderator console and dashboards (still mock data)
- Desktop layout for the console: M1-M7, including operator verification.
- Operator staff roles, dashboard, activity log and CSV import (F2, F8-F10).
- Reputation and badges (R6), saved places (C14), trip summary (D8).
- **Exit:** a full demo of all roles on mock data.

### Phase 3: Backend, Capacitor apps and real live tracking (Pilot: Dasmariñas to Silang)
- **3a Backend:** choose the stack, then build auth, the database (SSADM design), the route catalog, vehicle registration, trips, and the live pipeline.
- **3b Native wrap:** add Capacitor, build Android and iOS apps, and add a background geolocation plugin with a foreground service.
- **3c Early device test:** before building more, test background GPS on real phones with the screen off for at least 30 minutes, on Android and iOS, and check battery use. If it is unreliable, decide whether to build only the driver app natively.
- **3d Trust and live:** real GPS, adaptive GPS, anti-spoofing, verification rules, availability score, consent log.
- **3e Switch over:** replace the mock `api/` layer with real calls. Run the pilot corridor with real drivers and measure against a ground-truth survey.

### Phase 4: Scale and polish
Offline region packs, GTFS export, notifications, LRT feed integration, more regions (Cavite, CALABARZON, Metro Manila), then region-by-region expansion.

---

## Open questions
1. **Resolved:** operators register their own drivers and vehicles (decisions 9 and 10).
1a. What proof should a moderator check to verify an operator (TODA accreditation, LGU permit, LTFRB franchise or CPC)? Is one required for every type?
1b. Can a driver belong to more than one operator, for example a driver who works for two cooperatives?
2. LRT: official feed, or a static schedule first? (Phase 1 uses static.)
3. Backend stack for Phase 3: ASP.NET Core as in the paper, or something else?
4. Background geolocation plugin: use a paid one (Transistorsoft) or try the free community plugin first? Decide at step 3c.

## Operator data model (new)
| Entity | Key fields |
|---|---|
| OPERATOR | operator_id, name, type (toda / jeepney_coop / bus_company / other), region_id, status (Pending / Verified / Suspended), verified_by, verified_at |
| OPERATOR_MEMBER | operator_id, user_id, role (owner / admin / dispatcher / driver), status (Invited / Active / Removed) |
| VEHICLE | vehicle_id, operator_id, vehicle_type_id, plate_private, capacity, status |
| VEHICLE_DRIVER | vehicle_id, driver_user_id, active_from, active_to |
| ROUTE | add operator_id (nullable) so a route can belong to a group |

Rules: a driver sees and can broadcast only the vehicles assigned to them. An operator sees live positions only for its own vehicles. Commuters see the public view (decision 1). If an operator is suspended, all of its vehicles stop broadcasting.
