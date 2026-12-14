-- Removes the six sample charging stations and one test business listing, at the
-- product owner's request (2026-11-06).
--
-- DATA ONLY. The stations are the fixture rows the site was built against
-- (stn-001 … stn-006: an example.pk website, reviews by users who do not exist);
-- until now they were kept and labelled "Example listing". Their connectors and
-- the 23 invented reviews go with them (ON DELETE CASCADE). The business is the
-- "MALL OF FAISALABAD" listing submitted from a team address as a test; its
-- documents, stats and applications cascade with it.
--
-- Each row is matched on its id AND an identifying field, so a real row that
-- happened to reuse an id would be left alone. Running it twice deletes nothing
-- the second time.

DELETE FROM "Station"
WHERE "id" IN ('stn-001', 'stn-002', 'stn-003', 'stn-004', 'stn-005', 'stn-006')
  AND "name" IN ('Mall Road EV Hub', 'F-10 Charging Point', 'Clifton Fast Charge',
                 'Gulberg Charging Station', 'Blue Area EV Station', 'DHA Charging Hub');

DELETE FROM "Business"
WHERE "id" = '204c7055-be3e-4c58-a6c4-787e10693bda'
  AND "businessName" = 'MALL OF FAISALABAD'
  AND "email" = 'ahmadnadwwm1@gmail.com';
