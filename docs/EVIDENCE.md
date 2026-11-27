# Validation evidence

Fill this in after running the project. Add screenshots to `docs/screenshots/`.

| Requirement | How checked | Result | Evidence |
|---|---|---|---|
| F1 login / register | `npm test` and manual login | | |
| F2 role checks | `npm test` (customer and sales blocked from product create) | | |
| F5, F6 checkout and stock | `npm test` checkout test | | |
| F7 invoice tax | `npm test` (subtotal 2000, tax 200, total 2200) | | |
| F8, F9 workflow and cancel | `npm test` | | |
| F10 order privacy | `npm test` (other customer gets 404) | | |
| F12 audit log | `npm test`; Admin > Activity log screenshot | | |
