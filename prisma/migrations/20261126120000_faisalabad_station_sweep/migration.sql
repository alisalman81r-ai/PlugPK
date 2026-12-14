-- Faisalabad station sweep, 26 November 2026.
--
-- Added:
--   CITA Chargers, Mall of Faisalabad -- two 160 kW CCS2 points, listed on paknev.com
--     ("Verified by PakNEV", operator CITA Chargers), SaraiCharge, Open Charge Map
--     (OCM-515287) and chargepk.com, all four pins within 50 m of the mall on
--     OpenStreetMap; the pin is Open Charge Map's, 15 m from it. With its photograph
--     (SaraiCharge, credited in src/data/stationPhotoCredits.ts).
--   Brix EV Charging Station, Faisalabad -- one 22 kW CCS2, paknev.com ("Verified by
--     PakNEV") and zvolta.com, same pin. Held back on 6 November because no source
--     independent of the spreadsheet confirmed it.
--
-- Corrected:
--   Total Parco Al Quraish, M-3 Industrial City -- operator Electrify (paknev.com,
--     zvolta.com, chargepk.com) and the 7 kW Type 2 point paknev.com lists.
--   Shell Amanat & Hassan Zahid, Khurrianwala -- coming soon: paknev.com still marks
--     it "Coming Soon" and SaraiCharge's photo shows the cables still wrapped.
--
-- Checked and NOT added (reasons in data/stations.json): MG Lyallpur Motors (pin
-- rounded to about 100 m), Zainab Engineering (listings contradict themselves),
-- Bin Rashid / JSE Home AC chargers (home chargers on one directory only). Shell
-- Recharge, Lyallpur Galleria is the GMSA station already on the map (same pin).
--
-- DATA ONLY: no table or column changes. New rows only into a database that already
-- holds the catalogue, ON CONFLICT DO NOTHING; each correction only while the row
-- still holds the value it replaces, so an operator's later edit is left alone.

DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Car" LIMIT 1) THEN
    INSERT INTO "Station" ("id", "slug", "name", "description", "street", "area", "city", "province", "country", "lat", "lng", "status", "venueType", "network", "phone", "website", "amenities", "operatingHours", "photos", "isVerified", "updatedAt")
    VALUES
      ('rs-cita-chargers-mall-of-faisalabad', 'cita-chargers-mall-of-faisalabad', 'CITA Chargers, Mall of Faisalabad', 'DC fast charging, up to 160 kW. Plugs: CCS2. At the Mall of Faisalabad on Chak 208 Road (Kashmir Pull). paknev.com (“Verified by PakNEV”) lists it as MOF EV Charging Station, run by CITA Chargers: two 160 kW CCS2 points, Rs 80/kWh as an introductory rate. SaraiCharge, Open Charge Map and chargepk.com list the same charger at 160 kW with two CCS2 points; the photo shows a CITA-branded unit with two cables. Listed prices differ: Rs 80/kWh (paknev.com, Open Charge Map) and Rs 98/kWh (SaraiCharge, reported by drivers). Listed hours differ too — 24/7 on paknev.com, 9am–9pm on SaraiCharge — so call ahead. The pin marks the mall. Nothing reports this charger’s live status.', 'Chak 208 Road, Kashmir Pull', 'Mall of Faisalabad', 'Faisalabad', 'Punjab', 'Pakistan', 31.438114672273485, 73.1382476584323, 'unknown', 'mall', 'CITA Chargers', '03018660537', NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-brix-ev-charging-station-faisalabad', 'brix-ev-charging-station-faisalabad', 'Brix EV Charging Station', 'DC charging, 22 kW. Plugs: CCS2. On Judge Wala Road, opposite Touseef Hosiery near Mahi Shah Graveyard, Faisalabad. paknev.com (“Verified by PakNEV”) lists one 22 kW CCS2 charger, independent, open 24/7, Rs 90/kWh; zvolta.com lists the same. At 22 kW it suits a longer stop. The pin marks the charging site. Nothing reports this charger’s live status.', 'Judge Wala Road, opposite Touseef Hosiery, near Mahi Shah Graveyard', 'Bakar Mandi', 'Faisalabad', 'Punjab', 'Pakistan', 31.420167, 73.034749, 'unknown', 'standalone', '', '03217025900', NULL, '[]', '{"is24Hours":true,"sunday":{"open":"00:00","close":"23:59","isClosed":false},"monday":{"open":"00:00","close":"23:59","isClosed":false},"tuesday":{"open":"00:00","close":"23:59","isClosed":false},"wednesday":{"open":"00:00","close":"23:59","isClosed":false},"thursday":{"open":"00:00","close":"23:59","isClosed":false},"friday":{"open":"00:00","close":"23:59","isClosed":false},"saturday":{"open":"00:00","close":"23:59","isClosed":false}}', '[]', false, NOW())
    ON CONFLICT DO NOTHING;

    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES
      ('rs-cita-chargers-mall-of-faisalabad-c0', 'rs-cita-chargers-mall-of-faisalabad', 'CCS2', 160, 2, 2, 'available', '[]'),
      ('rs-brix-ev-charging-station-faisalabad-c0', 'rs-brix-ev-charging-station-faisalabad', 'CCS2', 22, 1, 1, 'available', '[]')
    ON CONFLICT DO NOTHING;

    UPDATE "Station" SET "photos" = '["/images/stations/cita-chargers-mall-of-faisalabad-1.webp"]', "coverPhoto" = '/images/stations/cita-chargers-mall-of-faisalabad-1.webp'
    WHERE "id" = 'rs-cita-chargers-mall-of-faisalabad' AND "photos" = '[]' AND "coverPhoto" IS NULL;
  END IF;
END
$mig$;

UPDATE "Station" SET "network" = 'Electrify', "description" = 'DC fast charging, up to 120 kW. Plugs: CCS2. At the Total Parco Al Quraish forecourt on the expressway into M-3 Industrial City (FIEDMC), Sahianwala. paknev.com visited it on 6 October 2026 and lists two 120 kW guns; chargepk.com (operator given as Electrify Pakistan; open 24/7, washroom, coffee) and SaraiCharge (added by a driver, confirmed by one) list the same. Other number listed: 0300 7665279 (chargepk.com, SaraiCharge). The pin marks the charging site. Nothing reports this charger’s live status.

Rechecked 26 November 2026: paknev.com lists it as live and run by Electrify, with a 7 kW Type 2 point beside the two 120 kW CCS2 guns; zvolta.com and chargepk.com also give the operator as Electrify (Pakistan).', "updatedAt" = NOW()
WHERE "id" = 'rs-total-parco-al-quraish-sahianwala' AND "network" = 'Total Parco';

INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
SELECT 'rs-total-parco-al-quraish-sahianwala-c1', 'rs-total-parco-al-quraish-sahianwala', 'Type2', 7, 1, 1, 'available', '[]'
WHERE EXISTS (SELECT 1 FROM "Station" WHERE "id" = 'rs-total-parco-al-quraish-sahianwala')
ON CONFLICT DO NOTHING;

UPDATE "Station" SET "status" = 'coming-soon', "description" = 'DC charging, 30 kW. Plugs: CCS2. At the Shell Amanat & Hassan Zahid forecourt in Khurrianwala (plus code G73C+J97); who runs the charger is not stated. Listed on chargepk.com and added by a driver on SaraiCharge, checked 9 November 2026. The pin marks the charging site. Nothing reports this charger’s live status.

Rechecked 9 November 2026: paknev.com, told by the operator on 29 October 2026, lists one 30 kW CCS2 gun, open 24 hours, Rs 100/kWh, and said it would be operational by 3 November 2026; no later check has confirmed it open.

Rechecked 26 November 2026: paknev.com still marks it “Coming Soon”, and SaraiCharge''s photo shows the charger with its cables still wrapped, so it is shown as coming soon.', "updatedAt" = NOW()
WHERE "id" = 'rs-shell-amanat-hassan-zahid-khurrianwala' AND "status" = 'unknown';
