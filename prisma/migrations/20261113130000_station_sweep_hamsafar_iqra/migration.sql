-- Station sweep, 13 November 2026: two stations added, each listed on paknev.com
-- (marked "Verified by PakNEV"), chargepk.com and SaraiCharge with pins within 59 m:
--   Shell Recharge, Hamsafar II, Multan  -- held back on 9 November because no source
--     named its plug; paknev.com, chargepk.com and SaraiCharge now all list 60 kW CCS2.
--   Iqra EV Charging Station, Sahiwal    -- held back on 9 November because no source
--     identified the site; paknev.com now gives the address and its pin agrees with
--     chargepk.com and SaraiCharge to within 3 m.
--
-- Checked and NOT added (evidence in data/stations.json): stations listed only on
-- SaraiCharge, or on SaraiCharge and chargepk.com with identical pins (chargepk.com
-- mirrors SaraiCharge there, so it is not a second source); Power Solar EV Charging,
-- Sahiwal (paknev.com and chargepk.com pins 3 km apart); Kaira Motors, Gujrat
-- (chargepk.com lists "0 kW"). Pins kept: Total Redclay, Multan (paknev.com's pin is
-- 5 km off Nusrat Road; ours is on it per OpenStreetMap), Aramco Expo Centre, Lahore.
--
-- DATA ONLY: no table or column changes. New stations only into a database that
-- already holds the catalogue. ON CONFLICT DO NOTHING.

DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Car" LIMIT 1) THEN
    INSERT INTO "Station" ("id", "slug", "name", "description", "street", "area", "city", "province", "country", "lat", "lng", "status", "venueType", "network", "phone", "website", "amenities", "operatingHours", "photos", "isVerified", "updatedAt")
    VALUES
      ('rs-shell-recharge-hamsafar-ii-multan', 'shell-recharge-hamsafar-ii-multan', 'Shell Recharge, Hamsafar II, Multan', 'DC fast charging, up to 60 kW. Plugs: CCS2, two guns. At the Hamsafar II filling station (Shell) on Suraj Kund Road, near Madina Town, Multan. paknev.com (marked “Verified by PakNEV”) lists two 60 kW CCS2 guns, open 24 hours, Rs 115/kWh; chargepk.com (operated by Shell Pakistan) and SaraiCharge (added by a driver) list the same charger and price. Nothing reports this charger’s live status.', 'Suraj Kund Road, near Madina Town', 'Umar Colony', 'Multan', 'Punjab', 'Pakistan', 30.166459, 71.464424, 'unknown', 'standalone', 'Shell', '03200609700', NULL, '[]', '{"is24Hours":true,"sunday":{"open":"00:00","close":"23:59","isClosed":false},"monday":{"open":"00:00","close":"23:59","isClosed":false},"tuesday":{"open":"00:00","close":"23:59","isClosed":false},"wednesday":{"open":"00:00","close":"23:59","isClosed":false},"thursday":{"open":"00:00","close":"23:59","isClosed":false},"friday":{"open":"00:00","close":"23:59","isClosed":false},"saturday":{"open":"00:00","close":"23:59","isClosed":false}}', '[]', false, NOW()),
      ('rs-iqra-ev-charging-station-sahiwal', 'iqra-ev-charging-station-sahiwal', 'Iqra EV Charging Station, Sahiwal', 'AC charging, 22 kW. Plugs: Type 2. In the main market of Ganj Shakar Colony (89/6R) on Mohammed Pur Road, Sahiwal. paknev.com (marked “Verified by PakNEV”) lists one 22 kW Type 2 point, open 24 hours, Rs 150/kWh; chargepk.com and SaraiCharge (added by a driver) list the same charger, SaraiCharge at Rs 140/kWh. Other numbers listed: 0321 6909131 (paknev.com), 0304 4027552 (SaraiCharge). Nothing reports this charger’s live status.', 'Main Market, 89/6R, Mohammed Pur Road', 'Ganj Shakar Colony', 'Sahiwal', 'Punjab', 'Pakistan', 30.684047, 73.083971, 'unknown', 'other', '', '03056744795', NULL, '[]', '{"is24Hours":true,"sunday":{"open":"00:00","close":"23:59","isClosed":false},"monday":{"open":"00:00","close":"23:59","isClosed":false},"tuesday":{"open":"00:00","close":"23:59","isClosed":false},"wednesday":{"open":"00:00","close":"23:59","isClosed":false},"thursday":{"open":"00:00","close":"23:59","isClosed":false},"friday":{"open":"00:00","close":"23:59","isClosed":false},"saturday":{"open":"00:00","close":"23:59","isClosed":false}}', '[]', false, NOW())
    ON CONFLICT DO NOTHING;

    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES
      ('rs-shell-recharge-hamsafar-ii-multan-c0', 'rs-shell-recharge-hamsafar-ii-multan', 'CCS2', 60, 2, 2, 'available', '[]'),
      ('rs-iqra-ev-charging-station-sahiwal-c0', 'rs-iqra-ev-charging-station-sahiwal', 'Type2', 22, 1, 1, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
