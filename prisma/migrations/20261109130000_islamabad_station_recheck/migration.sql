-- Islamabad recheck, 9 November 2026: corrections to six researched stations and
-- three stations added.
--
-- DATA ONLY: no table or column changes.
--
-- Each station was compared field by field across paknev.com (which visited every
-- Islamabad site in July-August 2026), chargepk.com, SaraiCharge and Open Charge Map.
-- Port counts follow paknev.com's visits: Open Charge Map counts charging units
-- ("bays"), and a dual-gun unit is one bay but two ports. Where listings disagree
-- and no visit settles it, the stored value is kept and the description says so.
-- Evidence per field: data/stations.json (detailSources.recheck, coordEvidence).
--
-- Guards: an UPDATE changes a value only while it is still the one found wrong;
-- connectors are inserted only for a station that exists; the new stations are
-- inserted only into a database that already holds the catalogue (a fresh one
-- gets them from data/db-export/). ON CONFLICT DO NOTHING throughout.
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Station" WHERE "id" = 'rs-aramco-g-6-4-islamabad') THEN
    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES ('rs-aramco-g-6-4-islamabad-c1', 'rs-aramco-g-6-4-islamabad', 'CHAdeMO', 62, 1, 1, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: paknev.com (visited 10 August 2026), chargepk.com and Open Charge Map all list a CHAdeMO plug as well; it is shown at 62 kW, the figure paknev.com gives. No phone number is published (paknev.com: “Phone number not available”). Listed prices differ: Rs 110/kWh on paknev.com, Rs 125/kWh on chargepk.com, SaraiCharge and Open Charge Map.', "updatedAt" = NOW() WHERE "id" = 'rs-aramco-g-6-4-islamabad' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Connector" SET "ports" = 2, "availablePorts" = 2 WHERE "id" = 'rs-attock-petroleum-blue-area-islamabad-c0' AND "ports" = 1;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: the 180 kW unit has two CCS2 guns (paknev.com, visited 10 August 2026; SaraiCharge, “2 points”). paknev.com also lists a third, 22 kW gun; the Type 2 plug’s power and count are not published. SaraiCharge also lists 0313 7762840.', "updatedAt" = NOW() WHERE "id" = 'rs-attock-petroleum-blue-area-islamabad' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: listings disagree on the chargers here. Open Charge Map and SaraiCharge list a 120 kW unit and a second, 60 kW unit with two points; paknev.com, after a visit on 10 August 2026, lists one 120 kW unit with two CCS2 guns. The figures above follow the first until one is confirmed. Phone numbers differ too: 0317 5684796 (paknev.com), 0327 5395080 (chargepk.com, SaraiCharge).', "updatedAt" = NOW() WHERE "id" = 'rs-go-green-avenue-centaurus-mall-basement-2-islamabad' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Connector" SET "ports" = 2, "availablePorts" = 2 WHERE "id" = 'rs-go-green-avenue-i-9-3-islamabad-c0' AND "ports" = 1;
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Station" WHERE "id" = 'rs-go-green-avenue-i-9-3-islamabad') THEN
    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES ('rs-go-green-avenue-i-9-3-islamabad-c1', 'rs-go-green-avenue-i-9-3-islamabad', 'CHAdeMO', 60, 1, 1, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: two CCS2 guns and a 60 kW CHAdeMO plug, as paknev.com found on a visit on 31 July 2026. The charger is at the Haval Experience Centre, which some directories list as a separate station. paknev.com gives the address as Plot 295, Street 3; Open Charge Map gives Street 1.', "updatedAt" = NOW() WHERE "id" = 'rs-go-green-avenue-i-9-3-islamabad' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Connector" SET "ports" = 2, "availablePorts" = 2 WHERE "id" = 'rs-hubco-green-pso-marwat-i-8-markaz-islamabad-c0' AND "ports" = 1;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: two CCS2 guns, and working when paknev.com visited on 10 August 2026. A driver has since reported it offline on SaraiCharge (undated); check before you depend on it.', "updatedAt" = NOW() WHERE "id" = 'rs-hubco-green-pso-marwat-i-8-markaz-islamabad' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Connector" SET "ports" = 2, "availablePorts" = 2 WHERE "id" = 'rs-tesla-industries-i-10-3-islamabad-c0' AND "ports" = 1;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: two CCS2 guns (paknev.com, visited 10 August 2026). Listings disagree on power: 240 kW on paknev.com, 120 kW on Open Charge Map, 60 kW on chargepk.com and SaraiCharge. paknev.com places it at 81-F, Street 6, at the XPENG showroom.', "updatedAt" = NOW() WHERE "id" = 'rs-tesla-industries-i-10-3-islamabad' AND position('Rechecked 9 November 2026' in "description") = 0;
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Car" LIMIT 1) THEN
    INSERT INTO "Station" ("id", "slug", "name", "description", "street", "area", "city", "province", "country", "lat", "lng", "status", "venueType", "network", "phone", "website", "amenities", "operatingHours", "photos", "isVerified", "updatedAt")
    VALUES
      ('rs-hubco-green-attock-f-11-markaz-islamabad', 'hubco-green-attock-f-11-markaz-islamabad', 'HUBCO Green, Attock F-11 Markaz', 'DC fast charging, up to 60 kW. Plugs: CCS2. At the Attock Petroleum forecourt in F-11 Markaz. The pin marks the charging site. Details as listed on chargepk.com and SaraiCharge (which marks it verified), checked 9 November 2026; Open Charge Map lists the site too, still as planned. Price listed: Rs 110/kWh (chargepk.com, SaraiCharge, Open Charge Map). Nothing reports this charger’s live status.', 'Hilal Road', 'F-11 Markaz', 'Islamabad', 'Islamabad Capital Territory', 'Pakistan', 33.6852943, 72.9856938, 'unknown', 'standalone', 'HUBCO Green', '0512103678', 'https://hubcogreen.com/', '[{"type":"restaurant","available":true,"note":"Within 150 m on OpenStreetMap: One Potato  Two Potato, Pizza Originale"},{"type":"cafe","available":true,"note":"Within 150 m on OpenStreetMap: The Nutella Spot"},{"type":"prayer","available":true,"note":"Within 150 m on OpenStreetMap: Aman Bargah Mosque, Imam Bargah"},{"type":"parking","available":true,"note":"Within 150 m on OpenStreetMap"}]', '{}', '[]', false, NOW()),
      ('rs-pso-neon-filling-station-g-13-1-islamabad', 'pso-neon-filling-station-g-13-1-islamabad', 'PSO Neon Filling Station, G-13/1', 'DC fast charging. Plugs: CCS2. At the PSO forecourt in G-13/1. Listings disagree on power: chargepk.com gives 150 kW over CCS2, SaraiCharge 250 kW (listed as Type 2), so no figure is shown. Four drivers have confirmed it working on SaraiCharge. Price listed: Rs 120/kWh (chargepk.com, SaraiCharge). The pin marks the charging site. Details checked 9 November 2026. Nothing reports this charger’s live status.', 'Street 101', 'G-13/1', 'Islamabad', 'Islamabad Capital Territory', 'Pakistan', 33.6403967963776, 72.9598543043058, 'unknown', 'standalone', 'PSO', NULL, 'https://psopk.com/en/fuels/electric-vehicle-charger', '[]', '{}', '[]', false, NOW()),
      ('rs-mall-viii-mumtaz-city', 'mall-viii-mumtaz-city', 'Mall VIII, Mumtaz City', 'DC fast charging, up to 120 kW. Plugs: CCS2. At Mall VIII in Mumtaz City, on the H-19 edge of Islamabad (administratively Fateh Jang tehsil, Attock district). Listed on chargepk.com only, checked 9 November 2026; no second source confirms it yet. Price listed: Rs 120/kWh (chargepk.com). The pin marks the mall. Nothing reports this charger’s live status.', 'Plot 8', 'Mumtaz City, H-19', 'Fateh Jang', 'Punjab', 'Pakistan', 33.5820707286976, 72.8540959108639, 'unknown', 'mall', '', NULL, NULL, '[]', '{}', '[]', false, NOW())
    ON CONFLICT DO NOTHING;
    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES
      ('rs-hubco-green-attock-f-11-markaz-islamabad-c0', 'rs-hubco-green-attock-f-11-markaz-islamabad', 'CCS2', 60, 0, 0, 'available', '[]'),
      ('rs-pso-neon-filling-station-g-13-1-islamabad-c0', 'rs-pso-neon-filling-station-g-13-1-islamabad', 'CCS2', 0, 0, 0, 'available', '[]'),
      ('rs-mall-viii-mumtaz-city-c0', 'rs-mall-viii-mumtaz-city', 'CCS2', 120, 0, 0, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
