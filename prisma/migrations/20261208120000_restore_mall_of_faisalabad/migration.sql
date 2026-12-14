-- CITA Chargers, Mall of Faisalabad: back on the map, verified, 8 December 2026.
--
-- The station was deleted from the admin portal. It is restored from its record
-- in data/stations.json (added 26 November 2026, 20261126120000): two 160 kW CCS2
-- points at the Mall of Faisalabad, run by CITA Chargers. Its copied photo was
-- dropped on 3 December, so it comes back without one; the owner adds their own.
-- It carries the verified badge (checked by the plugpk team, valid six months).
--
-- DATA ONLY. On a database that holds the catalogue: insert the station and its
-- connector where they are missing (ON CONFLICT DO NOTHING); where the station is
-- still there, only switch the verified badge on, if it is off.

DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Car" LIMIT 1) THEN
    INSERT INTO "Station" ("id", "slug", "name", "description", "street", "area", "city", "province", "country", "lat", "lng", "status", "venueType", "network", "phone", "website", "amenities", "operatingHours", "photos", "isVerified", "verifiedAt", "verifiedBy", "updatedAt")
    VALUES
      ('rs-cita-chargers-mall-of-faisalabad', 'cita-chargers-mall-of-faisalabad', 'CITA Chargers, Mall of Faisalabad', 'DC fast charging, up to 160 kW. Plugs: CCS2. At the Mall of Faisalabad on Chak 208 Road (Kashmir Pull). paknev.com (“Verified by PakNEV”) lists it as MOF EV Charging Station, run by CITA Chargers: two 160 kW CCS2 points, Rs 80/kWh as an introductory rate. SaraiCharge, Open Charge Map and chargepk.com list the same charger at 160 kW with two CCS2 points; the photo shows a CITA-branded unit with two cables. Listed prices differ: Rs 80/kWh (paknev.com, Open Charge Map) and Rs 98/kWh (SaraiCharge, reported by drivers). Listed hours differ too — 24/7 on paknev.com, 9am–9pm on SaraiCharge — so call ahead. The pin marks the mall. Nothing reports this charger’s live status.', 'Chak 208 Road, Kashmir Pull', 'Mall of Faisalabad', 'Faisalabad', 'Punjab', 'Pakistan', 31.438114672273485, 73.1382476584323, 'unknown', 'mall', 'CITA Chargers', '03018660537', NULL, '[]', '{}', '[]', true, NOW(), 'plugpk team', NOW())
    ON CONFLICT DO NOTHING;

    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES
      ('rs-cita-chargers-mall-of-faisalabad-c0', 'rs-cita-chargers-mall-of-faisalabad', 'CCS2', 160, 2, 2, 'available', '[]')
    ON CONFLICT DO NOTHING;

    UPDATE "Station" SET "isVerified" = true, "verifiedAt" = NOW(), "verifiedBy" = 'plugpk team', "updatedAt" = NOW()
    WHERE "id" = 'rs-cita-chargers-mall-of-faisalabad' AND "isVerified" = false;
  END IF;
END
$mig$;
