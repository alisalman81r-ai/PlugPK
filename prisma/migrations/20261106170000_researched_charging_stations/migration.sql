-- Researched public charging stations for the map.
--
-- DATA ONLY: no table or column changes.
--
-- 70 stations, each placed where a named source published it (SaraiCharge,
-- Open Charge Map, ChargeGo, Go Green Avenue, EVraah), checked 2026-11-06. They
-- come from a 102-row research spreadsheet that was re-checked row by row: 8 rows
-- were the same site under a second name and are merged, and 24 are left off the
-- map because no source publishes where they are or the published position was
-- wrong. The full record, with every source URL and the reason for each row left
-- out, is data/stations.json; these rows are generated from it by
-- `npx tsx scripts/import-curated-stations.ts --sql`.
--
-- A figure no source gave is not filled in: 0 kW or 0 ports means "not stated",
-- and only plugs a source names are recorded.
--
-- Runs only against a database that already holds the catalogue. A brand-new
-- database is migrated while still empty and then loaded from data/db-export/,
-- which already contains these rows; scripts/import-db.ts refuses a non-empty
-- target, so inserting here first would break every fresh setup.
--
-- ON CONFLICT DO NOTHING: re-running, or a station an operator has since edited,
-- leaves the existing row as it is.

DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Car" LIMIT 1) THEN
    INSERT INTO "Station" ("id", "slug", "name", "description", "street", "area", "city", "province", "country", "lat", "lng", "status", "venueType", "network", "phone", "website", "amenities", "operatingHours", "photos", "isVerified", "updatedAt")
    VALUES
      ('rs-aramco-g-6-4-islamabad', 'aramco-g-6-4-islamabad', 'Aramco, G-6/4', 'DC fast charging, up to 120 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Embassy Road', 'G-6/4', 'Islamabad', 'Islamabad Capital Territory', 'Pakistan', 33.71487442668179, 73.09711102942583, 'unknown', 'standalone', 'Aramco', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-attock-petroleum-blue-area-islamabad', 'attock-petroleum-blue-area-islamabad', 'Attock Petroleum, Blue Area', 'DC fast charging, up to 180 kW. Plugs: CCS2, Type 2.

A Type 2 socket is also listed on SaraiCharge, with no power given.

The pin marks the charging site. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Jinnah Avenue', 'G-7/3, Blue Area', 'Islamabad', 'Islamabad Capital Territory', 'Pakistan', 33.71672492672157, 73.06782095007213, 'unknown', 'standalone', 'Attock Petroleum', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-evx-centaurus-mall-basement-1-islamabad', 'evx-centaurus-mall-basement-1-islamabad', 'EVX, Centaurus Mall (Basement 1)', 'DC fast charging, up to 60 kW. Plugs: CCS2, CHAdeMO.

Open Charge Map lists a CCS2 socket and SaraiCharge a CHAdeMO one at this charger; both are shown. In the basement car park.

The pin marks the charging site. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Centaurus Mall, Basement 1', 'F-8', 'Islamabad', 'Islamabad Capital Territory', 'Pakistan', 33.70810652655187, 73.05017042942438, 'unknown', 'mall', 'EVX', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-go-green-avenue-centaurus-mall-basement-2-islamabad', 'go-green-avenue-centaurus-mall-basement-2-islamabad', 'Go Green Avenue, Centaurus Mall (Basement 2)', 'DC fast charging, up to 120 kW. Plugs: CCS2.

In the basement car park. A separate EVX charger is on Basement 1.

The pin marks the charging site. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Centaurus Mall, Basement 2', 'F-8/4', 'Islamabad', 'Islamabad Capital Territory', 'Pakistan', 33.707577284005026, 73.0493530295088, 'unknown', 'mall', 'Go Green Avenue', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-go-green-avenue-i-9-3-islamabad', 'go-green-avenue-i-9-3-islamabad', 'Go Green Avenue, I-9/3', 'DC fast charging, up to 120 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on Open Charge Map and Chargevu, checked 6 November 2026. Nothing reports this charger''s live status.', 'Plot 295, Street 1', 'I-9/3', 'Islamabad', 'Islamabad Capital Territory', 'Pakistan', 33.6630340175513, 73.05714106915116, 'unknown', 'other', 'Go Green Avenue', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-pso-marwat-i-8-markaz-islamabad', 'hubco-green-pso-marwat-i-8-markaz-islamabad', 'HUBCO Green, PSO Marwat (I-8 Markaz)', 'DC fast charging, up to 60 kW. Plugs: CCS2.

At the PSO filling station. A driver has reported this charger offline on SaraiCharge. Check it is working before you depend on it.

The pin marks the charging site. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Rehman Baba Road', 'I-8 Markaz', 'Islamabad', 'Islamabad Capital Territory', 'Pakistan', 33.6681042078439, 73.07716118397475, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-tesla-industries-i-10-3-islamabad', 'tesla-industries-i-10-3-islamabad', 'Tesla Industries, I-10/3', 'DC fast charging, power not confirmed. Plugs: CCS2.

Power is not settled: Open Charge Map lists 120 kW and SaraiCharge 60 kW.

The pin marks the charging site. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Street 6', 'I-10/3', 'Islamabad', 'Islamabad Capital Territory', 'Pakistan', 33.65437142644742, 73.03622052809847, 'unknown', 'other', 'Tesla Industries', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-balakot-ev-hub', 'balakot-ev-hub', 'Balakot EV Hub', 'AC charging, up to 7 kW. Plugs: Type 2.

A solar-powered AC charger, available on call. Ring ahead before you go.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Near the Shell pump', 'Balakot', 'Balakot', 'Khyber Pakhtunkhwa', 'Pakistan', 34.544618, 73.348936, 'unknown', 'other', '', '+923475685685', NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-ev-charging-peshawar-cantt', 'ev-charging-peshawar-cantt', 'EV charging, Peshawar Cantt', 'DC fast charging, up to 60 kW. Plugs: CCS2.

Hours as listed on SaraiCharge: 11:00 to 20:00. The operator is not named by any source.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'GT Road (AH1)', 'Defence Colony, Peshawar Cantt', 'Peshawar', 'Khyber Pakhtunkhwa', 'Pakistan', 34.0100206, 71.5392008, 'unknown', 'other', '', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-pso-gas-centre-2-ev-charge-hub-peshawar', 'pso-gas-centre-2-ev-charge-hub-peshawar', 'PSO Gas Centre 2 EV Charge Hub', 'DC fast charging, up to 120 kW. Plugs: CCS2, CHAdeMO.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Ring Road', 'Ring Road', 'Peshawar', 'Khyber Pakhtunkhwa', 'Pakistan', 34.0287292, 71.6155896, 'unknown', 'standalone', 'PSO', '+923185484833', NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-abdul-hakim-toll-plaza-charger-m-4', 'abdul-hakim-toll-plaza-charger-m-4', 'Abdul Hakim Toll Plaza Charger (M-4)', 'DC fast charging, up to 120 kW. Plugs: CCS2.

Outside the toll plaza, so you leave the motorway to use it.

The pin marks the charging site. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Outside Abdul Hakim toll plaza', 'M-4 Motorway', 'Abdul Hakim', 'Punjab', 'Pakistan', 30.56145085212176, 72.08086702331491, 'unknown', 'standalone', '', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-five-star-ev-charging-bahawalpur', 'five-star-ev-charging-bahawalpur', 'Five Star EV Charging, Bahawalpur', 'DC fast charging, up to 30 kW. Plugs: CCS2.

A driver has reported this charger offline on SaraiCharge. Check it is working before you depend on it.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Bypass Road, Chowk Baluchan', 'Bypass Road', 'Bahawalpur', 'Punjab', 'Pakistan', 29.3921628, 71.6333971, 'unknown', 'standalone', 'GO Petroleum', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-chan-ev-bhera-interchange', 'chan-ev-bhera-interchange', 'Chan EV, Bhera Interchange', 'DC fast charging, up to 120 kW. Plugs: CCS2, CHAdeMO.

Off the motorway: leave the M-2 at Bhera interchange.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Bhera Interchange', 'Off the M-2', 'Bhera', 'Punjab', 'Pakistan', 32.4628022, 72.883053, 'unknown', 'standalone', 'Chan EV', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-pso-bhera-service-area-north-m-2', 'pso-bhera-service-area-north-m-2', 'PSO, Bhera Service Area North (M-2)', 'DC fast charging, up to 180 kW. Plugs: CCS2.

On the Islamabad-bound carriageway.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-2 Motorway, Bhera Service Area, north-bound', 'M-2 Motorway', 'Bhera', 'Punjab', 'Pakistan', 32.4546619, 72.8857701, 'unknown', 'standalone', 'PSO', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-pso-bhera-service-area-south-m-2', 'pso-bhera-service-area-south-m-2', 'PSO, Bhera Service Area South (M-2)', 'DC fast charging, up to 60 kW. Plugs: CCS2.

On the Lahore-bound carriageway.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-2 Motorway, Bhera Service Area, south-bound', 'M-2 Motorway', 'Bhera', 'Punjab', 'Pakistan', 32.4546103, 72.8881698, 'unknown', 'standalone', 'PSO', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-indigost-chakri-service-area-north-m-2', 'indigost-chakri-service-area-north-m-2', 'Indigost, Chakri Service Area North (M-2)', 'DC fast charging, up to 360 kW. Plugs: CCS2.

On the Islamabad-bound carriageway only.

The pin marks the charging site. Details as listed on SaraiCharge and ProPakistani, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-2 Motorway, Chakri Service Area, north-bound', 'M-2 Motorway', 'Chakri', 'Punjab', 'Pakistan', 33.3217129, 72.7832701, 'unknown', 'standalone', 'Indigost', '03206661367', NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-civic-ev-charging-station-faisalabad', 'civic-ev-charging-station-faisalabad', 'Civic EV Charging Station', 'DC fast charging, up to 120 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Opposite Paradise Valley', 'Civic Centre', 'Faisalabad', 'Punjab', 'Pakistan', 31.4666245, 73.1904239, 'unknown', 'other', '', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-gmsa-ev-charging-shell-canal-expressway-faisalabad', 'gmsa-ev-charging-shell-canal-expressway-faisalabad', 'GMSA EV Charging, Shell Canal Expressway', 'DC fast charging, up to 120 kW. Plugs: CCS2, CHAdeMO.

The pin marks the charging site. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Shell station, East Canal Expressway', 'Canal Expressway', 'Faisalabad', 'Punjab', 'Pakistan', 31.439871583678602, 73.13440479999886, 'unknown', 'standalone', 'GMSA', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-pso-rehmat-petroleum-faisalabad', 'pso-rehmat-petroleum-faisalabad', 'PSO Rehmat Petroleum', 'DC fast charging, up to 120 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Chen One Road, D Ground', 'People''s Colony No. 1', 'Faisalabad', 'Punjab', 'Pakistan', 31.4098638, 73.1083532, 'unknown', 'standalone', 'Solcraft', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-sunny-star-filling-station-gujranwala', 'sunny-star-filling-station-gujranwala', 'Sunny Star Filling Station, Gujranwala', 'DC fast charging, up to 80 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Jinnah Road, near Sialkot Bypass', 'Sialkot Bypass', 'Gujranwala', 'Punjab', 'Pakistan', 32.179980497373236, 74.22597382942149, 'unknown', 'standalone', '', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hyundai-gujrat', 'hyundai-gujrat', 'Hyundai Gujrat', 'DC fast charging, up to 60 kW. Plugs: CCS2.

At the dealership. Hours as listed on SaraiCharge: Monday to Saturday 09:00 to 18:00, closed Sunday.

The pin marks the building; the charger is in its car park. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Gujrat Bypass, opposite Murarian Shareef', 'Gujrat Bypass', 'Gujrat', 'Punjab', 'Pakistan', 32.57413872796277, 74.04245358034292, 'unknown', 'dealership', 'Hyundai', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-hakla-rest-area-north-m-1', 'hubco-green-hakla-rest-area-north-m-1', 'HUBCO Green, Hakla Rest Area North (M-1)', 'DC fast charging, up to 120 kW. Plugs: CCS2.

On the north-bound (Peshawar) carriageway, at the Attock Petroleum forecourt.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-1 Motorway, Hakla Rest Area, north-bound', 'M-1 Motorway', 'Hakla', 'Punjab', 'Pakistan', 33.6319278, 72.84174329999999, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-hakla-rest-area-south-m-1', 'hubco-green-hakla-rest-area-south-m-1', 'HUBCO Green, Hakla Rest Area South (M-1)', 'DC fast charging, up to 120 kW. Plugs: CCS2, CHAdeMO.

On the south-bound (Islamabad) carriageway, at the Attock Petroleum forecourt.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-1 Motorway, Hakla Rest Area, south-bound', 'M-1 Motorway', 'Hakla', 'Punjab', 'Pakistan', 33.6266182, 72.84723559999999, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-harro-rest-area-north-m-1', 'harro-rest-area-north-m-1', 'Harro Rest Area North (M-1)', 'DC fast charging, up to 120 kW. Plugs: CCS2, Type 2.

On the north-bound (Peshawar) carriageway. The dataset names NHA EV Network as operator; SaraiCharge names a private operator.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-1 Motorway, Harro Rest Area, north-bound', 'M-1 Motorway', 'Harro', 'Punjab', 'Pakistan', 33.833656408979905, 72.62479639479241, 'unknown', 'standalone', '', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-harro-rest-area-south-m-1', 'harro-rest-area-south-m-1', 'Harro Rest Area South (M-1)', 'DC fast charging, up to 120 kW. Plugs: CCS2, Type 2.

On the south-bound (Islamabad) carriageway. The dataset names NHA EV Network as operator; SaraiCharge names a private operator.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-1 Motorway, Harro Rest Area, south-bound', 'M-1 Motorway', 'Harro', 'Punjab', 'Pakistan', 33.83578187334517, 72.62593627085293, 'unknown', 'standalone', '', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-indigost-kallar-kahar-service-area-south-m-2', 'indigost-kallar-kahar-service-area-south-m-2', 'Indigost, Kallar Kahar Service Area South (M-2)', 'DC fast charging, up to 360 kW. Plugs: CCS2.

On the Lahore-bound carriageway.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-2 Motorway, Kallar Kahar Service Area, south-bound', 'M-2 Motorway', 'Kallar Kahar', 'Punjab', 'Pakistan', 32.781988, 72.71726699999999, 'unknown', 'standalone', 'Indigost', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-nha-ev-network-kallar-kahar-service-area-north-m-2', 'nha-ev-network-kallar-kahar-service-area-north-m-2', 'NHA EV Network, Kallar Kahar Service Area North (M-2)', 'DC fast charging, up to 360 kW. Plugs: CCS2.

On the Islamabad-bound carriageway. A driver has reported this charger faulty on SaraiCharge. Check it is working before you depend on it.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-2 Motorway, Kallar Kahar Service Area, north-bound', 'M-2 Motorway', 'Kallar Kahar', 'Punjab', 'Pakistan', 32.7693359, 72.7190457, 'unknown', 'standalone', 'NHA EV Network', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-a-charge-metro-thokar-niaz-baig-lahore', 'a-charge-metro-thokar-niaz-baig-lahore', 'A-Charge, Metro Thokar Niaz Baig', 'DC fast charging, up to 60 kW. Plugs: CCS2, CHAdeMO, Type 2.

A driver has reported this charger offline on SaraiCharge. Check it is working before you depend on it.

The pin marks the charging site. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'METRO Cash & Carry, Mohlanwal Road', 'Thokar Niaz Baig', 'Lahore', 'Punjab', 'Pakistan', 31.467176184180026, 74.2353585293984, 'unknown', 'other', 'A-Charge', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-aramco-expo-centre-johar-town-lahore', 'aramco-expo-centre-johar-town-lahore', 'Aramco, Expo Centre Johar Town', 'DC fast charging, up to 120 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on Open Charge Map and Go Green Avenue, checked 6 November 2026. Nothing reports this charger''s live status.', '7 Sher Ali Road, opposite Expo Centre', 'Johar Town', 'Lahore', 'Punjab', 'Pakistan', 31.46005998404846, 74.26106769999882, 'unknown', 'standalone', 'Aramco', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-byd-pine-avenue-lahore', 'byd-pine-avenue-lahore', 'BYD Pine Avenue', 'DC fast charging, up to 120 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', '12 Valencia Main Boulevard, Block B', 'Pine Avenue', 'Lahore', 'Punjab', 'Pakistan', 31.4132328, 74.2501435, 'unknown', 'dealership', 'BYD', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-dongfeng-x-chawla-green-motors-gulberg-lahore', 'dongfeng-x-chawla-green-motors-gulberg-lahore', 'Dongfeng x Chawla Green Motors, Gulberg', 'DC fast charging, up to 30 kW. Plugs: CCS2.

Hours as listed on Open Charge Map: 10:00 to 22:00.

The pin marks the charging site. Details as listed on Open Charge Map and Go Green Avenue, checked 6 November 2026. Nothing reports this charger''s live status.', '130 E-1, Main Boulevard', 'Gulberg III', 'Lahore', 'Punjab', 'Pakistan', 31.51315528502211, 74.34166472944658, 'unknown', 'dealership', 'Chawla Green Motors', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-euro-express-18-lahore', 'euro-express-18-lahore', 'Euro Express 18', 'DC fast charging, up to 180 kW. Plugs: CCS2, CHAdeMO.

The pin marks the charging site. Details as listed on ChargeGo and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Bedian Road, near Askari XI main gate', 'Bedian Road', 'Lahore', 'Punjab', 'Pakistan', 31.46186, 74.43664, 'unknown', 'standalone', 'Euro', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-go-green-avenue-gulberg-lahore', 'go-green-avenue-gulberg-lahore', 'Go Green Avenue, Gulberg', 'AC charging, up to 22 kW. Plugs: Type 2.

The pin marks the charging site. Details as listed on Go Green Avenue, checked 6 November 2026. Nothing reports this charger''s live status.', '126 E-1, Main Boulevard', 'Gulberg III', 'Lahore', 'Punjab', 'Pakistan', 31.514689034373085, 74.3425236799316, 'unknown', 'other', 'Go Green Avenue', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-go-green-avenue-mall-of-lahore', 'go-green-avenue-mall-of-lahore', 'Go Green Avenue, Mall of Lahore', 'DC fast charging, up to 180 kW. Plugs: CCS2.

Open Charge Map lists it as membership required.

The pin marks the building; the charger is in its car park. Details as listed on Open Charge Map and Go Green Avenue, checked 6 November 2026. Nothing reports this charger''s live status.', 'Mall of Lahore, 172 Tufail Road', 'Cantt', 'Lahore', 'Punjab', 'Pakistan', 31.52929538531833, 74.37872389999885, 'unknown', 'mall', 'Go Green Avenue', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-go-green-avenue-packages-mall-lahore', 'go-green-avenue-packages-mall-lahore', 'Go Green Avenue, Packages Mall', 'DC fast charging, up to 120 kW. Plugs: CCS2, Type 2.

The pin marks the building; the charger is in its car park. Details as listed on Open Charge Map, checked 6 November 2026. Nothing reports this charger''s live status.', 'Packages Mall, Entrance 3, Walton Road', 'Walton Road', 'Lahore', 'Punjab', 'Pakistan', 31.47173538135366, 74.35603842888437, 'unknown', 'mall', 'Go Green Avenue', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-pso-magic-river-m-2-lahore', 'hubco-green-pso-magic-river-m-2-lahore', 'HUBCO Green, PSO Magic River (M-2)', 'DC fast charging, up to 60 kW. Plugs: CCS2.

On the Islamabad-bound carriageway only, at the PSO filling station.

The pin marks the charging site. Details as listed on Open Charge Map and SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-2 Motorway, near Ravi toll plaza', 'M-2 Motorway', 'Lahore', 'Punjab', 'Pakistan', 31.545740974333764, 74.25520590571527, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-total-parco-mm-alam-road-lahore', 'hubco-green-total-parco-mm-alam-road-lahore', 'HUBCO Green, Total Parco MM Alam Road', 'DC fast charging, up to 120 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on Open Charge Map, checked 6 November 2026. Nothing reports this charger''s live status.', 'Jasmine Service Station, Plot 22, B1-C MM Alam Road', 'Gulberg III', 'Lahore', 'Punjab', 'Pakistan', 31.505640968650813, 74.34909998837318, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-inverex-ev-faisal-town-lahore', 'inverex-ev-faisal-town-lahore', 'Inverex EV, Faisal Town', 'DC fast charging, up to 60 kW. Plugs: CCS2, GB/T.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Plot 801, Block C', 'Faisal Town', 'Lahore', 'Punjab', 'Pakistan', 31.468289254982622, 74.30711893579875, 'unknown', 'other', 'Inverex', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-pso-bahria-filling-station-bahria-town-lahore', 'pso-bahria-filling-station-bahria-town-lahore', 'PSO Bahria Filling Station, Bahria Town', 'DC fast charging, up to 60 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on Open Charge Map, checked 6 November 2026. Nothing reports this charger''s live status.', 'Plot 103/A, Canal Gardens Main Road', 'Sector B, Bahria Town', 'Lahore', 'Punjab', 'Pakistan', 31.38478508267058, 74.16887029999884, 'unknown', 'standalone', 'PSO', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-pso-girja-chowk-lahore', 'pso-girja-chowk-lahore', 'PSO, Girja Chowk', 'DC fast charging, up to 180 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on Open Charge Map, checked 6 November 2026. Nothing reports this charger''s live status.', 'Abid Majeed Road, Girja Chowk', 'Cantt', 'Lahore', 'Punjab', 'Pakistan', 31.522237182006467, 74.3797265059111, 'unknown', 'standalone', 'PSO', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-shell-recharge-bhatta-chowk-lahore', 'shell-recharge-bhatta-chowk-lahore', 'Shell Recharge, Bhatta Chowk', 'DC fast charging, up to 180 kW. Plugs: CCS2, CHAdeMO.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Ghazi Road, Bhatta Chowk', 'DHA Phase 2', 'Lahore', 'Punjab', 'Pakistan', 31.49448, 74.41806, 'unknown', 'standalone', 'Shell', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-shell-recharge-shami-road-lahore', 'shell-recharge-shami-road-lahore', 'Shell Recharge, Shami Road', 'DC fast charging, up to 180 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Shami Road', 'Cantt', 'Lahore', 'Punjab', 'Pakistan', 31.52126, 74.36825, 'unknown', 'standalone', 'Shell', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-multan-service-area-north-m-5', 'hubco-green-multan-service-area-north-m-5', 'HUBCO Green, Multan Service Area North (M-5)', 'DC fast charging, up to 60 kW. Plugs: CCS2.

On the north-bound carriageway, at the PSO forecourt.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-5 Motorway, Multan Service Area, north-bound', 'M-5 Motorway', 'Multan', 'Punjab', 'Pakistan', 29.9967508, 71.3862235, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-multan-service-area-south-m-5', 'hubco-green-multan-service-area-south-m-5', 'HUBCO Green, Multan Service Area South (M-5)', 'DC fast charging, up to 60 kW. Plugs: CCS2.

On the south-bound carriageway, at the PSO forecourt.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-5 Motorway, Multan Service Area, south-bound', 'M-5 Motorway', 'Multan', 'Punjab', 'Pakistan', 29.9947113, 71.3878823, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-pso-dha-multan', 'pso-dha-multan', 'PSO DHA Multan', 'DC fast charging, up to 120 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Main Jinnah Avenue', 'DHA', 'Multan', 'Punjab', 'Pakistan', 30.2930614, 71.503605, 'unknown', 'standalone', 'Solcraft', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-total-redclay-filling-station-multan', 'total-redclay-filling-station-multan', 'Total Redclay Filling Station', 'DC fast charging, up to 120 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', '2 Nusrat Road, near S.P. Chowk', 'Cantt', 'Multan', 'Punjab', 'Pakistan', 30.1905723, 71.4417516, 'unknown', 'standalone', 'Total Parco', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-painsra-service-area-north-m-4', 'hubco-green-painsra-service-area-north-m-4', 'HUBCO Green, Painsra Service Area North (M-4)', 'DC fast charging, up to 120 kW. Plugs: CCS2.

On the Faisalabad-bound carriageway.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-4 Motorway, Painsra Service Area, north-bound', 'M-4 Motorway', 'Painsra', 'Punjab', 'Pakistan', 31.3496512, 72.797703, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-painsra-service-area-south-m-4', 'hubco-green-painsra-service-area-south-m-4', 'HUBCO Green, Painsra Service Area South (M-4)', 'DC fast charging, up to 120 kW. Plugs: CCS2.

On the Multan-bound carriageway.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-4 Motorway, Painsra Service Area, south-bound', 'M-4 Motorway', 'Painsra', 'Punjab', 'Pakistan', 31.3481043, 72.7980984, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-ev-charging-pindi-bhattian-interchange', 'ev-charging-pindi-bhattian-interchange', 'EV charging, Pindi Bhattian Interchange', 'DC fast charging, up to 180 kW. Plugs: CCS2.

Off the motorway: leave the M-2 at Pindi Bhattian. SaraiCharge lists two 180 kW units here.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Pindi Bhattian–Chiniot Road, outside the toll plaza', 'Off the M-2', 'Pindi Bhattian', 'Punjab', 'Pakistan', 31.9342364, 73.287455, 'unknown', 'standalone', '', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-go-green-avenue-giga-mall-rawalpindi', 'go-green-avenue-giga-mall-rawalpindi', 'Go Green Avenue, Giga Mall', 'DC fast charging, up to 60 kW. Plugs: CCS2.

At the DHA entrance side of the mall.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Giga Mall, GT Road', 'DHA Phase 2', 'Rawalpindi', 'Punjab', 'Pakistan', 33.5211113, 73.1585192, 'unknown', 'mall', 'Go Green Avenue', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-skyline-tower-sargodha', 'skyline-tower-sargodha', 'Skyline Tower, Sargodha', 'DC fast charging, up to 20 kW. Plugs: CCS2, CHAdeMO, GB/T, Type 2, Type 1.

SaraiCharge lists one 20 kW DC charging point with these plugs; the power of each is not given.

The pin marks the building; the charger is in its car park. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Skyline Tower', 'Ghani Park', 'Sargodha', 'Punjab', 'Pakistan', 32.0522936, 72.70405869999999, 'unknown', 'other', '', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-indigost-sial-service-area-north-m-2', 'indigost-sial-service-area-north-m-2', 'Indigost, Sial Service Area North (M-2)', 'DC fast charging, up to 360 kW. Plugs: CCS2.

On the Islamabad-bound carriageway only.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-2 Motorway, Sial Service Area, north-bound', 'M-2 Motorway', 'Sial', 'Punjab', 'Pakistan', 31.96847, 73.1115449, 'unknown', 'standalone', 'Indigost', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-jac-sialkot-city-motors', 'jac-sialkot-city-motors', 'JAC Sialkot City Motors', 'DC fast charging, up to 30 kW. Plugs: CCS2.

At the dealership. Hours as listed on SaraiCharge: Monday to Saturday 08:00 to 23:59, Sunday 12:00 to 22:00.

The pin marks the building; the charger is in its car park. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Novel More, Wazirabad Road', 'Wazirabad Road', 'Sialkot', 'Punjab', 'Pakistan', 32.4899303, 74.4745255, 'unknown', 'dealership', 'JAC', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-zahir-pir-service-area-north-m-5', 'hubco-green-zahir-pir-service-area-north-m-5', 'HUBCO Green, Zahir Pir Service Area North (M-5)', 'DC fast charging, up to 60 kW. Plugs: CCS2.

On the north-bound carriageway, at the PSO forecourt.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-5 Motorway, Zahir Pir Service Area, north-bound', 'M-5 Motorway', 'Zahir Pir', 'Punjab', 'Pakistan', 28.9222979, 70.6230836, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-zahir-pir-service-area-south-m-5', 'hubco-green-zahir-pir-service-area-south-m-5', 'HUBCO Green, Zahir Pir Service Area South (M-5)', 'DC fast charging, up to 60 kW. Plugs: CCS2.

On the south-bound carriageway, at the PSO forecourt.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-5 Motorway, Zahir Pir Service Area, south-bound', 'M-5 Motorway', 'Zahir Pir', 'Punjab', 'Pakistan', 28.9200858, 70.623851, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-pso-al-falah-hyderabad', 'hubco-green-pso-al-falah-hyderabad', 'HUBCO Green, PSO Al-Falah', 'DC fast charging, up to 60 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Hyderabad Bypass Road', 'Qasimabad', 'Hyderabad', 'Sindh', 'Pakistan', 25.416210483043713, 68.3389406294237, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-bilal-petroleum-ev-charger-karachi', 'bilal-petroleum-ev-charger-karachi', 'Bilal Petroleum EV Charger', 'DC fast charging, up to 150 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Karachi–Hyderabad Motorway (M-9)', 'Malir Cantonment', 'Karachi', 'Sindh', 'Pakistan', 24.9861816, 67.2091927, 'unknown', 'standalone', 'Bilal Petroleum', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-caltex-ev-charger-site-karachi', 'caltex-ev-charger-site-karachi', 'Caltex EV Charger, SITE', 'DC fast charging, up to 120 kW. Plugs: CCS2.

At the Caltex forecourt on Estate Avenue.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', '32B, Sindh Industrial Trading Estate', 'SITE', 'Karachi', 'Sindh', 'Pakistan', 24.8936903, 66.9884141, 'unknown', 'standalone', 'Solcraft', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-dolmen-mall-clifton-karachi', 'dolmen-mall-clifton-karachi', 'Dolmen Mall Clifton', 'AC charging, up to 22 kW. Plugs: Type 2.

The spreadsheet lists this charger as for BMW cars only; SaraiCharge states no restriction. Check before you go.

The pin marks the building; the charger is in its car park. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Dolmen Mall', 'Clifton', 'Karachi', 'Sindh', 'Pakistan', 24.8021323, 67.0300195, 'unknown', 'mall', '', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-go-libra-autos-civil-lines-karachi', 'go-libra-autos-civil-lines-karachi', 'GO, Libra Autos (Civil Lines)', 'DC fast charging, up to 160 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Libra CNG Station, Strachan Road', 'Civil Lines', 'Karachi', 'Sindh', 'Pakistan', 24.853876704340287, 67.0268284938413, 'unknown', 'standalone', 'GO', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-the-ocean-mall-karachi', 'hubco-green-the-ocean-mall-karachi', 'HUBCO Green, The Ocean Mall', 'DC fast charging, up to 30 kW. Plugs: CCS2.

The pin marks the building; the charger is in its car park. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'The Ocean Mall, Khayaban-e-Iqbal', 'Clifton Block 9', 'Karachi', 'Sindh', 'Pakistan', 24.823790357573458, 67.03552311082888, 'unknown', 'mall', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-inverex-charging-station-shahrah-e-faisal-karachi', 'inverex-charging-station-shahrah-e-faisal-karachi', 'Inverex Charging Station, Shahrah-e-Faisal', 'DC fast charging, up to 60 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Plot 14, Main Shahrah-e-Faisal', 'KAEHS, Bangalore Town', 'Karachi', 'Sindh', 'Pakistan', 24.867997266193626, 67.08529965151013, 'unknown', 'other', 'Inverex', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-shell-recharge-askari-iv-karachi', 'shell-recharge-askari-iv-karachi', 'Shell Recharge, Askari IV', 'DC fast charging, up to 50 kW. Plugs: CCS2.

Search listings of Shell’s station finder mention a CHAdeMO plug here; that page could not be read to confirm it.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Rashid Minhas Road, next to McDonald’s', 'Askari IV, Gulistan-e-Johar', 'Karachi', 'Sindh', 'Pakistan', 24.9003889, 67.1168106, 'unknown', 'standalone', 'Shell', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-shell-recharge-dha-phase-5-karachi', 'shell-recharge-dha-phase-5-karachi', 'Shell Recharge, DHA Phase 5', 'DC fast charging, up to 50 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Khayaban-e-Bahria', 'DHA Phase 5', 'Karachi', 'Sindh', 'Pakistan', 24.817787674125395, 67.0655635294237, 'unknown', 'standalone', 'Shell', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-shell-recharge-karachi-toll-plaza-m-9', 'shell-recharge-karachi-toll-plaza-m-9', 'Shell Recharge, Karachi Toll Plaza (M-9)', 'DC fast charging, up to 50 kW. Plugs: CCS2.

An ABB charger at the Shell forecourt. EVraah''s guide also lists a CHAdeMO plug; SaraiCharge lists CCS2 only.

The pin marks the charging site. Details as listed on SaraiCharge and EVraah, checked 6 November 2026. Nothing reports this charger''s live status.', 'M-9 Motorway, near Karachi toll plaza', 'Gadap Town', 'Karachi', 'Sindh', 'Pakistan', 24.98552927660521, 67.21564492942372, 'unknown', 'standalone', 'Shell', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-aziz-light-and-solar-ev-charging-khairpur', 'aziz-light-and-solar-ev-charging-khairpur', 'Aziz Light and Solar EV Charging', 'DC fast charging, up to 60 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Main Bypass, Shah Hussain', 'Bypass', 'Khairpur', 'Sindh', 'Pakistan', 27.5375631, 68.7163475, 'unknown', 'other', '', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-al-madina-cng-nooriabad-m-9', 'al-madina-cng-nooriabad-m-9', 'Al-Madina CNG, Nooriabad (M-9)', 'DC fast charging, up to 150 kW. Plugs: CCS2.

Drivers on SaraiCharge have both confirmed it working and reported it faulty. Check it is working before you depend on it.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Karachi–Hyderabad Motorway (M-9)', 'Nooriabad', 'Nooriabad', 'Sindh', 'Pakistan', 25.1785094, 67.8073493, 'unknown', 'standalone', 'Al-Madina CNG', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-ali-baba-cng-nooriabad-m-9', 'ali-baba-cng-nooriabad-m-9', 'Ali Baba CNG, Nooriabad (M-9)', 'DC fast charging, up to 150 kW. Plugs: CCS2.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Karachi–Hyderabad Motorway (M-9)', 'Nooriabad', 'Nooriabad', 'Sindh', 'Pakistan', 25.1787561, 67.801254, 'unknown', 'standalone', 'Ali Baba CNG', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-gwm-dealership-sukkur', 'gwm-dealership-sukkur', 'GWM Dealership Sukkur', 'DC fast charging, up to 20 kW. Plugs: CCS2.

SaraiCharge lists a 20 kW DC charger; the spreadsheet had it as AC.

The pin marks the charging site. Details as listed on SaraiCharge, checked 6 November 2026. Nothing reports this charger''s live status.', 'Baberloi Bypass, National Highway (N-5)', 'Baberloi', 'Sukkur', 'Sindh', 'Pakistan', 27.646811988504457, 68.83867190874287, 'unknown', 'dealership', 'GWM', NULL, NULL, '[]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-pso-bedal-rohri-sukkur', 'hubco-green-pso-bedal-rohri-sukkur', 'HUBCO Green, PSO Bedal (Rohri)', 'DC fast charging, up to 60 kW. Plugs: CCS2.

Hours differ between sources: 10:00 to 21:00 on Open Charge Map, 24 hours on SaraiCharge.

The pin marks the charging site. Details as listed on Open Charge Map, checked 6 November 2026. Nothing reports this charger''s live status.', 'Bedal Petrol Pump, N-5 / M-5 interchange, Rohri Bypass', 'Rohri', 'Sukkur', 'Sindh', 'Pakistan', 27.66847271837771, 68.92955475462436, 'unknown', 'standalone', 'HUBCO Green', NULL, NULL, '[]', '{}', '[]', false, NOW())
    ON CONFLICT DO NOTHING;

    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES
      ('rs-aramco-g-6-4-islamabad-c0', 'rs-aramco-g-6-4-islamabad', 'CCS2', 120, 1, 1, 'available', '[]'),
      ('rs-attock-petroleum-blue-area-islamabad-c0', 'rs-attock-petroleum-blue-area-islamabad', 'CCS2', 180, 1, 1, 'available', '[]'),
      ('rs-attock-petroleum-blue-area-islamabad-c1', 'rs-attock-petroleum-blue-area-islamabad', 'Type2', 0, 0, 0, 'available', '[]'),
      ('rs-evx-centaurus-mall-basement-1-islamabad-c0', 'rs-evx-centaurus-mall-basement-1-islamabad', 'CCS2', 60, 0, 0, 'available', '[]'),
      ('rs-evx-centaurus-mall-basement-1-islamabad-c1', 'rs-evx-centaurus-mall-basement-1-islamabad', 'CHAdeMO', 60, 0, 0, 'available', '[]'),
      ('rs-go-green-avenue-centaurus-mall-basement-2-islamabad-c0', 'rs-go-green-avenue-centaurus-mall-basement-2-islamabad', 'CCS2', 120, 1, 1, 'available', '[]'),
      ('rs-go-green-avenue-centaurus-mall-basement-2-islamabad-c1', 'rs-go-green-avenue-centaurus-mall-basement-2-islamabad', 'CCS2', 60, 0, 0, 'available', '[]'),
      ('rs-go-green-avenue-i-9-3-islamabad-c0', 'rs-go-green-avenue-i-9-3-islamabad', 'CCS2', 120, 1, 1, 'available', '[]'),
      ('rs-hubco-green-pso-marwat-i-8-markaz-islamabad-c0', 'rs-hubco-green-pso-marwat-i-8-markaz-islamabad', 'CCS2', 60, 1, 1, 'available', '[]'),
      ('rs-tesla-industries-i-10-3-islamabad-c0', 'rs-tesla-industries-i-10-3-islamabad', 'CCS2', 0, 1, 1, 'available', '[]'),
      ('rs-balakot-ev-hub-c0', 'rs-balakot-ev-hub', 'Type2', 7, 0, 0, 'available', '[]'),
      ('rs-ev-charging-peshawar-cantt-c0', 'rs-ev-charging-peshawar-cantt', 'CCS2', 60, 2, 2, 'available', '[]'),
      ('rs-pso-gas-centre-2-ev-charge-hub-peshawar-c0', 'rs-pso-gas-centre-2-ev-charge-hub-peshawar', 'CCS2', 120, 0, 0, 'available', '[]'),
      ('rs-pso-gas-centre-2-ev-charge-hub-peshawar-c1', 'rs-pso-gas-centre-2-ev-charge-hub-peshawar', 'CHAdeMO', 120, 0, 0, 'available', '[]'),
      ('rs-abdul-hakim-toll-plaza-charger-m-4-c0', 'rs-abdul-hakim-toll-plaza-charger-m-4', 'CCS2', 120, 2, 2, 'available', '[]'),
      ('rs-five-star-ev-charging-bahawalpur-c0', 'rs-five-star-ev-charging-bahawalpur', 'CCS2', 30, 0, 0, 'available', '[]'),
      ('rs-chan-ev-bhera-interchange-c0', 'rs-chan-ev-bhera-interchange', 'CCS2', 120, 0, 0, 'available', '[]'),
      ('rs-chan-ev-bhera-interchange-c1', 'rs-chan-ev-bhera-interchange', 'CHAdeMO', 120, 0, 0, 'available', '[]'),
      ('rs-pso-bhera-service-area-north-m-2-c0', 'rs-pso-bhera-service-area-north-m-2', 'CCS2', 180, 2, 2, 'available', '[]'),
      ('rs-pso-bhera-service-area-south-m-2-c0', 'rs-pso-bhera-service-area-south-m-2', 'CCS2', 60, 0, 0, 'available', '[]'),
      ('rs-indigost-chakri-service-area-north-m-2-c0', 'rs-indigost-chakri-service-area-north-m-2', 'CCS2', 360, 2, 2, 'available', '[]'),
      ('rs-civic-ev-charging-station-faisalabad-c0', 'rs-civic-ev-charging-station-faisalabad', 'CCS2', 120, 2, 2, 'available', '[]'),
      ('rs-gmsa-ev-charging-shell-canal-expressway-faisalabad-c0', 'rs-gmsa-ev-charging-shell-canal-expressway-faisalabad', 'CCS2', 120, 1, 1, 'available', '[]'),
      ('rs-gmsa-ev-charging-shell-canal-expressway-faisalabad-c1', 'rs-gmsa-ev-charging-shell-canal-expressway-faisalabad', 'CHAdeMO', 0, 0, 0, 'available', '[]'),
      ('rs-pso-rehmat-petroleum-faisalabad-c0', 'rs-pso-rehmat-petroleum-faisalabad', 'CCS2', 120, 2, 2, 'available', '[]'),
      ('rs-sunny-star-filling-station-gujranwala-c0', 'rs-sunny-star-filling-station-gujranwala', 'CCS2', 80, 1, 1, 'available', '[]'),
      ('rs-hyundai-gujrat-c0', 'rs-hyundai-gujrat', 'CCS2', 60, 2, 2, 'available', '[]'),
      ('rs-hubco-green-hakla-rest-area-north-m-1-c0', 'rs-hubco-green-hakla-rest-area-north-m-1', 'CCS2', 120, 2, 2, 'available', '[]'),
      ('rs-hubco-green-hakla-rest-area-south-m-1-c0', 'rs-hubco-green-hakla-rest-area-south-m-1', 'CCS2', 120, 0, 0, 'available', '[]'),
      ('rs-hubco-green-hakla-rest-area-south-m-1-c1', 'rs-hubco-green-hakla-rest-area-south-m-1', 'CHAdeMO', 120, 0, 0, 'available', '[]'),
      ('rs-harro-rest-area-north-m-1-c0', 'rs-harro-rest-area-north-m-1', 'CCS2', 120, 0, 0, 'available', '[]'),
      ('rs-harro-rest-area-north-m-1-c1', 'rs-harro-rest-area-north-m-1', 'Type2', 0, 0, 0, 'available', '[]'),
      ('rs-harro-rest-area-south-m-1-c0', 'rs-harro-rest-area-south-m-1', 'CCS2', 120, 0, 0, 'available', '[]'),
      ('rs-harro-rest-area-south-m-1-c1', 'rs-harro-rest-area-south-m-1', 'Type2', 0, 0, 0, 'available', '[]'),
      ('rs-indigost-kallar-kahar-service-area-south-m-2-c0', 'rs-indigost-kallar-kahar-service-area-south-m-2', 'CCS2', 360, 2, 2, 'available', '[]'),
      ('rs-nha-ev-network-kallar-kahar-service-area-north-m-2-c0', 'rs-nha-ev-network-kallar-kahar-service-area-north-m-2', 'CCS2', 360, 0, 0, 'available', '[]'),
      ('rs-a-charge-metro-thokar-niaz-baig-lahore-c0', 'rs-a-charge-metro-thokar-niaz-baig-lahore', 'CCS2', 60, 0, 0, 'available', '[]'),
      ('rs-a-charge-metro-thokar-niaz-baig-lahore-c1', 'rs-a-charge-metro-thokar-niaz-baig-lahore', 'CHAdeMO', 0, 0, 0, 'available', '[]'),
      ('rs-a-charge-metro-thokar-niaz-baig-lahore-c2', 'rs-a-charge-metro-thokar-niaz-baig-lahore', 'Type2', 0, 0, 0, 'available', '[]'),
      ('rs-aramco-expo-centre-johar-town-lahore-c0', 'rs-aramco-expo-centre-johar-town-lahore', 'CCS2', 120, 2, 2, 'available', '[]'),
      ('rs-byd-pine-avenue-lahore-c0', 'rs-byd-pine-avenue-lahore', 'CCS2', 120, 2, 2, 'available', '[]'),
      ('rs-dongfeng-x-chawla-green-motors-gulberg-lahore-c0', 'rs-dongfeng-x-chawla-green-motors-gulberg-lahore', 'CCS2', 30, 1, 1, 'available', '[]'),
      ('rs-euro-express-18-lahore-c0', 'rs-euro-express-18-lahore', 'CCS2', 180, 0, 0, 'available', '[]'),
      ('rs-euro-express-18-lahore-c1', 'rs-euro-express-18-lahore', 'CHAdeMO', 0, 0, 0, 'available', '[]'),
      ('rs-go-green-avenue-gulberg-lahore-c0', 'rs-go-green-avenue-gulberg-lahore', 'Type2', 22, 0, 0, 'available', '[]'),
      ('rs-go-green-avenue-mall-of-lahore-c0', 'rs-go-green-avenue-mall-of-lahore', 'CCS2', 180, 0, 0, 'available', '[]'),
      ('rs-go-green-avenue-packages-mall-lahore-c0', 'rs-go-green-avenue-packages-mall-lahore', 'CCS2', 120, 1, 1, 'available', '[]'),
      ('rs-go-green-avenue-packages-mall-lahore-c1', 'rs-go-green-avenue-packages-mall-lahore', 'Type2', 22, 1, 1, 'available', '[]'),
      ('rs-hubco-green-pso-magic-river-m-2-lahore-c0', 'rs-hubco-green-pso-magic-river-m-2-lahore', 'CCS2', 60, 0, 0, 'available', '[]'),
      ('rs-hubco-green-total-parco-mm-alam-road-lahore-c0', 'rs-hubco-green-total-parco-mm-alam-road-lahore', 'CCS2', 120, 1, 1, 'available', '[]'),
      ('rs-inverex-ev-faisal-town-lahore-c0', 'rs-inverex-ev-faisal-town-lahore', 'CCS2', 60, 0, 0, 'available', '[]'),
      ('rs-inverex-ev-faisal-town-lahore-c1', 'rs-inverex-ev-faisal-town-lahore', 'GBT', 0, 0, 0, 'available', '[]'),
      ('rs-pso-bahria-filling-station-bahria-town-lahore-c0', 'rs-pso-bahria-filling-station-bahria-town-lahore', 'CCS2', 60, 1, 1, 'available', '[]'),
      ('rs-pso-girja-chowk-lahore-c0', 'rs-pso-girja-chowk-lahore', 'CCS2', 180, 1, 1, 'available', '[]'),
      ('rs-pso-girja-chowk-lahore-c1', 'rs-pso-girja-chowk-lahore', 'CCS2', 50, 1, 1, 'available', '[]'),
      ('rs-shell-recharge-bhatta-chowk-lahore-c0', 'rs-shell-recharge-bhatta-chowk-lahore', 'CCS2', 180, 0, 0, 'available', '[]'),
      ('rs-shell-recharge-bhatta-chowk-lahore-c1', 'rs-shell-recharge-bhatta-chowk-lahore', 'CHAdeMO', 0, 0, 0, 'available', '[]'),
      ('rs-shell-recharge-shami-road-lahore-c0', 'rs-shell-recharge-shami-road-lahore', 'CCS2', 180, 2, 2, 'available', '[]'),
      ('rs-hubco-green-multan-service-area-north-m-5-c0', 'rs-hubco-green-multan-service-area-north-m-5', 'CCS2', 60, 2, 2, 'available', '[]'),
      ('rs-hubco-green-multan-service-area-south-m-5-c0', 'rs-hubco-green-multan-service-area-south-m-5', 'CCS2', 60, 2, 2, 'available', '[]'),
      ('rs-pso-dha-multan-c0', 'rs-pso-dha-multan', 'CCS2', 120, 2, 2, 'available', '[]'),
      ('rs-total-redclay-filling-station-multan-c0', 'rs-total-redclay-filling-station-multan', 'CCS2', 120, 2, 2, 'available', '[]'),
      ('rs-hubco-green-painsra-service-area-north-m-4-c0', 'rs-hubco-green-painsra-service-area-north-m-4', 'CCS2', 120, 2, 2, 'available', '[]'),
      ('rs-hubco-green-painsra-service-area-south-m-4-c0', 'rs-hubco-green-painsra-service-area-south-m-4', 'CCS2', 120, 2, 2, 'available', '[]'),
      ('rs-ev-charging-pindi-bhattian-interchange-c0', 'rs-ev-charging-pindi-bhattian-interchange', 'CCS2', 180, 0, 0, 'available', '[]'),
      ('rs-go-green-avenue-giga-mall-rawalpindi-c0', 'rs-go-green-avenue-giga-mall-rawalpindi', 'CCS2', 60, 0, 0, 'available', '[]'),
      ('rs-skyline-tower-sargodha-c0', 'rs-skyline-tower-sargodha', 'CCS2', 20, 0, 0, 'available', '[]'),
      ('rs-skyline-tower-sargodha-c1', 'rs-skyline-tower-sargodha', 'CHAdeMO', 0, 0, 0, 'available', '[]'),
      ('rs-skyline-tower-sargodha-c2', 'rs-skyline-tower-sargodha', 'GBT', 0, 0, 0, 'available', '[]'),
      ('rs-skyline-tower-sargodha-c3', 'rs-skyline-tower-sargodha', 'Type2', 0, 0, 0, 'available', '[]'),
      ('rs-skyline-tower-sargodha-c4', 'rs-skyline-tower-sargodha', 'Type1', 0, 0, 0, 'available', '[]'),
      ('rs-indigost-sial-service-area-north-m-2-c0', 'rs-indigost-sial-service-area-north-m-2', 'CCS2', 360, 2, 2, 'available', '[]'),
      ('rs-jac-sialkot-city-motors-c0', 'rs-jac-sialkot-city-motors', 'CCS2', 30, 0, 0, 'available', '[]'),
      ('rs-hubco-green-zahir-pir-service-area-north-m-5-c0', 'rs-hubco-green-zahir-pir-service-area-north-m-5', 'CCS2', 60, 2, 2, 'available', '[]'),
      ('rs-hubco-green-zahir-pir-service-area-south-m-5-c0', 'rs-hubco-green-zahir-pir-service-area-south-m-5', 'CCS2', 60, 2, 2, 'available', '[]'),
      ('rs-hubco-green-pso-al-falah-hyderabad-c0', 'rs-hubco-green-pso-al-falah-hyderabad', 'CCS2', 60, 1, 1, 'available', '[]'),
      ('rs-bilal-petroleum-ev-charger-karachi-c0', 'rs-bilal-petroleum-ev-charger-karachi', 'CCS2', 150, 0, 0, 'available', '[]'),
      ('rs-caltex-ev-charger-site-karachi-c0', 'rs-caltex-ev-charger-site-karachi', 'CCS2', 120, 2, 2, 'available', '[]'),
      ('rs-dolmen-mall-clifton-karachi-c0', 'rs-dolmen-mall-clifton-karachi', 'Type2', 22, 0, 0, 'available', '[]'),
      ('rs-go-libra-autos-civil-lines-karachi-c0', 'rs-go-libra-autos-civil-lines-karachi', 'CCS2', 160, 1, 1, 'available', '[]'),
      ('rs-hubco-green-the-ocean-mall-karachi-c0', 'rs-hubco-green-the-ocean-mall-karachi', 'CCS2', 30, 1, 1, 'available', '[]'),
      ('rs-inverex-charging-station-shahrah-e-faisal-karachi-c0', 'rs-inverex-charging-station-shahrah-e-faisal-karachi', 'CCS2', 60, 1, 1, 'available', '[]'),
      ('rs-shell-recharge-askari-iv-karachi-c0', 'rs-shell-recharge-askari-iv-karachi', 'CCS2', 50, 0, 0, 'available', '[]'),
      ('rs-shell-recharge-dha-phase-5-karachi-c0', 'rs-shell-recharge-dha-phase-5-karachi', 'CCS2', 50, 2, 2, 'available', '[]'),
      ('rs-shell-recharge-karachi-toll-plaza-m-9-c0', 'rs-shell-recharge-karachi-toll-plaza-m-9', 'CCS2', 50, 1, 1, 'available', '[]'),
      ('rs-aziz-light-and-solar-ev-charging-khairpur-c0', 'rs-aziz-light-and-solar-ev-charging-khairpur', 'CCS2', 60, 0, 0, 'available', '[]'),
      ('rs-al-madina-cng-nooriabad-m-9-c0', 'rs-al-madina-cng-nooriabad-m-9', 'CCS2', 150, 2, 2, 'available', '[]'),
      ('rs-ali-baba-cng-nooriabad-m-9-c0', 'rs-ali-baba-cng-nooriabad-m-9', 'CCS2', 150, 2, 2, 'available', '[]'),
      ('rs-gwm-dealership-sukkur-c0', 'rs-gwm-dealership-sukkur', 'CCS2', 20, 1, 1, 'available', '[]'),
      ('rs-hubco-green-pso-bedal-rohri-sukkur-c0', 'rs-hubco-green-pso-bedal-rohri-sukkur', 'CCS2', 60, 0, 0, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
