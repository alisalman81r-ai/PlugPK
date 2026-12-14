-- M-1 and M-2 motorway recheck, 9 November 2026: eight researched stations corrected
-- and one station added (A-Charge, Bhera, Islamabad-bound).
--
-- DATA ONLY: no table or column changes.
--
-- Carriageways were settled from where the service-area complexes are mapped on
-- OpenStreetMap, not from listing pins or labels: paknev.com places both Bhera
-- directions at one point, chargepk.com's Hakla labels are reversed, and OpenStreetMap
-- names complexes North/South by position on the map, not by direction of travel.
-- Port counts follow paknev.com's visits (July-August 2026).
--
-- chargepk.com labels several of these chargers "NHA EV Network" where paknev.com
-- visits found the operator (Indigost at Sial and Kallar Kahar Lahore-bound); at Kallar
-- Kahar Islamabad-bound it found Plug Point, which the station now names. The page
-- address (id, slug) is unchanged.
--
-- Guards: every UPDATE matches the value found wrong (the position within 1e-9 degrees);
-- connectors are inserted only for a station that exists; the new station is inserted
-- only into a database that already holds the catalogue. ON CONFLICT DO NOTHING.

UPDATE "Connector" SET "ports" = 4, "availablePorts" = 4 WHERE "id" = 'rs-indigost-chakri-service-area-north-m-2-c0' AND "ports" = 2;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: four CCS2 guns, as paknev.com found on a visit on 9 August 2026 (open 24 hours, Rs 130/kWh). Listings disagree on power: 360 kW is stored (chargepk.com, SaraiCharge), paknev.com lists 240 kW. chargepk.com names the operator “NHA EV Network”; paknev.com’s visit found Indigost Engineering.', "updatedAt" = NOW() WHERE "id" = 'rs-indigost-chakri-service-area-north-m-2' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Connector" SET "ports" = 4, "availablePorts" = 4 WHERE "id" = 'rs-indigost-sial-service-area-north-m-2-c0' AND "ports" = 2;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: four CCS2 guns, as paknev.com found on a visit on 9 August 2026 (open 24 hours, Rs 130/kWh). Listings disagree on power: 360 kW is stored (chargepk.com, SaraiCharge), paknev.com lists 240 kW. chargepk.com names the operator “NHA EV Network”; paknev.com’s visit found Indigost Engineering.', "updatedAt" = NOW() WHERE "id" = 'rs-indigost-sial-service-area-north-m-2' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Station" SET "lat" = 32.7807895, "lng" = 72.7167389, "updatedAt" = NOW() WHERE "id" = 'rs-indigost-kallar-kahar-service-area-south-m-2' AND abs("lat" - 32.781988) < 1e-9 AND abs("lng" - 72.71726699999999) < 1e-9;
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Station" WHERE "id" = 'rs-indigost-kallar-kahar-service-area-south-m-2') THEN
    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES ('rs-indigost-kallar-kahar-service-area-south-m-2-c1', 'rs-indigost-kallar-kahar-service-area-south-m-2', 'CHAdeMO', 180, 2, 2, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: paknev.com’s visit on 11 August 2026 found two CHAdeMO plugs alongside the two CCS2 guns, listing both at 180 kW (Rs 130/kWh, open 24 hours); the stored CCS2 figure of 360 kW follows chargepk.com and SaraiCharge. The pin now sits where paknev.com and chargepk.com both place the charger, in the Lahore-bound service area. chargepk.com names the operator “NHA EV Network”.', "updatedAt" = NOW() WHERE "id" = 'rs-indigost-kallar-kahar-service-area-south-m-2' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Station" SET "name" = 'Plug Point, Kallar Kahar Service Area North (M-2)', "updatedAt" = NOW() WHERE "id" = 'rs-nha-ev-network-kallar-kahar-service-area-north-m-2' AND "name" = 'NHA EV Network, Kallar Kahar Service Area North (M-2)';
UPDATE "Station" SET "network" = 'Plug Point', "updatedAt" = NOW() WHERE "id" = 'rs-nha-ev-network-kallar-kahar-service-area-north-m-2' AND "network" = 'NHA EV Network';
UPDATE "Connector" SET "ports" = 4, "availablePorts" = 4 WHERE "id" = 'rs-nha-ev-network-kallar-kahar-service-area-north-m-2-c0' AND "ports" = 0;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: paknev.com visited the Islamabad-bound service area on 9 August 2026 and found Plug Point’s charger: four CCS2 guns at 240 kW, open 24 hours, Rs 120/kWh, number 0337 5836687. chargepk.com lists the charger here as “NHA EV Network” at 360 kW (the label it also gives Indigost’s chargers at Sial and Kallar Kahar), so it is taken to be the same charger; the stored 360 kW is kept until confirmed. The earlier driver report of a fault (SaraiCharge) predates the visit.', "updatedAt" = NOW() WHERE "id" = 'rs-nha-ev-network-kallar-kahar-service-area-north-m-2' AND position('Rechecked 9 November 2026' in "description") = 0;
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Station" WHERE "id" = 'rs-pso-bhera-service-area-south-m-2') THEN
    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES ('rs-pso-bhera-service-area-south-m-2-c1', 'rs-pso-bhera-service-area-south-m-2', 'CCS2', 120, 2, 2, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Station" WHERE "id" = 'rs-pso-bhera-service-area-south-m-2') THEN
    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES ('rs-pso-bhera-service-area-south-m-2-c2', 'rs-pso-bhera-service-area-south-m-2', 'Type2', 11, 1, 1, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: paknev.com’s visit on 12 August 2026 found a 120 kW unit with two CCS2 guns besides the 60 kW one, and an 11 kW Type 2 point (open 24 hours, Rs 150/kWh). PSO announced one 120 kW and one 60 kW charger for each Bhera service area in 2022. The Lahore-bound service area is the eastern complex; OpenStreetMap names complexes by position on the map.', "updatedAt" = NOW() WHERE "id" = 'rs-pso-bhera-service-area-south-m-2' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: listings disagree on power: 180 kW is stored (SaraiCharge), paknev.com lists two 150 kW guns after a visit on 9 August 2026 (Rs 150/kWh). Kept until confirmed. The Islamabad-bound service area is the western complex, where A-Charge also has a charger.', "updatedAt" = NOW() WHERE "id" = 'rs-pso-bhera-service-area-north-m-2' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: paknev.com (checked by phone on 21 August 2026; Rs 110/kWh) and chargepk.com now list only the two CCS2 guns; the CHAdeMO plug comes from an older listing and may no longer be there. chargepk.com’s Hakla labels are reversed (it calls this the North Bound site); the pin is 34 m from the Islamabad-bound rest area on OpenStreetMap.', "updatedAt" = NOW() WHERE "id" = 'rs-hubco-green-hakla-rest-area-south-m-1' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: paknev.com, checked by phone on 9 August 2026, names the site Shalimar Filling Station and lists two 180 kW guns, open 24 hours (Rs 120/kWh · Generator Backup · Rs 140/kWh); chargepk.com lists 150 kW with CCS2 and CHAdeMO.', "updatedAt" = NOW() WHERE "id" = 'rs-ev-charging-pindi-bhattian-interchange' AND position('Rechecked 9 November 2026' in "description") = 0;
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Car" LIMIT 1) THEN
    INSERT INTO "Station" ("id", "slug", "name", "description", "street", "area", "city", "province", "country", "lat", "lng", "status", "venueType", "network", "phone", "website", "amenities", "operatingHours", "photos", "isVerified", "updatedAt")
    VALUES
      ('rs-a-charge-bhera-service-area-north-m-2', 'a-charge-bhera-service-area-north-m-2', 'A-Charge, Bhera Service Area North (M-2)', 'DC fast charging, up to 120 kW. Plugs: CCS2. On the Islamabad-bound carriageway of the M-2, in the Bhera service area. paknev.com visited it on 9 August 2026 and lists two 120 kW guns, open 8am–8pm, Rs 150/kWh; chargepk.com lists it as “Dewan A-Charge”. paknev.com also lists an A-Charge unit on the Lahore-bound side, which is not on the map because no source places it there. The pin marks the charging site. Nothing reports this charger’s live status.', 'M-2 Motorway, Bhera Service Area (Islamabad-bound)', 'Bhera Service Area', 'Bhera', 'Punjab', 'Pakistan', 32.4535809780695, 72.8858634876223, 'unknown', 'standalone', 'A-Charge', '03028442786', 'https://acharge.com.pk/', '[{"type":"washroom","available":true,"note":"Within 150 m on OpenStreetMap"},{"type":"cafe","available":true,"note":"Within 150 m on OpenStreetMap: Gloria Jean''s, Coffee Bean And Tea Leaf"},{"type":"restaurant","available":true,"note":"Within 150 m on OpenStreetMap: Monal Fusion The Food Mall, Daily Deli Co"},{"type":"shopping","available":true,"note":"Within 150 m on OpenStreetMap: Mart 24 & Amore Bakers"},{"type":"prayer","available":true,"note":"Within 150 m on OpenStreetMap: مسجد بھیرہ موٹروے سروس ایریا ساؤتھ"},{"type":"parking","available":true,"note":"Within 150 m on OpenStreetMap"}]', '{"is24Hours":false,"sunday":{"open":"08:00","close":"20:00","isClosed":false},"monday":{"open":"08:00","close":"20:00","isClosed":false},"tuesday":{"open":"08:00","close":"20:00","isClosed":false},"wednesday":{"open":"08:00","close":"20:00","isClosed":false},"thursday":{"open":"08:00","close":"20:00","isClosed":false},"friday":{"open":"08:00","close":"20:00","isClosed":false},"saturday":{"open":"08:00","close":"20:00","isClosed":false}}', '[]', false, NOW())
    ON CONFLICT DO NOTHING;
    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES
      ('rs-a-charge-bhera-service-area-north-m-2-c0', 'rs-a-charge-bhera-service-area-north-m-2', 'CCS2', 120, 2, 2, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
