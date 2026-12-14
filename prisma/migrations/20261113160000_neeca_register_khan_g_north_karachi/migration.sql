-- Checked against NEECA's EV charging infrastructure register (National Energy
-- Efficiency and Conservation Authority, https://neeca.pk/neecafiles/EVCI_List.pdf,
-- dated 10 November 2026), 13 November 2026.
--
-- 1. Added: Khan G EV Station, GT Road, Attock. Registered with NEECA (Sr 183, "Khan G
--    Filing Station, Malah Mansoor, Rawalpindi Peshawar GT Road, Tehsil Hazro, District
--    Attock", 120 kW) and listed on paknev.com as "Verified by PakNEV" (120 kW DC, CCS2,
--    Rs 120/kWh, open 24/7) with the pin used here.
-- 2. Corrected: EV Station, North Karachi Industrial Area 12-D. NEECA registers the
--    site at its exact address (Sr 210, Plot No. 11, Sector 12-D) at 120 kW in total;
--    the 240 kW stored came from Open Charge Map and SaraiCharge, and no independent
--    source supports it.
--
-- Not added: Go Green Avenue, Sukheki Service Area (M-2, Lahore-bound), registered with
-- NEECA (Sr 132) but marked "coming soon" by paknev.com with no plug published.
--
-- DATA ONLY. Guards: insert only into a database that holds the catalogue, ON CONFLICT
-- DO NOTHING; the correction applies only while the old value is still stored.

DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Car" LIMIT 1) THEN
    INSERT INTO "Station" ("id", "slug", "name", "description", "street", "area", "city", "province", "country", "lat", "lng", "status", "venueType", "network", "phone", "website", "amenities", "operatingHours", "photos", "isVerified", "updatedAt")
    VALUES
      ('rs-khan-g-ev-station-attock', 'khan-g-ev-station-attock', 'Khan G EV Station, GT Road, Attock', 'DC fast charging, up to 120 kW. Plugs: CCS2. At the Khan G filling station on the Rawalpindi–Peshawar GT Road near Kanta, Mullan Mansoor (Attock Khurd, Hazro tehsil). Registered with NEECA (EV charging infrastructure register, 10 November 2026, Sr 183) at 120 kW, and listed on paknev.com as “Verified by PakNEV”: 120 kW CCS2, open 24 hours, Rs 120/kWh. Nothing reports this charger’s live status.', 'Rawalpindi–Peshawar GT Road, near Kanta', 'Mullan Mansoor', 'Attock', 'Punjab', 'Pakistan', 33.901412, 72.283564, 'unknown', 'standalone', '', '03308099999', NULL, '[]', '{"is24Hours":true,"sunday":{"open":"00:00","close":"23:59","isClosed":false},"monday":{"open":"00:00","close":"23:59","isClosed":false},"tuesday":{"open":"00:00","close":"23:59","isClosed":false},"wednesday":{"open":"00:00","close":"23:59","isClosed":false},"thursday":{"open":"00:00","close":"23:59","isClosed":false},"friday":{"open":"00:00","close":"23:59","isClosed":false},"saturday":{"open":"00:00","close":"23:59","isClosed":false}}', '[]', false, NOW())
    ON CONFLICT DO NOTHING;

    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES ('rs-khan-g-ev-station-attock-c0', 'rs-khan-g-ev-station-attock', 'CCS2', 120, 1, 1, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;

UPDATE "Connector" SET "maxPowerKw" = 120
WHERE "stationId" = 'rs-ev-station-north-karachi-industrial-12-d' AND "maxPowerKw" = 240;

UPDATE "Station"
SET "description" = replace("description", 'DC fast charging, up to 240 kW.', 'DC fast charging, up to 120 kW.')
      || chr(10) || chr(10)
      || 'Power corrected 13 November 2026: NEECA registers this site (Plot No. 11, Sector 12-D, North Karachi Industrial Area) at 120 kW in total (EV charging infrastructure register, 10 November 2026, Sr 210). The 240 kW previously shown came from Open Charge Map and a driver’s listing.',
    "updatedAt" = NOW()
WHERE "id" = 'rs-ev-station-north-karachi-industrial-12-d' AND "description" LIKE 'DC fast charging, up to 240 kW.%';
